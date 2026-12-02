import * as crypto from "node:crypto";
import * as fs from "node:fs/promises";
import * as path from "node:path";

import type { Processed } from "svelte/compiler";
import * as compiler from "svelte/compiler";
import { walk } from "estree-walker";

import type { Plugin } from "vite";
import * as vite from "vite";

import * as cheerio from "cheerio";
import { all, call, Operation } from "effection";
import MagicString from "magic-string";

import type { ResolvedConfig } from "../config/index.js";
import {
  has_html_integrations,
  run_html_post_transform,
  run_html_pre_transform,
} from "../integrations/hooks.js";
import { ManifestEntry } from "../types.js";
import { use_logger } from "../logger.js";

type Element = {
  type: string;
  name: string;
  attributes: Array<any>;
  children?: Array<any>;
  start: number;
  end: number;
};

/** Collect asset elements in one AST traversal so nested assets appear once. */
export function collect_assets(code: string, filename: string): Array<Element> {
  const assets: Array<Element> = [];

  const ast = compiler.parse(code, { filename, modern: true });

  walk(ast.fragment as any, {
    enter(node) {
      if ((node as any).type === "RegularElement") {
        const node_: Element = node as any;
        if (should_process_asset(node_)) {
          assets.push(node_);
        }
      }
    },
  });

  return assets;
}

function get_static_attribute(node: Element, name: string): string | undefined {
  /** Dynamic attributes cannot be resolved at build time, so only use literal
   * text values when deciding whether a URL belongs in the client bundle.
   */
  const attribute = (node.attributes as any[]).find(
    (attr) => attr?.type === "Attribute" && attr?.name === name,
  );

  if (
    !attribute ||
    !Array.isArray(attribute.value) ||
    attribute.value.length <= 0
  ) {
    return undefined;
  }

  const value = attribute.value[0];
  return value?.type === "Text" ? value.data.trim() : undefined;
}

function is_remote_asset_url(value: string): boolean {
  return /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(value) || value.startsWith("//");
}

function should_process_asset(node: Element): boolean {
  if (node.name === "style") return true;

  if (node.name === "link") {
    const href = get_static_attribute(node, "href");
    // const rel = (get_static_attribute(node, "rel") ?? "").toLowerCase();

    // if (rel === "preconnect" || rel === "dns-prefetch") return false;
    if (href && is_remote_asset_url(href)) return false;

    return true;
  }

  if (node.name === "script") {
    const src = get_static_attribute(node, "src");
    if (src && is_remote_asset_url(src)) return false;
    return true;
  }

  return false;
}

function parseHTML(html: string) {
  return cheerio.load(html, undefined, false);
}

/**
 * Add build-resolved component CSS URLs to the view's Svelte head. Skip links
 * already authored in the view so generated and user-provided URLs do not
 * duplicate one another. A head block is created when the view has none.
 */
function inject_component_stylesheets(
  code: string,
  filename: string,
  stylesheet_urls: string[],
): string {
  if (stylesheet_urls.length === 0) return code;

  const ast = compiler.parse(code, { filename, modern: true });

  const heads = (ast.fragment.nodes as any[]).filter(
    (node) => node.type === "SvelteHead",
  );

  const authored_urls = new Set<string>();

  walk(ast.fragment as any, {
    enter(node) {
      const element = node as Element;
      if (element.type === "RegularElement" && element.name === "link") {
        const href = get_static_attribute(element, "href");
        if (href) authored_urls.add(href);
      }
    },
  });

  const links = [...new Set(stylesheet_urls)]
    .filter((url) => !authored_urls.has(url))
    .map(
      (url) =>
        `<link rel="stylesheet" href="${url.replaceAll("&", "&amp;").replaceAll('"', "&quot;")}">`,
    );

  if (links.length === 0) return code;

  const injected = `\n${links.join("\n")}\n`;
  const s = new MagicString(code);

  if (heads.length > 0) {
    // Put generated links inside the existing head, alongside authored head
    // content, rather than creating a second head block.
    const head = heads[0] as { start: number; end: number };
    const closing_tag = code.lastIndexOf("</svelte:head>", head.end);

    if (closing_tag < head.start) {
      throw new Error(`Could not find closing <svelte:head> in ${filename}`);
    }

    s.appendLeft(closing_tag, injected);
  } else {
    // Svelte views need not declare <svelte:head>; append one for the generated
    // stylesheet links when there is no existing block.
    s.append(`\n<svelte:head>${injected}</svelte:head>\n`);
  }

  return s.toString();
}

const ID_ATTR = "data-stack54";

/**
 * # How this works
 *
 * We take a [filename].svelte, Grabs all the assets i.e
 * <link rel="stylesheet" href="..." />, <script src="..." type="module"></script>
 *
 * For example:
 *
 * ```html
 * <html>
 *    <head>
 *        <link rel="stylesheet" href="./style.css" />
 *    </head>
 *    <body>
 *        <script src="./script.ts" type="module"></script>
 *
 *        <script type="module">
 *            import module from "node_modules"
 *        </script>
 *    </body>
 * </html>
 * ```
 *
 * We end up with an array of:
 *
 * - `<link rel="stylesheet" href="./style.css" />`
 * - `<script src="./script.ts" type="module"></script>`
 * - `<script type="module">
 *      import module from "node_modules"
 *   </script>`
 *
 * process them into:
 *
 * - `<link rel="stylesheet" href="./style-[hash].css" />`
 * - `<script src="./script-[hash].js" type="module"></script>`
 * - `<script type="module">
 *      // bundled inline JS
 *   </script>`
 *
 * Which we then back-port into the original file. Which makes the final output:
 *
 * ```html
 * <html>
 *    <head>
 *        <link rel="stylesheet" href="/assets/style-[hash].css" />
 *    </head>
 *    <body>
 *        <script src="/assets/script-[hash].js" type="module"></script>
 *
 *        <script type="module">
 *            // bundled inline JS
 *        </script>
 *    </body>
 * </html>
 * ```
 */
export function* compile({
  dir,
  code,
  outDir,
  config,
  filename,
  stylesheet_urls = [],
}: {
  dir: string;
  code: string;
  outDir: string;
  filename: string;
  config: ResolvedConfig;
  stylesheet_urls?: string[];
}): Operation<{ code: string; manifest: ManifestEntry[] } | null> {
  const p = path.parse(filename);

  const name = path.join(p.dir, p.name).replaceAll(path.sep, "_");

  const root = path.join(dir, name);

  const logger = yield* use_logger("client");

  console.log();
  logger.debug("Building", { filename });

  const preprocessors = config.svelte.preprocess ?? [];

  const processed: Processed = yield* call(() =>
    compiler.preprocess(code, preprocessors, { filename }),
  );

  code = !has_html_integrations(config)
    ? processed.code
    : yield* run_html_pre_transform(config, {
        code: processed.code,
        filename,
      });

  const assets = collect_assets(code, filename);

  // skip views with no client assets to process
  if (assets.length <= 0) {
    logger.debug("Skipping view. No asset");
    if (stylesheet_urls.length === 0) return null;

    code = inject_component_stylesheets(code, filename, stylesheet_urls);

    code = !has_html_integrations(config)
      ? code
      : yield* run_html_post_transform(config, { code, filename });

    return { code, manifest: [] };
  }

  yield* call(() => fs.mkdir(root, { recursive: true }));

  const s = new MagicString(code);

  const fragments = yield* all(
    assets.map((node, i) => {
      return call(function* () {
        const id = crypto.randomUUID();
        const code = s.slice(node.start, node.end);
        const filename = path.join(root, i + ".html");
        yield* call(() => fs.writeFile(filename, code));
        return [filename, { id, code, node }] as const;
      });
    }),
  );

  /**
   * resolves imports (including import aliases) from original file
   */
  const resolve: Plugin = {
    name: "stack54:resolver",
    async resolveId(source, importer) {
      if (importer) {
        /** Resolve relative imports against the original view, not the
         * temporary HTML fragment Vite is currently compiling.
         */
        const resolved = await this.resolve(source, filename);

        if (resolved) return resolved;

        const file = path.resolve(path.dirname(filename), source);

        return file;
      }
    },
  };

  const keyvalue = new Map(fragments);

  const stamp: Plugin = {
    name: "stack54:stamp",
    transformIndexHtml: {
      handler(html, ctx) {
        /** Mark only the current fragment so its transformed HTML can be
         * matched back to the original Svelte node after Vite bundles it.
         */
        const frag = keyvalue.get(ctx.filename);

        if (frag) {
          const $ = parseHTML(html);
          $(frag.node.name).attr(ID_ATTR, frag.id);
          return $.html();
        }
      },
    },
  };

  const inline_config: vite.InlineConfig = {
    logLevel: "silent",
    mode: "production",
    envPrefix: config.env.publicPrefix,
    plugins: [resolve, stamp],
    // cacheDir: cache_dir,
    build: {
      ssr: false,
      write: false,
      manifest: true,
      emptyOutDir: false,
      modulePreload: false,
      assetsDir: config.build.assetsDir,
      rollupOptions: {
        input: fragments.map(([k]) => k),
      },
    },
  };

  const { client } = config.environments;

  const vite_config = vite.mergeConfig(config.vite, client?.vite ?? {});

  const output = (yield* call(() =>
    vite.build(vite.mergeConfig(vite_config, inline_config)),
  )) as any;

  const output_bundle: vite.Rollup.OutputBundle = {};
  const result = Array.isArray(output) ? output : [output];

  for (const built of result) {
    const chunks = built?.output;

    if (Array.isArray(chunks)) {
      for (const chunk of chunks) {
        output_bundle[chunk.fileName] = chunk;
      }
    }
  }

  const manifest_asset = Object.values(output_bundle).find(
    (entry): entry is vite.Rollup.OutputAsset =>
      entry.type === "asset" &&
      (entry.fileName === ".vite/manifest.json" ||
        entry.fileName.endsWith("/manifest.json")),
  );

  const manifest_source = manifest_asset
    ? typeof manifest_asset.source === "string"
      ? manifest_asset.source
      : manifest_asset.source.toString()
    : "{}";

  const vite_manifest = JSON.parse(manifest_source) as vite.Manifest;

  /** Vite's manifest uses these paths to distinguish emitted files from
   * unchanged source attributes when rebuilding each HTML fragment.
   */
  const vite_manifest_entries = Object.values(vite_manifest).map(
    (_) => `/${_.file}`,
  );

  const assets_dir_prefix = `${config.build.assetsDir}/`;

  const generated_assets = Object.values(output_bundle).filter((entry) =>
    entry.fileName.startsWith(assets_dir_prefix),
  );

  if (generated_assets.length > 0) {
    const target_assets = path.join(outDir, config.build.assetsDir);

    yield* call(() => fs.mkdir(target_assets, { recursive: true }));

    yield* all(
      generated_assets.map((entry) =>
        call(async () => {
          const file = path.join(outDir, entry.fileName);
          await fs.mkdir(path.dirname(file), { recursive: true });

          if (entry.type === "chunk") {
            await fs.writeFile(file, entry.code);
          } else {
            await fs.writeFile(file, entry.source);
          }
        }),
      ),
    );
  } else {
    logger.debug("Build generated no asset");
  }

  const output_files = [...Object.keys(output_bundle ?? {})];

  const manifest: ManifestEntry[] = [];

  /**
   * finds the output file for each asset (i.e link, script) fragment
   * and updates the attributes of the asset to match the output file
   */
  for (const [filename, { id, node }] of fragments) {
    /** Fragment input paths are temporary absolute paths; matching by suffix
     * links each Rollup output back to the original source fragment.
     */
    const file = output_files.find((k) =>
      k.endsWith(filename.replace(dir, "")),
    );

    if (file) {
      const bundle = output_bundle?.[file];

      if (bundle?.type == "asset") {
        const $output = parseHTML(bundle.source.toString());
        const $source = parseHTML(s.slice(node.start, node.end));

        const source = $source(node.name);
        const output = $output(`${node.name}[${ID_ATTR}="${id}"]`);

        const source_attrs = source.attr();

        for (const name in source_attrs) {
          const value = output.attr(name);

          if (value && vite_manifest_entries.includes(value)) {
            manifest.push({ file: value, src: source_attrs[name] });
          }

          // keep whatever value exists in the source file if the output
          // doesn't have it or wasn't generated
          if (!value) output.attr(name, source_attrs[name]);
        }

        s.update(node.start, node.end, $output.html());
      }
    }
  }

  code = inject_component_stylesheets(s.toString(), filename, stylesheet_urls);

  code = !has_html_integrations(config)
    ? code
    : yield* run_html_post_transform(config, { code, filename });

  return { code, manifest };
}
