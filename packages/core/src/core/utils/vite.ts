import { svelte, vitePreprocess } from "@sveltejs/vite-plugin-svelte";
import * as vite from "vite";
import type { Operation } from "effection";

import { ResolvedConfig } from "../config/index.js";
import { Command } from "../types.js";
import { integrations_container_plugin } from "../vite-plugins/integrations/index.js";
import { array } from "./index.js";

type CreateViteOptions = {
  cwd: string;
  mode: string;
  command?: Command;
  logger?: vite.Logger;
};

const default_preprocessors = [vitePreprocess()];

export function get_svelte_config(config: ResolvedConfig) {
  const svelte_config = config.svelte;

  const preprocess = svelte_config.preprocess
    ? array(svelte_config.preprocess)
    : [];

  const preprocessors = [...default_preprocessors, ...preprocess];

  return { ...svelte_config, preprocess: preprocessors };
}

export function* make_vite_config(
  config: ResolvedConfig,
  { cwd, mode, command, logger }: CreateViteOptions,
): Operation<vite.InlineConfig> {
  const { plugins, ...vite_config } = config.vite;
  const entries =
    typeof config.entry === "string"
      ? [config.entry]
      : Array.isArray(config.entry)
        ? config.entry
        : Object.values(config.entry ?? {});

  const inline_config: vite.InlineConfig = {
    mode,
    appType: "custom",
    configFile: false,
    clearScreen: false,
    customLogger: logger,
    envDir: config.env.dir,
    publicDir: config.staticDir,
    base: config.build.assetPrefix,
    envPrefix: config.env.publicPrefix,
    /** Preserve Vite's browser conditions and allow Svelte-specific exports. */
    resolve: {
      conditions: [...vite.defaultClientConditions, "svelte"],
    },
    /** Resolve Node-specific and Svelte-specific exports in the SSR graph. */
    ssr: {
      resolve: {
        conditions: [...vite.defaultServerConditions, "svelte"],
      },
    },
    plugins: [
      svelte(config.svelte) as vite.PluginOption,
      yield* integrations_container_plugin(config, cwd),
      ...(plugins ?? []),
    ],
    optimizeDeps:
      command === "serve" ? { entries: entries.filter(Boolean) } : undefined,
    build: {
      copyPublicDir: false,
      minify: config.build.minify ?? config.vite.build?.minify,
    },
    server: {
      watch: {
        // Prevent watching during the build to speed it up
        ignored: command === "build" ? ["**"] : undefined,
      },
    },
  };

  return vite.mergeConfig(vite_config, inline_config);
}
