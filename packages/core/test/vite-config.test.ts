import { run } from "effection";
import * as path from "node:path";
import * as vite from "vite";
import { expect, it } from "vitest";
import {
  ConsoleTransport,
  ContextLogger,
  Logger as SimpleLogger,
} from "@jamx/logger";

import { Config } from "../src/core/config";
import { Logger, TextFormatter } from "../src/core/logger";
import { make_vite_config } from "../src/core/utils/vite";

const logger = new ContextLogger(
  new SimpleLogger({ transport: new ConsoleTransport(new TextFormatter()) }),
);

it("adds Svelte and platform conditions while preserving user conditions", async () => {
  const cwd = path.join(process.cwd(), "test/fixtures");
  const loader = new Config(cwd, path.join(cwd, "resolver-config.js"));

  const config = await run(function* () {
    yield* Logger.set(logger);
    const resolved = yield* loader.resolve(yield* loader.load("build"));
    return yield* make_vite_config(resolved, {
      cwd,
      mode: "production",
      command: "build",
    });
  });

  expect(config.resolve?.conditions).toEqual(
    expect.arrayContaining([
      ...vite.defaultClientConditions,
      "svelte",
      "custom-client",
    ]),
  );
  expect(config.ssr?.resolve?.conditions).toEqual(
    expect.arrayContaining([
      ...vite.defaultServerConditions,
      "svelte",
      "custom-ssr",
    ]),
  );
});
