import { useScope } from "effection";
import type { Operation } from "effection";
import type { Plugin } from "vite";
import picomatch from "picomatch";

import { ResolvedConfig } from "../../config/index.js";
import { resolve } from "../../utils/integration.js";
import { parse_id } from "../../utils/view.js";
import {
  run_html_post_transform,
  run_html_pre_transform,
} from "../../integrations/hooks.js";

export function* integrations_container_plugin(
  config: ResolvedConfig,
  cwd: string,
): Operation<Plugin> {
  const scope = yield* useScope();
  const matches_view = picomatch(config.views, { cwd, contains: true });

  return {
    apply: "serve",
    enforce: "pre",
    name: "stack54:integrations",
    async configureServer(server) {
      const callbacks = await Promise.all(
        config.integrations.map(async (integration) => {
          const plugin = await resolve(integration);
          return plugin.configureServer?.call(plugin, server);
        }),
      );

      /** Vite calls this disposer when the dev server closes or is replaced. */
      return () => {
        callbacks.forEach((fn) => fn?.());
      };
    },
    transform: {
      order: "pre",
      handler(code, id) {
        const { filename, searchParams } = parse_id(id);

        // Vite also sends Svelte's virtual style modules and ordinary JS/CSS
        // through transform hooks. Integrations here operate on source views.
        if (
          searchParams.has("svelte") ||
          !config.svelte.extensions.some((extension) =>
            filename.endsWith(extension),
          ) ||
          !matches_view(filename)
        ) {
          return;
        }

        return scope.run(function* () {
          const pre = yield* run_html_pre_transform(config, { code, filename });
          return yield* run_html_post_transform(config, {
            code: pre,
            filename,
          });
        });
      },
    },
  };
}
