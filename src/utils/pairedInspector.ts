export interface PairedOutcomeRow {
  task_id: string;
  group_id: string;
  seed: string;
  base: 0 | 1;
  trained: 0 | 1;
}

export interface SeedBreakdown {
  seed: string;
  rows: number;
  basePasses: number;
  trainedPasses: number;
  baseRatePct: number;
  trainedRatePct: number;
  deltaPp: number;
  recovered: number;
  regressed: number;
}

export interface PairedAnalysisResult {
  matchedRows: number;
  distinctTasks: number;
  distinctGroups: number;
  distinctSeeds: number;
  unequalSeedCountsWarning: boolean;
  repeatedTasksAcrossSeeds: boolean;
  basePasses: number;
  trainedPasses: number;
  baseRatePct: number;
  trainedRatePct: number;
  absoluteImprovementPp: number;
  relativeImprovementPct: number | null;
  bothPassed: PairedOutcomeRow[];
  bothFailed: PairedOutcomeRow[];
  recovered: PairedOutcomeRow[];
  regressed: PairedOutcomeRow[];
  perSeed: SeedBreakdown[];
}

export const SYNTHETIC_TUTORIAL_CSV = `task_id,group_id,seed,base,trained
T001,R001,1,0,1
T002,R002,1,1,1
T003,R003,1,1,0
T004,R004,1,0,0
T005,R005,1,0,1
T006,R006,1,0,0`;

const MAX_INPUT_CHARS = 2_000_000;
const MAX_ROWS = 25_000;

function parseBinary(val: unknown, rowLabel: string, fieldName: string): 0 | 1 {
  if (val === 0 || val === '0' || val === false || val === 'false') return 0;
  if (val === 1 || val === '1' || val === true || val === 'true') return 1;
  throw new Error(`${rowLabel}: '${fieldName}' must be binary 0 or 1 (received '${String(val)}').`);
}

export function parsePairedInput(rawInput: string): PairedOutcomeRow[] {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new Error('Input is empty. Paste CSV or JSON with task_id, group_id, seed, base, and trained.');
  }
  if (trimmed.length > MAX_INPUT_CHARS) {
    throw new Error(`Input exceeds browser safety limit (${MAX_INPUT_CHARS.toLocaleString()} characters).`);
  }

  let rawRows: Array<Record<string, unknown>> = [];

  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch (err) {
      throw new Error(`Invalid JSON syntax: ${err instanceof Error ? err.message : String(err)}`);
    }
    if (Array.isArray(parsed)) {
      rawRows = parsed as Array<Record<string, unknown>>;
    } else if (
      parsed &&
      typeof parsed === 'object' &&
      Array.isArray((parsed as Record<string, unknown>)['rows'])
    ) {
      rawRows = (parsed as { rows: Array<Record<string, unknown>> }).rows;
    } else {
      throw new Error('JSON input must be an array of row objects or { "rows": [...] }.');
    }
  } else {
    const lines = trimmed
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0 && !l.startsWith('#'));
    if (lines.length < 2) {
      throw new Error('CSV input requires a header row and at least one data row.');
    }
    const headers = (lines[0] ?? '').split(',').map((h) => h.trim().toLowerCase());
    const required = ['task_id', 'group_id', 'seed', 'base', 'trained'];
    for (const req of required) {
      if (!headers.includes(req)) {
        throw new Error(`Missing required CSV header '${req}'. Expected: task_id,group_id,seed,base,trained`);
      }
    }
    for (let i = 1; i < lines.length; i++) {
      const cols = (lines[i] ?? '').split(',').map((c) => c.trim());
      if (cols.length !== headers.length) {
        throw new Error(`Row ${i + 1}: expected ${headers.length} columns, found ${cols.length}.`);
      }
      const obj: Record<string, unknown> = {};
      headers.forEach((h, idx) => {
        obj[h] = cols[idx];
      });
      rawRows.push(obj);
    }
  }

  if (rawRows.length === 0) {
    throw new Error('No evaluation rows found.');
  }
  if (rawRows.length > MAX_ROWS) {
    throw new Error(`Input has ${rawRows.length.toLocaleString()} rows (browser limit is ${MAX_ROWS.toLocaleString()}).`);
  }

  const seenTaskSeed = new Set<string>();
  const taskToGroup = new Map<string, string>();
  const validated: PairedOutcomeRow[] = [];

  rawRows.forEach((r, idx) => {
    const rowLabel = `Row ${idx + 1}`;
    if (!r || typeof r !== 'object') {
      throw new Error(`${rowLabel}: must be an object.`);
    }
    const task_id = String(r['task_id'] ?? '').trim();
    const group_id = String(r['group_id'] ?? '').trim();
    const seed = String(r['seed'] ?? '').trim();

    if (!task_id) throw new Error(`${rowLabel}: missing 'task_id'.`);
    if (!group_id) throw new Error(`${rowLabel}: missing 'group_id'.`);
    if (!seed) throw new Error(`${rowLabel}: missing 'seed'.`);

    const pairKey = `${task_id}:::${seed}`;
    if (seenTaskSeed.has(pairKey)) {
      throw new Error(`${rowLabel}: duplicate (task_id='${task_id}', seed='${seed}') pair.`);
    }
    seenTaskSeed.add(pairKey);

    const prevGroup = taskToGroup.get(task_id);
    if (prevGroup !== undefined && prevGroup !== group_id) {
      throw new Error(
        `${rowLabel}: inconsistent group_id for task '${task_id}' ('${prevGroup}' vs '${group_id}').`
      );
    }
    taskToGroup.set(task_id, group_id);

    const base = parseBinary(r['base'], rowLabel, 'base');
    const trained = parseBinary(r['trained'], rowLabel, 'trained');
    validated.push({ task_id, group_id, seed, base, trained });
  });

  return validated;
}

export function analyzePairedRuns(rows: PairedOutcomeRow[]): PairedAnalysisResult {
  const matchedRows = rows.length;
  const taskCounts = new Map<string, number>();
  const groups = new Set<string>();
  const bySeed = new Map<string, PairedOutcomeRow[]>();

  const bothPassed: PairedOutcomeRow[] = [];
  const bothFailed: PairedOutcomeRow[] = [];
  const recovered: PairedOutcomeRow[] = [];
  const regressed: PairedOutcomeRow[] = [];

  let basePasses = 0;
  let trainedPasses = 0;

  for (const row of rows) {
    taskCounts.set(row.task_id, (taskCounts.get(row.task_id) ?? 0) + 1);
    groups.add(row.group_id);
    const arr = bySeed.get(row.seed) ?? [];
    arr.push(row);
    bySeed.set(row.seed, arr);

    basePasses += row.base;
    trainedPasses += row.trained;

    if (row.base === 1 && row.trained === 1) bothPassed.push(row);
    else if (row.base === 0 && row.trained === 0) bothFailed.push(row);
    else if (row.base === 0 && row.trained === 1) recovered.push(row);
    else regressed.push(row);
  }

  const countsArr = Array.from(taskCounts.values());
  const minRep = Math.min(...countsArr);
  const maxRep = Math.max(...countsArr);

  const baseRatePct = (100 * basePasses) / matchedRows;
  const trainedRatePct = (100 * trainedPasses) / matchedRows;
  const absoluteImprovementPp = trainedRatePct - baseRatePct;
  const relativeImprovementPct =
    basePasses > 0 ? (100 * (trainedPasses - basePasses)) / basePasses : null;

  const perSeed: SeedBreakdown[] = Array.from(bySeed.entries())
    .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
    .map(([seed, sRows]) => {
      const bPass = sRows.reduce((acc, x) => acc + x.base, 0);
      const tPass = sRows.reduce((acc, x) => acc + x.trained, 0);
      const bPct = (100 * bPass) / sRows.length;
      const tPct = (100 * tPass) / sRows.length;
      return {
        seed,
        rows: sRows.length,
        basePasses: bPass,
        trainedPasses: tPass,
        baseRatePct: bPct,
        trainedRatePct: tPct,
        deltaPp: tPct - bPct,
        recovered: sRows.filter((x) => x.base === 0 && x.trained === 1).length,
        regressed: sRows.filter((x) => x.base === 1 && x.trained === 0).length,
      };
    });

  return {
    matchedRows,
    distinctTasks: taskCounts.size,
    distinctGroups: groups.size,
    distinctSeeds: bySeed.size,
    unequalSeedCountsWarning: minRep !== maxRep,
    repeatedTasksAcrossSeeds: maxRep > 1,
    basePasses,
    trainedPasses,
    baseRatePct,
    trainedRatePct,
    absoluteImprovementPp,
    relativeImprovementPct,
    bothPassed,
    bothFailed,
    recovered,
    regressed,
    perSeed,
  };
}

export function formatMarkdownSummary(res: PairedAnalysisResult, isSyntheticTutorial: boolean): string {
  const relStr =
    res.relativeImprovementPct === null
      ? 'undefined (base passes = 0)'
      : `${res.relativeImprovementPct >= 0 ? '+' : ''}${res.relativeImprovementPct.toFixed(2)}%`;
  const signPp = res.absoluteImprovementPp >= 0 ? '+' : '';
  const lines = [
    `### Paired Run Evaluation Summary${isSyntheticTutorial ? ' (Synthetic Tutorial Fixture)' : ''}`,
    '',
    `- Matched rows: \`${res.matchedRows}\` (\`${res.distinctTasks}\` tasks across \`${res.distinctGroups}\` independent groups, \`${res.distinctSeeds}\` seed(s))`,
    `- Base success rate: \`${res.basePasses}/${res.matchedRows}\` (\`${res.baseRatePct.toFixed(2)}%\`)`,
    `- Trained success rate: \`${res.trainedPasses}/${res.matchedRows}\` (\`${res.trainedRatePct.toFixed(2)}%\`)`,
    `- Absolute difference: \`${signPp}${res.absoluteImprovementPp.toFixed(2)} pp\` (relative: \`${relStr}\`)`,
    `- Outcome matrix: \`${res.recovered.length}\` recovered, \`${res.regressed.length}\` regressed, \`${res.bothPassed.length}\` both pass, \`${res.bothFailed.length}\` both fail`,
    '',
    '> Note: Repeated seeds evaluate the same underlying tasks and repositories. Row counts are not independent sample counts.',
  ];
  return lines.join('\n');
}
