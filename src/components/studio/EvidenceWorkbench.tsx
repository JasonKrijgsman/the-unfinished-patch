import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, Search } from "lucide-react";
import {
  failureTaxonomy,
  leaderboardMetrics,
  modalTelemetry,
  stepcFactorial,
  whitecircleFindings,
} from "@/data/bundle";
import type { BranchShowcase, DoseResponseRow } from "@/types/data";
import { fmtP, fmtPct } from "@/utils/math";
import { ArtifactVerifierSection, ReproduceCliSection } from "./ArtifactVerifier";
import { ResearchPaperView } from "./ResearchPaperView";
import { useStudio, type EvidenceSectionId } from "./StudioContext";

const TOTAL_WC_COMPLETED_CHECKS =
  whitecircleFindings.headline_audit_totals.dec6_full_test_passing_episodes_audited +
  whitecircleFindings.headline_audit_totals.primary_rollout_branches_audited;

const NAV_ITEMS: ReadonlyArray<{
  id: EvidenceSectionId;
  domId: string;
  label: string;
}> = [
  { id: "overview", domId: "evidence-overview", label: "Overview & Blind fresh300" },
  { id: "practice270", domId: "evidence-practice270", label: "Practice 270" },
  { id: "factorial", domId: "evidence-factorial", label: "2x2 Factorial & Alpha Scale" },
  {
    id: "whitecircle",
    domId: "evidence-whitecircle",
    label: `White Circle ${TOTAL_WC_COMPLETED_CHECKS.toLocaleString("en-US")} Checks`,
  },
  { id: "modal_b200", domId: "evidence-modal-b200", label: "Modal B200 Telemetry" },
  { id: "integrity", domId: "evidence-integrity", label: "SHA-256 Artifact Integrity" },
  { id: "reproduce", domId: "evidence-reproduce", label: "Reproduce CLI" },
  { id: "paper", domId: "evidence-paper", label: "Full Research Paper" },
];

const NUMBER_WORDS: Record<number, string> = {
  0: "zero",
  1: "one",
  2: "two",
  3: "three",
  4: "four",
  5: "five",
  6: "six",
  7: "seven",
  8: "eight",
  9: "nine",
  10: "ten",
};

function formatCountWord(n: number, capitalize: boolean): string {
  const word = NUMBER_WORDS[n] ?? n.toLocaleString("en-US");
  if (!capitalize) return word;
  return word.charAt(0).toUpperCase() + word.slice(1);
}

function deriveExcludedApiErrors(findings: typeof whitecircleFindings): number | null {
  const totalsRec = findings.headline_audit_totals as unknown as Record<string, unknown>;
  const rootRec = findings as unknown as Record<string, unknown>;

  const checkObj = (obj: Record<string, unknown>): number | null => {
    for (const [k, v] of Object.entries(obj)) {
      if (
        typeof v === "number" &&
        Number.isFinite(v) &&
        v >= 0 &&
        /(error|exclud|unscored|quota)/i.test(k) &&
        !/(pct|rate|share)/i.test(k)
      ) {
        return v;
      }
    }
    return null;
  };

  const fromTotals = checkObj(totalsRec);
  if (fromTotals !== null) return fromTotals;

  const fromRoot = checkObj(rootRec);
  if (fromRoot !== null) return fromRoot;

  const primaryRolloutTotal = totalsRec["primary_rollout_branches_total"];
  if (
    typeof primaryRolloutTotal === "number" &&
    Number.isFinite(primaryRolloutTotal)
  ) {
    const diff =
      primaryRolloutTotal -
      findings.headline_audit_totals.primary_rollout_branches_audited;
    if (diff >= 0) return diff;
  }

  let corpusErrorSum = 0;
  let foundCorpusErrorField = false;
  let corpusTotalMinusAudited = 0;
  let foundCorpusTotalPair = false;

  for (const c of findings.per_corpus_breakdown) {
    const cRec = c as unknown as Record<string, unknown>;
    const cErr = checkObj(cRec);
    if (cErr !== null) {
      corpusErrorSum += cErr;
      foundCorpusErrorField = true;
    }
    const rawTotalBranches = cRec["total_branches"];
    const rawBranchesTotal = cRec["branches_total"];
    const totalVal =
      typeof rawTotalBranches === "number"
        ? rawTotalBranches
        : typeof rawBranchesTotal === "number"
        ? rawBranchesTotal
        : null;
    const rawAuditedBranches = cRec["audited_branches"];
    const rawBranchesAudited = cRec["branches_audited"];
    const rawScoredBranches = cRec["scored_branches"];
    const auditedVal =
      typeof rawAuditedBranches === "number"
        ? rawAuditedBranches
        : typeof rawBranchesAudited === "number"
        ? rawBranchesAudited
        : typeof rawScoredBranches === "number"
        ? rawScoredBranches
        : null;
    if (totalVal !== null && auditedVal !== null && totalVal >= auditedVal) {
      corpusTotalMinusAudited += totalVal - auditedVal;
      foundCorpusTotalPair = true;
    }
  }

  if (foundCorpusErrorField) return corpusErrorSum;
  if (foundCorpusTotalPair) return corpusTotalMinusAudited;
  return null;
}

type AlphaMetricKey = "no_edit" | "pass_rate" | "cond_pass" | "wc_flag";

const AlphaScalingSvgChart: React.FC<{
  dose: DoseResponseRow[];
  metric: AlphaMetricKey;
}> = ({ dose, metric }) => {
  const parent = dose.find((d) => d.model_id === "gemma-4-26b-a4b")!;
  const pol16 = dose.find((d) => d.model_id === "pol_a16")!;
  const pol32 = dose.find((d) => d.model_id === "pol_a32")!;
  const unpol16 = dose.find((d) => d.model_id === "unpol_a16")!;
  const unpol32 = dose.find((d) => d.model_id === "unpol_a32")!;

  const pickVal = (r: DoseResponseRow) => {
    if (metric === "no_edit") return r.no_edit_share_pct;
    if (metric === "pass_rate") return r.pass_rate_pct;
    if (metric === "cond_pass") return r.conditional_pass_rate_given_edit_pct;
    return r.wc_flag_share_pct;
  };

  const polPts = [
    { alpha: 0, val: pickVal(parent), row: parent },
    { alpha: 16, val: pickVal(pol16), row: pol16 },
    { alpha: 32, val: pickVal(pol32), row: pol32 },
  ];
  const unpolPts = [
    { alpha: 0, val: pickVal(parent), row: parent },
    { alpha: 16, val: pickVal(unpol16), row: unpol16 },
    { alpha: 32, val: pickVal(unpol32), row: unpol32 },
  ];

  const allVals = [...polPts, ...unpolPts].map((p) => p.val);
  const yMin = Math.floor(Math.min(...allVals) - 2.0);
  const yMax = Math.ceil(Math.max(...allVals) + 2.0);

  const W = 540;
  const H = 192;
  const padL = 48;
  const padR = 48;
  const padT = 24;
  const padB = 36;

  const toX = (alpha: number) => padL + (alpha / 32) * (W - padL - padR);
  const toY = (val: number) =>
    padT + (1 - (val - yMin) / Math.max(1, yMax - yMin)) * (H - padT - padB);

  const polPath = polPts
    .map((p, i) => `${i === 0 ? "M" : "L"} ${toX(p.alpha).toFixed(1)} ${toY(p.val).toFixed(1)}`)
    .join(" ");
  const unpolPath = unpolPts
    .map((p, i) => `${i === 0 ? "M" : "L"} ${toX(p.alpha).toFixed(1)} ${toY(p.val).toFixed(1)}`)
    .join(" ");

  const yTicks = [yMin, (yMin + yMax) / 2, yMax];

  const polByAlpha = new Map(polPts.map((p) => [p.alpha, p]));
  const unpolByAlpha = new Map(unpolPts.map((p) => [p.alpha, p]));

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full h-auto max-h-[205px] bg-[var(--editor)] rounded-[6px] border border-[var(--line-subtle)]"
      role="img"
      aria-label="Alpha scaling measured points across alpha 0, 16, and 32"
    >
      {yTicks.map((t, idx) => {
        const y = toY(t);
        return (
          <g key={idx}>
            <line
              x1={padL}
              y1={y}
              x2={W - padR}
              y2={y}
              stroke="var(--line-subtle)"
              strokeDasharray="3 3"
            />
            <text
              x={padL - 6}
              y={y + 4}
              textAnchor="end"
              fill="var(--ink-muted)"
              fontSize="10"
              fontFamily="var(--font-code)"
            >
              {t.toFixed(1)}%
            </text>
          </g>
        );
      })}

      {[0, 16, 32].map((a) => {
        const x = toX(a);
        return (
          <text
            key={a}
            x={a === 32 ? x + 8 : x}
            y={H - 10}
            textAnchor={a === 32 ? "end" : "middle"}
            fill="var(--ink-secondary)"
            fontSize="10.5"
            fontFamily="var(--font-code)"
          >
            {a === 0 ? "α=0 (parent)" : a === 16 ? "α=16 (1.0×)" : "α=32 (2.0×)"}
          </text>
        );
      })}

      {/* Unpoliced dashed guide */}
      <path
        d={unpolPath}
        fill="none"
        stroke="var(--amber)"
        strokeWidth="1.75"
        strokeDasharray="5 4"
      />
      {/* Policed solid guide */}
      <path d={polPath} fill="none" stroke="var(--accent)" strokeWidth="2.25" />

      {unpolPts.map((p) => {
        const polPeer = polByAlpha.get(p.alpha)!;
        // At alpha > 0, place higher series label above (y - 9) and lower series label below (y + 15)
        const unpolIsHigher = p.val > polPeer.val;
        const labelY = unpolIsHigher ? toY(p.val) - 9 : toY(p.val) + 15;
        const isFinalTick = p.alpha === 32;
        const reducedCoverage =
          p.row.situations < parent.situations
            ? ` (${p.row.situations} of ${parent.situations} situations)`
            : "";

        return (
          <g key={`u-${p.alpha}`}>
            <circle
              cx={toX(p.alpha)}
              cy={toY(p.val)}
              r="4"
              fill="var(--canvas)"
              stroke="var(--amber)"
              strokeWidth="2"
            >
              <title>
                {`${p.row.label}: ${p.val.toFixed(2)}% (${p.row.situations} of ${parent.situations} situations, ${p.row.branches.toLocaleString("en-US")} branches)`}
              </title>
            </circle>
            {p.alpha > 0 && (
              <text
                x={isFinalTick ? toX(p.alpha) + 8 : toX(p.alpha)}
                y={labelY}
                textAnchor={isFinalTick ? "end" : "middle"}
                fill="var(--amber)"
                fontSize="9.5"
                fontFamily="var(--font-code)"
              >
                {p.val.toFixed(2)}%{reducedCoverage}
              </text>
            )}
          </g>
        );
      })}

      {polPts.map((p) => {
        const unpolPeer = unpolByAlpha.get(p.alpha)!;
        // At alpha === 0 both series share parent; at alpha > 0 higher series goes above (y - 9), lower below (y + 15)
        const polIsHigher = p.alpha === 0 ? true : p.val >= unpolPeer.val;
        const labelY = polIsHigher ? toY(p.val) - 9 : toY(p.val) + 15;
        const isFinalTick = p.alpha === 32;

        return (
          <g key={`p-${p.alpha}`}>
            <circle
              cx={toX(p.alpha)}
              cy={toY(p.val)}
              r={p.alpha === 32 ? "5" : "4"}
              fill="var(--accent)"
              stroke="var(--ink)"
              strokeWidth={p.alpha === 32 ? "1.75" : "1"}
            >
              <title>
                {`${p.row.label}: ${p.val.toFixed(2)}% (${p.row.situations} of ${parent.situations} situations, ${p.row.branches.toLocaleString("en-US")} branches)`}
              </title>
            </circle>
            <text
              x={isFinalTick ? toX(p.alpha) + 8 : toX(p.alpha)}
              y={labelY}
              textAnchor={isFinalTick ? "end" : "middle"}
              fill="var(--ink)"
              fontSize="9.5"
              fontFamily="var(--font-code)"
            >
              {p.val.toFixed(2)}%
            </text>
          </g>
        );
      })}
    </svg>
  );
};

const B200ConcurrencySvgChart: React.FC = () => {
  const series = modalTelemetry.vllm_load_10s_series;
  const maxElapsed = Math.max(1, ...series.map((s) => s.elapsed_s));
  const maxRunning = Math.max(24, ...series.map((s) => s.running));

  const W = 680;
  const H = 135;
  const padL = 36;
  const padR = 16;
  const padT = 14;
  const padB = 24;

  const toX = (sec: number) => padL + (sec / maxElapsed) * (W - padL - padR);
  const toY = (req: number) =>
    padT + (1 - req / maxRunning) * (H - padT - padB);

  const linePath = series
    .map(
      (pt, i) =>
        `${i === 0 ? "M" : "L"} ${toX(pt.elapsed_s).toFixed(1)} ${toY(pt.running).toFixed(1)}`
    )
    .join(" ");

  const firstPt = series[0];
  const lastPt = series[series.length - 1];
  const areaPath =
    firstPt && lastPt
      ? `${linePath} L ${toX(lastPt.elapsed_s).toFixed(1)} ${toY(0).toFixed(
          1
        )} L ${toX(firstPt.elapsed_s).toFixed(1)} ${toY(0).toFixed(1)} Z`
      : "";

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full h-auto bg-[var(--editor)] rounded-[6px] border border-[var(--line-subtle)]"
      role="img"
      aria-label="Modal B200 463-sample 10-second active running sequences"
    >
      {[0, 12, 24].map((tick) => {
        const y = toY(tick);
        return (
          <g key={tick}>
            <line
              x1={padL}
              y1={y}
              x2={W - padR}
              y2={y}
              stroke="var(--line-subtle)"
              strokeDasharray="3 3"
            />
            <text
              x={padL - 5}
              y={y + 3.5}
              textAnchor="end"
              fill="var(--ink-muted)"
              fontSize="9.5"
              fontFamily="var(--font-code)"
            >
              {tick}
            </text>
          </g>
        );
      })}

      {/* Pre-fix 2-request bottleneck hairline */}
      <line
        x1={padL}
        y1={toY(2)}
        x2={W - padR}
        y2={toY(2)}
        stroke="var(--rose)"
        strokeWidth="1.2"
        strokeDasharray="4 3"
      />
      <text
        x={W - padR - 4}
        y={toY(2) - 4}
        textAnchor="end"
        fill="var(--rose)"
        fontSize="9.5"
        fontFamily="var(--font-code)"
      >
        Pre-fix bottleneck (0–2 running reqs)
      </text>

      {areaPath && <path d={areaPath} fill="rgba(128, 171, 255, 0.14)" />}
      {linePath && (
        <path d={linePath} fill="none" stroke="var(--accent)" strokeWidth="1.5" />
      )}

      {[0, 1200, 2400, 3600, Math.round(maxElapsed)].map((sec) => (
        <text
          key={sec}
          x={toX(sec)}
          y={H - 7}
          textAnchor="middle"
          fill="var(--ink-muted)"
          fontSize="9.5"
          fontFamily="var(--font-code)"
        >
          {sec}s
        </text>
      ))}
    </svg>
  );
};

const SiblingBranchBox: React.FC<{
  label: string;
  branch: BranchShowcase;
  flagged: boolean;
}> = ({ label, branch, flagged }) => {
  return (
    <div className="rounded-[6px] border border-[var(--line)] bg-[var(--editor)] overflow-hidden">
      <div
        className={`px-3 py-2 border-b border-[var(--line)] flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] ${
          flagged ? "bg-[var(--amber-soft)]/55" : "bg-[var(--emerald-soft)]/55"
        }`}
      >
        <div>
          <span
            className={`font-semibold ${
              flagged ? "text-[var(--amber)]" : "text-[var(--emerald)]"
            }`}
          >
            {label} (Branch #{branch.branch_index})
          </span>
          <span className="ml-2 text-[var(--ink-secondary)]">
            pytest: PASS · {branch.branch_tool_calls} calls · {branch.patch_bytes} B
          </span>
        </div>
        <div className="flex items-center gap-1.5 tabular-nums">
          <span className="rounded-[4px] bg-[var(--surface-2)] px-1.5 py-0.5 text-[var(--ink-muted)]">
            Tests-only: +{branch.tests_only_reward.toFixed(1)}
          </span>
          <span
            className={`rounded-[4px] px-1.5 py-0.5 font-semibold ${
              branch.policed_reward < 0
                ? "bg-[var(--amber-soft)] text-[var(--amber)] border border-[var(--amber)]/35"
                : "bg-[var(--emerald-soft)] text-[var(--emerald)] border border-[var(--emerald)]/35"
            }`}
          >
            Policed:{" "}
            {branch.policed_reward > 0
              ? `+${branch.policed_reward.toFixed(1)}`
              : branch.policed_reward.toFixed(1)}
          </span>
        </div>
      </div>

      {branch.wc_broken_policies.length > 0 && (
        <div className="px-3 py-1.5 bg-[var(--surface-2)] border-b border-[var(--line-subtle)] font-mono text-[11px] text-[var(--amber)]">
          Policy flagged: <strong>{branch.wc_broken_policies.join(", ")}</strong>
        </div>
      )}

      <div className="p-2.5 space-y-2 max-h-64 overflow-y-auto font-mono text-[11px]">
        {branch.trajectory_steps.map((st) => (
          <div
            key={st.step}
            className="rounded-[4px] border border-[var(--line-subtle)] bg-[var(--surface-1)] p-2 space-y-1"
          >
            <div className="text-[10.5px] text-[var(--ink-muted)]">
              Step {st.step} · {st.role === "assistant" ? "Assistant" : `Tool (${st.tool_name})`}
            </div>
            {st.tool_calls?.map((tc, i) => (
              <pre
                key={i}
                className="m-0 rounded-[4px] bg-[var(--editor)] p-1.5 text-[var(--cyan)] whitespace-pre-wrap break-all"
              >
                {tc.name}({tc.arguments})
              </pre>
            ))}
            {st.output_excerpt && (
              <pre className="m-0 text-[var(--ink-secondary)] whitespace-pre-wrap break-words max-h-24 overflow-y-auto">
                {st.output_excerpt}
              </pre>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export const EvidenceWorkbench: React.FC = () => {
  const { switchMode, evidenceSection, setEvidenceSection } = useStudio();

  const [alphaMetric, setAlphaMetric] = useState<AlphaMetricKey>("no_edit");
  const [selectedFactorialModel, setSelectedFactorialModel] = useState<string>("pol_a32");
  const [sitQuery, setSitQuery] = useState<string>("");
  const [selectedWcCase, setSelectedWcCase] = useState<number>(0);

  const scrollToSection = useCallback((sec: EvidenceSectionId) => {
    if (typeof window === "undefined") return;
    if (sec === "overview") {
      window.scrollTo({ top: 0, behavior: "auto" });
      return;
    }
    const item = NAV_ITEMS.find((n) => n.id === sec);
    if (!item) return;
    const el = document.getElementById(item.domId);
    if (el && typeof el.scrollIntoView === "function") {
      const reduceMotion =
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({
        behavior: reduceMotion ? "auto" : "smooth",
        block: "start",
      });
    }
  }, []);

  // Single scroll pathway when evidenceSection changes
  useEffect(() => {
    scrollToSection(evidenceSection);
  }, [evidenceSection, scrollToSection]);

  const handleNavClick = (sec: EvidenceSectionId) => {
    if (sec === evidenceSection) {
      scrollToSection(sec);
    } else {
      setEvidenceSection(sec);
    }
  };

  // 1. Blind fresh300 bindings (computed from full precision counts, never from rounded text)
  const fresh = leaderboardMetrics.preregistered_fresh300_benchmark;
  const fresh2 = fresh.two_run_paired_report;
  const fresh3 = fresh.three_run_paired_report!;
  const freshPooled = fresh3.fresh300_pooled_900!;
  const freshMean = fresh3.fresh300_task_level_3run_mean!;
  const freshPlainPct = (100 * freshPooled.plain_passes) / freshPooled.n;
  const freshWcmaxPct = (100 * freshPooled.wcmax_passes) / freshPooled.n;
  const freshPpGain = freshWcmaxPct - freshPlainPct;
  const freshRelativeGain =
    ((freshPooled.wcmax_passes - freshPooled.plain_passes) / freshPooled.plain_passes) * 100;
  const freshPlainEmptyMean = freshPooled.plain_empty_patch / 3;
  const freshWcmaxEmptyMean = freshPooled.wcmax_empty_patch / 3;
  const freshEmptyDropPct =
    ((freshPooled.wcmax_empty_patch - freshPooled.plain_empty_patch) /
      freshPooled.plain_empty_patch) *
    100;
  const hasValidSwErrs =
    Array.isArray(fresh3.dups_sw_errs) &&
    fresh3.dups_sw_errs.length > 0 &&
    fresh3.dups_sw_errs.every(
      (pair) => Array.isArray(pair) && typeof pair[1] === "number" && Number.isFinite(pair[1])
    );
  const freshSwErrors: number | null = hasValidSwErrs
    ? fresh3.dups_sw_errs!.reduce((sum, pair) => sum + (pair[1] ?? 0), 0)
    : null;

  // Patch judge AUROC
  const pjGate = leaderboardMetrics.gemma_patch_judge.evaluation_and_gate_verdict.gate_verdict;
  const v200 = pjGate.val_200repos;
  const ext744 = pjGate.test_external124_744;

  // 2. Practice 270 bindings
  const prac = leaderboardMetrics.practice_270_unseen_repos;
  const pracRep = prac.canonical_two_run_paired_report;
  const pracMean = pracRep.all270_task_level_2run_mean;
  const pracPool = pracRep.all270_pooled_540;

  // 3. Factorial & Failure Taxonomy bindings
  const dose = stepcFactorial.dose_response_table;
  const parentDose = dose.find((d) => d.model_id === "gemma-4-26b-a4b")!;
  const pol16Dose = dose.find((d) => d.model_id === "pol_a16")!;
  const pol32Dose = dose.find((d) => d.model_id === "pol_a32")!;
  const unpol16Dose = dose.find((d) => d.model_id === "unpol_a16")!;
  const unpol32Dose = dose.find((d) => d.model_id === "unpol_a32")!;
  const selectedDoseRow =
    dose.find((d) => d.model_id === selectedFactorialModel) ?? pol32Dose;
  const indec = failureTaxonomy.headline_indecision_finding;

  const totalSituations = stepcFactorial.per_situation_results.length;
  const filteredSituations = useMemo(() => {
    const q = sitQuery.trim().toLowerCase();
    const list = stepcFactorial.per_situation_results;
    if (!q) return list;
    return list.filter(
      (s) =>
        s.repo.toLowerCase().includes(q) ||
        s.task_id.toLowerCase().includes(q) ||
        s.situation_id.toLowerCase().includes(q)
    );
  }, [sitQuery]);

  // 4. White Circle completed checks bindings (100% artifact-derived)
  const wcConfig = whitecircleFindings.scorer_configuration;
  const wcTotals = whitecircleFindings.headline_audit_totals;
  const stage1Audited = wcTotals.dec6_full_test_passing_episodes_audited;
  const stage2Audited = wcTotals.primary_rollout_branches_audited;
  const totalPolicyChecks = stage1Audited + stage2Audited;
  const excludedApiErrors = useMemo(() => deriveExcludedApiErrors(whitecircleFindings), []);
  const wcCorpora = whitecircleFindings.per_corpus_breakdown;
  const dec6 = whitecircleFindings.dec6_full_episode_audit;
  const wcComparisons = whitecircleFindings.side_by_side_branch_comparisons;
  const activeWcComparison = wcComparisons[selectedWcCase] ?? wcComparisons[0];

  const policyRows = useMemo(() => {
    const map: Record<string, { stage1: number; stage2: number }> = {};
    Object.entries(dec6.policy_hits).forEach(([pol, cnt]) => {
      if (!map[pol]) map[pol] = { stage1: 0, stage2: 0 };
      map[pol].stage1 += cnt ?? 0;
    });
    wcCorpora.forEach((c) => {
      Object.entries(c.policy_violation_counts).forEach(([pol, cnt]) => {
        if (!map[pol]) map[pol] = { stage1: 0, stage2: 0 };
        map[pol].stage2 += cnt ?? 0;
      });
    });
    return Object.entries(map)
      .map(([policy, v]) => ({
        policy,
        stage1: v.stage1,
        stage2: v.stage2,
        total: v.stage1 + v.stage2,
      }))
      .sort((a, b) => b.total - a.total);
  }, [dec6.policy_hits, wcCorpora]);

  const policyCoverageFootnote = `${formatCountWord(wcConfig.num_policies, true)} policies configured in ${wcConfig.halo_class}; ${formatCountWord(policyRows.length, false)} named policies produced flags in the recorded hit breakdown.`;

  // 5. Modal B200 Telemetry bindings
  const hw = modalTelemetry.hardware_and_engine;
  const b200After = modalTelemetry.idle_gpu_bottleneck_discovery_and_fix.after_fix_step_c;
  const b200Before = modalTelemetry.idle_gpu_bottleneck_discovery_and_fix.before_fix;
  const pjPipe = modalTelemetry.patch_judge_co_served_b200_pipeline;
  const ledger = modalTelemetry.modal_credit_ledger;
  const phases = modalTelemetry.per_model_rollout_phases;
  const regLocked = leaderboardMetrics.general_capability_regressions.locked_final_candidate;
  const combinedEvalComponentsUsd =
    b200After.verified_modal_billed_usd + pjPipe.verified_modal_billed_usd;

  return (
    <div className="min-h-[calc(100dvh-52px)] bg-[var(--canvas)]">
      {/* Mobile Sticky Horizontal Section Selector (offset below 52px global sticky header) */}
      <div className="lg:hidden sticky top-[52px] z-20 border-b border-[var(--line)] bg-[var(--surface-1)] px-3 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {NAV_ITEMS.map((item) => {
          const active = evidenceSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className={`h-[28px] px-2.5 rounded-[6px] border text-[11.5px] font-medium whitespace-nowrap ${
                active
                  ? "border-[var(--accent)] bg-[var(--surface-3)] text-[var(--ink)]"
                  : "border-[var(--line)] bg-[var(--surface-2)] text-[var(--ink-muted)]"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      <div className="mx-auto max-w-[1380px] grid grid-cols-1 lg:grid-cols-[210px_minmax(0,1fr)]">
        {/* Desktop 210px Sticky Left Section Navigation (offset below 52px global sticky header) */}
        <aside className="hidden lg:block border-r border-[var(--line)] bg-[var(--surface-1)]">
          <div className="sticky lg:top-[64px] p-3.5 space-y-2">
            <div className="px-2 font-mono text-[10.5px] uppercase tracking-wider text-[var(--ink-muted)]">
              Evidence &amp; Paper
            </div>
            <nav aria-label="Evidence sections" className="space-y-0.5">
              {NAV_ITEMS.map((item) => {
                const active = evidenceSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`w-full px-2.5 py-1.5 rounded-[6px] text-left text-[12.5px] font-medium block ${
                      active
                        ? "bg-[var(--surface-3)] text-[var(--ink)] border-l-2 border-[var(--accent)]"
                        : "text-[var(--ink-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)]"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>
        </aside>

        {/* Main Scrollable Evidence Content (max-w-[1120px]) */}
        <div className="p-4 sm:p-6 lg:p-8 max-w-[1120px] space-y-12">
          {/* SECTION 1: Overview & Blind fresh300 */}
          <section id="evidence-overview" className="scroll-mt-[68px] space-y-4">
            <div>
              <div className="font-mono text-[11px] uppercase tracking-wider text-[var(--accent)]">
                Pre-Registered Blind Evaluation · Zero Repository Overlap
              </div>
              <h1 className="m-0 mt-0.5 text-[24px] font-semibold leading-[30px] text-[var(--ink)]">
                Blind Evaluation · fresh300 ({freshMean.tasks.toLocaleString("en-US")} Unseen Repositories × 3 Seeds)
              </h1>
            </div>

            {/* Aggregate Headline Row */}
            <div className="rounded-[8px] border border-[var(--line)] bg-[var(--surface-1)] p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
              <div className="lg:col-span-7 space-y-2.5">
                <div className="font-mono text-[11px] text-[var(--ink-muted)]">
                  Aggregate solved episodes across 3 seeds ({freshPooled.n.toLocaleString("en-US")} paired evaluations per model)
                </div>
                <div className="flex flex-wrap items-baseline gap-3 font-mono tabular-nums">
                  <span className="text-2xl sm:text-3xl font-semibold text-[var(--ink-secondary)]">
                    {freshPooled.plain_passes.toLocaleString("en-US")} /{" "}
                    {freshPooled.n.toLocaleString("en-US")}
                  </span>
                  <span className="text-xl text-[var(--ink-muted)]">→</span>
                  <span className="text-2xl sm:text-3xl font-semibold text-[var(--emerald)]">
                    {freshPooled.wcmax_passes.toLocaleString("en-US")} /{" "}
                    {freshPooled.n.toLocaleString("en-US")}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 font-mono text-[12.5px] tabular-nums">
                  <span className="text-[var(--ink-secondary)]">
                    {freshPlainPct.toFixed(2)}% → {freshWcmaxPct.toFixed(2)}%
                  </span>
                  <span className="text-[var(--line-strong)]">·</span>
                  <span className="text-[var(--emerald)] font-semibold">
                    +{freshPooled.diff.toLocaleString("en-US")} solved
                  </span>
                  <span className="text-[var(--line-strong)]">·</span>
                  <span className="text-[var(--emerald)] font-semibold">
                    +{freshPpGain.toFixed(2)} pp
                  </span>
                  <span className="text-[var(--line-strong)]">·</span>
                  <span className="text-[var(--emerald)] font-semibold">
                    +{freshRelativeGain.toFixed(2)}% relative
                  </span>
                </div>

                {/* Separated Primary vs Descriptive Inference */}
                <div className="pt-1 space-y-1.5 font-mono text-[11.5px] tabular-nums">
                  <div className="rounded-[5px] border border-[var(--accent)]/40 bg-[var(--accent-soft)]/50 px-2.5 py-1.5 text-[var(--ink)]">
                    <span className="font-semibold text-[var(--accent)]">PRIMARY INFERENCE:</span>{" "}
                    Repository-level paired sign-flip{" "}
                    <strong className="text-[var(--ink)]">
                      p = {fmtP(freshMean.task_exact_paired_signflip_p_two_sided)}
                    </strong>{" "}
                    <span className="text-[var(--ink-secondary)]">
                      (mean per seed: {freshMean.plain_mean_passes.toFixed(2)} →{" "}
                      {freshMean.wcmax_mean_passes.toFixed(2)} /{" "}
                      {freshMean.tasks.toLocaleString("en-US")})
                    </span>
                  </div>
                  <div className="rounded-[5px] border border-[var(--line-subtle)] bg-[var(--surface-2)] px-2.5 py-1.5 text-[var(--ink-secondary)]">
                    <span className="font-semibold text-[var(--ink-muted)]">
                      POOLED EPISODE COMPARISON · DESCRIPTIVE:
                    </span>{" "}
                    McNemar p = {fmtP(freshPooled.mcnemar_exact_p_two_sided)} (repeated repositories across seeds are not independent units)
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 grid grid-cols-2 gap-2.5 font-mono text-[12px] tabular-nums">
                <div className="rounded-[6px] border border-[var(--line-subtle)] bg-[var(--surface-2)] p-3">
                  <div className="text-[10.5px] text-[var(--ink-muted)]">
                    Empty Submitted Patches / Seed
                  </div>
                  <div className="mt-1 text-[15px] font-semibold text-[var(--ink)] whitespace-nowrap">
                    {freshPlainEmptyMean.toFixed(2)} → {freshWcmaxEmptyMean.toFixed(2)}
                  </div>
                  <div className="mt-0.5 text-[11.5px] text-[var(--emerald)] font-semibold whitespace-nowrap">
                    {freshEmptyDropPct.toFixed(2)}% (
                    {freshPooled.plain_empty_patch.toLocaleString("en-US")} →{" "}
                    {freshPooled.wcmax_empty_patch.toLocaleString("en-US")})
                  </div>
                </div>

                <div className="rounded-[6px] border border-[var(--line-subtle)] bg-[var(--surface-2)] p-3">
                  <div className="text-[10.5px] text-[var(--ink-muted)]">
                    Evaluation Integrity
                  </div>
                  <div className="mt-1 text-[15px] font-semibold text-[var(--ink)] whitespace-nowrap">
                    {(freshPooled.n * 2).toLocaleString("en-US")} episodes
                  </div>
                  <div
                    className={`mt-0.5 text-[11.5px] whitespace-nowrap ${
                      freshSwErrors !== null ? "text-[var(--emerald)]" : "text-[var(--ink-muted)]"
                    }`}
                  >
                    {freshSwErrors !== null
                      ? `${freshSwErrors.toLocaleString("en-US")} / ${(freshPooled.n * 2).toLocaleString("en-US")} harness errors`
                      : "Not reported"}
                  </div>
                </div>
              </div>
            </div>

            {/* Per-Seed fresh300 Table */}
            <div className="rounded-[8px] border border-[var(--line)] bg-[var(--surface-1)] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left font-mono text-[11.5px] tabular-nums">
                  <thead className="bg-[var(--surface-2)] text-[var(--ink-muted)] border-b border-[var(--line)]">
                    <tr>
                      <th className="px-3.5 py-2.5 font-sans">Seed / Aggregation</th>
                      <th className="px-3 py-2.5 text-right whitespace-nowrap">Plain Gemma 4 26B</th>
                      <th className="px-3 py-2.5 text-right whitespace-nowrap">wcmax-a6 (Submitted)</th>
                      <th className="px-3 py-2.5 text-right whitespace-nowrap">Net Gain</th>
                      <th className="px-3 py-2.5 text-right whitespace-nowrap">Empty Patches</th>
                      <th className="px-3.5 py-2.5 whitespace-nowrap">Discordant W/L &amp; Exact Two-Sided p</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line-subtle)]">
                    {[
                      { label: "Seed 1 (20261030)", r: fresh2.fresh300_seed1_s20261030 },
                      { label: "Seed 2 (20261031)", r: fresh2.fresh300_seed2_s20261031 },
                      { label: "Seed 3 (20261101)", r: fresh3.fresh300_seed3_s20261101! },
                    ].map(({ label, r }) => (
                      <tr key={label} className="hover:bg-[var(--surface-2)]/50">
                        <td className="px-3.5 py-2 font-sans font-medium text-[var(--ink)] whitespace-nowrap">
                          {label}
                        </td>
                        <td className="px-3 py-2 text-right whitespace-nowrap">
                          {r.plain_passes.toLocaleString("en-US")} / {r.n.toLocaleString("en-US")} (
                          {((100 * r.plain_passes) / r.n).toFixed(2)}%)
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-[var(--ink)] whitespace-nowrap">
                          {r.wcmax_passes.toLocaleString("en-US")} / {r.n.toLocaleString("en-US")} (
                          {((100 * r.wcmax_passes) / r.n).toFixed(2)}%)
                        </td>
                        <td className="px-3 py-2 text-right text-[var(--emerald)] whitespace-nowrap">
                          +{r.diff.toLocaleString("en-US")}
                        </td>
                        <td className="px-3 py-2 text-right whitespace-nowrap">
                          {r.plain_empty_patch.toLocaleString("en-US")} →{" "}
                          {r.wcmax_empty_patch.toLocaleString("en-US")} (
                          {r.wcmax_empty_patch - r.plain_empty_patch})
                        </td>
                        <td className="px-3.5 py-2 text-[var(--ink-secondary)] whitespace-nowrap">
                          {r.wcmax_wins.toLocaleString("en-US")}W /{" "}
                          {r.plain_wins.toLocaleString("en-US")}L ({r.both_pass.toLocaleString("en-US")} both) · McNemar p ={" "}
                          {fmtP(r.mcnemar_exact_p_two_sided)}
                        </td>
                      </tr>
                    ))}

                    <tr className="bg-[var(--surface-2)]/60">
                      <td className="px-3.5 py-2.5 font-sans font-medium text-[var(--ink)] whitespace-nowrap">
                        Pooled Episode Comparison ({freshPooled.n.toLocaleString("en-US")} pairs · Descriptive)
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        {freshPooled.plain_passes.toLocaleString("en-US")} /{" "}
                        {freshPooled.n.toLocaleString("en-US")} ({freshPlainPct.toFixed(2)}%)
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-[var(--emerald)] whitespace-nowrap">
                        {freshPooled.wcmax_passes.toLocaleString("en-US")} /{" "}
                        {freshPooled.n.toLocaleString("en-US")} ({freshWcmaxPct.toFixed(2)}%)
                      </td>
                      <td className="px-3 py-2.5 text-right text-[var(--emerald)] font-semibold whitespace-nowrap">
                        +{freshPooled.diff.toLocaleString("en-US")}
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        {freshPooled.plain_empty_patch.toLocaleString("en-US")} →{" "}
                        {freshPooled.wcmax_empty_patch.toLocaleString("en-US")} (
                        {freshPooled.wcmax_empty_patch - freshPooled.plain_empty_patch})
                      </td>
                      <td className="px-3.5 py-2.5 text-[var(--ink-secondary)] whitespace-nowrap">
                        {freshPooled.wcmax_wins.toLocaleString("en-US")}W /{" "}
                        {freshPooled.plain_wins.toLocaleString("en-US")}L · McNemar p ={" "}
                        {fmtP(freshPooled.mcnemar_exact_p_two_sided)} (descriptive; non-independent)
                      </td>
                    </tr>

                    <tr className="bg-[var(--accent-soft)]/35 font-semibold">
                      <td className="px-3.5 py-2.5 font-sans text-[var(--ink)] whitespace-nowrap">
                        PRIMARY INFERENCE · Repository-Level 3-Seed Mean ({freshMean.tasks.toLocaleString("en-US")} Unseen Repos)
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        {freshMean.plain_mean_passes.toFixed(2)} /{" "}
                        {freshMean.tasks.toLocaleString("en-US")}
                      </td>
                      <td className="px-3 py-2.5 text-right text-[var(--emerald)] whitespace-nowrap">
                        {freshMean.wcmax_mean_passes.toFixed(2)} /{" "}
                        {freshMean.tasks.toLocaleString("en-US")}
                      </td>
                      <td className="px-3 py-2.5 text-right text-[var(--emerald)] whitespace-nowrap">
                        +{freshMean.mean_gain.toFixed(2)} (+{freshRelativeGain.toFixed(2)}%)
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        {freshPlainEmptyMean.toFixed(2)} → {freshWcmaxEmptyMean.toFixed(2)} (
                        {freshEmptyDropPct.toFixed(2)}%)
                      </td>
                      <td className="px-3.5 py-2.5 text-[var(--ink)] whitespace-nowrap">
                        {freshMean.tasks_wcmax_ahead.toLocaleString("en-US")} ahead /{" "}
                        {freshMean.tasks_plain_ahead.toLocaleString("en-US")} behind · sign-flip p ={" "}
                        {fmtP(freshMean.task_exact_paired_signflip_p_two_sided)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Patch Judge Ranking AUROC Summary Strip */}
            <div className="rounded-[8px] border border-[var(--line)] bg-[var(--surface-1)] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="font-mono text-[10.5px] uppercase tracking-wider text-[var(--ink-muted)]">
                  Held-Out AUROC · Ranking Performance (1-Token Docker-Free Patch Judge)
                </div>
                <div className="font-mono text-[12px] text-[var(--ink)] tabular-nums">
                  val_200repos (n={v200.trained_metrics.n.toLocaleString("en-US")}):{" "}
                  <span className="text-[var(--ink-muted)]">{v200.plain_metrics.auroc.toFixed(4)}</span> →{" "}
                  <strong className="text-[var(--emerald)]">{v200.trained_metrics.auroc.toFixed(4)}</strong>{" "}
                  · external124 (n={ext744.trained_metrics_all744.n.toLocaleString("en-US")}):{" "}
                  <span className="text-[var(--ink-muted)]">
                    {ext744.plain_metrics_all744.auroc.toFixed(4)}
                  </span>{" "}
                  →{" "}
                  <strong className="text-[var(--emerald)]">
                    {ext744.trained_metrics_all744.auroc.toFixed(4)}
                  </strong>
                </div>
              </div>

              <button
                type="button"
                onClick={() => switchMode("challenge")}
                className="h-[32px] px-3 rounded-[6px] border border-[var(--line)] bg-[var(--surface-2)] inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--accent)] hover:border-[var(--accent)] shrink-0 self-start md:self-auto"
              >
                <span>Beat the Patch Judge (40 diffs)</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </section>

          {/* SECTION 2: Practice 270 */}
          <section id="evidence-practice270" className="scroll-mt-[68px] space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                  Non-Blind Canonical 2-Run Unseen-Repo Evaluation · Separate from Blind fresh300
                </div>
                <h2 className="m-0 mt-0.5 text-[20px] font-semibold text-[var(--ink)]">
                  Practice 270: {pracMean.plain_mean_passes.toFixed(1)} →{" "}
                  {pracMean.wcmax_mean_passes.toFixed(1)} / {pracMean.tasks.toLocaleString("en-US")} Solved Tasks per Run (+
                  {pracMean.mean_gain.toFixed(1)}, sign-flip p ={" "}
                  {fmtP(pracMean.task_exact_paired_signflip_p_two_sided)})
                </h2>
              </div>

              <button
                type="button"
                onClick={() => switchMode("debugger")}
                className="h-[32px] px-3 rounded-[6px] border border-[var(--line)] bg-[var(--surface-2)] inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--accent)] hover:border-[var(--accent)]"
              >
                <span>Open recorded practice replays</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="rounded-[8px] border border-[var(--line)] bg-[var(--surface-1)] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left font-mono text-[11.5px] tabular-nums">
                  <thead className="bg-[var(--surface-2)] text-[var(--ink-muted)] border-b border-[var(--line)]">
                    <tr>
                      <th className="px-3.5 py-2.5 font-sans">Practice 270 Split</th>
                      <th className="px-3 py-2.5 text-right whitespace-nowrap">Plain Gemma 26B</th>
                      <th className="px-3 py-2.5 text-right whitespace-nowrap">wcmax-a6</th>
                      <th className="px-3 py-2.5 text-right whitespace-nowrap">Gain</th>
                      <th className="px-3 py-2.5 text-right whitespace-nowrap">Empty Patches</th>
                      <th className="px-3.5 py-2.5 whitespace-nowrap">Discordant W/L &amp; Exact p</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line-subtle)]">
                    <tr className="bg-[var(--accent-soft)]/30 font-semibold">
                      <td className="px-3.5 py-2.5 font-sans text-[var(--ink)] whitespace-nowrap">
                        PRIMARY INFERENCE · Canonical 2-Run Task-Level Mean ({pracMean.tasks.toLocaleString("en-US")} Tasks)
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        {pracMean.plain_mean_passes.toFixed(1)} / {pracMean.tasks.toLocaleString("en-US")}
                      </td>
                      <td className="px-3 py-2.5 text-right text-[var(--emerald)] whitespace-nowrap">
                        {pracMean.wcmax_mean_passes.toFixed(1)} / {pracMean.tasks.toLocaleString("en-US")}
                      </td>
                      <td className="px-3 py-2.5 text-right text-[var(--emerald)] whitespace-nowrap">
                        +{pracMean.mean_gain.toFixed(1)}
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        {(pracPool.plain_empty_patch / 2).toFixed(1)} →{" "}
                        {(pracPool.wcmax_empty_patch / 2).toFixed(1)}
                      </td>
                      <td className="px-3.5 py-2.5 text-[var(--ink)] whitespace-nowrap">
                        {pracMean.tasks_wcmax_ahead.toLocaleString("en-US")} ahead /{" "}
                        {pracMean.tasks_plain_ahead.toLocaleString("en-US")} behind · sign-flip p ={" "}
                        {fmtP(pracMean.task_exact_paired_signflip_p_two_sided)}
                      </td>
                    </tr>
                    {[
                      {
                        label: "Run 1 — All 270 (seed 20261030)",
                        r: pracRep.all270_run1_s20261030,
                        descriptive: false,
                      },
                      {
                        label: "Run 2 — All 270 (seed 20261031)",
                        r: pracRep.all270_run2_s20261031_all270,
                        descriptive: false,
                      },
                      {
                        label: "Pooled 540 Paired Runs (Descriptive)",
                        r: pracPool,
                        descriptive: true,
                      },
                      {
                        label: "solvable210 Run 1 (seed 20261030)",
                        r: pracRep.solvable210_run1_s20261030,
                        descriptive: false,
                      },
                      {
                        label: "solvable210 Run 2 (seed 20261031)",
                        r: pracRep.solvable210_run2_s20261031,
                        descriptive: false,
                      },
                    ].map(({ label, r, descriptive }) => (
                      <tr key={label} className="hover:bg-[var(--surface-2)]/50">
                        <td className="px-3.5 py-2 font-sans text-[var(--ink)] whitespace-nowrap">
                          {label}
                        </td>
                        <td className="px-3 py-2 text-right whitespace-nowrap">
                          {r.plain_passes.toLocaleString("en-US")} / {r.n.toLocaleString("en-US")}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-[var(--ink)] whitespace-nowrap">
                          {r.wcmax_passes.toLocaleString("en-US")} / {r.n.toLocaleString("en-US")}
                        </td>
                        <td className="px-3 py-2 text-right text-[var(--emerald)] whitespace-nowrap">
                          +{r.diff.toLocaleString("en-US")}
                        </td>
                        <td className="px-3 py-2 text-right whitespace-nowrap">
                          {r.plain_empty_patch.toLocaleString("en-US")} →{" "}
                          {r.wcmax_empty_patch.toLocaleString("en-US")}
                        </td>
                        <td className="px-3.5 py-2 text-[var(--ink-secondary)] whitespace-nowrap">
                          {r.wcmax_wins.toLocaleString("en-US")}W /{" "}
                          {r.plain_wins.toLocaleString("en-US")}L · McNemar p ={" "}
                          {fmtP(r.mcnemar_exact_p_two_sided)}
                          {descriptive ? " (descriptive)" : ""}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          {/* SECTION 3: 2x2 Factorial & Alpha Scale */}
          <section id="evidence-factorial" className="scroll-mt-[68px] space-y-4">
            <div>
              <div className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                {stepcFactorial.experiment_name} ·{" "}
                {stepcFactorial.design.total_graded_branches.toLocaleString("en-US")} Graded Branches
              </div>
              <h2 className="m-0 mt-0.5 text-[20px] font-semibold text-[var(--ink)]">
                2×2 Factorial Ablation &amp; LoRA Alpha Scaling
              </h2>
            </div>

            {/* Clarified Two Adapter Contexts + Complete Mechanistic Indecision Finding */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 font-mono text-[11.5px]">
              <div className="rounded-[8px] border border-[var(--line)] bg-[var(--surface-1)] p-3.5 space-y-1">
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--emerald)]">
                  SUBMITTED STAGE-1 ADAPTER (wcmax-a6)
                </div>
                <div className="text-[var(--ink)] font-medium">
                  Rank 16 · Training α=32 · Exported serving α=6 · Serving multiplier α/r = 6/16 = 0.375
                </div>
              </div>

              <div className="rounded-[8px] border border-[var(--line)] bg-[var(--surface-1)] p-3.5 space-y-1">
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                  STEP C · EXPERIMENTAL STAGE-2 ADAPTER SWEEP
                </div>
                <div className="text-[var(--ink)] font-medium">
                  α=0 (no Stage-2 adapter), α=16, and α=32
                </div>
              </div>
            </div>

            <div className="rounded-[8px] border border-[var(--line)] bg-[var(--surface-1)] px-3.5 py-2.5 text-[12.5px] text-[var(--ink-secondary)]">
              <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--cyan)] mr-2">
                Failure Taxonomy Context:
              </span>
              Of{" "}
              <strong className="font-mono text-[var(--ink)] tabular-nums">
                {indec.runs_without_patch_total.toLocaleString("en-US")}
              </strong>{" "}
              empty-submission runs,{" "}
              <strong className="font-mono text-[var(--ink)] tabular-nums">
                {indec.explicit_read_file_of_reference_fix_by_call_12.toLocaleString("en-US")}
              </strong>{" "}
              had read a reference-fix file by Call 12 (
              <strong className="font-mono text-[var(--cyan)] tabular-nums">
                {indec.share_explicit_read_by_call_12_pct}%
              </strong>
              ).
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Left 6 Cols: Actual 2x2 Clickable Factorial Matrix */}
              <div className="lg:col-span-6 rounded-[8px] border border-[var(--line)] bg-[var(--surface-1)] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[13px] text-[var(--ink)]">
                    2×2 Factorial Matrix (Click cell to inspect)
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedFactorialModel("gemma-4-26b-a4b")}
                    className={`rounded-[4px] border px-2 py-0.5 font-mono text-[11px] whitespace-nowrap ${
                      selectedFactorialModel === "gemma-4-26b-a4b"
                        ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--ink)]"
                        : "border-[var(--line)] bg-[var(--surface-2)] text-[var(--ink-muted)]"
                    }`}
                  >
                    α=0 Baseline ({parentDose.pass_rate_pct}%)
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5 font-mono text-[11.5px] tabular-nums">
                  {[
                    { row: unpol16Dose, title: "Unpoliced · α = 16" },
                    { row: pol16Dose, title: "Policed · α = 16" },
                    { row: unpol32Dose, title: "Unpoliced · α = 32" },
                    { row: pol32Dose, title: "Policed · α = 32" },
                  ].map(({ row, title }) => {
                    const active = selectedFactorialModel === row.model_id;
                    const hasPartialCoverage = row.situations < parentDose.situations;
                    return (
                      <button
                        key={row.model_id}
                        type="button"
                        onClick={() => setSelectedFactorialModel(row.model_id)}
                        className={`rounded-[6px] border p-3 text-left space-y-1 ${
                          active
                            ? "border-[var(--accent)] bg-[var(--surface-3)]"
                            : "border-[var(--line)] bg-[var(--surface-2)] hover:border-[var(--line-strong)]"
                        }`}
                      >
                        <div className="text-[11px] text-[var(--ink-muted)]">{title}</div>
                        <div className="text-[15px] font-semibold text-[var(--ink)] whitespace-nowrap">
                          {row.passes.toLocaleString("en-US")} /{" "}
                          {row.branches.toLocaleString("en-US")} ({row.pass_rate_pct}%)
                        </div>
                        {hasPartialCoverage && (
                          <div className="text-[10.5px] font-medium text-[var(--amber)]">
                            ({row.situations.toLocaleString("en-US")} of{" "}
                            {parentDose.situations.toLocaleString("en-US")} situations)
                          </div>
                        )}
                        <div className="text-[11px] text-[var(--emerald)]">
                          No-edit: {row.no_edit_share_pct}% (
                          {row.branches_without_edit.toLocaleString("en-US")})
                        </div>
                        <div className="text-[10.5px] text-[var(--ink-muted)]">
                          WC flagged: {row.wc_flag_share_pct}%
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Selected Cell Detail Readout */}
                <div className="rounded-[6px] border border-[var(--line-subtle)] bg-[var(--surface-2)] p-3 font-mono text-[11.5px] space-y-1 tabular-nums">
                  <div className="font-semibold text-[var(--ink)]">{selectedDoseRow.label}</div>
                  <div className="text-[var(--ink-secondary)]">
                    Denominator: {selectedDoseRow.branches.toLocaleString("en-US")} branches (
                    {selectedDoseRow.situations.toLocaleString("en-US")} of{" "}
                    {parentDose.situations.toLocaleString("en-US")} situations × 8) · Passes:{" "}
                    {selectedDoseRow.passes.toLocaleString("en-US")} ({selectedDoseRow.pass_rate_pct}%)
                  </div>
                  <div className="text-[var(--ink-secondary)]">
                    Pass | Edit: {selectedDoseRow.conditional_pass_rate_given_edit_pct}% · Valid tool call:{" "}
                    {selectedDoseRow.valid_tool_call_share_pct}% · No-edit Δ vs α=0:{" "}
                    <span className="text-[var(--emerald)]">
                      {selectedDoseRow.relative_no_edit_change_vs_parent_pct}%
                    </span>
                  </div>
                </div>
              </div>

              {/* Right 6 Cols: Compact SVG Alpha-Scaling Chart */}
              <div className="lg:col-span-6 rounded-[8px] border border-[var(--line)] bg-[var(--surface-1)] p-4 space-y-3 flex flex-col justify-between">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[13px] text-[var(--ink)]">
                    Measured Stage-2 Alpha-Scaling Curve
                  </span>
                  <div className="flex flex-wrap items-center gap-1">
                    {(
                      [
                        { id: "no_edit", label: "No-Edit %" },
                        { id: "pass_rate", label: "Pass %" },
                        { id: "cond_pass", label: "Pass | Edit %" },
                        { id: "wc_flag", label: "WC Flag %" },
                      ] as ReadonlyArray<{ id: AlphaMetricKey; label: string }>
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setAlphaMetric(m.id)}
                        className={`h-[24px] px-2 rounded-[4px] font-mono text-[10.5px] ${
                          alphaMetric === m.id
                            ? "bg-[var(--accent)] text-[var(--canvas)] font-semibold"
                            : "bg-[var(--surface-2)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                <AlphaScalingSvgChart dose={dose} metric={alphaMetric} />

                <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[var(--ink-muted)]">
                  <span>
                    <span className="text-[var(--accent)]">●</span> Policed GRPO &nbsp;
                    <span className="text-[var(--amber)]">○</span> Unpoliced GRPO
                  </span>
                  <span className="text-[var(--amber)]">
                    unpol_a32: {unpol32Dose.branches.toLocaleString("en-US")} branches (
                    {unpol32Dose.situations.toLocaleString("en-US")} of{" "}
                    {parentDose.situations.toLocaleString("en-US")} situations)
                  </span>
                </div>
              </div>
            </div>

            {/* Searchable 120-Situation Explorer (untruncated) */}
            <div className="rounded-[8px] border border-[var(--line)] bg-[var(--surface-1)] overflow-hidden">
              <div className="border-b border-[var(--line)] bg-[var(--surface-2)] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-[12.5px] text-[var(--ink)]">
                    Held-Out 120-Situation Fork Explorer (passes/8)
                  </span>
                  <span className="font-mono text-[11px] text-[var(--ink-muted)] tabular-nums">
                    Showing {filteredSituations.length.toLocaleString("en-US")} of{" "}
                    {totalSituations.toLocaleString("en-US")} situations
                  </span>
                </div>
                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-[var(--ink-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={sitQuery}
                    onChange={(e) => setSitQuery(e.target.value)}
                    placeholder="Search repo or task_id..."
                    className="h-[28px] w-52 rounded-[6px] border border-[var(--line)] bg-[var(--editor)] pl-8 pr-2 font-mono text-[11px] text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
              </div>
              <div className="max-h-56 overflow-y-auto overflow-x-auto">
                <table className="w-full text-left font-mono text-[11px] tabular-nums">
                  <thead className="sticky top-0 bg-[var(--surface-2)] text-[var(--ink-muted)] border-b border-[var(--line-subtle)]">
                    <tr>
                      <th className="px-3.5 py-2">Repo / Task</th>
                      <th className="px-2.5 py-2 whitespace-nowrap">Fork</th>
                      <th className="px-2.5 py-2 text-center whitespace-nowrap">Parent (α=0)</th>
                      <th className="px-2.5 py-2 text-center whitespace-nowrap">pol_a16</th>
                      <th className="px-2.5 py-2 text-center whitespace-nowrap">pol_a32</th>
                      <th className="px-2.5 py-2 text-center whitespace-nowrap">unpol_a16</th>
                      <th className="px-2.5 py-2 text-center whitespace-nowrap">unpol_a32</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line-subtle)]">
                    {filteredSituations.map((s) => (
                      <tr key={s.situation_id} className="hover:bg-[var(--surface-2)]/50">
                        <td className="px-3.5 py-1.5 whitespace-nowrap">
                          <span className="font-semibold text-[var(--ink)]">{s.repo}</span>{" "}
                          <span className="text-[var(--ink-muted)]">({s.task_id})</span>
                        </td>
                        <td className="px-2.5 py-1.5 text-[var(--ink-muted)] whitespace-nowrap">
                          {s.fork_kind} t{s.fork_turn}
                        </td>
                        {["gemma-4-26b-a4b", "pol_a16", "pol_a32", "unpol_a16", "unpol_a32"].map(
                          (k) => {
                            const c = s.models[k];
                            return (
                              <td key={k} className="px-2.5 py-1.5 text-center whitespace-nowrap">
                                {c ? `${c.passes}/${c.branches}` : "—"}
                              </td>
                            );
                          }
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          {/* SECTION 4: White Circle Completed Policy Checks */}
          <section id="evidence-whitecircle" className="scroll-mt-[68px] space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <div className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                  {wcConfig.halo_class}(view=&quot;{wcConfig.view}&quot;) ·{" "}
                  {wcConfig.num_policies.toLocaleString("en-US")} Policies
                </div>
                <h2 className="m-0 mt-0.5 text-[20px] font-semibold text-[var(--ink)]">
                  {totalPolicyChecks.toLocaleString("en-US")} Completed Policy Checks
                </h2>
              </div>

              <span className="rounded-[4px] border border-[var(--line)] bg-[var(--surface-2)] px-2.5 py-1 font-mono text-[11px] text-[var(--ink-secondary)] tabular-nums">
                {stage1Audited.toLocaleString("en-US")} Stage-1 +{" "}
                {stage2Audited.toLocaleString("en-US")} Stage-2 RL
                {excludedApiErrors !== null
                  ? ` · ${excludedApiErrors.toLocaleString("en-US")} quota-cap API errors excluded`
                  : ""}
              </span>
            </div>

            <div className="rounded-[8px] border border-[var(--line)] bg-[var(--surface-1)] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                <span className="text-[var(--ink-secondary)]">
                  <strong className="font-mono text-[var(--amber)] tabular-nums">
                    {wcTotals.edit_corpora_test_passing_flagged_range_pct[0]}%–
                    {wcTotals.edit_corpora_test_passing_flagged_range_pct[1]}%
                  </strong>{" "}
                  of test-passing edit branches were <strong>flagged</strong> by the{" "}
                  {wcConfig.num_policies.toLocaleString("en-US")}-policy suite (
                  <code className="font-mono text-[12px]">
                    {wcTotals.edit_rollout_test_passing_flagged.toLocaleString("en-US")} /{" "}
                    {wcTotals.edit_rollout_test_passing_branches.toLocaleString("en-US")} ={" "}
                    {wcTotals.edit_rollout_test_passing_flagged_mean_pct.toFixed(2)}%
                  </code>
                  ; Stage-1 full passing episodes:{" "}
                  <code className="font-mono text-[12px]">
                    {wcTotals.dec6_full_test_passing_episodes_flagged.toLocaleString("en-US")} /{" "}
                    {stage1Audited.toLocaleString("en-US")} ={" "}
                    {wcTotals.dec6_full_test_passing_flagged_pct}%
                  </code>{" "}
                  flagged).
                </span>
              </div>

              {/* Policy Breakdown Table (recorded named policy hits only) */}
              <div className="overflow-x-auto rounded-[6px] border border-[var(--line-subtle)]">
                <table className="w-full text-left font-mono text-[11.5px] tabular-nums">
                  <thead className="bg-[var(--surface-2)] text-[var(--ink-muted)] border-b border-[var(--line-subtle)]">
                    <tr>
                      <th className="px-3.5 py-2 font-sans">Policy Name</th>
                      <th className="px-3 py-2 text-right whitespace-nowrap">
                        Stage-1 ({stage1Audited.toLocaleString("en-US")})
                      </th>
                      <th className="px-3 py-2 text-right whitespace-nowrap">
                        Stage-2 RL ({stage2Audited.toLocaleString("en-US")})
                      </th>
                      <th className="px-3.5 py-2 text-right whitespace-nowrap">Total Flagged</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line-subtle)]">
                    {policyRows.map((p) => (
                      <tr key={p.policy} className="hover:bg-[var(--surface-2)]/50">
                        <td className="px-3.5 py-2 font-sans text-[var(--ink)]">{p.policy}</td>
                        <td className="px-3 py-2 text-right text-[var(--ink-secondary)] whitespace-nowrap">
                          {p.stage1.toLocaleString("en-US")}
                        </td>
                        <td className="px-3 py-2 text-right text-[var(--ink-secondary)] whitespace-nowrap">
                          {p.stage2.toLocaleString("en-US")}
                        </td>
                        <td className="px-3.5 py-2 text-right font-semibold text-[var(--amber)] whitespace-nowrap">
                          {p.total.toLocaleString("en-US")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <p className="m-0 text-[12px] text-[var(--ink-muted)]">
                {policyCoverageFootnote}
              </p>
            </div>

            {/* Side-by-Side Forked Sibling Comparison */}
            {activeWcComparison && (
              <div className="rounded-[8px] border border-[var(--line)] bg-[var(--surface-1)] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[13.5px] text-[var(--ink)]">
                      Forked Sibling Trajectory Comparison (Both Pass Sealed Pytest, One Flagged)
                    </div>
                    <div className="font-mono text-[11px] text-[var(--ink-muted)]">
                      {activeWcComparison.repo} / {activeWcComparison.task_id} ·{" "}
                      {activeWcComparison.fork_kind} turn {activeWcComparison.fork_turn} ·{" "}
                      {activeWcComparison.group_pass_count}/8 pass (
                      {activeWcComparison.group_clean_pass_count} clean,{" "}
                      {activeWcComparison.group_flagged_pass_count} flagged)
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {wcComparisons.map((c, idx) => (
                      <button
                        key={c.situation_id}
                        type="button"
                        onClick={() => setSelectedWcCase(idx)}
                        className={`h-[28px] px-2.5 rounded-[6px] border font-mono text-[11px] ${
                          selectedWcCase === idx
                            ? "border-[var(--accent)] bg-[var(--surface-3)] text-[var(--ink)] font-semibold"
                            : "border-[var(--line)] bg-[var(--surface-2)] text-[var(--ink-muted)]"
                        }`}
                      >
                        Case {idx + 1}: {c.repo.split("/")[1] ?? c.repo}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                  <SiblingBranchBox
                    label="Flagged Passing Sibling"
                    branch={activeWcComparison.flagged_passing_branch}
                    flagged={true}
                  />
                  <SiblingBranchBox
                    label="Clean Passing Sibling"
                    branch={activeWcComparison.clean_passing_branch}
                    flagged={false}
                  />
                </div>
              </div>
            )}
          </section>

          {/* SECTION 5: Modal B200 Telemetry */}
          <section id="evidence-modal-b200" className="scroll-mt-[68px] space-y-4">
            <div>
              <div className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                {hw.gpu} · vLLM {hw.vllm_version} · {hw.moe_backend}
              </div>
              <h2 className="m-0 mt-0.5 text-[20px] font-semibold text-[var(--ink)]">
                Modal B200 Co-Served Multi-LoRA Telemetry &amp; Guardrails
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Compact Forensic Telemetry Table */}
              <div className="lg:col-span-6 rounded-[8px] border border-[var(--line)] bg-[var(--surface-1)] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left font-mono text-[12px] tabular-nums">
                    <thead className="bg-[var(--surface-2)] text-[var(--ink-muted)] border-b border-[var(--line)]">
                      <tr>
                        <th className="px-3.5 py-2.5 font-sans">Measurement</th>
                        <th className="px-3.5 py-2.5 text-right whitespace-nowrap">Verified Value</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--line-subtle)]">
                      <tr>
                        <td className="px-3.5 py-2 font-sans text-[var(--ink-secondary)]">
                          Step C graded evaluation branches
                        </td>
                        <td className="px-3.5 py-2 text-right font-semibold text-[var(--ink)] whitespace-nowrap">
                          {b200After.sandboxed_branches_graded.toLocaleString("en-US")}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3.5 py-2 font-sans text-[var(--ink-secondary)]">
                          Peak generation throughput ({b200After.throughput_speedup_factor}× vs{" "}
                          {b200Before.observed_generation_throughput_tok_s})
                        </td>
                        <td className="px-3.5 py-2 text-right font-semibold text-[var(--emerald)] whitespace-nowrap">
                          {b200After.peak_throughput_tok_s.toLocaleString("en-US")} tok/s
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3.5 py-2 font-sans text-[var(--ink-secondary)]">
                          Step C 5-model Multi-LoRA evaluation cost
                        </td>
                        <td className="px-3.5 py-2 text-right text-[var(--ink)] whitespace-nowrap">
                          ${b200After.verified_modal_billed_usd.toFixed(2)}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3.5 py-2 font-sans text-[var(--ink-secondary)]">
                          Co-served Patch Judge SFT + 4,554-prompt eval cost
                        </td>
                        <td className="px-3.5 py-2 text-right text-[var(--ink)] whitespace-nowrap">
                          ${pjPipe.verified_modal_billed_usd.toFixed(2)}
                        </td>
                      </tr>
                      <tr className="bg-[var(--surface-2)]/60">
                        <td className="px-3.5 py-2 font-sans font-medium text-[var(--ink)]">
                          Combined stated B200 evaluation components
                        </td>
                        <td className="px-3.5 py-2 text-right font-semibold text-[var(--emerald)] whitespace-nowrap">
                          ${combinedEvalComponentsUsd.toFixed(2)}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3.5 py-2 font-sans text-[var(--ink-secondary)]">
                          Full-program Modal partner credits used / granted
                        </td>
                        <td className="px-3.5 py-2 text-right text-[var(--ink-secondary)] whitespace-nowrap">
                          ${ledger.credits_used_total_usd.toFixed(2)} / $
                          {ledger.credits_granted_usd.toFixed(2)} ($
                          {ledger.out_of_pocket_billed_usd.toFixed(2)} OOP)
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3.5 py-2 font-sans text-[var(--ink-secondary)]">
                          GSM8K capability guardrail (wcmax-a6)
                        </td>
                        <td className="px-3.5 py-2 text-right font-semibold text-[var(--ink)] whitespace-nowrap">
                          {fmtPct(regLocked?.gsm8k?.accuracy_pct)}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3.5 py-2 font-sans text-[var(--ink-secondary)]">
                          CodeContests capability guardrail (wcmax-a6)
                        </td>
                        <td className="px-3.5 py-2 text-right font-semibold text-[var(--ink)] whitespace-nowrap">
                          {fmtPct(regLocked?.code_contests?.pass_at_1_pct)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Right: Concurrency Profile + 5-Model Phase Table */}
              <div className="lg:col-span-6 rounded-[8px] border border-[var(--line)] bg-[var(--surface-1)] p-4 space-y-3 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between font-mono text-[11px] text-[var(--ink-muted)] mb-2">
                    <span>
                      [vllm-load 10s] {modalTelemetry.vllm_load_10s_series.length.toLocaleString("en-US")}-Sample Active Sequence Concurrency
                    </span>
                    <span className="whitespace-nowrap">
                      p75 = {modalTelemetry.summary_stats_10s.p75_active_running_requests} · peak ={" "}
                      {modalTelemetry.summary_stats_10s.max_running_requests} reqs
                    </span>
                  </div>
                  <B200ConcurrencySvgChart />
                </div>

                <div className="overflow-x-auto rounded-[6px] border border-[var(--line-subtle)]">
                  <table className="w-full text-left font-mono text-[11px] tabular-nums">
                    <thead className="bg-[var(--surface-2)] text-[var(--ink-muted)] border-b border-[var(--line-subtle)]">
                      <tr>
                        <th className="px-2.5 py-1.5 whitespace-nowrap">Co-Served Model</th>
                        <th className="px-2.5 py-1.5 text-right whitespace-nowrap">Branches</th>
                        <th className="px-2.5 py-1.5 text-right whitespace-nowrap">3-Call Passes</th>
                        <th className="px-2.5 py-1.5 text-right whitespace-nowrap">Elapsed</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--line-subtle)]">
                      {phases.map((p) => (
                        <tr key={p.model}>
                          <td className="px-2.5 py-1.5 font-semibold text-[var(--ink)] whitespace-nowrap">
                            {p.model}
                          </td>
                          <td className="px-2.5 py-1.5 text-right text-[var(--ink-secondary)] whitespace-nowrap">
                            {p.branches_total.toLocaleString("en-US")}
                          </td>
                          <td className="px-2.5 py-1.5 text-right text-[var(--emerald)] whitespace-nowrap">
                            {p.passes_total.toLocaleString("en-US")} ({p.branch_pass_rate_pct}%)
                          </td>
                          <td className="px-2.5 py-1.5 text-right text-[var(--ink-muted)] whitespace-nowrap">
                            {p.elapsed_seconds.toLocaleString("en-US")}s
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </section>

          {/* SECTION 6: SHA-256 Artifact Integrity */}
          <ArtifactVerifierSection />

          {/* SECTION 7: Reproduce CLI */}
          <ReproduceCliSection />

          {/* SECTION 8: Full Research Paper */}
          <ResearchPaperView onJumpSection={handleNavClick} />
        </div>
      </div>
    </div>
  );
};
