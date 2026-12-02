import { run } from "effection";
import { join } from "node:path";
import { it, expect } from "vitest";
import { Logger as TSLogger, ILogObj } from "tslog";

import { merge } from "../src/core/config/merge";
import { Config, UserConfig } from "../src/core/config";
import { Logger } from "../src/core/logger";

const logger = new TSLogger<ILogObj>({ type: "hidden" });

it("should load config", async () => {
  const file = "./test/fixtures/default-config.js";
  const loader = new Config(process.cwd(), file);

  const config = await run(function* () {
    yield* Logger.set(logger);
    return yield* loader.load("build");
  });

  expect(config).toMatchObject({ entry: "./stub-entry.js" });
});

it("should preserve Svelte plugin options outside Stack54's schema", async () => {
  const cwd = join(process.cwd(), "test/fixtures");
  const loader = new Config(cwd, join(cwd, "svelte-options-config.js"));

  const config = await run(function* () {
    yield* Logger.set(logger);
    return yield* loader.resolve(yield* loader.load("build"));
  });

  expect(config.svelte).toMatchObject({
    include: ["src/components/**"],
    prebundleSvelteLibraries: true,
  });
  expect(config.svelte.onwarn).toEqual(expect.any(Function));
  expect(config.svelte.preprocess).toEqual(
    expect.arrayContaining([expect.any(Object)]),
  );
});

it("should resolve config with glob entry", async () => {
  const cwd = join(process.cwd(), "test/fixtures");
  const loader = new Config(cwd, join(cwd, "./glob-config.js"));

  const config = await run(function* () {
    yield* Logger.set(logger);
    return yield* loader.resolve(yield* loader.load("build"));
  });

  expect(config).toMatchObject({ entry: "stub-entry.js" });
});

it("should reject entry globs that match no files", async () => {
  const cwd = join(process.cwd(), "test/fixtures");
  const loader = new Config(cwd, join(cwd, "./glob-config.js"));

  await expect(
    run(function* () {
      yield* Logger.set(logger);
      const config = yield* loader.load("build");
      return yield* loader.resolve({
        ...config,
        entry: "missing-entry-*.ts",
      });
    }),
  ).rejects.toThrow('No entry files matched configured pattern: missing-entry-*.ts');
});

it("should identify named entry globs that match no files", async () => {
  const cwd = join(process.cwd(), "test/fixtures");
  const loader = new Config(cwd, join(cwd, "./glob-config.js"));

  await expect(
    run(function* () {
      yield* Logger.set(logger);
      const config = yield* loader.load("build");
      return yield* loader.resolve({
        ...config,
        entry: { client: "missing-client-entry-*.ts" },
      });
    }),
  ).rejects.toThrow(
    'No entry files matched "missing-client-entry-*.ts" for named entry "client"',
  );
});

it("should reject entry arrays when none of their globs match", async () => {
  const cwd = join(process.cwd(), "test/fixtures");
  const loader = new Config(cwd, join(cwd, "./glob-config.js"));

  await expect(
    run(function* () {
      yield* Logger.set(logger);
      const config = yield* loader.load("build");
      return yield* loader.resolve({
        ...config,
        entry: ["missing-entry-*.ts"],
      });
    }),
  ).rejects.toThrow("No entry files matched configured pattern");
});

it("should merge configs", () => {
  const _default: UserConfig = {
    views: ["src/views/**/*.svelte"],
    build: {
      minify: true,
    },
    vite: {
      plugins: [{ name: "default" }],
    },
  };

  const override: UserConfig = {
    views: ["src/pages/**/*.svelte"],
    build: {
      minify: false,
    },
    vite: {
      plugins: [{ name: "override" }],
    },
  };

  const merged = merge(_default, override);

  expect(merged).toMatchObject({
    build: { minify: false },
    views: ["src/views/**/*.svelte", "src/pages/**/*.svelte"],
    vite: {
      plugins: [{ name: "default" }, { name: "override" }],
    },
  });
});
