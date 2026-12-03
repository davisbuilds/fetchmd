import { resolve } from "node:path";
import { Writable } from "node:stream";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { run } from "./pipeline.js";
import { computeStats } from "./stats.js";

vi.mock("./stats.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./stats.js")>();
  return { ...actual, computeStats: vi.fn(actual.computeStats) };
});

const pages = [
  { file: "blog-article.html", title: "How to Build a CLI Tool" },
  { file: "docs-page.html", title: "API Reference" },
];

beforeEach(() => {
  vi.clearAllMocks();
});

describe.each([false, true])("pipeline stats (raw: %s)", (raw) => {
  describe.each([1, 2])("with %i page(s)", (pageCount) => {
    it.each([
      { mode: "plain", flags: [], needsStats: false },
      { mode: "json", flags: ["--json"], needsStats: true },
      { mode: "stats", flags: ["--stats"], needsStats: true },
      { mode: "json and stats", flags: ["--json", "--stats"], needsStats: true },
    ])("computes stats only when requested in $mode mode", async ({ flags, needsStats }) => {
      const selectedPages = pages.slice(0, pageCount);
      const inputs = selectedPages.flatMap(({ file }) => [
        "--file",
        resolve(import.meta.dirname, "../test/fixtures", file),
      ]);
      let output = "";
      const stdout = new Writable({
        write(chunk, _encoding, callback) {
          output += chunk.toString();
          callback();
        },
      });
      const stderr = new Writable({
        write(_chunk, _encoding, callback) {
          callback();
        },
      });

      await run(["node", "fetchmd", ...(raw ? ["--raw"] : []), ...flags, ...inputs], true, {
        stdout,
        stderr,
      });

      for (const { title } of selectedPages) {
        expect(output).toContain(title);
      }
      expect(computeStats).toHaveBeenCalledTimes(needsStats ? pageCount : 0);
      if (needsStats) {
        for (const { title } of selectedPages) {
          expect(computeStats).toHaveBeenCalledWith(expect.stringContaining(title));
        }
      }
    });
  });
});
