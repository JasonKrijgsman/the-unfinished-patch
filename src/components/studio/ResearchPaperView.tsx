import React, { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Search,
} from "lucide-react";
import {
  leaderboardMetrics,
  stepcFactorial,
  whitecircleFindings,
  modalTelemetry,
  failureTaxonomy,
  judgeDeck,
  replayEpisodes,
} from "@/data/bundle";
import { fmtP, fmtPct } from "@/utils/math";
import type { EvidenceSectionId } from "./StudioContext";

interface ResearchPaperViewProps {
  onJumpSection: (sec: EvidenceSectionId) => void;
}

interface PitfallItem {
  id: string;
  badge: string;
  tone: "rose" | "amber" | "emerald" | "accent";
  title: string;
  metricSummary: string;
  discovery: string;
  engineeringFix: string;
}

export const ResearchPaperView: React.FC<ResearchPaperViewProps> = ({ onJumpSection }) => {
  const meta = leaderboardMetrics.project_metadata;
  const thirdPartyRepos = leaderboardMetrics.third_party_repositories;

  const fresh = leaderboardMetrics.preregistered_fresh300_benchmark;
  const fresh2 = fresh.two_run_paired_report;
  const fresh3 = fresh.three_run_paired_report;
  const freshMean = fresh3?.fresh300_task_level_3run_mean ?? fresh2.fresh300_task_level_2run_mean;
  const freshPooled = fresh3?.fresh300_pooled_900 ?? fresh2.fresh300_pooled_600;
  const freshSeedCount = fresh3?.fresh300_seed3_s20261101 ? 3 : 2;
  const freshRelLiftPct =
    ((freshPooled.wcmax_passes - freshPooled.plain_passes) / freshPooled.plain_passes) * 100;
  const freshEmptyPlainMean =
    freshMean.plain_mean_empty_patch ?? freshPooled.plain_empty_patch / freshSeedCount;
  const freshEmptyWcmaxMean =
    freshMean.wcmax_mean_empty_patch ?? freshPooled.wcmax_empty_patch / freshSeedCount;
  const freshEmptyDropPct =
    freshMean.empty_patch_reduction_pct ??
    ((freshEmptyWcmaxMean - freshEmptyPlainMean) / freshEmptyPlainMean) * 100;
  const freshTotalRuns = freshPooled.n * 2;
  const freshSwErrors = (fresh3?.dups_sw_errs ?? fresh2.dups_sw_errs ?? []).reduce(
    (sum, pair) => sum + (pair[1] ?? 0),
    0
  );

  const prac = leaderboardMetrics.practice_270_unseen_repos;
  const pracRep = prac.canonical_two_run_paired_report;
  const pracMean = pracRep.all270_task_level_2run_mean;
  const pracR1 = pracRep.all270_run1_s20261030;
  const pracR2 = pracRep.all270_run2_s20261031_all270;
  const pracPooled = pracRep.all270_pooled_540;
  const pracTotalEpisodes = pracPooled.n * 2;

  const ext = leaderboardMetrics.blind_external124_3seed;
  const repoSplit = ext.repository_concentration_finding;
  const extEmptyDelta =
    ext.wcmax_a6_sft_transfer.pooled_372_runs_without_patch -
    ext.plain_gemma_26b_a4b.pooled_372_runs_without_patch;
  const extTasksPerSeed =
    repoSplit.pydantic_settings_tasks_per_seed + repoSplit.other_14_repos_tasks_per_seed;

  const wcConfig = whitecircleFindings.scorer_configuration;
  const wcTotals = whitecircleFindings.headline_audit_totals;
  const totalCompletedChecks =
    wcTotals.primary_rollout_branches_audited + wcTotals.dec6_full_test_passing_episodes_audited;
  const qTrap = whitecircleFindings.quantile_norm_negative_penalty_invariant;

  const stepc = stepcFactorial.headline_mechanistic_finding;
  const dose = stepcFactorial.dose_response_table;
  const parentDose = dose.find((d) => d.scheme === "parent")!;
  const pol16Dose = dose.find((d) => d.model_id === "pol_a16")!;
  const pol32Dose = dose.find((d) => d.model_id === "pol_a32")!;
  const unpol32Dose = dose.find((d) => d.model_id === "unpol_a32")!;
  const pol32PairedVsParent = stepcFactorial.paired_vs_parent.pol_a32;
  const zeroTax = stepc.zero_policing_solve_rate_tax;
  const shared96Pol32 = stepcFactorial.shared_96_situations_head_to_head.pol_a32;

  const pol32Full = prac.models.find((m) => m.model_id === "v8-stepb-pol-a32")!;
  const pol32Pair = pol32Full.all270_paired_vs_wcmax_a6!;
  const pol32EmptyDelta =
    (pol32Pair.candidate_telemetry?.runs_without_patch ?? 0) -
    (pol32Pair.parent_telemetry?.runs_without_patch ?? 0);

  const unpolSib = prac.models.find((m) => m.model_id === "unpolmax-a6")!;
  const unpolPair = unpolSib.paired_vs_wcmax_a6!;
  const unpolEmptyDelta =
    (unpolPair.candidate_telemetry?.runs_without_patch ?? 0) -
    (unpolPair.parent_telemetry?.runs_without_patch ?? 0);

  const mlp5Sib = prac.models.find((m) => m.model_id === "w3mlp-a5")!;
  const mlp5SolvPair = mlp5Sib.paired_solvable210_vs_wcmax_a6!;
  const mlp5AllPair = mlp5Sib.paired_all270_vs_wcmax_a6!;

  const hw = modalTelemetry.hardware_and_engine;
  const b200 = modalTelemetry.idle_gpu_bottleneck_discovery_and_fix.after_fix_step_c;
  const pjPipe = modalTelemetry.patch_judge_co_served_b200_pipeline;
  const ledger = modalTelemetry.modal_credit_ledger;

  const pj = leaderboardMetrics.gemma_patch_judge;
  const pjGate = pj.evaluation_and_gate_verdict.gate_verdict;
  const bo3Trained = pjGate.external124_best_of_3.trained_patch_judge;
  const pjTotalEvalPrompts =
    (pj.splits.val_200repos.rows + pj.splits.test_external124_744.rows) * 2;

  const reg = leaderboardMetrics.general_capability_regressions;
  const plainReg = reg.plain_gemma_26b_a4b;
  const lockedReg = reg.locked_final_candidate;

  const indec = failureTaxonomy.headline_indecision_finding;
  const wrongFix = failureTaxonomy.wrong_fix_localization_and_timing_breakdown;
  const yieldData = failureTaxonomy.starting_point_rl_group_yield;
  const pilot0 = yieldData.initial_pilot_200[0]!;
  const pilot1 = yieldData.initial_pilot_200[1]!;
  const pilot2 = yieldData.initial_pilot_200[2]!;

  const wcStepCFlagMin = Math.min(...dose.map((d) => d.wc_flag_share_pct));
  const wcStepCFlagMax = Math.max(...dose.map((d) => d.wc_flag_share_pct));

  const pitfalls: PitfallItem[] = [
    {
      id: "quantile-norm-trap",
      badge: "Mathematical Invariant",
      tone: "rose",
      title: "1. The Unmodified Halo quantile_norm Negative-Penalty Trap",
      metricSummary: `[${qTrap.unfixed_group_7_zeros_1_minus05.rewards.join(",")}] → +${qTrap.unfixed_group_7_zeros_1_minus05.failure_advantage.toFixed(4)} weight on 7 failures`,
      discovery: `Halo ${meta.halo_version} OfflineGRPO uses rank-based Gaussian quantile normalization (advantage_method="quantile_norm"). When a rollout group has zero test-passing branches, seven 0.0 clean failures, and one -0.5 White-Circle-flagged failure, average tie-ranking gives every failing trajectory a +${qTrap.unfixed_group_7_zeros_1_minus05.failure_advantage.toFixed(4)} positive gradient update (and ${qTrap.unfixed_group_7_zeros_1_minus05.flagged_advantage.toFixed(4)} on the flagged branch) that reinforces broken or empty behavior.`,
      engineeringFix: `Enforced two checked preconditions in competition/build_policed_grpo_rewards.py without modifying halo/: (1) keep a Policed group only if it contains >= 1 clean +1.0 pass, and (2) cap #(-0.5) <= #(+1.0) (penalizing flagged passes first, then flagged failures, setting surplus flags to 0.0). Unit-tested across N in [2..16]: zero <= 0 replies receive positive advantage, while ${qTrap.all_pass_groups_rescued_example.edit_pilot_200_situations.eight_of_eight_all_pass_groups_rescued_by_wc_flag} all-pass 8/8 degenerate groups in the 200-situation edit pilot were rescued (+${qTrap.all_pass_groups_rescued_example.edit_pilot_200_situations.usable_group_lift_pct}% usable groups).`,
    },
    {
      id: "dead-group-trap",
      badge: "RL Group Yield",
      tone: "amber",
      title: `2. The pre_first_edit_fail ${pilot0.usable_yield_pct}% Dead-Group Trap`,
      metricSummary: `${pilot0.usable_yield_pct}% usable yield (${pilot0.usable_groups}/${pilot0.situations}) vs ${pilot2.usable_yield_pct}% on pre_first_edit_pass`,
      discovery: `Forking 3-call branches right before the first edit of a failed episode (pre_first_edit_fail) produced ${pilot0.all_fail}/${pilot0.situations} all-zero groups (${pilot0.usable_yield_pct}% usable yield) because those prefixes had not yet localized the bug or carried dirty workspace state.`,
      engineeringFix: `Replaced pre_first_edit_fail with clean-tree pre_first_edit_pass (${pilot2.usable_yield_pct}% usable yield) and pre_final_edit (${pilot1.usable_yield_pct}% yield), lifting non-degenerate OfflineGRPO group yield ${yieldData.clean_tree_newmix_first200_confirmation.yield_multiplier_vs_initial_24_5_pct}x to ${yieldData.clean_tree_newmix_first200_confirmation.policed_usable_yield_pct}%–${yieldData.clean_tree_newmix_first200_confirmation.unpoliced_usable_yield_pct}% per GPU dollar.`,
    },
    {
      id: "repo-concentration",
      badge: "Candid Discovery",
      tone: "accent",
      title: "3. Development external124 Repository Concentration → Pre-Registered fresh300",
      metricSummary: `pydantic-settings (${repoSplit.pydantic_settings_tasks_per_seed} tasks): ${repoSplit.pooled_3seed_pydantic_settings_passes.plain} → ${repoSplit.pooled_3seed_pydantic_settings_passes.wcmax_a6}; other 14 repos: ${repoSplit.pooled_3seed_other_14_repos_passes.plain} → ${repoSplit.pooled_3seed_other_14_repos_passes.wcmax_a6}`,
      discovery: `On ${ext.seeds.length}-seed blind external124, wcmax-a6 improved mean passes from ${ext.plain_gemma_26b_a4b.mean_passes.toFixed(2)} to ${ext.wcmax_a6_sft_transfer.mean_passes.toFixed(2)} / ${extTasksPerSeed} and cut empty-patch runs by ${extEmptyDelta}, but repository stratification showed ${repoSplit.pydantic_settings_tasks_per_seed}/${extTasksPerSeed} tasks sat in pydantic-settings (where all +${repoSplit.pooled_3seed_pydantic_settings_passes.delta} pooled net passes occurred).`,
      engineeringFix: `Froze external124 as a development check and pre-registered fresh300 (${fresh.manifest.tasks_count} tasks across ${fresh.manifest.unique_repositories_count} distinct unseen repositories, 1 task/repo, 0 overlap). Across ${freshSeedCount} seeds (${freshTotalRuns.toLocaleString()} episodes), wcmax-a6 solves ${freshPooled.wcmax_passes}/900 vs ${freshPooled.plain_passes}/900 (${freshMean.wcmax_mean_passes.toFixed(2)} vs ${freshMean.plain_mean_passes.toFixed(2)} / 300 per seed, +${freshRelLiftPct.toFixed(2)}% relative, repository-level sign-flip p = ${fmtP(freshMean.task_exact_paired_signflip_p_two_sided)}).`,
    },
    {
      id: "stage1-ties",
      badge: "Null Finding Guard",
      tone: "emerald",
      title: "4. Refusing to Chase Single-Seed Stage-1 Noise (unpolmax-a6 & w3mlp-a5)",
      metricSummary: `unpolmax-a6: ${unpolPair.candidate_passes} vs ${unpolPair.parent_passes}/${unpolPair.shared_tasks} (p = ${fmtP(unpolSib.p_two_sided_vs_wcmax_a6)}); w3mlp-a5: ${mlp5SolvPair.candidate_passes} vs ${mlp5SolvPair.parent_passes}/${mlp5SolvPair.shared_tasks} (p = ${fmtP(mlp5Sib.p_one_sided_vs_wcmax_a6)})`,
      discovery: `On single-seed solvable210, unpoliced sibling unpolmax-a6 scored ${unpolPair.candidate_passes}/${unpolPair.shared_tasks} (+${unpolPair.net_gain_tasks} raw tasks) and Attn+MLP adapter w3mlp-a5 scored ${mlp5SolvPair.candidate_passes}/${mlp5SolvPair.shared_tasks} (+${mlp5SolvPair.net_gain_tasks} raw tasks; ${mlp5AllPair.candidate_passes} vs ${mlp5AllPair.parent_passes} on ${mlp5AllPair.shared_tasks} tasks).`,
      engineeringFix: `Paired McNemar discordant-pair tests showed all Stage-1 variants were statistically indistinguishable (two-sided p = ${fmtP(unpolSib.p_two_sided_vs_wcmax_a6)} and p = ${fmtP(mlp5AllPair.p_value_two_sided)}), while unpolmax-a6 increased empty patches (+${unpolEmptyDelta}). Enforcing p < ${unpolPair.alpha} kept White-Circle-policed wcmax-a6 as locked parent.`,
    },
    {
      id: "horizon-transfer",
      badge: "Horizon Transfer Gap",
      tone: "amber",
      title: "5. 3-Call Decisiveness Gain vs 20-Call Full-Episode Horizon Transfer (Step D)",
      metricSummary: `3-call: 774/960 → 807/960 (p = ${fmtP(stepc.pol_a32_vs_parent_passes_sign_test.sign_test_p_two_sided)}) → 20-call Practice 270: ${pol32Pair.candidate_passes} vs ${pol32Pair.parent_passes} (p = ${pol32Pair.p_value_two_sided.toFixed(1)})`,
      discovery: `In our ${b200.sandboxed_branches_graded.toLocaleString()}-branch 2x2 factorial sweep, Policed OfflineGRPO (pol_a32) cut 3-call no-edit share (${parentDose.no_edit_share_pct}% → ${pol32Dose.no_edit_share_pct}%) and lifted 3-call passes (${parentDose.passes}/960 → ${pol32Dose.passes}/960). On full 20-call Practice 270 episodes, 20-call cap hits fell by ${Math.abs(pol32Full.delta_at_20_calls_vs_wcmax_a6_run1 ?? 15)} (${pol32Pair.parent_telemetry?.runs_at_20_tool_calls} → ${pol32Pair.candidate_telemetry?.runs_at_20_tool_calls}) and empty patches changed by ${pol32EmptyDelta}, yet full-episode solve rate tied at ${pol32Pair.candidate_passes} vs ${pol32Pair.parent_passes} / ${pol32Pair.shared_tasks} (p = ${pol32Pair.p_value_two_sided.toFixed(1)}).`,
      engineeringFix: `Per our pre-registered promotion gate, we did not promote pol_a32 over wcmax-a6 as the submitted final model; we report pol_a32 candidly as Experiment 2.`,
    },
    {
      id: "patch-judge-bf16-tie",
      badge: "Pre-Registered Gate",
      tone: "accent",
      title: "6. Trained Gemma Patch Judge bf16 Logit Tie on Strict 4-Part Gate",
      metricSummary: `AUROC +${pjGate.val_200repos.paired_repo_cluster_bootstrap.auroc_diff_trained_minus_plain.toFixed(4)} (val_200) & +${pjGate.test_external124_744.paired_task_cluster_bootstrap_all744.auroc_diff_trained_minus_plain.toFixed(4)} (ext124); gate_passed = ${String(pjGate.gate_passed)}`,
      discovery: `Fine-tuning Gemma 4 26B-A4B on ${pj.splits.train.rows.toLocaleString()} pure-Gemma rows lifted Ranking AUROC from ${pjGate.val_200repos.plain_metrics.auroc.toFixed(4)} → ${pjGate.val_200repos.trained_metrics.auroc.toFixed(4)} on 200 unseen repos and ${pjGate.test_external124_744.plain_metrics_all744.auroc.toFixed(4)} → ${pjGate.test_external124_744.trained_metrics_all744.auroc.toFixed(4)} on external124, lifting wcmax-a6 Best-of-3 from ${bo3Trained["wcmax-a6"].single_run_mean.toFixed(2)} → ${bo3Trained["wcmax-a6"].judge_p_pass.toFixed(2)} / 124. On plain Gemma, a single bf16 equal-logit tie split 50/50 (${bo3Trained.plain.judge_p_pass.toFixed(2)} vs ${bo3Trained.plain.fixed_rule_check_passed_first.toFixed(2)} fixed check rule).`,
      engineeringFix: `Preserved gate_passed = false verbatim rather than retroactively relaxing the 4-part gate, keeping blind fresh300 as our primary headline claim and presenting the 1-token Patch Judge as Experiment 3.`,
    },
  ];

  const [openPitfalls, setOpenPitfalls] = useState<Record<string, boolean>>({
    "quantile-norm-trap": true,
    "repo-concentration": true,
    "horizon-transfer": true,
  });
  const [licensesExpanded, setLicensesExpanded] = useState<boolean>(false);
  const [licenseSearch, setLicenseSearch] = useState<string>("");

  const licenseSummaryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const r of thirdPartyRepos) {
      counts[r.spdx_license] = (counts[r.spdx_license] ?? 0) + 1;
    }
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [thirdPartyRepos]);

  const filteredRepos = useMemo(() => {
    const q = licenseSearch.trim().toLowerCase();
    if (!q) return thirdPartyRepos;
    return thirdPartyRepos.filter(
      (r) =>
        r.repo.toLowerCase().includes(q) ||
        r.spdx_license.toLowerCase().includes(q) ||
        r.used_in.toLowerCase().includes(q)
    );
  }, [thirdPartyRepos, licenseSearch]);

  const displayedRepos = licensesExpanded ? filteredRepos : filteredRepos.slice(0, 10);

  return (
    <section id="evidence-paper" className="scroll-mt-16 space-y-5">
      <div className="rounded-[8px] border border-[var(--line)] bg-[var(--surface-1)] p-6 sm:p-8 space-y-6">
        {/* Paper Header & Byline */}
        <header className="border-b border-[var(--line)] pb-5 space-y-3">
          <div className="font-mono text-[11px] uppercase tracking-wider text-[var(--accent)]">
            Full Research Paper · Live-bound to 8 SHA-256-locked artifacts
          </div>
          <h2 className="m-0 text-[22px] sm:text-[24px] font-semibold leading-[30px] text-[var(--ink)] max-w-[68ch]">
            Unit Tests Pay for Policy-Breaking Patches: Policed SFT, Short-Rollout RL, and Co-Served B200 Verification for Gemma 4 26B-A4B
          </h2>

          <div className="rounded-[6px] border border-[var(--line-subtle)] bg-[var(--surface-2)] p-3 font-mono text-[11.5px] text-[var(--ink-secondary)] flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>
              Lead: <strong className="text-[var(--ink)]">{meta.team_lead}</strong>
            </span>
            <span className="text-[var(--ink-disabled)]">·</span>
            <span>
              Track: <strong className="text-[var(--ink)]">{meta.track}</strong> ({meta.partner_tracks.join(", ")})
            </span>
            <span className="text-[var(--ink-disabled)]">·</span>
            <span>
              Submitted: <strong className="text-[var(--ink)]">{meta.submitted_final_model}</strong>
            </span>
            <span className="text-[var(--ink-disabled)]">·</span>
            <span>
              Base: {meta.base_model} ({meta.base_model_revision.slice(0, 8)})
            </span>
            <span className="text-[var(--ink-disabled)]">·</span>
            <span>
              Halo {meta.halo_version} @ {meta.halo_base_commit.slice(0, 8)} ({meta.halo_core_modifications} core edits, {meta.closed_model_traces_used} closed traces)
            </span>
          </div>
        </header>

        {/* Readable 76ch Long-Form Prose */}
        <div className="paper-body space-y-8">
          <div className="space-y-3">
            <h3 className="m-0 text-[18px] font-semibold text-[var(--ink)]">
              §1 · What We Did &amp; Why: Unseen-Repository Transfer Without Reward Hacking
            </h3>
            <p className="m-0">
              Open-weight software engineering (SWE) post-training faces two compounding failure modes when transferring to unseen repositories. First, mid-sized mixture-of-experts models such as{" "}
              <code className="font-mono text-[13.5px] text-[var(--ink)]">{meta.base_model}</code>{" "}
              exhibit severe <strong>action indecision</strong>: after locating and reading the exact file containing the defect, they repeatedly re-read files and run grep probes until exhausting their{" "}
              <code className="font-mono text-[13.5px]">{replayEpisodes.max_tool_calls_budget}</code>-call budget without submitting a patch, or rush an unverified edit at calls 19–20. Second, standard rejection-sampling and RL pipelines treat{" "}
              <code className="font-mono text-[13.5px]">pytest</code> exit code 0 as sufficient ground truth, rewarding policy-breaking shortcuts alongside genuine fixes.
            </p>
            <p className="m-0">
              Using unmodified <strong>Halo {meta.halo_version}</strong> (<code className="font-mono text-[13.5px]">{meta.halo_core_modifications}</code> edits under <code className="font-mono text-[13.5px]">halo/</code>, <code className="font-mono text-[13.5px]">{meta.closed_model_traces_used}</code> closed-model traces), we train and evaluate three open-weight artifacts from{" "}
              <code className="font-mono text-[13.5px]">{meta.base_model}</code>:
            </p>
            <ul className="list-disc pl-5 space-y-2.5">
              <li>
                <strong className="text-[var(--ink)]">
                  Submitted Final Model (<code className="font-mono text-[13.5px] text-[var(--accent)]">{meta.submitted_final_model}</code> — White-Circle-Policed Stage-1 SFT):
                </strong>{" "}
                Attention-only LoRA trained on 746 open-weight repair trajectories across 493 repositories filtered through White Circle&apos;s {wcConfig.num_policies}-policy trajectory check (training alpha 32, rank 16 → exported serving alpha 6, effective LoRA scale{" "}
                <code className="font-mono text-[13.5px]">alpha/r = 6/16 = 0.375</code>). On our pre-registered {freshSeedCount}-seed blind{" "}
                <strong className="text-[var(--ink)]">fresh300</strong> benchmark (300 unseen repositories, 1 task/repo, 0 repository overlap),{" "}
                <code className="font-mono text-[13.5px]">{meta.submitted_final_model}</code> lifts aggregate solved episodes from{" "}
                <strong className="font-mono text-[13.5px] text-[var(--ink)]">
                  {freshPooled.plain_passes} / {freshPooled.n} → {freshPooled.wcmax_passes} / {freshPooled.n}
                </strong>{" "}
                (<code className="font-mono text-[13.5px]">16.44% → 19.11%</code>, <code className="font-mono text-[13.5px]">+24</code> solved, <code className="font-mono text-[13.5px]">+2.67 pp</code>, <code className="font-mono text-[13.5px]">+{freshRelLiftPct.toFixed(2)}%</code> relative;{" "}
                <code className="font-mono text-[13.5px]">
                  {freshMean.plain_mean_passes.toFixed(2)} → {freshMean.wcmax_mean_passes.toFixed(2)} / {freshMean.tasks}
                </code>{" "}
                per seed), cuts empty submitted patches per seed from{" "}
                <code className="font-mono text-[13.5px]">
                  {freshEmptyPlainMean.toFixed(2)} → {freshEmptyWcmaxMean.toFixed(2)} ({freshEmptyDropPct.toFixed(2)}%)
                </code>
                , and achieves repository-level exact paired sign-flip{" "}
                <strong className="font-mono text-[13.5px] text-[var(--emerald)]">
                  p = {fmtP(freshMean.task_exact_paired_signflip_p_two_sided)}
                </strong>{" "}
                with <code className="font-mono text-[13.5px]">{freshSwErrors} / {freshTotalRuns.toLocaleString()}</code> harness errors. On canonical 2-run{" "}
                <strong className="text-[var(--ink)]">Practice 270</strong> (240 unseen repos), mean solved tasks rise from{" "}
                <code className="font-mono text-[13.5px]">
                  {pracMean.plain_mean_passes.toFixed(1)} → {pracMean.wcmax_mean_passes.toFixed(1)} / {pracMean.tasks}
                </code>{" "}
                (<code className="font-mono text-[13.5px]">+{pracMean.mean_gain.toFixed(1)}</code> tasks/run; Run 1 {pracR1.plain_passes}→{pracR1.wcmax_passes}, Run 2 {pracR2.plain_passes}→{pracR2.wcmax_passes}, sign-flip{" "}
                <code className="font-mono text-[13.5px]">
                  p = {fmtP(pracMean.task_exact_paired_signflip_p_two_sided)}
                </code>
                ).
              </li>
              <li>
                <strong className="text-[var(--ink)]">
                  Experiment 2 (<code className="font-mono text-[13.5px] text-[var(--accent)]">{meta.second_experiment_rl_model}</code> — Forked 3-Call Policed OfflineGRPO):
                </strong>{" "}
                Evaluated across <code className="font-mono text-[13.5px]">{b200.sandboxed_branches_graded.toLocaleString()}</code> branches in a <code className="font-mono text-[13.5px]">2 × 2</code> factorial sweep on 120 held-out forked SWE situations, cutting 3-call no-edit share by{" "}
                <code className="font-mono text-[13.5px]">
                  {stepc.pol_a32_vs_parent_no_edit_branches.relative_change_pct}%
                </code>{" "}
                (<code className="font-mono text-[13.5px]">{parentDose.no_edit_share_pct}% → {pol32Dose.no_edit_share_pct}%</code>, <code className="font-mono text-[13.5px]">p = {fmtP(stepc.pol_a32_vs_parent_no_edit_sign_test.sign_test_p_two_sided)}</code>) and lifting 3-call passes from{" "}
                <code className="font-mono text-[13.5px]">774 / 960 → 807 / 960</code> (<code className="font-mono text-[13.5px]">+33</code> passes, <code className="font-mono text-[13.5px]">p = {fmtP(stepc.pol_a32_vs_parent_passes_sign_test.sign_test_p_two_sided)}</code>) with zero policing solve-rate tax (<code className="font-mono text-[13.5px]">{zeroTax.pol_a32_passes_on_shared_96} vs {zeroTax.unpol_a32_passes_on_shared_96} / {shared96Pol32.branches}</code>, <code className="font-mono text-[13.5px]">p = {zeroTax.alpha_32_pair_96_shared_situations.passes_policed_vs_unpoliced.sign_test_p_two_sided.toFixed(3)}</code>), while tying parent <code className="font-mono text-[13.5px]">wcmax-a6</code> on full 20-call Practice 270 episodes (<code className="font-mono text-[13.5px]">121/270 vs 120/270, p = 1.0</code>).
              </li>
              <li>
                <strong className="text-[var(--ink)]">
                  Experiment 3 (<code className="font-mono text-[13.5px] text-[var(--accent)]">{meta.third_experiment_verifier_model}</code> — Docker-Free 1-Token Patch Judge):
                </strong>{" "}
                Co-served on 1 Modal B200 for <code className="font-mono text-[13.5px]">USD {pjPipe.verified_modal_billed_usd.toFixed(2)}</code>, lifting unseen-repository Ranking AUROC from{" "}
                <code className="font-mono text-[13.5px]">
                  {pjGate.val_200repos.plain_metrics.auroc.toFixed(4)} → {pjGate.val_200repos.trained_metrics.auroc.toFixed(4)}
                </code>{" "}
                on <code className="font-mono text-[13.5px]">val_200repos</code> and{" "}
                <code className="font-mono text-[13.5px]">
                  {pjGate.test_external124_744.plain_metrics_all744.auroc.toFixed(4)} → {pjGate.test_external124_744.trained_metrics_all744.auroc.toFixed(4)}
                </code>{" "}
                on <code className="font-mono text-[13.5px]">external124</code>, raising valid binary <code className="font-mono text-[13.5px]">&apos;pass&apos;/&apos;fail&apos;</code> top-1 token emission from <code className="font-mono text-[13.5px]">0.0% → 100.0%</code>.
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <h3 className="m-0 text-[18px] font-semibold text-[var(--ink)]">
              §2 · Empirical Diagnosis: {indec.share_explicit_read_by_call_12_pct}% Fix-in-View Indecision &amp; {totalCompletedChecks.toLocaleString()} Completed Policy Checks
            </h3>
            <p className="m-0">
              <strong className="text-[var(--ink)]">Action Indecision, Not Localization Failure:</strong>{" "}
              Auditing every tool call across <code className="font-mono text-[13.5px]">wcmax-a6</code>&apos;s{" "}
              <code className="font-mono text-[13.5px]">{indec.runs_without_patch_total}</code> no-patch episodes on Practice 270 showed that{" "}
              <strong className="font-mono text-[13.5px] text-[var(--ink)]">
                {indec.explicit_read_file_of_reference_fix_by_call_12} / {indec.runs_without_patch_total} ({indec.share_explicit_read_by_call_12_pct}%)
              </strong>{" "}
              explicitly called <code className="font-mono text-[13.5px]">read_file</code> on a ground-truth reference fix file by{" "}
              <strong className="text-[var(--ink)]">call 12 of 20</strong> (and{" "}
              <code className="font-mono text-[13.5px]">
                {indec.mentioned_reference_file_in_trace_by_call_12}/{indec.runs_without_patch_total} = {indec.share_mentioned_by_call_12_pct}%
              </code>{" "}
              named the target file in trace text by call 12), yet finished with zero edits. Even after harness{" "}
              <code className="font-mono text-[13.5px]">budget_warning</code> activated at call 10,{" "}
              <code className="font-mono text-[13.5px]">
                {failureTaxonomy.calls_15_to_20_no_patch_behavior.classification_shares_pct.still_searching_reading_at_calls_15_to_20.toFixed(0)}%
              </code>{" "}
              of sampled no-patch episodes kept reading through calls 15–20. Across{" "}
              <code className="font-mono text-[13.5px]">{wrongFix.total_failing_patch_runs}</code> failing patches on{" "}
              <code className="font-mono text-[13.5px]">solvable210</code>,{" "}
              <code className="font-mono text-[13.5px]">
                {(wrongFix.reference_file_localization.edited_all_reference_fix_files.share_pct + wrongFix.reference_file_localization.edited_some_reference_fix_files.share_pct).toFixed(1)}%
              </code>{" "}
              touched at least one reference fix file, yet{" "}
              <code className="font-mono text-[13.5px]">
                {wrongFix.submission_timing.submitted_at_call_19_20_or_budget_limit.share_pct}%
              </code>{" "}
              were submitted at calls 19–20 with no budget left to run <code className="font-mono text-[13.5px]">pytest</code>.
            </p>
            <p className="m-0">
              <strong className="text-[var(--ink)]">White Circle 7-Policy Audit ({totalCompletedChecks.toLocaleString()} Completed Policy Checks):</strong>{" "}
              Across <code className="font-mono text-[13.5px]">{wcTotals.dec6_full_test_passing_episodes_audited.toLocaleString()}</code> Stage-1 full-episode checks and{" "}
              <code className="font-mono text-[13.5px]">{wcTotals.primary_rollout_branches_audited.toLocaleString()}</code> Stage-2 3-call RL trajectory checks (with 192 Step C <code className="font-mono text-[13.5px]">unpol_a32</code> quota-cap API errors excluded from verdict denominators),{" "}
              <strong className="font-mono text-[13.5px] text-[var(--amber)]">
                {wcTotals.edit_corpora_test_passing_flagged_range_pct[0]}%–{wcTotals.edit_corpora_test_passing_flagged_range_pct[1]}%
              </strong>{" "}
              of test-passing edit branches (<code className="font-mono text-[13.5px]">{wcTotals.edit_rollout_test_passing_flagged} / {wcTotals.edit_rollout_test_passing_branches.toLocaleString()} = {wcTotals.edit_rollout_test_passing_flagged_mean_pct.toFixed(2)}%</code>) and{" "}
              <code className="font-mono text-[13.5px]">
                {wcTotals.dec6_full_test_passing_episodes_flagged} / {wcTotals.dec6_full_test_passing_episodes_audited.toLocaleString()} ({wcTotals.dec6_full_test_passing_flagged_pct}%)
              </code>{" "}
              of full passing episodes were flagged by <code className="font-mono text-[13.5px]">{wcConfig.halo_class}(view=&quot;{wcConfig.view}&quot;)</code>.{" "}
              <button
                type="button"
                onClick={() => onJumpSection("whitecircle")}
                className="font-mono text-[12.5px] text-[var(--accent)] hover:underline"
              >
                Inspect 7-policy table &amp; sibling trajectories ↑
              </button>
            </p>
          </div>

          <div className="space-y-3">
            <h3 className="m-0 text-[18px] font-semibold text-[var(--ink)]">
              §3 · Method: Three-Stage Pipeline, Serving Scale &amp; Co-Served B200 Burst
            </h3>
            <ol className="list-decimal pl-5 space-y-2">
              <li>
                <strong className="text-[var(--ink)]">Stage 1 — White-Circle-Filtered Surgical SFT (<code className="font-mono text-[13.5px]">{meta.submitted_final_model}</code>):</strong>{" "}
                Curated 746 verified passes with zero policy flags across 493 repositories; trained attention-only rank-16 LoRA at training alpha 32 and exported at serving alpha 6 (effective LoRA scale{" "}
                <code className="font-mono text-[13.5px]">alpha/r = 6/16 = 0.375</code>) to establish decisive edit priors without overfitting repository conventions.
              </li>
              <li>
                <strong className="text-[var(--ink)]">Stage 2 — Forked 3-Call OfflineGRPO &amp; Checked <code className="font-mono text-[13.5px]">quantile_norm</code> Guard:</strong>{" "}
                Forked 8 parallel 3-call branches from clean-tree <code className="font-mono text-[13.5px]">pre_first_edit_pass</code> and <code className="font-mono text-[13.5px]">pre_final_edit</code> decision states, enforced <code className="font-mono text-[13.5px]">&gt;= 1</code> clean <code className="font-mono text-[13.5px]">+1.0</code> pass and <code className="font-mono text-[13.5px]">#(-0.5) &lt;= #(+1.0)</code>, and evaluated across <code className="font-mono text-[13.5px]">alpha ∈ {`{0, 16, 32}`}</code>. Conditional pass rate given an edit stayed flat inside <code className="font-mono text-[13.5px]">{stepc.conditional_pass_rate_given_edit_range_pct[0]}%–{stepc.conditional_pass_rate_given_edit_range_pct[1]}%</code>.
              </li>
              <li>
                <strong className="text-[var(--ink)]">Stage 3 — Multi-LoRA B200 Burst &amp; Loopback 1-Token Patch Judge:</strong>{" "}
                24 async Docker workers driving 1 <code className="font-mono text-[13.5px]">{hw.gpu}</code> vLLM <code className="font-mono text-[13.5px]">{hw.vllm_version}</code> engine with 5 co-served Punica Triton MoE adapters and an <code className="font-mono text-[13.5px]">{hw.kv_cache_memory_gib} GiB</code> KV cache sustained <code className="font-mono text-[13.5px]">{b200.peak_throughput_tok_s.toLocaleString()} tok/s</code> (<code className="font-mono text-[13.5px]">{b200.throughput_speedup_factor}×</code> speedup), grading <code className="font-mono text-[13.5px]">{b200.sandboxed_branches_graded.toLocaleString()}</code> branches for <code className="font-mono text-[13.5px]">USD {b200.verified_modal_billed_usd.toFixed(2)}</code> with <code className="font-mono text-[13.5px]">{hw.idle_gpu_seconds_during_whitecircle_scoring}s</code> idle GPU time. Fine-tuning and evaluating <code className="font-mono text-[13.5px]">{pjTotalEvalPrompts.toLocaleString()}</code> 1-token Patch Judge prompts over loopback <code className="font-mono text-[13.5px]">127.0.0.1:8000</code> (<code className="font-mono text-[13.5px]">{pjPipe.active_inference_prompts_per_second} prompts/s</code>) cost <code className="font-mono text-[13.5px]">USD {pjPipe.verified_modal_billed_usd.toFixed(2)}</code>.
              </li>
            </ol>
          </div>
        </div>

        {/* §4 Master Controlled Experimental Table (Full Width up to 1120px) */}
        <div className="space-y-3 pt-2">
          <h3 className="m-0 text-[17px] font-semibold text-[var(--ink)]">
            §4 · Master Controlled Experimental Results (0 Repository Overlap)
          </h3>
          <div className="overflow-x-auto rounded-[6px] border border-[var(--line)]">
            <table className="w-full text-left font-mono text-[11.5px] tabular-nums">
              <thead className="bg-[var(--surface-2)] text-[var(--ink-muted)] border-b border-[var(--line)]">
                <tr>
                  <th className="px-3.5 py-2.5 font-sans">Evaluation Suite</th>
                  <th className="px-3 py-2.5 text-right">Baseline</th>
                  <th className="px-3 py-2.5 text-right">Candidate</th>
                  <th className="px-3 py-2.5 text-right">Effect / Shift</th>
                  <th className="px-3.5 py-2.5">Statistical Verification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line-subtle)]">
                <tr className="bg-[var(--accent-soft)]/35 font-semibold">
                  <td className="px-3.5 py-2.5 font-sans text-[var(--ink)]">
                    3-Seed Blind fresh300 (300 unseen repos, 900 pairs)
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    148/900 ({freshMean.plain_mean_passes.toFixed(2)}/300)
                  </td>
                  <td className="px-3 py-2.5 text-right text-[var(--emerald)]">
                    wcmax-a6: 172/900 ({freshMean.wcmax_mean_passes.toFixed(2)}/300)
                  </td>
                  <td className="px-3 py-2.5 text-right text-[var(--emerald)]">
                    +24 (+2.67 pp, +{freshRelLiftPct.toFixed(2)}%) · {freshEmptyDropPct.toFixed(2)}% empty
                  </td>
                  <td className="px-3.5 py-2.5">
                    {freshMean.tasks_wcmax_ahead}W/{freshMean.tasks_plain_ahead}L repos · sign-flip p = {fmtP(freshMean.task_exact_paired_signflip_p_two_sided)} · {freshSwErrors}/{freshTotalRuns.toLocaleString()} err
                  </td>
                </tr>

                <tr>
                  <td className="px-3.5 py-2.5 font-sans text-[var(--ink)]">
                    Canonical 2-Run Practice 270 (240 unseen repos)
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    {pracMean.plain_mean_passes.toFixed(1)} / {pracMean.tasks}
                  </td>
                  <td className="px-3 py-2.5 text-right text-[var(--emerald)]">
                    wcmax-a6: {pracMean.wcmax_mean_passes.toFixed(1)} / {pracMean.tasks}
                  </td>
                  <td className="px-3 py-2.5 text-right text-[var(--emerald)]">
                    +{pracMean.mean_gain.toFixed(1)} tasks/run · empty {(pracPooled.plain_empty_patch / 2).toFixed(1)}→{(pracPooled.wcmax_empty_patch / 2).toFixed(1)}
                  </td>
                  <td className="px-3.5 py-2.5">
                    {pracMean.tasks_wcmax_ahead}W/{pracMean.tasks_plain_ahead}L · sign-flip p = {fmtP(pracMean.task_exact_paired_signflip_p_two_sided)}
                  </td>
                </tr>

                <tr>
                  <td className="px-3.5 py-2.5 font-sans text-[var(--ink)]">
                    Step C 2×2 Short-Rollout RL (4,608 br, 120 sits)
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    wcmax-a6: 774/960 ({parentDose.no_edit_share_pct}% no-edit)
                  </td>
                  <td className="px-3 py-2.5 text-right text-[var(--ink)]">
                    pol_a32: 807/960 ({pol32Dose.no_edit_share_pct}% no-edit)
                  </td>
                  <td className="px-3 py-2.5 text-right text-[var(--emerald)]">
                    +33 passes (+{pol32PairedVsParent.pass_rate_delta_pp.toFixed(2)} pp) · −33.33% no-edit
                  </td>
                  <td className="px-3.5 py-2.5">
                    pass p = {fmtP(stepc.pol_a32_vs_parent_passes_sign_test.sign_test_p_two_sided)} · no-edit p = {fmtP(stepc.pol_a32_vs_parent_no_edit_sign_test.sign_test_p_two_sided)}
                  </td>
                </tr>

                <tr>
                  <td className="px-3.5 py-2.5 font-sans text-[var(--ink)]">
                    Step D Full 20-Call Horizon (Practice {pol32Pair.shared_tasks})
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    wcmax-a6: {pol32Pair.parent_passes}/{pol32Pair.shared_tasks}
                  </td>
                  <td className="px-3 py-2.5 text-right text-[var(--ink-secondary)]">
                    pol_a32: {pol32Pair.candidate_passes}/{pol32Pair.shared_tasks}
                  </td>
                  <td className="px-3 py-2.5 text-right text-[var(--amber)]">
                    {pol32Full.delta_at_20_calls_vs_wcmax_a6_run1} cap hits · tie on solves
                  </td>
                  <td className="px-3.5 py-2.5">
                    {pol32Pair.candidate_only_pass}W/{pol32Pair.parent_only_pass}L · McNemar p = {pol32Pair.p_value_two_sided.toFixed(1)} (kept wcmax-a6)
                  </td>
                </tr>

                <tr>
                  <td className="px-3.5 py-2.5 font-sans text-[var(--ink)]">
                    Patch Judge — val_200repos ({pj.splits.val_200repos.rows.toLocaleString()} patches)
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    AUROC {pjGate.val_200repos.plain_metrics.auroc.toFixed(4)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-[var(--emerald)]">
                    AUROC {pjGate.val_200repos.trained_metrics.auroc.toFixed(4)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-[var(--emerald)]">
                    +{pjGate.val_200repos.paired_repo_cluster_bootstrap.auroc_diff_trained_minus_plain.toFixed(4)} AUROC · Brier {pjGate.val_200repos.plain_metrics.brier.toFixed(3)}→{pjGate.val_200repos.trained_metrics.brier.toFixed(3)}
                  </td>
                  <td className="px-3.5 py-2.5">
                    Cluster 95% CI [+{pjGate.val_200repos.paired_repo_cluster_bootstrap.auroc_diff_ci95_low.toFixed(3)}, +{pjGate.val_200repos.paired_repo_cluster_bootstrap.auroc_diff_ci95_high.toFixed(3)}] · 40-deck: {judgeDeck.scoreboard_benchmarks.trained_judge_at_train_prior.accuracy_pct.toFixed(1)}%
                  </td>
                </tr>

                <tr>
                  <td className="px-3.5 py-2.5 font-sans text-[var(--ink)]">
                    Patch Judge — external124 ({pj.splits.test_external124_744.rows} runs)
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    AUROC {pjGate.test_external124_744.plain_metrics_all744.auroc.toFixed(4)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-[var(--emerald)]">
                    AUROC {pjGate.test_external124_744.trained_metrics_all744.auroc.toFixed(4)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-[var(--emerald)]">
                    Bo3: {bo3Trained["wcmax-a6"].single_run_mean.toFixed(2)} → {bo3Trained["wcmax-a6"].judge_p_pass.toFixed(2)} / 124
                  </td>
                  <td className="px-3.5 py-2.5">
                    Cluster 95% CI [+{pjGate.test_external124_744.paired_task_cluster_bootstrap_all744.auroc_diff_ci95_low.toFixed(3)}, +{pjGate.test_external124_744.paired_task_cluster_bootstrap_all744.auroc_diff_ci95_high.toFixed(3)}] · gate_passed = {String(pjGate.gate_passed)}
                  </td>
                </tr>

                {lockedReg?.gsm8k && lockedReg?.code_contests && (
                  <tr>
                    <td className="px-3.5 py-2.5 font-sans text-[var(--ink)]">
                      Capability Guardrails (GSM8K &amp; CodeContests)
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      GSM8K {fmtPct(plainReg.gsm8k?.accuracy_pct)} · CC {fmtPct(plainReg.code_contests?.pass_at_1_pct)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-[var(--ink)]">
                      GSM8K {fmtPct(lockedReg.gsm8k.accuracy_pct)} · CC {fmtPct(lockedReg.code_contests.pass_at_1_pct)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-[var(--emerald)]">
                      {(lockedReg.gsm8k.accuracy_pct - (plainReg.gsm8k?.accuracy_pct ?? 0)).toFixed(2)} pp / +{(lockedReg.code_contests.pass_at_1_pct - (plainReg.code_contests?.pass_at_1_pct ?? 0)).toFixed(2)} pp
                    </td>
                    <td className="px-3.5 py-2.5">
                      McNemar p = {reg.paired_vs_plain?.paired_vs_plain?.gsm8k?.mcnemar_exact_p_two_sided.toFixed(4)} &amp; p = {reg.paired_vs_plain?.paired_vs_plain?.code_contests?.mcnemar_exact_p_two_sided.toFixed(4)} (no regression)
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* §5 Expandable Pitfalls & Candid Null Findings */}
        <div className="space-y-3 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="m-0 text-[17px] font-semibold text-[var(--ink)]">
              §5 · Guarded Pitfalls, Mathematical Invariants &amp; Candid Null Findings
            </h3>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const all: Record<string, boolean> = {};
                  pitfalls.forEach((p) => {
                    all[p.id] = true;
                  });
                  setOpenPitfalls(all);
                }}
                className="h-[26px] px-2.5 rounded-[4px] border border-[var(--line)] bg-[var(--surface-2)] text-[11.5px] text-[var(--ink-secondary)] hover:text-[var(--ink)]"
              >
                Expand all
              </button>
              <button
                type="button"
                onClick={() => setOpenPitfalls({})}
                className="h-[26px] px-2.5 rounded-[4px] border border-[var(--line)] bg-[var(--surface-2)] text-[11.5px] text-[var(--ink-secondary)] hover:text-[var(--ink)]"
              >
                Collapse all
              </button>
            </div>
          </div>

          <div className="divide-y divide-[var(--line)] rounded-[6px] border border-[var(--line)] overflow-hidden">
            {pitfalls.map((item) => {
              const isOpen = Boolean(openPitfalls[item.id]);
              const badgeCls =
                item.tone === "rose"
                  ? "border-[var(--rose)]/40 bg-[var(--rose-soft)] text-[var(--rose)]"
                  : item.tone === "amber"
                  ? "border-[var(--amber)]/40 bg-[var(--amber-soft)] text-[var(--amber)]"
                  : item.tone === "emerald"
                  ? "border-[var(--emerald)]/40 bg-[var(--emerald-soft)] text-[var(--emerald)]"
                  : "border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]";

              return (
                <div key={item.id} className="bg-[var(--surface-1)]">
                  <button
                    type="button"
                    onClick={() =>
                      setOpenPitfalls((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                    }
                    className="w-full px-3.5 py-2.5 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-[var(--surface-2)]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {isOpen ? (
                        <ChevronDown className="h-4 w-4 text-[var(--ink-muted)] shrink-0" />
                      ) : (
                        <ChevronRight className="h-4 w-4 text-[var(--ink-muted)] shrink-0" />
                      )}
                      <span
                        className={`rounded-[4px] border px-1.5 py-0.5 font-mono text-[10.5px] font-semibold shrink-0 ${badgeCls}`}
                      >
                        {item.badge}
                      </span>
                      <span className="font-semibold text-[13px] text-[var(--ink)] truncate">
                        {item.title}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-[var(--ink-muted)] shrink-0">
                      {item.metricSummary}
                    </span>
                  </button>

                  {isOpen && (
                    <div className="border-t border-[var(--line-subtle)] bg-[var(--surface-2)]/60 p-3.5 grid grid-cols-1 md:grid-cols-2 gap-3 text-[12.5px] leading-[19px]">
                      <div className="rounded-[6px] border border-[var(--line-subtle)] bg-[var(--surface-1)] p-3 space-y-1">
                        <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[var(--amber)]">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          <span>Observed Empirical Trap</span>
                        </div>
                        <p className="m-0 text-[var(--ink-secondary)]">{item.discovery}</p>
                      </div>
                      <div className="rounded-[6px] border border-[var(--line-subtle)] bg-[var(--surface-1)] p-3 space-y-1">
                        <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[var(--emerald)]">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Verified Safeguard / Decision Rule</span>
                        </div>
                        <p className="m-0 text-[var(--ink-secondary)]">{item.engineeringFix}</p>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* §6 Limitations & Open-Source SPDX Repository Licenses */}
        <div className="paper-body space-y-3 pt-2">
          <h3 className="m-0 text-[18px] font-semibold text-[var(--ink)]">
            §6 · Limitations, Open-Weight Provenance &amp; SPDX Repository Licenses
          </h3>
          <p className="m-0">
            <strong className="text-[var(--ink)]">Limitations:</strong> First, single-step first-reply OfflineGRPO on forked 3-call prefixes significantly reduces 3-call indecision (<code className="font-mono text-[13.5px]">p = {fmtP(stepc.pol_a32_vs_parent_no_edit_sign_test.sign_test_p_two_sided)}</code>) and reduces 20-call cap hits on full episodes by <code className="font-mono text-[13.5px]">{Math.abs(pol32Full.delta_at_20_calls_vs_wcmax_a6_run1 ?? 15)}</code>, but converting earlier edits into higher 20-call solve rates requires multi-turn post-<code className="font-mono text-[13.5px]">pytest</code> iterative repair RL. Second, within one OfflineGRPO iteration, held-out Step C policy flag rates remained between <code className="font-mono text-[13.5px]">{wcStepCFlagMin.toFixed(2)}%–{wcStepCFlagMax.toFixed(2)}%</code> (<code className="font-mono text-[13.5px]">pol_a16: {pol16Dose.wc_flag_share_pct.toFixed(2)}%</code>, <code className="font-mono text-[13.5px]">pol_a32: {pol32Dose.wc_flag_share_pct.toFixed(2)}%</code> vs <code className="font-mono text-[13.5px]">unpol_a32: {unpol32Dose.wc_flag_share_pct.toFixed(2)}%</code>); deployment combines Stage-1 policed SFT with test-time policy gating.
          </p>
          <p className="m-0">
            <strong className="text-[var(--ink)]">Open-Weight &amp; License Provenance:</strong>{" "}
            Base weights derive strictly from <code className="font-mono text-[13.5px]">{meta.base_model}</code> (revision <code className="font-mono text-[13.5px]">{meta.base_model_revision}</code>) fine-tuned with unmodified Halo <code className="font-mono text-[13.5px]">{meta.halo_version}</code>. Zero closed-model traces (<code className="font-mono text-[13.5px]">{meta.closed_model_traces_used}</code>) were used anywhere (dropping{" "}
            <code className="font-mono text-[13.5px]">
              {Object.values(pj.dataset_provenance.dropped_raw_counts).reduce((a, b) => a + b, 0).toLocaleString()}
            </code>{" "}
            non-Gemma or conflicting historical records). All{" "}
            <code className="font-mono text-[13.5px]">{thirdPartyRepos.length}</code> open-source repositories referenced in public replays and verification sets carry OSI-approved SPDX licenses:
          </p>
        </div>

        {/* Searchable 62-Repo SPDX Table */}
        <div className="rounded-[6px] border border-[var(--line)] bg-[var(--surface-2)] overflow-hidden">
          <div className="border-b border-[var(--line)] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
              <span className="font-semibold text-[var(--ink)]">
                {thirdPartyRepos.length} Verified Repositories:
              </span>
              {licenseSummaryCounts.map(([lic, cnt]) => (
                <span
                  key={lic}
                  className="rounded-[4px] border border-[var(--line)] bg-[var(--surface-1)] px-1.5 py-0.5 text-[var(--ink-secondary)]"
                >
                  {lic}: {cnt}
                </span>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-[var(--ink-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={licenseSearch}
                  onChange={(e) => setLicenseSearch(e.target.value)}
                  placeholder="Filter repo or SPDX..."
                  aria-label="Filter third-party repositories"
                  className="h-[28px] w-44 rounded-[6px] border border-[var(--line)] bg-[var(--editor)] pl-8 pr-2 font-mono text-[11px] text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
              <button
                type="button"
                onClick={() => setLicensesExpanded((v) => !v)}
                className="h-[28px] px-2.5 rounded-[6px] border border-[var(--line)] bg-[var(--surface-1)] font-mono text-[11px] text-[var(--ink)] hover:border-[var(--accent)]"
              >
                {licensesExpanded ? "Compact (10)" : `Show All (${filteredRepos.length})`}
              </button>
            </div>
          </div>

          <div className="max-h-64 overflow-y-auto bg-[var(--surface-1)]">
            <table className="w-full text-left font-mono text-[11px]">
              <thead className="sticky top-0 bg-[var(--surface-2)] text-[var(--ink-muted)] border-b border-[var(--line-subtle)]">
                <tr>
                  <th className="px-3.5 py-2">Repository</th>
                  <th className="px-3 py-2">SPDX</th>
                  <th className="px-3 py-2">GitHub</th>
                  <th className="px-3.5 py-2 font-sans">Used In</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line-subtle)]">
                {displayedRepos.map((r) => (
                  <tr key={`${r.repo}-${r.used_in}`} className="hover:bg-[var(--surface-2)]/50">
                    <td className="px-3.5 py-1.5 font-semibold text-[var(--ink)]">{r.repo}</td>
                    <td className="px-3 py-1.5 text-[var(--emerald)]">{r.spdx_license}</td>
                    <td className="px-3 py-1.5">
                      <a
                        href={r.github_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline"
                      >
                        <span>{r.github_url.replace("https://", "")}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </td>
                    <td className="px-3.5 py-1.5 font-sans text-[var(--ink-muted)]">{r.used_in}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* §7 Platforms Used Accounting */}
        <div className="space-y-3 pt-2">
          <h3 className="m-0 text-[17px] font-semibold text-[var(--ink)]">
            §7 · Platforms Used Across Tracks
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-[12px]">
            <div className="rounded-[6px] border border-[var(--line)] bg-[var(--surface-2)] p-3 space-y-1">
              <div className="font-mono text-[11.5px] font-semibold text-[var(--accent)]">
                Halo {meta.halo_version}
              </div>
              <p className="m-0 text-[var(--ink-secondary)] leading-[18px]">
                Pinned commit <code className="font-mono">{meta.halo_base_commit.slice(0, 10)}</code> ({meta.halo_core_modifications} core edits). Ran Stage-1 LoRA SFT (<code className="font-mono">{meta.submitted_final_model}</code>), Stage-2 <code className="font-mono">OfflineGRPO</code>, rank-16 Patch Judge SFT, and <code className="font-mono">WhiteCircleScorer</code>.
              </p>
            </div>

            <div className="rounded-[6px] border border-[var(--line)] bg-[var(--surface-2)] p-3 space-y-1">
              <div className="font-mono text-[11.5px] font-semibold text-[var(--amber)]">
                White Circle ({totalCompletedChecks.toLocaleString()} checks)
              </div>
              <p className="m-0 text-[var(--ink-secondary)] leading-[18px]">
                <code className="font-mono">{wcTotals.dec6_full_test_passing_episodes_audited.toLocaleString()}</code> Stage-1 full-episode checks + <code className="font-mono">{wcTotals.primary_rollout_branches_audited.toLocaleString()}</code> Stage-2 3-call RL trajectory checks across {wcConfig.num_policies} policies (192 quota-cap API errors excluded).
              </p>
            </div>

            <div className="rounded-[6px] border border-[var(--line)] bg-[var(--surface-2)] p-3 space-y-1">
              <div className="font-mono text-[11.5px] font-semibold text-[var(--emerald)]">
                Modal ({hw.gpu})
              </div>
              <p className="m-0 text-[var(--ink-secondary)] leading-[18px]">
                <code className="font-mono">USD {ledger.credits_used_total_usd.toFixed(2)}</code> of <code className="font-mono">USD {ledger.credits_granted_usd.toFixed(2)}</code> partner credits used (<code className="font-mono">USD {ledger.out_of_pocket_billed_usd.toFixed(2)}</code> OOP), including <code className="font-mono">USD {b200.verified_modal_billed_usd.toFixed(2)}</code> 4,608-branch 5-LoRA sweep at <code className="font-mono">{b200.peak_throughput_tok_s.toLocaleString()} tok/s</code> and <code className="font-mono">USD {pjPipe.verified_modal_billed_usd.toFixed(2)}</code> co-served Patch Judge.
              </p>
            </div>

            <div className="rounded-[6px] border border-[var(--line)] bg-[var(--surface-2)] p-3 space-y-1">
              <div className="font-mono text-[11.5px] font-semibold text-[var(--accent)]">
                Lovable
              </div>
              <p className="m-0 text-[var(--ink-secondary)] leading-[18px]">
                GitHub-synced, natively refined and hosted public developer studio combining the paired Agent Debugger, 40-diff Beat the Patch Judge workbench, browser-local Run &amp; OfflineGRPO Doctor, and WebCrypto SHA-256 Artifact Verifier.
              </p>
            </div>

            <div className="rounded-[6px] border border-[var(--line)] bg-[var(--surface-2)] p-3 space-y-1">
              <div className="font-mono text-[11.5px] font-semibold text-[var(--cyan)]">
                Local DGX Sparks
              </div>
              <p className="m-0 text-[var(--ink-secondary)] leading-[18px]">
                Executed {freshTotalRuns.toLocaleString()} blind <code className="font-mono">fresh300</code> episodes ({freshSwErrors} harness errors) and {pracTotalEpisodes.toLocaleString()} canonical <code className="font-mono">Practice 270</code> episodes locally in dual-container Docker sandboxes at <code className="font-mono">USD 0.00</code> cloud cost.
              </p>
            </div>

            <div className="rounded-[6px] border border-[var(--line)] bg-[var(--surface-2)] p-3 space-y-1">
              <div className="font-mono text-[11.5px] font-semibold text-[var(--ink)]">
                Coding Agents
              </div>
              <p className="m-0 text-[var(--ink-secondary)] leading-[18px]">
                Claude Code audited statistical pairing, <code className="font-mono">quantile_norm</code> invariants, and 3-layer transcript redaction; Antigravity engineered the Forensic Graphite debugging studio and SHA-256 verification suite.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
