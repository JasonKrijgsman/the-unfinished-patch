import { describe, expect, it } from "vitest";
import { firstDivergence, judgeRun, parseRun } from "@/lib/trajectory";

const located = parseRun(JSON.stringify({ steps: [
  { kind: "search", target: "src/a.py" }, { kind: "read", target: "src/a.py" }, { kind: "finish" },
] }), "A");
const repaired = parseRun(JSON.stringify([
  { action: "open", path: "src/a.py" }, { action: "str_replace", path: "src/a.py" }, { action: "submit" },
]), "B");

describe("trajectory", () => {
  it("flags located-but-not-repaired", () => {
    expect(judgeRun(located, "a.py").locatedNotRepaired).toBe(true);
    expect(judgeRun(repaired, "a.py").locatedNotRepaired).toBe(false);
    expect(judgeRun(repaired, "a.py").editedAt).toBe(1);
  });
  it("finds first divergence", () => {
    expect(firstDivergence(located, repaired)).toBe(0);
    expect(firstDivergence(located, located)).toBeNull();
  });
  it("parses JSONL and rejects junk", () => {
    expect(parseRun('{"kind":"read"}\n{"kind":"finish"}', "x").steps).toHaveLength(2);
    expect(() => parseRun("nope", "x")).toThrow();
  });
});
