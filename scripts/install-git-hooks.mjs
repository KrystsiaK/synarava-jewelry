#!/usr/bin/env node
/**
 * Install repo-managed hooks into the git hooks directory without changing git config.
 * Invoked from package.json `prepare` after pnpm install.
 *
 * Writes to the repository's own hooks dir (`--git-common-dir`, so worktrees work),
 * never to a `core.hooksPath` owned by another tool: Cursor symlinks every hook there
 * to one dispatcher, and copying onto the symlink overwrote it.
 * @see https://git-scm.com/docs/git-rev-parse#Documentation/git-rev-parse.txt---git-common-dir
 */
import { execFileSync } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const hooksSrc = join(root, ".githooks");

function resolveHooksDir(cwd) {
  try {
    execFileSync("git", ["rev-parse", "--git-dir"], {
      cwd,
      stdio: "ignore",
    });
  } catch {
    return null;
  }

  const raw = execFileSync("git", ["rev-parse", "--git-common-dir"], {
    cwd,
    encoding: "utf8",
  }).trim();

  if (!raw) return null;
  return join(isAbsolute(raw) ? raw : join(cwd, raw), "hooks");
}

const hooksDst = resolveHooksDir(root);
if (!hooksDst) {
  process.exit(0);
}

mkdirSync(hooksDst, { recursive: true });

for (const name of ["pre-push"]) {
  const from = join(hooksSrc, name);
  const to = join(hooksDst, name);
  if (!existsSync(from)) continue;
  copyFileSync(from, to);
  chmodSync(to, 0o755);
  console.log(`installed git hook: ${name}`);
}
