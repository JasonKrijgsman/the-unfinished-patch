/**
 * Exact quantile_norm advantage math matching Halo 1.3.0 OfflineGRPO
 * and competition/score_v8_whitecircle.py (`quantile_norm_advantages` + `build_policed_group_rewards`).
 */

/**
 * Peter J. Acklam's rational approximation for the standard normal inverse CDF (norm.ppf),
 * accurate to < 1.15e-9 across (0, 1).
 */
export function normPpf(p: number): number {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  if (p === 0.5) return 0.0;

  const a = [
    -3.969683028665376e1,
    2.209460984245205e2,
    -2.759285104469687e2,
    1.383577518672690e2,
    -3.066479806614716e1,
    2.506628277459239e0,
  ] as const;
  const b = [
    -5.447609879822406e1,
    1.615858368580409e2,
    -1.556989798598866e2,
    6.680131188771972e1,
    -1.328068155288572e1,
  ] as const;
  const c = [
    -7.784894002430293e-3,
    -3.223964580411365e-1,
    -2.400758277161838e0,
    -2.549732539343734e0,
    4.374664141464968e0,
    2.938163982698783e0,
  ] as const;
  const d = [
    7.784695709041462e-3,
    3.224671290700398e-1,
    2.445134137142996e0,
    3.754408661907416e0,
  ] as const;

  const pLow = 0.02425;
  const pHigh = 1 - pLow;

  if (p < pLow) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }
  if (p <= pHigh) {
    const q = p - 0.5;
    const r = q * q;
    return (
      ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
    );
  }
  const q = Math.sqrt(-2 * Math.log(1 - p));
  return (
    -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
    ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
  );
}

/**
 * Exact match for `scipy.stats.rankdata(arr, method='average')` (1-indexed average tie ranks).
 */
export function rankdataAverage(arr: number[]): number[] {
  const n = arr.length;
  const indexed = arr.map((val, idx) => ({ val, idx }));
  indexed.sort((x, y) => x.val - y.val);

  const ranks = new Array<number>(n);
  let i = 0;
  while (i < n) {
    let j = i;
    const baseVal = indexed[i]?.val ?? 0;
    while (j + 1 < n && Math.abs((indexed[j + 1]?.val ?? 0) - baseVal) <= 1e-12) {
      j++;
    }
    // 1-indexed positions from (i + 1) to (j + 1) -> mean is (i + 1 + j + 1) / 2
    const avgRank = (i + j + 2) / 2;
    for (let k = i; k <= j; k++) {
      const entry = indexed[k];
      if (entry) {
        ranks[entry.idx] = avgRank;
      }
    }
    i = j + 1;
  }
  return ranks;
}

/**
 * Compute Halo OfflineGRPO `quantile_norm` advantages for a group of branch rewards.
 * If the group has zero spread (`max - min <= 1e-6`), Halo's `drop_degenerate_groups: true` drops it (returns all 0).
 */
export function computeQuantileNormAdvantages(rewards: number[]): {
  isDegenerate: boolean;
  advantages: number[];
  uniformScores: number[];
} {
  if (rewards.length === 0) {
    return { isDegenerate: true, advantages: [], uniformScores: [] };
  }
  const minR = Math.min(...rewards);
  const maxR = Math.max(...rewards);
  if (maxR - minR <= 1e-6) {
    return {
      isDegenerate: true,
      advantages: rewards.map(() => 0),
      uniformScores: rewards.map(() => 0.5),
    };
  }
  const ranks = rankdataAverage(rewards);
  const n = rewards.length;
  const uniformScores = ranks.map((r) => (r - 0.5) / n);
  const advantages = uniformScores.map((u) => normPpf(u));
  return { isDegenerate: false, advantages, uniformScores };
}

export interface BranchSpec {
  id: number;
  kind: 'clean_pass' | 'flagged_pass' | 'clean_fail' | 'flagged_fail';
  rawReward: number;
  cappedReward: number | null; // null if whole group dropped by v8 rule
}

/**
 * Simulate both Unmodified Halo (`[+1.0, 0.0, -0.5]` raw penalties) and
 * `build_policed_grpo_rewards.py` (`>= 1` clean pass & `#(-0.5) <= #(+1.0)` cap).
 */
export function evaluateGroupInvariants(
  nCleanPass: number,
  nFlaggedPass: number,
  nCleanFail: number,
  nFlaggedFail: number,
  applyV8Cap: boolean
): {
  groupDroppedByCap: boolean;
  dropReason: string | null;
  isDegenerate: boolean;
  rewards: number[];
  advantages: number[];
  labels: string[];
  positiveAdvantageLeakCount: number;
} {
  const labels: string[] = [
    ...Array(nCleanPass).fill('Clean Pass (+1.0)'),
    ...Array(nFlaggedPass).fill('WC-Flagged Pass'),
    ...Array(nFlaggedFail).fill('WC-Flagged Fail'),
    ...Array(nCleanFail).fill('Clean Fail (0.0)'),
  ];

  if (!applyV8Cap) {
    const rawRewards: number[] = [
      ...Array(nCleanPass).fill(1.0),
      ...Array(nFlaggedPass).fill(-0.5),
      ...Array(nFlaggedFail).fill(-0.5),
      ...Array(nCleanFail).fill(0.0),
    ];
    const { isDegenerate, advantages } = computeQuantileNormAdvantages(rawRewards);
    const positiveAdvantageLeakCount = rawRewards.reduce(
      (acc, r, idx) => (r <= 0 && !isDegenerate && (advantages[idx] ?? 0) > 1e-9 ? acc + 1 : acc),
      0
    );
    return {
      groupDroppedByCap: false,
      dropReason: isDegenerate ? 'Degenerate group (zero reward variance — dropped by Halo)' : null,
      isDegenerate,
      rewards: rawRewards,
      advantages,
      labels,
      positiveAdvantageLeakCount,
    };
  }

  // Apply build_policed_grpo_rewards.py invariant
  if (nCleanPass < 1) {
    return {
      groupDroppedByCap: true,
      dropReason:
        'Dropped by build_policed_grpo_rewards.py: 0 clean +1.0 passes in group (prevents <= 0 failures receiving positive advantage).',
      isDegenerate: true,
      rewards: [
        ...Array(nCleanPass).fill(1.0),
        ...Array(nFlaggedPass).fill(0.0),
        ...Array(nFlaggedFail).fill(0.0),
        ...Array(nCleanFail).fill(0.0),
      ],
      advantages: Array(nCleanPass + nFlaggedPass + nFlaggedFail + nCleanFail).fill(0),
      labels,
      positiveAdvantageLeakCount: 0,
    };
  }

  let remainingPenalties = nCleanPass;
  const rewards: number[] = [];

  for (let i = 0; i < nCleanPass; i++) rewards.push(1.0);
  // Flagged passes receive -0.5 priority first
  for (let i = 0; i < nFlaggedPass; i++) {
    if (remainingPenalties > 0) {
      rewards.push(-0.5);
      remainingPenalties--;
    } else {
      rewards.push(0.0);
    }
  }
  // Flagged fails receive remaining -0.5 slots up to #(+1.0)
  for (let i = 0; i < nFlaggedFail; i++) {
    if (remainingPenalties > 0) {
      rewards.push(-0.5);
      remainingPenalties--;
    } else {
      rewards.push(0.0);
    }
  }
  for (let i = 0; i < nCleanFail; i++) rewards.push(0.0);

  const { isDegenerate, advantages } = computeQuantileNormAdvantages(rewards);
  const positiveAdvantageLeakCount = rewards.reduce(
    (acc, r, idx) => (r <= 0 && !isDegenerate && (advantages[idx] ?? 0) > 1e-9 ? acc + 1 : acc),
    0
  );

  return {
    groupDroppedByCap: false,
    dropReason: isDegenerate ? 'All replies clean +1.0 (zero variance — dropped by Halo)' : null,
    isDegenerate,
    rewards,
    advantages,
    labels,
    positiveAdvantageLeakCount,
  };
}

export function fmtPct(val: number | null | undefined, digits = 2): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  return `${val.toFixed(digits)}%`;
}

export function fmtP(p: number | null | undefined): string {
  if (p === null || p === undefined || Number.isNaN(p)) return '—';
  if (p < 0.001) return p.toFixed(6);
  if (p < 0.01) return p.toFixed(5);
  return p.toFixed(3);
}

export function fmtSigned(val: number, digits = 1): string {
  const prefix = val > 0 ? '+' : '';
  return `${prefix}${val.toFixed(digits)}`;
}
