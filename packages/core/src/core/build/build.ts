import * as fs from "node:fs/promises";
import * as path from "node:path";
import { glob } from "glob";

import type { InlineConfig, Plugin } from "vite";
import * as vite from "vite";

import { call, ensure, until, useScope } from "effection";
import picomatch from "picomatch";

import { ResolvedConfig } from "../config/index.js";
import { define, Env, partition } from "../env.js";
import { make_vite_logger, use_logger } from "../logger.js";
import { ManifestEntry } from "../types.js";
import { copy } from "../utils/filesystem.js";
import { parse_id } from "../utils/view.js";
import { copy_server_assets } from "./assets.js";
import { compile } from "./compiler.js";

type Opts = { config: ResolvedConfig; outDir: string; env: Env; cwd: string };

/**
 * Preserve the configured application entries and add configured views as
 * entries in the same SSR build. Explicit view entries let generateBundle map
 * each view to its emitted CSS metadata, even when the app entry also imports
 * that view; Rollup still shares modules through its normal module graph.
 */
function create_build_inputs(entry: ResolvedConfig["entry"], views: string[]) {
  const inputs: Record<string, string> = {};

  const add_input = (name: string, file: string) => {
    let key = name;
    let index = 1;
    while (key in inputs) key = `${name}-${index++}`;
    inputs[key] = file;
  };

  if (typeof entry === "string") {
    add_input(path.parse(entry).name || "entry", entry);
  } else if (Array.isArray(entry)) {
    for (const [index, file] of entry.entries()) {
      const name = path.parse(file).name || `entry-${index}`;
      add_input(`${name}-${index}`, file);
    }
  } else {
    for (const [name, file] of Object.entries(entry)) add_input(name, file);
  }

  for (const [index, view] of views.entries()) {
    add_input(`stack54-view-${index}`, view);
  }

  return inputs;
}

/** Build absolute or prefixed URLs for CSS files emitted by the SSR build. */
function stylesheet_url(config: ResolvedConfig, file: string): string {
  const prefix = config.build.assetPrefix;

  if (!prefix) return file;

  if (/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(prefix)) {
    return new URL(file, prefix.endsWith("/") ? prefix : `${prefix}/`).href;
  }

  return `${prefix.endsWith("/") ? prefix : `${prefix}/`}${file}`;
}

export function* builder({ cwd, env, config, outDir }: Opts) {
  const stack54_dir = path.join(cwd, ".stack54");
  const dir = path.join(stack54_dir, "tmp");

  const scope = yield* useScope();

  /** Keep per-view fragments isolated during compilation, then remove them even
   * when Vite fails or the build operation is cancelled.
   */
  yield* until(fs.rm(dir, { recursive: true, force: true }));

  yield* call(() => fs.mkdir(dir, { recursive: true }));

  yield* ensure(function* () {
    yield* call(() => fs.rm(dir, { recursive: true, force: true }));
  });

  const { public: public_ } = partition(env, config.env.publicPrefix);

  // Extra view entries expose Vite's emitted-CSS metadata in this same build.
  // The tokens inserted below are resolved to final URLs in generateBundle.
  const views = config.linkCss
    ? yield* until(glob(config.views, { cwd, absolute: true, nodir: true }))
    : [];

  const stylesheet_tokens = new Map(
    views.map((view, index) => [
      path.resolve(view),
      `STACK54_COMPONENT_CSS_${index}_TOKEN`,
    ]),
  );

  const view_paths = new Set(stylesheet_tokens.keys());

  const matcher = picomatch(config.views, { cwd, contains: true });

  const logger = yield* use_logger();

  const manifests = new Map<string, ManifestEntry[]>();

  const plugin: Plugin = {
    name: "stack54:compiler",
    buildEnd(error) {
      if (error) {
        console.log();
        logger.error("Build failed", { error });
      }
    },
    transform: {
      order: "pre",
      async handler(code, id) {
        const { filename, searchParams } = parse_id(id);

        /** Svelte's virtual style modules share their component's `.svelte`
         * filename (for example, `View.svelte?svelte&type=style&lang.css`).
         * Their contents are CSS, so only compile the component's main module
         * as a Stack54 view.
         */
        if (searchParams.has("svelte")) return;

        if (
          config.svelte.extensions.some((extension) =>
            filename.endsWith(extension),
          ) &&
          matcher(filename)
        ) {
          return scope.run(function* () {
            const args = { dir, code, config, outDir, filename, env: public_ };

            const stylesheet_token = stylesheet_tokens.get(
              path.resolve(filename),
            );

            const stylesheet_urls = stylesheet_token ? [stylesheet_token] : [];

            const result = yield* compile({ ...args, stylesheet_urls });

            manifests.set(filename, result?.manifest ?? []);
            return result?.code;
          });
        }
      },
    },
    generateBundle: {
      order: "post",
      handler(_options, bundle) {
        if (stylesheet_tokens.size === 0) return;

        const chunks = Object.values(bundle).filter(
          (item): item is vite.Rollup.OutputChunk => item.type === "chunk",
        );

        const chunks_by_file = new Map(
          chunks.map((chunk) => [chunk.fileName, chunk]),
        );

        const view_chunks = new Map<string, vite.Rollup.OutputChunk>();

        for (const chunk of chunks) {
          if (!chunk.facadeModuleId) continue;

          const filename = path.resolve(
            parse_id(chunk.facadeModuleId).filename,
          );

          if (view_paths.has(filename)) view_chunks.set(filename, chunk);
        }

        const css_by_view = new Map<string, Set<string>>();
        const descendants_by_view = new Map<string, Set<string>>();

        // Walk each view's chunk graph to collect its transitive CSS and its
        // configured child views. Child views emit their own CSS links, which
        // also keeps them styled when rendered independently.
        for (const [view, root] of view_chunks) {
          const css = new Set<string>();
          const descendants = new Set<string>();
          const visited = new Set<string>();

          const visit = (chunk: vite.Rollup.OutputChunk) => {
            if (visited.has(chunk.fileName)) return;

            visited.add(chunk.fileName);

            for (const id of Object.keys(chunk.modules)) {
              const module_path = path.resolve(parse_id(id).filename);

              if (module_path !== view && view_paths.has(module_path)) {
                descendants.add(module_path);
              }
            }

            for (const file of (chunk as any).viteMetadata?.importedCss ?? []) {
              css.add(file);
            }

            for (const imported of [
              ...chunk.imports,
              ...chunk.dynamicImports,
            ]) {
              const dependency = chunks_by_file.get(imported);
              if (dependency) visit(dependency);
            }
          };

          visit(root);
          css_by_view.set(view, css);
          descendants_by_view.set(view, descendants);
        }

        const replacements = new Map<string, string>();

        // Each configured view owns the CSS not already owned by a configured
        // descendant. Child head links provide descendant styles when rendered
        // as part of this view, and remain available when rendered on their own.
        for (const [view, token] of stylesheet_tokens) {
          const descendant_css = new Set<string>();

          for (const descendant of descendants_by_view.get(view) ?? []) {
            for (const file of css_by_view.get(descendant) ?? []) {
              descendant_css.add(file);
            }
          }

          const css = [...(css_by_view.get(view) ?? [])].filter(
            (file) => !descendant_css.has(file),
          );

          const links = css
            .map(
              (file) =>
                `<link rel="stylesheet" href="${stylesheet_url(config, file)}"/>`,
            )
            .join("");

          replacements.set(`<link rel="stylesheet" href="${token}"/>`, links);
        }

        for (const chunk of chunks) {
          for (const [placeholder, replacement] of replacements) {
            if (chunk.code.includes(placeholder)) {
              chunk.code = chunk.code.replaceAll(placeholder, replacement);
            }
          }
        }
      },
    },
  };

  let resolved_vite_config: vite.ResolvedConfig | undefined;

  const copy_assets: Plugin = {
    name: "stack54:copy",
    configResolved(config) {
      resolved_vite_config = config;
    },

    async writeBundle(_options, bundle) {
      if (resolved_vite_config) {
        const { build } = resolved_vite_config;
        const assets_dir = build.assetsDir.replaceAll("\\", "/");
        const assets_prefix = assets_dir
          ? `${assets_dir.replace(/\/+$/, "")}/`
          : "";

        const asset_files = Object.values(bundle)
          .filter(
            (item): item is vite.Rollup.OutputAsset =>
              item.type === "asset" &&
              item.fileName.startsWith(assets_prefix) &&
              !/\.(?:m?js|cjs)\.map$/.test(item.fileName),
          )
          .map((item) => item.fileName);

        await copy_server_assets(
          build.outDir,
          outDir,
          asset_files,
        );
      }
    },
  };

  const env_define = define(env);

  const vite_logger = yield* make_vite_logger("server");

  const inline_config: InlineConfig = {
    define: env_define,
    mode: "production",
    customLogger: vite_logger,
    plugins: [plugin, copy_assets],
    build: {
      ssr: true,
      ssrEmitAssets: true,
      minify: config.build.minify,
      assetsDir: config.build.assetsDir,
      outDir: path.join(outDir, "server"),
      rollupOptions: {
        input:
          views.length > 0
            ? create_build_inputs(config.entry, views)
            : config.entry,
      },
    },
  };

  const { server } = config.environments;

  const vite_config = vite.mergeConfig(config.vite, server?.vite ?? {});

  yield* call(() => vite.build(vite.mergeConfig(vite_config, inline_config)));

  if (config.build.copyStaticDir) {
    const dir = path.join(cwd, config.staticDir);
    yield* call(() => copy(dir, path.join(outDir, config.build.assetsDir)));
  }

  return Object.fromEntries(manifests);
}
