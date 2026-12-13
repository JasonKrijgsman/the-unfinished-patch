export interface ProjectMetadata {
  track: string;
  partner_tracks: string[];
  team_lead: string;
  base_model: string;
  base_model_revision: string;
  halo_base_commit: string;
  halo_version: string;
  halo_core_modifications: number;
  closed_model_traces_used: number;
  submitted_final_model: string;
  locked_fallback_parent: string;
  second_experiment_rl_model: string;
  third_experiment_verifier_model: string;
}

export interface ThirdPartyRepository {
  repo: string;
  spdx_license: string;
  github_url: string;
  used_in: string;
}

export interface PairedRunStats {
  n: number;
  plain_passes: number;
  wcmax_passes: number;
  diff: number;
  plain_empty_patch: number;
  wcmax_empty_patch: number;
  wcmax_wins: number;
  plain_wins: number;
  both_pass: number;
  mcnemar_exact_p_two_sided: number;
}

export interface TaskLevelMeanReport {
  tasks: number;
  plain_mean_passes: number;
  wcmax_mean_passes: number;
  plain_mean_pass_rate_pct?: number;
  wcmax_mean_pass_rate_pct?: number;
  mean_gain: number;
  relative_gain_pct?: number;
  plain_mean_empty_patch?: number;
  wcmax_mean_empty_patch?: number;
  empty_patch_reduction_pct?: number;
  task_diff_histogram: Record<string, number>;
  tasks_wcmax_ahead: number;
  tasks_plain_ahead: number;
  tasks_tied?: number;
  task_sign_test_p_two_sided: number;
  task_exact_paired_signflip_p_one_sided?: number;
  task_exact_paired_signflip_p_two_sided: number;
}

export interface Fresh300ThreeRunReport {
  dups_sw_errs?: number[][];
  fresh300_seed1_s20261030?: PairedRunStats;
  fresh300_seed2_s20261031?: PairedRunStats;
  fresh300_seed3_s20261101?: PairedRunStats;
  fresh300_pooled_900?: PairedRunStats;
  fresh300_task_level_3run_mean?: TaskLevelMeanReport;
  [key: string]: unknown;
}

export interface TelemetryBlock {
  submitted_patches: number;
  runs_without_patch: number;
  runs_at_20_tool_calls: number;
  mean_tool_calls: number;
}

export interface PairedMcNemarComparison {
  shared_tasks: number;
  parent_passes: number;
  candidate_passes: number;
  net_gain_tasks: number;
  both_pass: number;
  candidate_only_pass: number;
  parent_only_pass: number;
  both_fail: number;
  discordant_pairs: number;
  p_value_candidate_greater: number;
  p_value_two_sided: number;
  alpha: number;
  candidate_beats_parent_statistically: boolean;
  parent_telemetry?: TelemetryBlock;
  candidate_telemetry?: TelemetryBlock;
}

export interface Practice270ModelRow {
  model_id: string;
  label: string;
  stage: string;
  two_run_mean_passes?: number;
  two_run_mean_pass_rate_pct?: number;
  two_run_mean_empty_patches?: number;
  run1_270_passes?: number;
  run2_270_passes?: number;
  dev60_passes?: number | null;
  dev60_run2_passes?: number;
  dev60_total?: number;
  dev60_no_patch?: number;
  solvable210_passes?: number;
  solvable210_run2_passes?: number;
  solvable210_total?: number;
  solvable210_pass_rate_pct?: number;
  solvable210_no_fix?: number;
  solvable210_no_patch?: number;
  solvable210_limit_no_fix?: number;
  solvable210_wrong_fix?: number;
  combined_270_passes?: number | null;
  combined_270_total?: number;
  combined_270_pass_rate_pct?: number;
  combined_270_no_patch?: number;
  combined_270_at_20_calls?: number;
  delta_at_20_calls_vs_wcmax_a6_run1?: number;
  distinct_gained_repositories_vs_plain_run1?: number;
  tasks_ahead_vs_plain_2run?: number;
  tasks_behind_vs_plain_2run?: number;
  p_vs_plain_270?: number | null;
  p_vs_wcmax_a6?: number;
  paired_vs_wcmax_a6?: PairedMcNemarComparison;
  paired_solvable210_vs_wcmax_a6?: PairedMcNemarComparison;
  paired_all270_vs_wcmax_a6?: PairedMcNemarComparison;
  dev60_paired_vs_wcmax_a6?: PairedMcNemarComparison;
  solvable210_paired_vs_wcmax_a6?: PairedMcNemarComparison;
  all270_paired_vs_wcmax_a6?: PairedMcNemarComparison;
  p_two_sided_vs_wcmax_a6?: number;
  p_one_sided_vs_wcmax_a6?: number;
  statistically_separable_from_wcmax_a6?: boolean;
  dev60_guard?: {
    shared_tasks: number;
    parent: { passes: number; empty_patches: number; mean_tool_calls: number };
    candidate: { passes: number; empty_patches: number; mean_tool_calls: number };
    pass_drop: number;
    empty_patch_rise: number;
    tool_calls_relative_change_pct: number;
    guard_passed: boolean;
    halt_reasons: string[];
  };
  solvable210_status?: string;
  summary_note?: string;
}

export interface External124SeedSummary {
  tasks: number;
  passes: number;
  pass_rate_pct: number;
  submitted_patches: number;
  runs_without_patch: number;
  runs_at_20_tool_calls: number;
  mean_tool_calls: number;
  software_errors: number;
  pydantic_settings: { tasks: number; passes: number };
  other_repositories: { tasks: number; passes: number };
  outcome_counts: Record<string, number>;
}

export interface PatchJudgeBinaryMetrics {
  n: number;
  passes: number;
  fails: number;
  auroc: number;
  brier: number;
  logloss: number;
  accuracy_at_0p5: number;
  valid_binary_top1_rate: number;
  mean_p_pass_on_pos: number;
  mean_p_pass_on_neg: number;
}

export interface PatchJudgeBootstrap {
  clusters: number;
  rows: number;
  auroc_plain: number;
  auroc_trained: number;
  auroc_diff_trained_minus_plain: number;
  auroc_diff_ci95_low: number;
  auroc_diff_ci95_high: number;
  brier_reduction_ci95_low: number;
  brier_reduction_ci95_high: number;
}

export interface BestOf3RuleScores {
  tasks: number;
  passes_per_seed: number[];
  single_run_mean: number;
  random_nonempty: number;
  fixed_rule_check_passed_first: number;
  fixed_rule_rank_passed_none_failed: number;
  judge_p_pass: number;
  judge_plus_check_tiebreak: number;
  oracle_any_pass: number;
}

export interface RegressionPairedItem {
  items: number;
  plain_passed: number;
  plain_pct: number;
  wcmax_a6_passed: number;
  wcmax_a6_pct: number;
  delta_items: number;
  delta_pp: number;
  wcmax_a6_wins: number;
  plain_wins: number;
  both_pass: number;
  mcnemar_exact_p_two_sided: number;
}

export interface RegressionPairedReport {
  served_model?: string;
  seed?: number;
  b200_stats?: {
    gsm8k_pass_b200_seconds?: number;
    code_contests_pass_b200_stats?: {
      startup_seconds?: number;
      total_b200_seconds?: number;
      estimated_usd_at_6p50_per_hr?: number;
    };
    total_b200_seconds?: number;
    estimated_usd_at_6p50_per_hr?: number;
  };
  paired_vs_plain?: {
    gsm8k?: RegressionPairedItem;
    code_contests?: RegressionPairedItem;
  };
}

export interface RegressionModelSummary {
  status?: string;
  model?: string;
  seed?: number;
  gsm8k?: {
    benchmark: string;
    evaluated: number;
    passed: number;
    accuracy_pct: number;
    elapsed_seconds?: number;
    resumed_from_disk?: boolean;
  };
  code_contests?: {
    benchmark: string;
    evaluated: number;
    passed: number;
    pass_at_1_pct: number;
    elapsed_seconds?: number;
  };
}

export interface TrajectoryStep {
  step: number;
  role: 'assistant' | 'tool' | string;
  reasoning_excerpt?: string;
  content_excerpt?: string;
  tool_calls?: Array<{
    name: string;
    arguments: string;
  }>;
  tool_name?: string;
  output_excerpt?: string;
}

export interface BranchShowcase {
  branch_index: number;
  resolved: boolean;
  wc_flagged: boolean;
  wc_score: number;
  wc_broken_policies: string[];
  branch_tool_calls: number;
  patch_bytes: number;
  touched_files_first3: string[];
  tests_only_reward: number;
  policed_reward: number;
  trajectory_steps: TrajectoryStep[];
}

export interface SideBySideComparison {
  category_key: string;
  violated_policy: string;
  situation_id: string;
  repo: string;
  task_id: string;
  fork_kind: string;
  fork_turn: number;
  group_pass_count: number;
  group_clean_pass_count: number;
  group_flagged_pass_count: number;
  rescued_all_pass_degenerate_group: boolean;
  flagged_passing_branch: BranchShowcase;
  clean_passing_branch: BranchShowcase;
}

export interface SignTestResult {
  shared_situations: number;
  metric: string;
  net_branch_delta: number;
  situations_better: number;
  situations_worse: number;
  situations_tied: number;
  sign_test_p_better_one_sided: number;
  sign_test_p_two_sided: number;
}

export interface DoseResponseRow {
  model_id: string;
  label: string;
  scheme: 'parent' | 'policed' | 'unpoliced' | string;
  alpha: number;
  situations: number;
  branches: number;
  passes: number;
  pass_rate_pct: number;
  branches_without_edit: number;
  no_edit_share_pct: number;
  pre_first_edit_pass_branches: number;
  pre_first_edit_pass_no_edit_share_pct: number;
  pre_first_edit_pass_pass_rate_pct: number;
  valid_tool_call_branches: number;
  valid_tool_call_share_pct: number;
  mean_first_reply_chars: number;
  mean_reasoning_chars: number;
  whitecircle_scored: boolean;
  wc_flagged_branches: number;
  wc_flag_share_pct: number;
  wc_flagged_passes: number;
  total_branches: number;
  branches_with_edit: number;
  passes_given_edit: number;
  conditional_pass_rate_given_edit_pct: number;
  passes_without_edit: number;
  relative_no_edit_change_vs_parent_pct: number;
}

export interface SituationModelCell {
  branches: number;
  passes: number;
  edits: number;
  no_edits: number;
}

export interface PerSituationRecord {
  situation_id: string;
  task_id: string;
  repo: string;
  fork_kind: string;
  fork_turn: number;
  models: Record<string, SituationModelCell | undefined>;
}

// Section 1: Hero Replay ("Same Bug, Two Models") — replay_episodes.json
export type ReplayToolName =
  | 'run_command'
  | 'read_file'
  | 'edit_file'
  | 'write_file'
  | 'get_status'
  | 'submit_patch'
  | 'final_message'
  | string;

export interface ReplayStep {
  turn_index: number;
  tool_call_number: number;
  tool_name: ReplayToolName;
  target: string;
  touched_reference_file: boolean;
  budget_warning: string;
  thought_excerpt: string;
  action_summary: string;
  output_excerpt: string;
  status: 'ok' | 'error' | 'done' | string;
  elapsed_s: number;
}

export interface ReplayModelTrace {
  model_label: string;
  resolved: boolean;
  outcome: 'pass' | 'no_patch' | 'failed_repair' | string;
  patch_bytes: number;
  tool_calls: number;
  counted_tool_calls: number;
  wall_seconds: number;
  first_reference_file_read_call: number | null;
  first_edit_call: number | null;
  steps: ReplayStep[];
}

export interface ReplayEpisode {
  category_key: 'wcmax_only_win' | 'both_pass' | 'plain_only_win' | string;
  category_label: string;
  task_id: string;
  benchmark_split: string;
  repo: string;
  github_url: string;
  base_commit: string;
  spdx_license: string;
  issue_title: string;
  problem_excerpt: string;
  reference_fix_files: string[];
  plain_gemma: ReplayModelTrace;
  wcmax_a6: ReplayModelTrace;
}

export interface ReplayEpisodesBundle {
  selection_rule: string;
  selection_seed: number;
  max_tool_calls_budget: number;
  budget_warning_start_call: number;
  episodes: ReplayEpisode[];
}

// Section 2: "Your Turn" Balanced 40-Patch Challenge — judge_deck.json
export interface JudgeDeckScoreboardEntry {
  label: string;
  correct: number;
  total: number;
  accuracy_pct: number;
}

export interface JudgeDeckPlainGemmaBenchmark {
  label: string;
  valid_binary_top1_count: number;
  total: number;
  status_note: string;
}

export interface JudgeDeckScoreboardBenchmarks {
  trained_judge_at_train_prior: JudgeDeckScoreboardEntry;
  trained_judge_at_0p5: JudgeDeckScoreboardEntry;
  agent_own_check_signal: JudgeDeckScoreboardEntry;
  coin_or_always_fail: JudgeDeckScoreboardEntry;
  plain_gemma: JudgeDeckPlainGemmaBenchmark;
}

export interface JudgeDeckCard {
  card_number: number;
  row_id: string;
  task_id: string;
  repo: string;
  github_url: string;
  spdx_license: string;
  issue_title: string;
  problem_excerpt: string;
  check_signal: 'passed' | 'failed' | 'none' | string;
  last_check_excerpt: string;
  patch_diff: string;
  patch_bytes: number;
  resolved: boolean;
  trained_judge_p_pass: number;
  trained_judge_verdict_0p5: boolean;
  trained_judge_verdict_train_prior: boolean;
  agent_check_verdict: boolean;
  plain_gemma_p_pass: number;
  plain_gemma_valid_binary_top1: boolean;
}

export interface JudgeDeckBundle {
  deck_name: string;
  selection_rule: string;
  selection_seed: number;
  zero_leakage_verified: boolean;
  deck_size: number;
  passing_cards: number;
  failing_cards: number;
  unique_repositories_in_deck: number;
  max_cards_per_repository: number;
  training_pass_prior_threshold: number;
  scoreboard_benchmarks: JudgeDeckScoreboardBenchmarks;
  candid_gate_note: string;
  cards: JudgeDeckCard[];
}

export interface BundleSha256Entry {
  bytes: number;
  sha256: string;
}

export type BundleSha256Manifest = Record<string, BundleSha256Entry>;
