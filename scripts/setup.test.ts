/** Runs `setup --local` in an empty folder, with a stub in place of `npx wrangler`. */
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, expect, it } from "vitest";

const script = path.join(import.meta.dirname, "setup.ts");
const tsx = pathToFileURL(createRequire(import.meta.url).resolve("tsx")).href;
let dir = "";
const config = () => path.join(dir, "wrangler.jsonc");

const setupLocal = (...args: string[]) =>
  spawnSync(process.execPath, ["--import", tsx, script, "--local", ...args], {
    cwd: dir,
    encoding: "utf8",
    env: { ...process.env, PATH: `${path.join(dir, "bin")}${path.delimiter}${process.env.PATH}` }
  });

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "setup-"));
  mkdirSync(path.join(dir, "bin"));
  writeFileSync(path.join(dir, "bin/npx"), '#!/bin/sh\ntouch "$(dirname "$0")/ran"\n');
  chmodSync(path.join(dir, "bin/npx"), 0o755);
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

it("leaves a deployed wrangler.jsonc alone", () => {
  const deployed = '{ "vars": { "PUBLIC_URL": "https://home.example.com" }, "d1_databases": [{ "database_id": "5f2c7a52-1111-4222-8333-944455556666" }] }';
  writeFileSync(config(), deployed);

  const run = setupLocal();

  expect(readFileSync(config(), "utf8")).toBe(deployed);
  expect(run.status).toBe(1);
  expect(run.stderr).toContain("wrangler.jsonc");
  expect(existsSync(path.join(dir, "bin/ran"))).toBe(false);
});

it("writes a local wrangler.jsonc, and replaces it when run again", () => {
  const first = setupLocal("--owner", "one@example.com");
  expect(first.status, first.stderr).toBe(0);
  const second = setupLocal("--owner", "two@example.com");
  expect(second.status, second.stderr).toBe(0);
  expect(readFileSync(config(), "utf8")).toContain("two@example.com");
});
