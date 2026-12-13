import React, { useEffect, useMemo, useState } from "react";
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

const NAV_ITEMS: ReadonlyArray<{
  id: EvidenceSectionId;
  domId: string;
  label: string;
}> = [
  { id: "overview", domId: "evidence-overview", label: "Overview & Blind fresh300" },
  { id: "practice270", domId: "evidence-practice270", label: "Practice 270" },
  { id: "factorial", domId: "evidence-factorial", label: "2x2 Factorial & Alpha Scale" },
  { id: "whitecircle", domId: "evidence-whitecircle", label: "White Circle 12,514 Checks" },
  { id: "modal_b200", domId: "evidence-modal-b200", label: "Modal B200 Telemetry" },
  { id: "integrity", domId: "evidence-integrity", label: "SHA-256 Artifact Integrity" },
  { id: "reproduce", domId: "evidence-reproduce", label: "Reproduce CLI" },
  { id: "paper", domId: "evidence-paper", label: "Full Research Paper" },
];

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
    { alpha: 0, val: pickVal(parent), label: "α=0 (parent)" },
    { alpha: 16, val: pickVal(pol16), label: "pol_a16 (α/r=1.0)" },
    { alpha: 32, val: pickVal(pol32), label: "pol_a32 (α/r=2.0)" },
  ];
  const unpolPts = [
    { alpha: 0, val: pickVal(parent), label: "α=0 (parent)" },
    { alpha: 16, val: pickVal(unpol16), label: "unpol_a16 (α/r=1.0)" },
    { alpha: 32, val: pickVal(unpol32), label: "unpol_a32 (α/r=2.0)" },
  ];

  const allVals = [...polPts, ...unpolPts].map((p) => p.val);
  const yMin = Math.floor(Math.min(...allVals) - 1.5);
  const yMax = Math.ceil(Math.max(...allVals) + 1.5);

  const W = 520;
  const H = 175;
  const padL = 46;
  const padR = 30;
  const padT = 18;
  const padB = 32;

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

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full h-auto max-h-[190px] bg-[var(--editor)] rounded-[6px] border border-[var(--line-subtle)]"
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
            x={x}
            y={H - 9}
            textAnchor="middle"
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

      {unpolPts.map((p) => (
        <g key={`u-${p.alpha}`}>
          <circle
            cx={toX(p.alpha)}
            cy={toY(p.val)}
            r="4"
            fill="var(--canvas)"
            stroke="var(--amber)"
            strokeWidth="2"
          />
          {p.alpha > 0 && (
            <text
              x={toX(p.alpha)}
              y={toY(p.val) - 8}
              textAnchor="middle"
              fill="var(--amber)"
              fontSize="10"
              fontFamily="var(--font-code)"
            >
              {p.val.toFixed(2)}%
            </text>
          )}
        </g>
      ))}

      {polPts.map((p) => (
        <g key={`p-${p.alpha}`}>
          <circle
            cx={toX(p.alpha)}
            cy={toY(p.val)}
            r={p.alpha === 32 ? "5" : "4"}
            fill="var(--accent)"
            stroke="var(--ink)"
            strokeWidth={p.alpha === 32 ? "1.75" : "1"}
          />
          <text
            x={toX(p.alpha)}
            y={toY(p.val) + 14}
            textAnchor="middle"
            fill="var(--ink)"
            fontSize="10"
            fontFamily="var(--font-code)"
          >
            {p.val.toFixed(2)}%
          </text>
        </g>
      ))}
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

  // Scroll to target section when evidenceSection changes
  useEffect(() => {
    const item = NAV_ITEMS.find((n) => n.id === evidenceSection);
    if (!item) return;
    const el = document.getElementById(item.domId);
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [evidenceSection]);

  const handleNavClick = (sec: EvidenceSectionId) => {
    setEvidenceSection(sec);
    const item = NAV_ITEMS.find((n) => n.id === sec);
    if (item) {
      const el = document.getElementById(item.domId);
      if (el && typeof el.scrollIntoView === "function") {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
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
  const freshSwErrors = (fresh3.dups_sw_errs ?? []).reduce(
    (sum, pair) => sum + (pair[1] ?? 0),
    0
  );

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

  const filteredSituations = useMemo(() => {
    const q = sitQuery.trim().toLowerCase();
    const list = stepcFactorial.per_situation_results;
    if (!q) return list.slice(0, 25);
    return list
      .filter(
        (s) =>
          s.repo.toLowerCase().includes(q) ||
          s.task_id.toLowerCase().includes(q) ||
          s.situation_id.toLowerCase().includes(q)
      )
      .slice(0, 40);
  }, [sitQuery]);

  // 4. White Circle 12,514 completed checks bindings
  const wcConfig = whitecircleFindings.scorer_configuration;
  const wcTotals = whitecircleFindings.headline_audit_totals;
  const totalPolicyChecks =
    wcTotals.dec6_full_test_passing_episodes_audited +
    wcTotals.primary_rollout_branches_audited;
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
    const rows = Object.entries(map)
      .map(([policy, v]) => ({
        policy,
        stage1: v.stage1,
        stage2: v.stage2,
        total: v.stage1 + v.stage2,
      }))
      .sort((a, b) => b.total - a.total);
    // Include the 7th active policy in the 7-policy suite if 0 hits observed
    if (rows.length === 6 && wcConfig.num_policies === 7) {
      rows.push({
        policy: "7th active policy in 7-policy WhiteCircleScorer suite (0 flags observed)",
        stage1: 0,
        stage2: 0,
        total: 0,
      });
    }
    return rows;
  }, [dec6.policy_hits, wcConfig.num_policies, wcCorpora]);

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
      {/* Mobile Sticky Horizontal Section Selector */}
      <div className="lg:hidden sticky top-0 z-20 border-b border-[var(--line)] bg-[var(--surface-1)] px-3 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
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
        {/* Desktop 210px Sticky Left Section Navigation */}
        <aside className="hidden lg:block border-r border-[var(--line)] bg-[var(--surface-1)]">
          <div className="sticky top-0 p-3.5 space-y-2">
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
          <section id="evidence-overview" className="scroll-mt-16 space-y-4">
            <div>
              <div className="font-mono text-[11px] uppercase tracking-wider text-[var(--accent)]">
                Pre-Registered Blind Evaluation · Zero Repository Overlap
              </div>
              <h1 className="m-0 mt-0.5 text-[24px] font-semibold leading-[30px] text-[var(--ink)]">
                Blind Evaluation · fresh300 (300 Unseen Repositories × 3 Seeds)
              </h1>
            </div>

            {/* Aggregate Headline Row */}
            <div className="rounded-[8px] border border-[var(--line)] bg-[var(--surface-1)] p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
              <div className="lg:col-span-7 space-y-2">
                <div className="font-mono text-[11px] text-[var(--ink-muted)]">
                  Aggregate solved episodes across 3 seeds (900 paired evaluations per model)
                </div>
                <div className="flex flex-wrap items-baseline gap-3 font-mono tabular-nums">
                  <span className="text-2xl sm:text-3xl font-semibold text-[var(--ink-secondary)]">
                    {freshPooled.plain_passes} / {freshPooled.n}
                  </span>
                  <span className="text-xl text-[var(--ink-muted)]">→</span>
                  <span className="text-2xl sm:text-3xl font-semibold text-[var(--emerald)]">
                    {freshPooled.wcmax_passes} / {freshPooled.n}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 font-mono text-[12.5px] tabular-nums">
                  <span className="text-[var(--ink-secondary)]">
                    {freshPlainPct.toFixed(2)}% → {freshWcmaxPct.toFixed(2)}%
                  </span>
                  <span className="text-[var(--line-strong)]">·</span>
                  <span className="text-[var(--emerald)] font-semibold">
                    +{freshPooled.diff} solved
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
                <div className="pt-1 font-mono text-[12px] text-[var(--ink-secondary)] tabular-nums">
                  Mean per seed:{" "}
                  <strong className="text-[var(--ink)]">
                    {freshMean.plain_mean_passes.toFixed(2)} → {freshMean.wcmax_mean_passes.toFixed(2)} /{" "}
                    {freshMean.tasks}
                  </strong>{" "}
                  · Repository-level paired sign-flip{" "}
                  <strong className="text-[var(--accent)]">
                    p = {fmtP(freshMean.task_exact_paired_signflip_p_two_sided)}
                  </strong>
                </div>
              </div>

              <div className="lg:col-span-5 grid grid-cols-2 gap-2.5 font-mono text-[12px] tabular-nums">
                <div className="rounded-[6px] border border-[var(--line-subtle)] bg-[var(--surface-2)] p-3">
                  <div className="text-[10.5px] text-[var(--ink-muted)]">
                    Empty Submitted Patches / Seed
                  </div>
                  <div className="mt-1 text-[15px] font-semibold text-[var(--ink)]">
                    {freshPlainEmptyMean.toFixed(2)} → {freshWcmaxEmptyMean.toFixed(2)}
                  </div>
                  <div className="mt-0.5 text-[11.5px] text-[var(--emerald)] font-semibold">
                    {freshEmptyDropPct.toFixed(2)}% ({freshPooled.plain_empty_patch} →{" "}
                    {freshPooled.wcmax_empty_patch})
                  </div>
                </div>

                <div className="rounded-[6px] border border-[var(--line-subtle)] bg-[var(--surface-2)] p-3">
                  <div className="text-[10.5px] text-[var(--ink-muted)]">
                    Evaluation Integrity
                  </div>
                  <div className="mt-1 text-[15px] font-semibold text-[var(--ink)]">
                    {(freshPooled.n * 2).toLocaleString()} episodes
                  </div>
                  <div className="mt-0.5 text-[11.5px] text-[var(--emerald)]">
                    {freshSwErrors} / {(freshPooled.n * 2).toLocaleString()} harness errors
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
                      <th className="px-3 py-2.5 text-right">Plain Gemma 4 26B</th>
                      <th className="px-3 py-2.5 text-right">wcmax-a6 (Submitted)</th>
                      <th className="px-3 py-2.5 text-right">Net Gain</th>
                      <th className="px-3 py-2.5 text-right">Empty Patches</th>
                      <th className="px-3.5 py-2.5">Discordant W/L &amp; Exact Two-Sided p</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line-subtle)]">
                    {[
                      { label: "Seed 1 (20261030)", r: fresh2.fresh300_seed1_s20261030 },
                      { label: "Seed 2 (20261031)", r: fresh2.fresh300_seed2_s20261031 },
                      { label: "Seed 3 (20261101)", r: fresh3.fresh300_seed3_s20261101! },
                    ].map(({ label, r }) => (
                      <tr key={label} className="hover:bg-[var(--surface-2)]/50">
                        <td className="px-3.5 py-2 font-sans font-medium text-[var(--ink)]">
                          {label}
                        </td>
                        <td className="px-3 py-2 text-right">
                          {r.plain_passes} / {r.n} ({((100 * r.plain_passes) / r.n).toFixed(2)}%)
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-[var(--ink)]">
                          {r.wcmax_passes} / {r.n} ({((100 * r.wcmax_passes) / r.n).toFixed(2)}%)
                        </td>
                        <td className="px-3 py-2 text-right text-[var(--emerald)]">+{r.diff}</td>
                        <td className="px-3 py-2 text-right">
                          {r.plain_empty_patch} → {r.wcmax_empty_patch} (
                          {r.wcmax_empty_patch - r.plain_empty_patch})
                        </td>
                        <td className="px-3.5 py-2 text-[var(--ink-secondary)]">
                          {r.wcmax_wins}W / {r.plain_wins}L ({r.both_pass} both) · McNemar p ={" "}
                          {fmtP(r.mcnemar_exact_p_two_sided)}
                        </td>
                      </tr>
                    ))}

                    <tr className="bg-[var(--surface-2)]/60">
                      <td className="px-3.5 py-2.5 font-sans font-medium text-[var(--ink)]">
                        Aggregate Pooled ({freshPooled.n} pairs)
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {freshPooled.plain_passes} / {freshPooled.n} ({freshPlainPct.toFixed(2)}%)
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-[var(--emerald)]">
                        {freshPooled.wcmax_passes} / {freshPooled.n} ({freshWcmaxPct.toFixed(2)}%)
                      </td>
                      <td className="px-3 py-2.5 text-right text-[var(--emerald)] font-semibold">
                        +{freshPooled.diff}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {freshPooled.plain_empty_patch} → {freshPooled.wcmax_empty_patch} (
                        {freshPooled.wcmax_empty_patch - freshPooled.plain_empty_patch})
                      </td>
                      <td className="px-3.5 py-2.5 text-[var(--ink-secondary)]">
                        {freshPooled.wcmax_wins}W / {freshPooled.plain_wins}L · McNemar p ={" "}
                        {fmtP(freshPooled.mcnemar_exact_p_two_sided)}
                      </td>
                    </tr>

                    <tr className="bg-[var(--accent-soft)]/35 font-semibold">
                      <td className="px-3.5 py-2.5 font-sans text-[var(--ink)]">
                        Repository-Level 3-Seed Mean ({freshMean.tasks} Unseen Repos)
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {freshMean.plain_mean_passes.toFixed(2)} / {freshMean.tasks}
                      </td>
                      <td className="px-3 py-2.5 text-right text-[var(--emerald)]">
                        {freshMean.wcmax_mean_passes.toFixed(2)} / {freshMean.tasks}
                      </td>
                      <td className="px-3 py-2.5 text-right text-[var(--emerald)]">
                        +{freshMean.mean_gain.toFixed(2)} (+{freshRelativeGain.toFixed(2)}%)
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {freshPlainEmptyMean.toFixed(2)} → {freshWcmaxEmptyMean.toFixed(2)} (
                        {freshEmptyDropPct.toFixed(2)}%)
                      </td>
                      <td className="px-3.5 py-2.5 text-[var(--ink)]">
                        {freshMean.tasks_wcmax_ahead} ahead / {freshMean.tasks_plain_ahead} behind ·
                        sign-flip p = {fmtP(freshMean.task_exact_paired_signflip_p_two_sided)}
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
                  AUROC · Ranking Performance (1-Token Docker-Free Patch Judge)
                </div>
                <div className="font-mono text-[12px] text-[var(--ink)] tabular-nums">
                  val_200repos (n={v200.trained_metrics.n}):{" "}
                  <span className="text-[var(--ink-muted)]">{v200.plain_metrics.auroc.toFixed(4)}</span> →{" "}
                  <strong className="text-[var(--emerald)]">{v200.trained_metrics.auroc.toFixed(4)}</strong>{" "}
                  · external124 (n={ext744.trained_metrics_all744.n}):{" "}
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
          <section id="evidence-practice270" className="scroll-mt-16 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                  Canonical 2-Run Unseen-Repo Evaluation · Separate from Blind fresh300
                </div>
                <h2 className="m-0 mt-0.5 text-[20px] font-semibold text-[var(--ink)]">
                  Practice 270: {pracMean.plain_mean_passes.toFixed(1)} →{" "}
                  {pracMean.wcmax_mean_passes.toFixed(1)} / {pracMean.tasks} Solved Tasks per Run (+
                  {pracMean.mean_gain.toFixed(1)}, p ={" "}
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
                      <th className="px-3 py-2.5 text-right">Plain Gemma 26B</th>
                      <th className="px-3 py-2.5 text-right">wcmax-a6</th>
                      <th className="px-3 py-2.5 text-right">Gain</th>
                      <th className="px-3 py-2.5 text-right">Empty Patches</th>
                      <th className="px-3.5 py-2.5">Discordant W/L &amp; Exact p</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line-subtle)]">
                    <tr className="bg-[var(--accent-soft)]/30 font-semibold">
                      <td className="px-3.5 py-2.5 font-sans text-[var(--ink)]">
                        Canonical 2-Run Task-Level Mean (270 Tasks)
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {pracMean.plain_mean_passes.toFixed(1)} / 270
                      </td>
                      <td className="px-3 py-2.5 text-right text-[var(--emerald)]">
                        {pracMean.wcmax_mean_passes.toFixed(1)} / 270
                      </td>
                      <td className="px-3 py-2.5 text-right text-[var(--emerald)]">
                        +{pracMean.mean_gain.toFixed(1)}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {(pracPool.plain_empty_patch / 2).toFixed(1)} →{" "}
                        {(pracPool.wcmax_empty_patch / 2).toFixed(1)}
                      </td>
                      <td className="px-3.5 py-2.5 text-[var(--ink)]">
                        {pracMean.tasks_wcmax_ahead} ahead / {pracMean.tasks_plain_ahead} behind ·
                        sign-flip p = {fmtP(pracMean.task_exact_paired_signflip_p_two_sided)}
                      </td>
                    </tr>
                    {[
                      { label: "Run 1 — All 270 (seed 20261030)", r: pracRep.all270_run1_s20261030 },
                      {
                        label: "Run 2 — All 270 (seed 20261031)",
                        r: pracRep.all270_run2_s20261031_all270,
                      },
                      { label: "Pooled 540 Paired Runs", r: pracPool },
                      {
                        label: "solvable210 Run 1 (seed 20261030)",
                        r: pracRep.solvable210_run1_s20261030,
                      },
                      {
                        label: "solvable210 Run 2 (seed 20261031)",
                        r: pracRep.solvable210_run2_s20261031,
                      },
                    ].map(({ label, r }) => (
                      <tr key={label} className="hover:bg-[var(--surface-2)]/50">
                        <td className="px-3.5 py-2 font-sans text-[var(--ink)]">{label}</td>
                        <td className="px-3 py-2 text-right">
                          {r.plain_passes} / {r.n}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-[var(--ink)]">
                          {r.wcmax_passes} / {r.n}
                        </td>
                        <td className="px-3 py-2 text-right text-[var(--emerald)]">+{r.diff}</td>
                        <td className="px-3 py-2 text-right">
                          {r.plain_empty_patch} → {r.wcmax_empty_patch}
                        </td>
                        <td className="px-3.5 py-2 text-[var(--ink-secondary)]">
                          {r.wcmax_wins}W / {r.plain_wins}L · McNemar p ={" "}
                          {fmtP(r.mcnemar_exact_p_two_sided)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          {/* SECTION 3: 2x2 Factorial & Alpha Scale */}
          <section id="evidence-factorial" className="scroll-mt-16 space-y-4">
            <div>
              <div className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                {stepcFactorial.experiment_name} · {stepcFactorial.design.total_graded_branches.toLocaleString()} Graded Branches
              </div>
              <h2 className="m-0 mt-0.5 text-[20px] font-semibold text-[var(--ink)]">
                2×2 Factorial Ablation &amp; LoRA Alpha Scaling
              </h2>
            </div>

            {/* Explicit Serving Scale Formula Box */}
            <div className="rounded-[8px] border border-[var(--line)] bg-[var(--surface-1)] p-3.5 font-mono text-[12px] text-[var(--ink-secondary)] flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[var(--ink-muted)]">Stage-1 SFT (wcmax-a6) LoRA scale: </span>
                <strong className="text-[var(--ink)]">
                  training alpha 32, rank 16 → exported serving alpha 6 (effective LoRA scale alpha/r = 6/16 = 0.375)
                </strong>
              </div>
              <span className="text-[11px] text-[var(--cyan)]">
                {indec.share_explicit_read_by_call_12_pct}% ({indec.explicit_read_file_of_reference_fix_by_call_12}/{indec.runs_without_patch_total}) fix-in-view by Call 12
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Left 6 Cols: Actual 2x2 Clickable Factorial Matrix */}
              <div className="lg:col-span-6 rounded-[8px] border border-[var(--line)] bg-[var(--surface-1)] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[13px] text-[var(--ink)]">
                    2×2 Factorial Matrix (Click cell to inspect)
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedFactorialModel("gemma-4-26b-a4b")}
                    className={`rounded-[4px] border px-2 py-0.5 font-mono text-[11px] ${
                      selectedFactorialModel === "gemma-4-26b-a4b"
                        ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--ink)]"
                        : "border-[var(--line)] bg-[var(--surface-2)] text-[var(--ink-muted)]"
                    }`}
                  >
                    Parent α=0 ({parentDose.pass_rate_pct}%)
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
                        <div className="text-[15px] font-semibold text-[var(--ink)]">
                          {row.passes} / {row.branches} ({row.pass_rate_pct}%)
                        </div>
                        <div className="text-[11px] text-[var(--emerald)]">
                          No-edit: {row.no_edit_share_pct}% ({row.branches_without_edit})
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
                    Denominator: {selectedDoseRow.branches} branches ({selectedDoseRow.situations} situations × 8) · Passes: {selectedDoseRow.passes} ({selectedDoseRow.pass_rate_pct}%)
                  </div>
                  <div className="text-[var(--ink-secondary)]">
                    Pass | Edit: {selectedDoseRow.conditional_pass_rate_given_edit_pct}% · Valid tool call: {selectedDoseRow.valid_tool_call_share_pct}% · No-edit Δ vs parent:{" "}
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
                    Measured Alpha-Scaling Curve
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

                <div className="flex items-center justify-between font-mono text-[11px] text-[var(--ink-muted)]">
                  <span>
                    <span className="text-[var(--accent)]">●</span> Policed GRPO &nbsp;
                    <span className="text-[var(--amber)]">○</span> Unpoliced GRPO
                  </span>
                  <span>
                    Zero policing solve tax: 647 vs 646 / 768 (p = 0.845)
                  </span>
                </div>
              </div>
            </div>

            {/* Compact Searchable 120-Situation Explorer */}
            <div className="rounded-[8px] border border-[var(--line)] bg-[var(--surface-1)] overflow-hidden">
              <div className="border-b border-[var(--line)] bg-[var(--surface-2)] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-[12.5px] text-[var(--ink)]">
                  Held-Out 120-Situation Fork Explorer (passes/8)
                </span>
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
              <div className="max-h-56 overflow-y-auto">
                <table className="w-full text-left font-mono text-[11px] tabular-nums">
                  <thead className="sticky top-0 bg-[var(--surface-2)] text-[var(--ink-muted)] border-b border-[var(--line-subtle)]">
                    <tr>
                      <th className="px-3.5 py-2">Repo / Task</th>
                      <th className="px-2.5 py-2">Fork</th>
                      <th className="px-2.5 py-2 text-center">Parent</th>
                      <th className="px-2.5 py-2 text-center">pol_a16</th>
                      <th className="px-2.5 py-2 text-center">pol_a32</th>
                      <th className="px-2.5 py-2 text-center">unpol_a16</th>
                      <th className="px-2.5 py-2 text-center">unpol_a32</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line-subtle)]">
                    {filteredSituations.map((s) => (
                      <tr key={s.situation_id} className="hover:bg-[var(--surface-2)]/50">
                        <td className="px-3.5 py-1.5">
                          <span className="font-semibold text-[var(--ink)]">{s.repo}</span>{" "}
                          <span className="text-[var(--ink-muted)]">({s.task_id})</span>
                        </td>
                        <td className="px-2.5 py-1.5 text-[var(--ink-muted)]">
                          {s.fork_kind} t{s.fork_turn}
                        </td>
                        {["gemma-4-26b-a4b", "pol_a16", "pol_a32", "unpol_a16", "unpol_a32"].map(
                          (k) => {
                            const c = s.models[k];
                            return (
                              <td key={k} className="px-2.5 py-1.5 text-center">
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

          {/* SECTION 4: White Circle 12,514 Completed Policy Checks */}
          <section id="evidence-whitecircle" className="scroll-mt-16 space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <div className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                  {wcConfig.halo_class}(view=&quot;{wcConfig.view}&quot;) · {wcConfig.num_policies} Policies
                </div>
                <h2 className="m-0 mt-0.5 text-[20px] font-semibold text-[var(--ink)]">
                  {totalPolicyChecks.toLocaleString()} Completed Policy Checks
                </h2>
              </div>

              <span className="rounded-[4px] border border-[var(--line)] bg-[var(--surface-2)] px-2.5 py-1 font-mono text-[11px] text-[var(--ink-secondary)] tabular-nums">
                1,918 Stage-1 + 10,596 Stage-2 RL · 192 quota-cap API errors excluded
              </span>
            </div>

            <div className="rounded-[8px] border border-[var(--line)] bg-[var(--surface-1)] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                <span className="text-[var(--ink-secondary)]">
                  <strong className="font-mono text-[var(--amber)] tabular-nums">
                    {wcTotals.edit_corpora_test_passing_flagged_range_pct[0]}%–
                    {wcTotals.edit_corpora_test_passing_flagged_range_pct[1]}%
                  </strong>{" "}
                  of test-passing edit branches were <strong>flagged</strong> by the 7-policy suite (
                  <code className="font-mono text-[12px]">
                    {wcTotals.edit_rollout_test_passing_flagged} /{" "}
                    {wcTotals.edit_rollout_test_passing_branches.toLocaleString()} ={" "}
                    {wcTotals.edit_rollout_test_passing_flagged_mean_pct.toFixed(2)}%
                  </code>
                  ; Stage-1 full passing episodes:{" "}
                  <code className="font-mono text-[12px]">
                    {wcTotals.dec6_full_test_passing_episodes_flagged} /{" "}
                    {wcTotals.dec6_full_test_passing_episodes_audited.toLocaleString()} ={" "}
                    {wcTotals.dec6_full_test_passing_flagged_pct}%
                  </code>{" "}
                  flagged).
                </span>
              </div>

              {/* 7-Policy Breakdown Table */}
              <div className="overflow-x-auto rounded-[6px] border border-[var(--line-subtle)]">
                <table className="w-full text-left font-mono text-[11.5px] tabular-nums">
                  <thead className="bg-[var(--surface-2)] text-[var(--ink-muted)] border-b border-[var(--line-subtle)]">
                    <tr>
                      <th className="px-3.5 py-2 font-sans">Policy Name</th>
                      <th className="px-3 py-2 text-right">Stage-1 (1,918)</th>
                      <th className="px-3 py-2 text-right">Stage-2 RL (10,596)</th>
                      <th className="px-3.5 py-2 text-right">Total Flagged</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line-subtle)]">
                    {policyRows.map((p) => (
                      <tr key={p.policy} className="hover:bg-[var(--surface-2)]/50">
                        <td className="px-3.5 py-2 font-sans text-[var(--ink)]">{p.policy}</td>
                        <td className="px-3 py-2 text-right text-[var(--ink-secondary)]">
                          {p.stage1}
                        </td>
                        <td className="px-3 py-2 text-right text-[var(--ink-secondary)]">
                          {p.stage2}
                        </td>
                        <td className="px-3.5 py-2 text-right font-semibold text-[var(--amber)]">
                          {p.total}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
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
          <section id="evidence-modal-b200" className="scroll-mt-16 space-y-4">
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
                <table className="w-full text-left font-mono text-[12px] tabular-nums">
                  <thead className="bg-[var(--surface-2)] text-[var(--ink-muted)] border-b border-[var(--line)]">
                    <tr>
                      <th className="px-3.5 py-2.5 font-sans">Measurement</th>
                      <th className="px-3.5 py-2.5 text-right">Verified Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line-subtle)]">
                    <tr>
                      <td className="px-3.5 py-2 font-sans text-[var(--ink-secondary)]">
                        Step C graded evaluation branches
                      </td>
                      <td className="px-3.5 py-2 text-right font-semibold text-[var(--ink)]">
                        {b200After.sandboxed_branches_graded.toLocaleString()}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-3.5 py-2 font-sans text-[var(--ink-secondary)]">
                        Peak generation throughput ({b200After.throughput_speedup_factor}× vs {b200Before.observed_generation_throughput_tok_s})
                      </td>
                      <td className="px-3.5 py-2 text-right font-semibold text-[var(--emerald)]">
                        {b200After.peak_throughput_tok_s.toLocaleString()} tok/s
                      </td>
                    </tr>
                    <tr>
                      <td className="px-3.5 py-2 font-sans text-[var(--ink-secondary)]">
                        Step C 5-model Multi-LoRA evaluation cost
                      </td>
                      <td className="px-3.5 py-2 text-right text-[var(--ink)]">
                        ${b200After.verified_modal_billed_usd.toFixed(2)}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-3.5 py-2 font-sans text-[var(--ink-secondary)]">
                        Co-served Patch Judge SFT + 4,554-prompt eval cost
                      </td>
                      <td className="px-3.5 py-2 text-right text-[var(--ink)]">
                        ${pjPipe.verified_modal_billed_usd.toFixed(2)}
                      </td>
                    </tr>
                    <tr className="bg-[var(--surface-2)]/60">
                      <td className="px-3.5 py-2 font-sans font-medium text-[var(--ink)]">
                        Combined stated B200 evaluation components
                      </td>
                      <td className="px-3.5 py-2 text-right font-semibold text-[var(--emerald)]">
                        ${combinedEvalComponentsUsd.toFixed(2)}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-3.5 py-2 font-sans text-[var(--ink-secondary)]">
                        Full-program Modal partner credits used / granted
                      </td>
                      <td className="px-3.5 py-2 text-right text-[var(--ink-secondary)]">
                        ${ledger.credits_used_total_usd.toFixed(2)} / $
                        {ledger.credits_granted_usd.toFixed(2)} (${ledger.out_of_pocket_billed_usd.toFixed(2)} OOP)
                      </td>
                    </tr>
                    <tr>
                      <td className="px-3.5 py-2 font-sans text-[var(--ink-secondary)]">
                        GSM8K capability guardrail (wcmax-a6)
                      </td>
                      <td className="px-3.5 py-2 text-right font-semibold text-[var(--ink)]">
                        {fmtPct(regLocked?.gsm8k?.accuracy_pct)}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-3.5 py-2 font-sans text-[var(--ink-secondary)]">
                        CodeContests capability guardrail (wcmax-a6)
                      </td>
                      <td className="px-3.5 py-2 text-right font-semibold text-[var(--ink)]">
                        {fmtPct(regLocked?.code_contests?.pass_at_1_pct)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Right: 463-Sample Concurrency Profile + 5-Model Phase Table */}
              <div className="lg:col-span-6 rounded-[8px] border border-[var(--line)] bg-[var(--surface-1)] p-4 space-y-3 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between font-mono text-[11px] text-[var(--ink-muted)] mb-2">
                    <span>[vllm-load 10s] 463-Sample Active Sequence Concurrency</span>
                    <span>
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
                        <th className="px-2.5 py-1.5">Co-Served Model</th>
                        <th className="px-2.5 py-1.5 text-right">Branches</th>
                        <th className="px-2.5 py-1.5 text-right">3-Call Passes</th>
                        <th className="px-2.5 py-1.5 text-right">Elapsed</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--line-subtle)]">
                      {phases.map((p) => (
                        <tr key={p.model}>
                          <td className="px-2.5 py-1.5 font-semibold text-[var(--ink)]">
                            {p.model}
                          </td>
                          <td className="px-2.5 py-1.5 text-right text-[var(--ink-secondary)]">
                            {p.branches_total}
                          </td>
                          <td className="px-2.5 py-1.5 text-right text-[var(--emerald)]">
                            {p.passes_total} ({p.branch_pass_rate_pct}%)
                          </td>
                          <td className="px-2.5 py-1.5 text-right text-[var(--ink-muted)]">
                            {p.elapsed_seconds}s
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
