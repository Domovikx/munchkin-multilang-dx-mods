import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { LANGUAGE_REGISTRY } from "../../packages/core/src/languages.mts";
import type { Archiver, CommandResult, Runner } from "./build_release.mts";

export const TEST_TAG = "v2026.12.15-1430";
export const TEST_VERSION = "2026.12.15-t1430";

function write(root: string, rel: string, content: string): void {
  const file = path.join(root, ...rel.split("/"));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content, "utf8");
}

export function makeTempRoot(prefix = "mlx-release-"): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

export interface FixtureOptions {
  readonly eula?: string;
  readonly withSite?: boolean;
}

export interface Fixture {
  readonly root: string;
  readonly managerExe: string;
  readonly eulaFile: string;
  readonly alerts: { readonly log: (line: string) => void };
  cleanup(): void;
}

export function makeFixture(options: FixtureOptions = {}): Fixture {
  const root = makeTempRoot();
  const eula =
    options.eula ??
    [
      "# EULA / ToS risk register (internal)",
      "",
      "## Status",
      "",
      "- **Decision:** PENDING OWNER (go / no-go).",
      "",
      "## History",
      "",
      "2026-12-16 — GO — Fixture Owner",
      "",
    ].join("\n");
  write(root, "EULA-RISK.md", eula);

  for (const name of [
    "LICENSE",
    "LICENSE-CONTENT",
    "NOTICE-FANWORK.md",
    "THIRD-PARTY-NOTICES.md",
    "SOURCE-OFFER.md",
  ]) {
    write(root, name, `fixture ${name}\n`);
  }
  for (const name of [
    "LGPL-2.1.txt",
    "LGPL-3.0.txt",
    "OFL-1.1.txt",
    "MIT.txt",
    "CC-BY-NC-4.0.txt",
  ]) {
    write(root, `LICENSES/${name}`, `fixture license ${name}\n`);
  }

  // Version files (all coherent with TEST_TAG).
  write(
    root,
    "package.json",
    JSON.stringify({ name: "fixture", version: TEST_VERSION }, null, 2),
  );
  write(
    root,
    "apps/manager/package.json",
    JSON.stringify({ name: "manager", version: TEST_VERSION }, null, 2),
  );
  write(
    root,
    "apps/manager/src-tauri/tauri.conf.json",
    JSON.stringify({ productName: "Manager", version: TEST_VERSION }, null, 2),
  );
  write(
    root,
    "apps/manager/src-tauri/Cargo.toml",
    `[package]\nname = "munchkin-multilang-manager"\nversion = "${TEST_VERSION}"\n`,
  );
  write(
    root,
    "apps/manager/src-tauri/Cargo.lock",
    `version = 4\n\n[[package]]\nname = "munchkin-multilang-manager"\nversion = "${TEST_VERSION}"\n`,
  );
  write(
    root,
    "Cargo.toml",
    `[workspace]\nmembers = []\n\n[workspace.package]\nversion = "${TEST_VERSION}"\nedition = "2024"\n`,
  );
  write(
    root,
    "crates/mlx-l10n/Cargo.toml",
    `[package]\nname = "mlx-l10n"\nversion.workspace = true\n`,
  );
  write(
    root,
    "crates/mlx-cli/Cargo.toml",
    `[package]\nname = "mlx-cli"\nversion.workspace = true\n`,
  );
  write(
    root,
    "Cargo.lock",
    [
      "version = 4",
      "",
      "[[package]]",
      'name = "mlx-l10n"',
      `version = "${TEST_VERSION}"`,
      "",
      "[[package]]",
      'name = "mlx-cli"',
      `version = "${TEST_VERSION}"`,
      "",
    ].join("\n"),
  );
  if (options.withSite) {
    write(
      root,
      "apps/site/package.json",
      JSON.stringify({ name: "site", version: TEST_VERSION }, null, 2),
    );
  }

  // Payload sources.
  write(
    root,
    "tmp/bepinex/ext/BepInEx/core/BepInEx.Core.dll",
    "fixture bepinex core",
  );
  write(root, "tmp/bepinex/ext/dotnet/System.Runtime.dll", "fixture dotnet");
  write(root, "tmp/bepinex/ext/winhttp.dll", "fixture doorstop proxy");
  write(
    root,
    "tmp/bepinex/ext/doorstop_config.ini",
    "[General]\nenabled=true\n",
  );
  write(root, "runtime/BepInEx.cfg", "[Logging.Console]\nEnabled = false\n");
  write(
    root,
    "runtime/MunchkinMultilang/bin/Release/net6.0/MunchkinMultilang.dll",
    "fixture plugin dll",
  );
  write(root, "runtime/MunchkinMultilang/fonts/Alegreya.ttf", "fixture font");
  write(root, "runtime/MunchkinMultilang/fonts/OFL.txt", "fixture OFL");
  write(root, "runtime/MunchkinMultilang/flags/ru.png", "fixture flag");
  write(
    root,
    "runtime/MunchkinMultilang/flags/LICENSE.md",
    "fixture flags license",
  );

  // Compiled language tables for every registry language except base `en`.
  for (const entry of LANGUAGE_REGISTRY) {
    if (entry.code === "en") continue;
    write(
      root,
      `dist/languages/${entry.code}.txt`,
      `#_=_\nhello=hello-${entry.code}\nbye=bye-${entry.code}\n`,
    );
  }

  const managerExe = path.join(root, "manager-source.exe");
  fs.writeFileSync(managerExe, "MZ fixture manager binary", "utf8");
  return {
    root,
    managerExe,
    eulaFile: path.join(root, "EULA-RISK.md"),
    alerts: { log: () => {} },
    cleanup: () => fs.rmSync(root, { recursive: true, force: true }),
  };
}

export function writeFixtureFile(
  root: string,
  rel: string,
  content: string,
): void {
  write(root, rel, content);
}

export function readFixtureFile(root: string, rel: string): string {
  return fs.readFileSync(path.join(root, ...rel.split("/")), "utf8");
}

function walkFiles(dir: string, prefix = ""): string[] {
  const out: string[] = [];
  for (const entry of fs
    .readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, rel));
    else if (entry.isFile()) out.push(rel);
  }
  return out;
}

export class FakeArchiver implements Archiver {
  readonly archives = new Map<string, string[]>();
  readonly created: Array<{ archivePath: string; entries: string[] }> = [];
  extraListedEntries: string[] = [];
  available = true;

  isAvailable(): boolean {
    return this.available;
  }

  createArchive(
    archivePath: string,
    cwd: string,
    entries: readonly string[],
  ): void {
    const files = walkFiles(cwd);
    this.archives.set(archivePath, files);
    this.created.push({ archivePath, entries: [...entries] });
    fs.writeFileSync(archivePath, `fake-7z:${entries.join(",")}`, "utf8");
  }

  testArchive(): void {
    // fake archive is always valid
  }

  listArchive(archivePath: string): string[] {
    const files = this.archives.get(archivePath) ?? [];
    return [...files, ...this.extraListedEntries];
  }
}

export interface FakeCall {
  readonly command: string;
  readonly args: readonly string[];
  readonly cwd: string | undefined;
}

export type FakeHandler = (
  command: string,
  args: readonly string[],
) => CommandResult | undefined;

export class FakeRunner implements Runner {
  readonly calls: FakeCall[] = [];
  handler: FakeHandler;

  constructor(handler?: FakeHandler) {
    this.handler = handler ?? (() => undefined);
  }

  run(
    command: string,
    args: readonly string[],
    options?: { readonly cwd?: string },
  ): CommandResult {
    this.calls.push({ command, args: [...args], cwd: options?.cwd });
    const custom = this.handler(command, args);
    if (custom) return custom;
    if (command === "git" && args[0] === "status") {
      return { status: 0, stdout: "", stderr: "" };
    }
    if (command === "git" && args[0] === "rev-parse") {
      return { status: 1, stdout: "", stderr: "" };
    }
    return { status: 0, stdout: "", stderr: "" };
  }
}
