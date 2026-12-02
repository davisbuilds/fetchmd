import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");
const newestChangelogVersion = (changelog: string) =>
  changelog.match(/^## \[?(\d+\.\d+\.\d+)\]?(?:[\s(]|$)/m)?.[1];

describe("release metadata", () => {
  it("keeps the package, release manifest, and newest changelog entry aligned", () => {
    const { version } = JSON.parse(read("package.json"));
    const manifest = JSON.parse(read(".release-please-manifest.json"));

    expect(manifest["."]).toBe(version);
    expect(newestChangelogVersion(read("CHANGELOG.md"))).toBe(version);
  });

  it("reads the newest version from a Release Please linked heading", () => {
    const changelog = [
      "# Changelog",
      "",
      "## [0.1.1](https://github.com/davisbuilds/fetchmd/compare/v0.1.0...v0.1.1) (2026-12-02)",
      "",
      "## 0.1.0",
    ].join("\n");

    expect(newestChangelogVersion(changelog)).toBe("0.1.1");
  });
});
