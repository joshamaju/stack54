import * as fs from "node:fs/promises";
import * as path from "node:path";

import { copy } from "../utils/filesystem.js";

function is_missing_file(error: unknown): boolean {
  return (
    error instanceof Error &&
    "code" in error &&
    error.code === "ENOENT"
  );
}

export async function copy_server_assets(
  sourceDir: string,
  targetDir: string,
  asset_files?: string[],
) {
  try {
    await fs.access(sourceDir);
  } catch (error) {
    if (is_missing_file(error)) return;
    throw error;
  }

  if (!asset_files) {
    await copy(sourceDir, targetDir);
    return;
  }

  /** Copy only Rollup assets to the client output. SSR chunks in this directory
   * must stay in place because generated server imports resolve relative to it.
   */
  for (const file of asset_files) {
    const source = path.resolve(sourceDir, file);
    const target = path.resolve(targetDir, file);

    if (
      !source.startsWith(`${path.resolve(sourceDir)}${path.sep}`) ||
      !target.startsWith(`${path.resolve(targetDir)}${path.sep}`)
    ) {
      throw new Error(
        `Cannot copy server asset outside its output directory: ${file}`,
      );
    }

    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.copyFile(source, target);
  }
}
