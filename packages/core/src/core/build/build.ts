import * as fs from "node:fs/promises";
import * as path from "node:path";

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
            const result = yield* compile(args);
            manifests.set(filename, result?.manifest ?? []);
            return result?.code;
          });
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
      rollupOptions: { input: config.entry },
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
