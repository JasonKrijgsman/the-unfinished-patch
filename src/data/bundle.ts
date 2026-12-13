import leaderboardMetricsRaw from './leaderboard_metrics.json';
import stepcFactorialRaw from './stepc_2x2_factorial.json';
import whitecircleFindingsRaw from './whitecircle_policy_findings.json';
import modalTelemetryRaw from './modal_b200_telemetry.json';
import failureTaxonomyRaw from './failure_taxonomy.json';
import replayEpisodesRaw from './replay_episodes.json';
import judgeDeckRaw from './judge_deck.json';
import bundleSha256ManifestRaw from './bundle_sha256_manifest.json';
import type {
  ProjectMetadata,
  ThirdPartyRepository,
  TaskLevelMeanReport,
  Fresh300ThreeRunReport,
  RegressionModelSummary,
  RegressionPairedReport,
  Practice270ModelRow,
  External124SeedSummary,
  DoseResponseRow,
  PerSituationRecord,
  SideBySideComparison,
  ReplayEpisodesBundle,
  JudgeDeckBundle,
  BundleSha256Manifest,
} from '../types/data';

export type {
  ProjectMetadata,
  ThirdPartyRepository,
  ReplayEpisodesBundle,
  JudgeDeckBundle,
  BundleSha256Manifest,
} from '../types/data';

export const leaderboardMetrics = leaderboardMetricsRaw as Omit<
  typeof leaderboardMetricsRaw,
  | 'project_metadata'
  | 'third_party_repositories'
  | 'preregistered_fresh300_benchmark'
  | 'general_capability_regressions'
  | 'practice_270_unseen_repos'
  | 'blind_external124_3seed'
> & {
  project_metadata: ProjectMetadata;
  third_party_repositories: ThirdPartyRepository[];
  preregistered_fresh300_benchmark: Omit<
    typeof leaderboardMetricsRaw.preregistered_fresh300_benchmark,
    'two_run_paired_report' | 'three_run_paired_report'
  > & {
    two_run_paired_report: Omit<
      typeof leaderboardMetricsRaw.preregistered_fresh300_benchmark.two_run_paired_report,
      'fresh300_task_level_2run_mean'
    > & {
      fresh300_task_level_2run_mean: TaskLevelMeanReport;
    };
    three_run_paired_report: Fresh300ThreeRunReport | null;
  };
  practice_270_unseen_repos: Omit<typeof leaderboardMetricsRaw.practice_270_unseen_repos, 'models'> & {
    models: Practice270ModelRow[];
  };
  blind_external124_3seed: Omit<
    typeof leaderboardMetricsRaw.blind_external124_3seed,
    'plain_gemma_26b_a4b' | 'wcmax_a6_sft_transfer'
  > & {
    plain_gemma_26b_a4b: Omit<typeof leaderboardMetricsRaw.blind_external124_3seed.plain_gemma_26b_a4b, 'per_seed'> & {
      per_seed: Record<string, External124SeedSummary>;
    };
    wcmax_a6_sft_transfer: Omit<
      typeof leaderboardMetricsRaw.blind_external124_3seed.wcmax_a6_sft_transfer,
      'per_seed'
    > & {
      per_seed: Record<string, External124SeedSummary>;
    };
  };
  general_capability_regressions: {
    plain_gemma_26b_a4b: RegressionModelSummary;
    locked_final_candidate: RegressionModelSummary | null;
    paired_vs_plain: RegressionPairedReport | null;
  };
};

export const stepcFactorial = stepcFactorialRaw as Omit<
  typeof stepcFactorialRaw,
  'dose_response_table' | 'per_situation_results'
> & {
  dose_response_table: DoseResponseRow[];
  per_situation_results: PerSituationRecord[];
};

export const whitecircleFindings = whitecircleFindingsRaw as Omit<
  typeof whitecircleFindingsRaw,
  'side_by_side_branch_comparisons'
> & {
  side_by_side_branch_comparisons: SideBySideComparison[];
};

export const modalTelemetry = modalTelemetryRaw;
export const failureTaxonomy = failureTaxonomyRaw;
export const replayEpisodes = replayEpisodesRaw as ReplayEpisodesBundle;
export const judgeDeck = judgeDeckRaw as JudgeDeckBundle;
export const bundleSha256Manifest = bundleSha256ManifestRaw as BundleSha256Manifest;

export type SectionId = 'hero' | 'your-turn' | 'evaluate-runs' | 'writeup' | 'all-results';
export type TabId = 'executive' | 'factorial' | 'whitecircle' | 'modal-b200' | 'reproduce';
