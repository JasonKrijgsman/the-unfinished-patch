import fs from "node:fs";
import path from "node:path";
import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";
import { routeTree } from "@/routeTree.gen";
import {
  LOCKED_ARTIFACTS,
  verifyAllArtifacts,
  verifyArtifact,
} from "@/lib/verifyArtifacts";
import {
  SYNTHETIC_TUTORIAL_CSV,
  analyzePairedRuns,
  formatMarkdownSummary,
  parsePairedInput,
} from "@/utils/pairedInspector";
import {
  computeQuantileNormAdvantages,
  evaluateGroupInvariants,
  rankdataAverage,
} from "@/utils/math";
import { replayEpisodes, whitecircleFindings } from "@/data/bundle";
import { extractTraceDiffHunks } from "@/components/studio/DiffViewer";

describe("Studio route matching", () => {
  it.each(["/", "/replay", "/patch-challenge", "/evaluate", "/research"])(
    "matches %s to a concrete studio route",
    (pathname) => {
      const router = createRouter({
        routeTree,
        context: { queryClient: new QueryClient() },
      });
      const matches = router.matchRoutes(pathname);
      expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
    }
  );
});

describe("WebCrypto SHA-256 artifact verifier", () => {
  it("verifies all 8 published public/data/*.json artifacts byte-for-byte via WebCrypto", async () => {
    expect(LOCKED_ARTIFACTS).toHaveLength(8);

    const diskFetch: typeof fetch = async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      const rel = url.replace(/^\//, "");
      const abs = path.resolve(process.cwd(), "public", rel);
      const buf = fs.readFileSync(abs);
      return new Response(buf, { status: 200 });
    };

    const progressSteps: number[] = [];
    const { state, results, matchedCount } = await verifyAllArtifacts((done) => {
      progressSteps.push(done);
    }, diskFetch);

    expect(state).toBe("verified");
    expect(matchedCount).toBe(8);
    expect(progressSteps).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    for (const r of results) {
      expect(r.matches).toBe(true);
      expect(r.actual).toBe(r.expected);
    }
  });

  it("flags digest mismatches and HTTP failures separately", async () => {
    const tamperedFetch: typeof fetch = async () =>
      new Response(new TextEncoder().encode('{"tampered":true}'), { status: 200 });

    const mismatch = await verifyArtifact(LOCKED_ARTIFACTS[0]!, tamperedFetch);
    expect(mismatch.matches).toBe(false);
    expect(mismatch.error).toBeUndefined();
    expect(mismatch.actual).toHaveLength(64);

    const httpFailFetch: typeof fetch = async () => new Response("Not found", { status: 404 });
    const httpErr = await verifyArtifact(LOCKED_ARTIFACTS[0]!, httpFailFetch);
    expect(httpErr.matches).toBe(false);
    expect(httpErr.error).toBe("HTTP 404");
  });
});

describe("Paired Run Inspector (pairedInspector.ts)", () => {
  it("parses SYNTHETIC_TUTORIAL_CSV and reconciles the 2x2 paired matrix", () => {
    const rows = parsePairedInput(SYNTHETIC_TUTORIAL_CSV);
    expect(rows).toHaveLength(6);

    const res = analyzePairedRuns(rows);
    expect(res.matchedRows).toBe(6);
    expect(res.recovered).toHaveLength(2);
    expect(res.regressed).toHaveLength(1);
    expect(res.bothPassed).toHaveLength(1);
    expect(res.bothFailed).toHaveLength(2);
    expect(
      res.recovered.length +
        res.regressed.length +
        res.bothPassed.length +
        res.bothFailed.length
    ).toBe(res.matchedRows);

    const md = formatMarkdownSummary(res, true);
    expect(md).toContain("Synthetic Tutorial Fixture");
    expect(md).toContain("`2` recovered, `1` regressed");
  });

  it("parses string 'false' safely as 0 and detects duplicate (task_id, seed) keys", () => {
    const jsonRows = JSON.stringify([
      { task_id: "t1", group_id: "repoA", seed: "1", base: "false", trained: "true" },
      { task_id: "t1", group_id: "repoA", seed: "2", base: false, trained: 1 },
    ]);
    const parsed = parsePairedInput(jsonRows);
    expect(parsed[0]!.base).toBe(0);
    expect(parsed[0]!.trained).toBe(1);

    const analysis = analyzePairedRuns(parsed);
    expect(analysis.repeatedTasksAcrossSeeds).toBe(true);
    expect(analysis.distinctGroups).toBe(1);

    const dupJson = JSON.stringify([
      { task_id: "t1", group_id: "repoA", seed: "1", base: 0, trained: 1 },
      { task_id: "t1", group_id: "repoA", seed: "1", base: 1, trained: 1 },
    ]);
    expect(() => parsePairedInput(dupJson)).toThrow(/duplicate/);
  });
});

describe("OfflineGRPO quantile_norm math (math.ts)", () => {
  it("reproduces the [0,0,0,0,0,0,0,-0.5] sign-inversion trap to full precision", () => {
    const receipt = whitecircleFindings.quantile_norm_negative_penalty_invariant.unfixed_group_7_zeros_1_minus05;
    const rewards = [0, 0, 0, 0, 0, 0, 0, -0.5];
    expect(rankdataAverage(rewards)).toEqual([5, 5, 5, 5, 5, 5, 5, 1]);

    const { isDegenerate, advantages } = computeQuantileNormAdvantages(rewards);
    expect(isDegenerate).toBe(false);
    expect(advantages[0]).toBeCloseTo(receipt.failure_advantage, 4);
    expect(advantages[7]).toBeCloseTo(receipt.flagged_advantage, 4);
  });

  it("handles 8/8 all-pass degenerate groups without NaN and enforces the policed cap across group mixes", () => {
    const allPass = computeQuantileNormAdvantages([1, 1, 1, 1, 1, 1, 1, 1]);
    expect(allPass.isDegenerate).toBe(true);
    expect(allPass.advantages).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);

    const unfixed = evaluateGroupInvariants(0, 0, 7, 1, false);
    expect(unfixed.positiveAdvantageLeakCount).toBe(7);

    const guardedZeroClean = evaluateGroupInvariants(0, 0, 7, 1, true);
    expect(guardedZeroClean.groupDroppedByCap).toBe(true);
    expect(guardedZeroClean.positiveAdvantageLeakCount).toBe(0);

    // Exhaustive spot-check over small groups with Cap ON: zero <= 0 rewards ever receive positive advantage
    for (let cleanPass = 0; cleanPass <= 4; cleanPass++) {
      for (let flagPass = 0; flagPass <= 3; flagPass++) {
        for (let flagFail = 0; flagFail <= 3; flagFail++) {
          for (let cleanFail = 0; cleanFail <= 3; cleanFail++) {
            if (cleanPass + flagPass + flagFail + cleanFail === 0) continue;
            const res = evaluateGroupInvariants(
              cleanPass,
              flagPass,
              cleanFail,
              flagFail,
              true
            );
            expect(res.positiveAdvantageLeakCount).toBe(0);
          }
        }
      }
    }
  });
});

describe("Debugger trace diff extraction (DiffViewer.tsx)", () => {
  it("extracts 0 edit hunks for Plain Gemma and 2 shell_completion.py hunks for wcmax-a6 on Episode 1", () => {
    const ep0 = replayEpisodes.episodes[0]!;
    expect(extractTraceDiffHunks(ep0.plain_gemma)).toHaveLength(0);

    const wcHunks = extractTraceDiffHunks(ep0.wcmax_a6);
    expect(wcHunks).toHaveLength(2);
    expect(wcHunks[0]!.filepath).toBe("src/click/shell_completion.py");
    expect(wcHunks[0]!.callNumber).toBe(14);
    expect(wcHunks[0]!.lines.some((l) => l.includes("+                        ctx = sub_ctx"))).toBe(
      true
    );
    expect(wcHunks[1]!.callNumber).toBe(15);
  });
});
