import React, { useMemo, useState } from "react";
import {
  ShieldCheck,
  Upload,
  Trash2,
  Copy,
  Check,
  Download,
  AlertTriangle,
  CheckCircle2,
  Info,
  Shield,
} from "lucide-react";
import {
  SYNTHETIC_TUTORIAL_CSV,
  analyzePairedRuns,
  formatMarkdownSummary,
  parsePairedInput,
  type PairedOutcomeRow,
} from "@/utils/pairedInspector";
import {
  computeQuantileNormAdvantages,
  evaluateGroupInvariants,
  fmtP,
} from "@/utils/math";
import {
  leaderboardMetrics,
  stepcFactorial,
  whitecircleFindings,
} from "@/data/bundle";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useStudio } from "./StudioContext";

type MatrixCellKey = "bothFailed" | "recovered" | "regressed" | "bothPassed";
type InputProvenance = "synthetic_demo" | "edited_demo" | "user_supplied";

const CLUSTER_PSEUDOREPLICATION_DEMO_CSV = `task_id,group_id,seed,base,trained
T101,repo_a,1,0,1
T101,repo_a,2,0,1
T102,repo_a,1,0,1
T103,repo_b,1,1,1
T103,repo_b,2,1,1
T104,repo_c,1,1,0
T104,repo_c,2,1,0
T105,repo_d,1,0,0`;

function logGamma(z: number): number {
  const p = [
    0.99999999999980993,
    676.5203681218851,
    -1259.1392167224028,
    771.32342877765313,
    -176.61502916214059,
    12.507343278686905,
    -0.13857109526572012,
    9.9843695780195716e-6,
    1.5056327351493116e-7,
  ];
  if (z < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
  }
  const xBase = z - 1;
  let acc = p[0]!;
  for (let i = 1; i < p.length; i++) {
    acc += p[i]! / (xBase + i);
  }
  const t = xBase + 7.5;
  return 0.5 * Math.log(2 * Math.PI) + (xBase + 0.5) * Math.log(t) - t + Math.log(acc);
}

function logChoose(n: number, k: number): number {
  if (k < 0 || k > n) return -Infinity;
  if (k === 0 || k === n) return 0;
  return logGamma(n + 1) - logGamma(k + 1) - logGamma(n - k + 1);
}

/**
 * Numerically stable log-space exact two-sided binomial McNemar p-value
 * for discordant pair counts b (0 -> 1) and c (1 -> 0).
 * Verified: (0, 0) -> 1, (2, 1) -> 1, (5, 0) -> 0.0625.
 */
export function exactMcNemarTwoSided(b: number, c: number): number {
  const bInt = Math.max(0, Math.floor(b));
  const cInt = Math.max(0, Math.floor(c));
  const n = bInt + cInt;
  if (n === 0 || Math.abs(bInt - cInt) <= 1) return 1;

  const k = Math.min(bInt, cInt);
  if (k === 0 && n <= 1020) {
    return Math.min(1, Math.pow(2, 1 - n));
  }

  const maxLog = logChoose(n, k) - n * Math.LN2;
  let sumExp = 1;
  let logTerm = maxLog;
  for (let i = k - 1; i >= 0; i--) {
    logTerm += Math.log(i + 1) - Math.log(n - i);
    const diff = logTerm - maxLog;
    if (diff < -60) break;
    sumExp += Math.exp(diff);
  }

  const logTwoSided = Math.LN2 + maxLog + Math.log(sumExp);
  if (logTwoSided >= 0) return 1;
  return Math.min(1, Math.exp(logTwoSided));
}

function parseRewardVectorText(raw: string): {
  rewards: number[] | null;
  error: string | null;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { rewards: null, error: "Enter comma- or space-separated numbers, or a JSON array." };
  }

  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (!Array.isArray(parsed) || parsed.length === 0) {
        return { rewards: null, error: "JSON reward group must be a non-empty numerical array." };
      }
      const nums: number[] = [];
      for (let i = 0; i < parsed.length; i++) {
        const val = parsed[i];
        if (typeof val !== "number" || !Number.isFinite(val)) {
          return {
            rewards: null,
            error: `Element ${i + 1} ('${String(val)}') is not a finite number.`,
          };
        }
        nums.push(val);
      }
      if (nums.length > 64) {
        return { rewards: null, error: "Reward group size capped at 64 branches in UI." };
      }
      return { rewards: nums, error: null };
    } catch (err) {
      return {
        rewards: null,
        error: `Invalid JSON array: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  const tokens = trimmed.split(/[\s,]+/).filter(Boolean);
  if (tokens.length === 0) {
    return { rewards: null, error: "Enter at least one finite reward value." };
  }
  if (tokens.length > 64) {
    return { rewards: null, error: "Reward group size capped at 64 branches in UI." };
  }

  const nums: number[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const n = Number(tokens[i]);
    if (!Number.isFinite(n)) {
      return {
        rewards: null,
        error: `Token ${i + 1} ('${tokens[i]}') is not a valid finite number.`,
      };
    }
    nums.push(n);
  }
  return { rewards: nums, error: null };
}

function isStandardAlphabetValue(v: number): boolean {
  return (
    Math.abs(v - 1.0) < 1e-9 ||
    Math.abs(v - 0.0) < 1e-9 ||
    Math.abs(v + 0.5) < 1e-9
  );
}

const PairedRunInspectorTab: React.FC = () => {
  const [rawText, setRawText] = useState<string>(SYNTHETIC_TUTORIAL_CSV);
  const [provenance, setProvenance] = useState<InputProvenance>("synthetic_demo");
  const [manualSelectedCell, setManualSelectedCell] = useState<MatrixCellKey | null>(null);
  const [copiedMd, setCopiedMd] = useState<boolean>(false);
  const [copyMdFailed, setCopyMdFailed] = useState<boolean>(false);

  const parsed = useMemo(() => {
    if (!rawText.trim()) {
      return { rows: null as PairedOutcomeRow[] | null, error: null as string | null };
    }
    try {
      return { rows: parsePairedInput(rawText), error: null };
    } catch (err) {
      return {
        rows: null,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }, [rawText]);

  const analysis = useMemo(() => {
    if (!parsed.rows) return null;
    return analyzePairedRuns(parsed.rows);
  }, [parsed.rows]);

  // Default selected cell per spec: Regressed if nonzero, else Recovered, else Both Fail, else Both Pass
  const activeCell: MatrixCellKey = useMemo(() => {
    if (manualSelectedCell) return manualSelectedCell;
    if (!analysis) return "regressed";
    if (analysis.regressed.length) return "regressed";
    if (analysis.recovered.length) return "recovered";
    if (analysis.bothFailed.length) return "bothFailed";
    return "bothPassed";
  }, [analysis, manualSelectedCell]);

  const handleFileLoad = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === "string" ? reader.result : "";
      setRawText(content);
      setProvenance("user_supplied");
      setManualSelectedCell(null);
    };
    reader.readAsText(file);
  };

  const isSyntheticOrigin = provenance !== "user_supplied";

  const handleCopyMarkdown = async () => {
    if (!analysis) return;
    const md = formatMarkdownSummary(analysis, isSyntheticOrigin);
    try {
      await navigator.clipboard.writeText(md);
      setCopyMdFailed(false);
      setCopiedMd(true);
      window.setTimeout(() => setCopiedMd(false), 1600);
    } catch {
      setCopiedMd(false);
      setCopyMdFailed(true);
      window.setTimeout(() => setCopyMdFailed(false), 2000);
    }
  };

  const hasClusterReplication =
    Boolean(analysis) &&
    (analysis!.repeatedTasksAcrossSeeds || analysis!.distinctGroups < analysis!.matchedRows);

  const exactMcNemarP = useMemo(() => {
    if (!analysis) return 1;
    return exactMcNemarTwoSided(analysis.recovered.length, analysis.regressed.length);
  }, [analysis]);

  const handleExportJson = () => {
    if (!analysis) return;
    const payload = {
      provenance,
      synthetic_tutorial_example: isSyntheticOrigin,
      note: "Repeated seeds or multiple tasks per repository share underlying groups. Row counts are not independent sample counts.",
      matched_rows: analysis.matchedRows,
      distinct_tasks: analysis.distinctTasks,
      distinct_groups: analysis.distinctGroups,
      distinct_seeds: analysis.distinctSeeds,
      repeated_tasks_across_seeds: analysis.repeatedTasksAcrossSeeds,
      unequal_seed_counts_warning: analysis.unequalSeedCountsWarning,
      base_passes: analysis.basePasses,
      trained_passes: analysis.trainedPasses,
      base_rate_pct: Number(analysis.baseRatePct.toFixed(4)),
      trained_rate_pct: Number(analysis.trainedRatePct.toFixed(4)),
      absolute_improvement_pp: Number(analysis.absoluteImprovementPp.toFixed(4)),
      relative_improvement_pct:
        analysis.relativeImprovementPct === null
          ? null
          : Number(analysis.relativeImprovementPct.toFixed(4)),
      mcnemar_exact_p_two_sided: Number(exactMcNemarP.toPrecision(6)),
      mcnemar_is_descriptive_only: hasClusterReplication,
      matrix: {
        both_failed: analysis.bothFailed.length,
        recovered: analysis.recovered.length,
        regressed: analysis.regressed.length,
        both_passed: analysis.bothPassed.length,
        net_change: analysis.recovered.length - analysis.regressed.length,
      },
      per_seed: analysis.perSeed,
      changed_tasks: {
        recovered: analysis.recovered,
        regressed: analysis.regressed,
      },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "paired_run_summary.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredRows: PairedOutcomeRow[] = analysis ? analysis[activeCell] : [];

  const cellLabels: Record<MatrixCellKey, string> = {
    bothFailed: "Both Fail (Base 0 → Candidate 0)",
    recovered: "Recovered (Base 0 → Candidate 1)",
    regressed: "Regressed (Base 1 → Candidate 0)",
    bothPassed: "Both Pass (Base 1 → Candidate 1)",
  };

  const netDelta = analysis ? analysis.recovered.length - analysis.regressed.length : 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left 5 Columns: Local CSV/JSON Input & Dropzone */}
      <div className="lg:col-span-5 rounded-[8px] border border-[var(--line)] bg-[var(--surface-1)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-[13px] text-[var(--ink)]">
            Paired Evaluation Input
          </span>
          {provenance === "synthetic_demo" && (
            <span className="rounded-[4px] border border-[var(--amber)]/40 bg-[var(--amber-soft)] px-2 py-0.5 font-mono text-[10.5px] font-medium text-[var(--amber)]">
              Synthetic Format Demo — Drop CSV/JSON or Paste Below
            </span>
          )}
          {provenance === "edited_demo" && (
            <span className="rounded-[4px] border border-[var(--amber)]/40 bg-[var(--amber-soft)] px-2 py-0.5 font-mono text-[10.5px] font-medium text-[var(--amber)]">
              Edited synthetic demo
            </span>
          )}
          {provenance === "user_supplied" && rawText.trim().length > 0 && (
            <span className="rounded-[4px] border border-[var(--emerald)]/40 bg-[var(--emerald-soft)] px-2 py-0.5 font-mono text-[10.5px] font-medium text-[var(--emerald)]">
              User-supplied input
            </span>
          )}
        </div>

        {/* Local Privacy Statement right beside input */}
        <div className="flex items-center justify-between gap-2 rounded-[6px] border border-[var(--emerald)]/30 bg-[var(--emerald-soft)]/70 px-2.5 py-1.5 text-[11.5px] text-[var(--emerald)]">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            <span>Processed locally in this browser. Nothing is uploaded.</span>
          </span>

          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                className="inline-flex items-center gap-1 font-mono text-[10.5px] text-[var(--ink-secondary)] hover:text-[var(--ink)] underline"
              >
                <span>Schema</span>
                <Info className="h-3 w-3" />
              </button>
            </PopoverTrigger>
            <PopoverContent
              align="end"
              className="w-80 rounded-[8px] border border-[var(--line)] bg-[var(--surface-2)] p-3 text-[11.5px] text-[var(--ink)] shadow-none space-y-2"
            >
              <div className="font-semibold">Accepted CSV / JSON Schema</div>
              <pre className="m-0 rounded-[4px] bg-[var(--editor)] p-2 font-mono text-[10.5px] text-[var(--ink-secondary)] overflow-x-auto">
                {`task_id,group_id,seed,base,trained\nT001,repo_a,1,0,1`}
              </pre>
              <p className="m-0 text-[var(--ink-muted)] leading-[17px]">
                Also accepts JSON array of row objects or <code>{`{ "rows": [...] }`}</code>.{" "}
                <code>base</code> and <code>trained</code> accept strict binary{" "}
                <code>0/1</code> or <code>true/false</code>. Duplicate{" "}
                <code>(task_id, seed)</code> pairs are rejected.
              </p>
            </PopoverContent>
          </Popover>
        </div>

        {/* Dropzone + Textarea */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handleFileLoad(e.dataTransfer.files?.[0]);
          }}
          className="space-y-2"
        >
          <textarea
            aria-label="Paired evaluation CSV or JSON input"
            value={rawText}
            onChange={(e) => {
              const nextVal = e.target.value;
              setRawText(nextVal);
              setManualSelectedCell(null);
              if (!nextVal.trim()) {
                setProvenance("user_supplied");
              } else if (
                nextVal === SYNTHETIC_TUTORIAL_CSV ||
                nextVal === CLUSTER_PSEUDOREPLICATION_DEMO_CSV
              ) {
                setProvenance("synthetic_demo");
              } else if (provenance === "synthetic_demo" || provenance === "edited_demo") {
                setProvenance("edited_demo");
              } else {
                setProvenance("user_supplied");
              }
            }}
            rows={10}
            placeholder="task_id,group_id,seed,base,trained&#10;T001,R001,1,0,1"
            className="w-full rounded-[6px] border border-[var(--line)] bg-[var(--editor)] p-3 font-mono text-[12px] leading-[18px] text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="h-[30px] px-2.5 rounded-[6px] bg-[var(--accent)] text-[var(--canvas)] font-medium text-[12px] inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--accent-hover)]">
            <Upload className="h-3.5 w-3.5" />
            <span>Upload CSV / JSON</span>
            <input
              type="file"
              accept=".csv,.json,.txt"
              className="sr-only"
              onChange={(e) => {
                handleFileLoad(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>

          <button
            type="button"
            onClick={() => {
              setRawText(SYNTHETIC_TUTORIAL_CSV);
              setProvenance("synthetic_demo");
              setManualSelectedCell(null);
            }}
            className="h-[30px] px-2.5 rounded-[6px] border border-[var(--line)] bg-[var(--surface-2)] text-[12px] text-[var(--ink-secondary)] hover:border-[var(--accent)] hover:text-[var(--ink)]"
          >
            6-Row Demo
          </button>

          <button
            type="button"
            onClick={() => {
              setRawText(CLUSTER_PSEUDOREPLICATION_DEMO_CSV);
              setProvenance("synthetic_demo");
              setManualSelectedCell(null);
            }}
            className="h-[30px] px-2.5 rounded-[6px] border border-[var(--line)] bg-[var(--surface-2)] text-[12px] text-[var(--ink-secondary)] hover:border-[var(--amber)] hover:text-[var(--ink)]"
          >
            Cluster Warning Demo
          </button>

          <button
            type="button"
            disabled={!rawText}
            onClick={() => {
              setRawText("");
              setProvenance("user_supplied");
              setManualSelectedCell(null);
            }}
            className="h-[30px] px-2.5 rounded-[6px] border border-[var(--line)] bg-[var(--surface-2)] inline-flex items-center gap-1 text-[12px] text-[var(--ink-muted)] hover:border-[var(--rose)] hover:text-[var(--ink)] disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      {/* Right 7 Columns: 2x2 Matrix, Cluster Guard, Task Table & Exports */}
      <div className="lg:col-span-7 space-y-3.5">
        {parsed.error && (
          <div
            role="alert"
            className="rounded-[8px] border border-[var(--rose)]/45 bg-[var(--rose-soft)] p-3.5 font-mono text-[12px] text-[var(--rose)] flex items-start gap-2.5"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">Input Validation Error</div>
              <div className="mt-1 text-[var(--ink)]">{parsed.error}</div>
            </div>
          </div>
        )}

        {!parsed.error && !analysis && (
          <div className="rounded-[8px] border border-dashed border-[var(--line)] bg-[var(--surface-1)] p-8 text-center text-[13px] text-[var(--ink-muted)]">
            Drop a CSV or JSON evaluation file, paste rows on the left, or load a synthetic demo fixture.
          </div>
        )}

        {analysis && (
          <>
            {/* Summary Strip (keeps signed delta contributions) */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 font-mono tabular-nums">
              <div className="rounded-[6px] border border-[var(--line)] bg-[var(--surface-1)] p-2.5">
                <div className="text-[10.5px] text-[var(--ink-muted)]">Baseline Solved</div>
                <div className="mt-0.5 text-[14px] font-semibold text-[var(--ink)] whitespace-nowrap">
                  {analysis.basePasses.toLocaleString("en-US")} /{" "}
                  {analysis.matchedRows.toLocaleString("en-US")}
                </div>
                <div className="text-[11px] text-[var(--ink-muted)]">
                  {analysis.baseRatePct.toFixed(2)}%
                </div>
              </div>

              <div className="rounded-[6px] border border-[var(--line)] bg-[var(--surface-1)] p-2.5">
                <div className="text-[10.5px] text-[var(--ink-muted)]">Candidate Solved</div>
                <div className="mt-0.5 text-[14px] font-semibold text-[var(--ink)] whitespace-nowrap">
                  {analysis.trainedPasses.toLocaleString("en-US")} /{" "}
                  {analysis.matchedRows.toLocaleString("en-US")}
                </div>
                <div className="text-[11px] text-[var(--ink-muted)]">
                  {analysis.trainedRatePct.toFixed(2)}%
                </div>
              </div>

              <div className="rounded-[6px] border border-[var(--line)] bg-[var(--surface-1)] p-2.5">
                <div className="text-[10.5px] text-[var(--emerald)]">Recovered</div>
                <div className="mt-0.5 text-[14px] font-semibold text-[var(--emerald)] whitespace-nowrap">
                  +{analysis.recovered.length.toLocaleString("en-US")}
                </div>
                <div className="text-[11px] text-[var(--ink-muted)]">0 → 1</div>
              </div>

              <div className="rounded-[6px] border border-[var(--line)] bg-[var(--surface-1)] p-2.5">
                <div className="text-[10.5px] text-[var(--rose)]">Regressed</div>
                <div className="mt-0.5 text-[14px] font-semibold text-[var(--rose)] whitespace-nowrap">
                  −{analysis.regressed.length.toLocaleString("en-US")}
                </div>
                <div className="text-[11px] text-[var(--ink-muted)]">1 → 0</div>
              </div>

              <div className="rounded-[6px] border border-[var(--line)] bg-[var(--surface-1)] p-2.5 col-span-2 sm:col-span-1">
                <div className="text-[10.5px] text-[var(--ink-muted)]">Net Change</div>
                <div
                  className={`mt-0.5 text-[14px] font-semibold whitespace-nowrap ${
                    netDelta > 0
                      ? "text-[var(--emerald)]"
                      : netDelta < 0
                      ? "text-[var(--rose)]"
                      : "text-[var(--ink)]"
                  }`}
                >
                  {netDelta > 0
                    ? `+${netDelta.toLocaleString("en-US")}`
                    : netDelta < 0
                    ? `−${Math.abs(netDelta).toLocaleString("en-US")}`
                    : "0"}
                </div>
                <div className="text-[11px] text-[var(--ink-muted)] whitespace-nowrap">
                  {analysis.absoluteImprovementPp >= 0 ? "+" : ""}
                  {analysis.absoluteImprovementPp.toFixed(2)} pp
                </div>
              </div>
            </div>

            {/* Pseudo-Replication / Repeated Repository Cluster Warning */}
            {hasClusterReplication && (
              <div
                role="status"
                className="rounded-[8px] border border-[var(--amber)]/45 bg-[var(--amber-soft)] p-3 text-[12px] text-[var(--amber)] flex items-start gap-2.5"
              >
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-semibold">
                    Repeated repository/task observations (pseudo-replication warning)
                  </div>
                  <p className="m-0 text-[var(--ink-secondary)] leading-[18px]">
                    <strong className="font-mono text-[var(--ink)] tabular-nums">
                      {analysis.matchedRows.toLocaleString("en-US")}
                    </strong>{" "}
                    paired rows span{" "}
                    <strong className="font-mono text-[var(--ink)] tabular-nums">
                      {analysis.distinctGroups.toLocaleString("en-US")}
                    </strong>{" "}
                    distinct repository groups and{" "}
                    <strong className="font-mono text-[var(--ink)] tabular-nums">
                      {analysis.distinctTasks.toLocaleString("en-US")}
                    </strong>{" "}
                    tasks across{" "}
                    <strong className="font-mono text-[var(--ink)] tabular-nums">
                      {analysis.distinctSeeds.toLocaleString("en-US")}
                    </strong>{" "}
                    seed(s). Repeated observations may be correlated. Treating them as independent can overstate statistical evidence.
                  </p>
                </div>
              </div>
            )}

            {analysis.unequalSeedCountsWarning && (
              <div className="rounded-[6px] border border-[var(--amber)]/35 bg-[var(--amber-soft)]/60 px-3 py-2 font-mono text-[11.5px] text-[var(--amber)]">
                Warning: Tasks have unequal seed repetition counts; row-level rates are unevenly weighted.
              </div>
            )}

            {/* Clickable 2x2 Matrix (unsigned cell counts) */}
            <div className="rounded-[8px] border border-[var(--line)] bg-[var(--surface-1)] p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
                <span className="font-mono text-[var(--ink-muted)]">
                  Click any cell to filter the paired task table ({analysis.distinctGroups.toLocaleString("en-US")} repo groups · {analysis.distinctTasks.toLocaleString("en-US")} tasks)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyMarkdown()}
                    className="h-[28px] px-2.5 rounded-[6px] border border-[var(--line)] bg-[var(--surface-2)] inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--ink-secondary)] hover:border-[var(--accent)] hover:text-[var(--ink)]"
                  >
                    {copiedMd ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[var(--emerald)]" />
                        <span className="text-[var(--emerald)]">Copied</span>
                      </>
                    ) : copyMdFailed ? (
                      <span className="text-[var(--rose)]">Copy failed</span>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy Markdown</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="h-[28px] px-2.5 rounded-[6px] border border-[var(--line)] bg-[var(--surface-2)] inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--ink)] hover:border-[var(--accent)]"
                  >
                    <Download className="h-3.5 w-3.5 text-[var(--accent)]" />
                    <span>Export JSON</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {/* n00: Both Fail */}
                <button
                  type="button"
                  onClick={() => setManualSelectedCell("bothFailed")}
                  className={`rounded-[6px] border p-3 text-left ${
                    activeCell === "bothFailed"
                      ? "border-[var(--accent)] bg-[var(--surface-3)]"
                      : "border-[var(--line)] bg-[var(--surface-2)] hover:border-[var(--line-strong)]"
                  }`}
                >
                  <div className="font-mono text-[11px] text-[var(--ink-muted)]">
                    Baseline Fail · Candidate Fail
                  </div>
                  <div className="mt-1 font-mono text-xl font-semibold text-[var(--ink)] tabular-nums">
                    {analysis.bothFailed.length.toLocaleString("en-US")}
                  </div>
                  <div className="text-[12px] text-[var(--ink-secondary)]">Both Fail</div>
                </button>

                {/* n01: Recovered (unsigned count inside matrix cell) */}
                <button
                  type="button"
                  onClick={() => setManualSelectedCell("recovered")}
                  className={`rounded-[6px] border p-3 text-left ${
                    activeCell === "recovered"
                      ? "border-[var(--emerald)] bg-[var(--emerald-soft)]"
                      : "border-[var(--emerald)]/30 bg-[var(--emerald-soft)]/45 hover:border-[var(--emerald)]"
                  }`}
                >
                  <div className="font-mono text-[11px] text-[var(--emerald)]">
                    Baseline Fail · Candidate Pass
                  </div>
                  <div className="mt-1 font-mono text-xl font-semibold text-[var(--emerald)] tabular-nums">
                    {analysis.recovered.length.toLocaleString("en-US")}
                  </div>
                  <div className="text-[12px] font-medium text-[var(--ink)]">Recovered</div>
                </button>

                {/* n10: Regressed (unsigned count inside matrix cell) */}
                <button
                  type="button"
                  onClick={() => setManualSelectedCell("regressed")}
                  className={`rounded-[6px] border p-3 text-left ${
                    activeCell === "regressed"
                      ? "border-[var(--rose)] bg-[var(--rose-soft)]"
                      : "border-[var(--rose)]/30 bg-[var(--rose-soft)]/45 hover:border-[var(--rose)]"
                  }`}
                >
                  <div className="font-mono text-[11px] text-[var(--rose)]">
                    Baseline Pass · Candidate Fail
                  </div>
                  <div className="mt-1 font-mono text-xl font-semibold text-[var(--rose)] tabular-nums">
                    {analysis.regressed.length.toLocaleString("en-US")}
                  </div>
                  <div className="text-[12px] font-medium text-[var(--ink)]">Regressed</div>
                </button>

                {/* n11: Both Pass */}
                <button
                  type="button"
                  onClick={() => setManualSelectedCell("bothPassed")}
                  className={`rounded-[6px] border p-3 text-left ${
                    activeCell === "bothPassed"
                      ? "border-[var(--accent)] bg-[var(--surface-3)]"
                      : "border-[var(--line)] bg-[var(--surface-2)] hover:border-[var(--line-strong)]"
                  }`}
                >
                  <div className="font-mono text-[11px] text-[var(--ink-muted)]">
                    Baseline Pass · Candidate Pass
                  </div>
                  <div className="mt-1 font-mono text-xl font-semibold text-[var(--ink)] tabular-nums">
                    {analysis.bothPassed.length.toLocaleString("en-US")}
                  </div>
                  <div className="text-[12px] text-[var(--ink-secondary)]">Both Pass</div>
                </button>
              </div>

              {/* Data-derived Diagnostic Conclusion & Exact McNemar Card */}
              <div className="rounded-[6px] border border-[var(--line-subtle)] bg-[var(--surface-2)] px-3 py-2.5 text-[12px] space-y-1">
                <div className="font-medium text-[var(--ink)] tabular-nums">
                  Candidate recovered{" "}
                  <span className="font-mono text-[var(--emerald)]">
                    {analysis.recovered.length.toLocaleString("en-US")}
                  </span>{" "}
                  {analysis.recovered.length === 1 ? "task" : "tasks"} and regressed{" "}
                  <span className="font-mono text-[var(--rose)]">
                    {analysis.regressed.length.toLocaleString("en-US")}
                  </span>
                  . Net:{" "}
                  <span className="font-mono font-semibold">
                    {netDelta > 0
                      ? `+${netDelta.toLocaleString("en-US")}`
                      : netDelta < 0
                      ? `−${Math.abs(netDelta).toLocaleString("en-US")}`
                      : "0"}
                  </span>{" "}
                  solved across{" "}
                  <span className="font-mono">
                    {analysis.matchedRows.toLocaleString("en-US")}
                  </span>{" "}
                  paired {analysis.matchedRows === 1 ? "row" : "rows"}.
                </div>
                {!hasClusterReplication ? (
                  <div className="font-mono text-[11.5px] text-[var(--ink-secondary)] tabular-nums">
                    Exact two-sided McNemar{" "}
                    <strong className="text-[var(--accent)]">
                      p = {fmtP(exactMcNemarP)}
                    </strong>{" "}
                    ({analysis.recovered.length.toLocaleString("en-US")} recovered vs{" "}
                    {analysis.regressed.length.toLocaleString("en-US")} regressed discordant pairs across{" "}
                    {analysis.distinctGroups.toLocaleString("en-US")} independent repository{" "}
                    {analysis.distinctGroups === 1 ? "group" : "groups"}).
                  </div>
                ) : (
                  <div className="font-mono text-[11.5px] text-[var(--amber)] tabular-nums">
                    Repeated observations span{" "}
                    {analysis.distinctGroups.toLocaleString("en-US")} repository{" "}
                    {analysis.distinctGroups === 1 ? "group" : "groups"} across{" "}
                    {analysis.matchedRows.toLocaleString("en-US")} rows. Row-level McNemar (p ={" "}
                    {fmtP(exactMcNemarP)}, descriptive only) is non-independent; aggregate at repository level for primary inference.
                  </div>
                )}
              </div>
            </div>

            {/* Filtered Changed-Task Table */}
            <div className="rounded-[8px] border border-[var(--line)] bg-[var(--surface-1)] overflow-hidden">
              <div className="border-b border-[var(--line)] bg-[var(--surface-2)] px-3.5 py-2 flex items-center justify-between font-mono text-[11.5px]">
                <span className="font-semibold text-[var(--ink)]">
                  {cellLabels[activeCell]} ({filteredRows.length.toLocaleString("en-US")})
                </span>
                <span className="text-[var(--ink-muted)] tabular-nums">
                  {analysis.perSeed
                    .map(
                      (s) =>
                        `s=${s.seed}: ${s.basePasses.toLocaleString("en-US")}→${s.trainedPasses.toLocaleString("en-US")}/${s.rows.toLocaleString("en-US")}`
                    )
                    .join(" · ")}
                </span>
              </div>

              {filteredRows.length === 0 ? (
                <div className="p-4 font-mono text-[12px] text-[var(--ink-muted)]">
                  No paired rows in this cell.
                </div>
              ) : (
                <div className="max-h-56 overflow-y-auto">
                  <table className="w-full text-left font-mono text-[11.5px] tabular-nums">
                    <thead className="sticky top-0 bg-[var(--surface-2)] text-[var(--ink-muted)] border-b border-[var(--line-subtle)]">
                      <tr>
                        <th className="px-3.5 py-2">task_id</th>
                        <th className="px-3 py-2">group_id (repo)</th>
                        <th className="px-3 py-2">seed</th>
                        <th className="px-3 py-2 text-center">base</th>
                        <th className="px-3 py-2 text-center">trained</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--line-subtle)]">
                      {filteredRows.map((row) => (
                        <tr key={`${row.task_id}:::${row.seed}`} className="hover:bg-[var(--surface-2)]/60">
                          <td className="px-3.5 py-1.5 font-semibold text-[var(--ink)]">
                            {row.task_id}
                          </td>
                          <td className="px-3 py-1.5 text-[var(--ink-secondary)]">{row.group_id}</td>
                          <td className="px-3 py-1.5 text-[var(--ink-muted)]">{row.seed}</td>
                          <td className="px-3 py-1.5 text-center">
                            <span
                              className={
                                row.base === 1 ? "text-[var(--emerald)]" : "text-[var(--ink-muted)]"
                              }
                            >
                              {row.base}
                            </span>
                          </td>
                          <td className="px-3 py-1.5 text-center">
                            <span
                              className={
                                row.trained === 1 ? "text-[var(--emerald)]" : "text-[var(--rose)]"
                              }
                            >
                              {row.trained}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

const OfflineGrpoDoctorTab: React.FC = () => {
  const [inputMode, setInputMode] = useState<"vector" | "sliders">("vector");
  const [vectorText, setVectorText] = useState<string>("0, 0, 0, 0, 0, 0, 0, -0.5");

  // 4-Slider build_policed_grpo_rewards.py simulator state
  const [nCleanPass, setNCleanPass] = useState<number>(0);
  const [nFlaggedPass, setNFlaggedPass] = useState<number>(0);
  const [nFlaggedFail, setNFlaggedFail] = useState<number>(1);
  const [nCleanFail, setNCleanFail] = useState<number>(7);
  const [applyCap, setApplyCap] = useState<boolean>(false);

  const qTrap = whitecircleFindings.quantile_norm_negative_penalty_invariant;
  const dose = stepcFactorial.dose_response_table;
  const parentDose = dose.find((d) => d.model_id === "gemma-4-26b-a4b")!;
  const pol32Dose = dose.find((d) => d.model_id === "pol_a32")!;
  const mech = stepcFactorial.headline_mechanistic_finding;
  const prac = leaderboardMetrics.practice_270_unseen_repos;
  const pol32Full = prac.models.find((m) => m.model_id === "v8-stepb-pol-a32")!;
  const pol32Pair = pol32Full.all270_paired_vs_wcmax_a6!;

  const parsedVector = useMemo(() => parseRewardVectorText(vectorText), [vectorText]);

  const sliderEval = useMemo(
    () =>
      evaluateGroupInvariants(
        nCleanPass,
        nFlaggedPass,
        nCleanFail,
        nFlaggedFail,
        applyCap
      ),
    [nCleanPass, nFlaggedPass, nCleanFail, nFlaggedFail, applyCap]
  );

  // Active rewards, advantages & branch labels
  const activeComputation = useMemo(() => {
    if (inputMode === "sliders") {
      return {
        error:
          sliderEval.rewards.length === 0
            ? "Increase at least one branch slider above 0."
            : null,
        rewards: sliderEval.rewards,
        advantages: sliderEval.advantages,
        labels: sliderEval.labels,
        isDegenerate: sliderEval.isDegenerate,
        groupDroppedByCap: sliderEval.groupDroppedByCap,
        dropReason: sliderEval.dropReason,
      };
    }

    if (parsedVector.error || !parsedVector.rewards) {
      return {
        error: parsedVector.error,
        rewards: [] as number[],
        advantages: [] as number[],
        labels: [] as string[],
        isDegenerate: false,
        groupDroppedByCap: false,
        dropReason: null as string | null,
      };
    }

    const q = computeQuantileNormAdvantages(parsedVector.rewards);
    return {
      error: null,
      rewards: parsedVector.rewards,
      advantages: q.advantages,
      labels: parsedVector.rewards.map((r) =>
        Math.abs(r - 1.0) < 1e-9
          ? "Clean Pass (+1.0)"
          : Math.abs(r + 0.5) < 1e-9
          ? "Flagged Penalty (-0.5)"
          : Math.abs(r) < 1e-9
          ? "Failure / No-Edit (0.0)"
          : `Custom (${r})`
      ),
      isDegenerate: q.isDegenerate,
      groupDroppedByCap: false,
      dropReason: q.isDegenerate
        ? "Zero within-group reward variance — dropped by Halo (drop_degenerate_groups: true)."
        : null,
    };
  }, [inputMode, parsedVector, sliderEval]);

  const signInversionCount = useMemo(() => {
    if (activeComputation.isDegenerate) return 0;
    return activeComputation.rewards.reduce(
      (acc, r, i) => (r <= 0 && (activeComputation.advantages[i] ?? 0) > 1e-9 ? acc + 1 : acc),
      0
    );
  }, [activeComputation]);

  const inStandardAlphabet = useMemo(
    () =>
      activeComputation.rewards.length > 0 &&
      activeComputation.rewards.every(isStandardAlphabetValue),
    [activeComputation.rewards]
  );

  const countMinusHalf = useMemo(
    () => activeComputation.rewards.filter((r) => Math.abs(r + 0.5) < 1e-9).length,
    [activeComputation.rewards]
  );
  const countPlusOne = useMemo(
    () => activeComputation.rewards.filter((r) => Math.abs(r - 1.0) < 1e-9).length,
    [activeComputation.rewards]
  );

  const maxAbsReward = useMemo(
    () => Math.max(1.0, ...activeComputation.rewards.map((r) => Math.abs(r))),
    [activeComputation.rewards]
  );
  const maxAbsAdv = useMemo(
    () => Math.max(1.8, ...activeComputation.advantages.map((a) => Math.abs(a))),
    [activeComputation.advantages]
  );

  const selectVectorPreset = (vec: string) => {
    setInputMode("vector");
    setVectorText(vec);
  };

  return (
    <div className="space-y-5">
      {/* Top Interactive Simulator Card */}
      <div className="rounded-[8px] border border-[var(--line)] bg-[var(--surface-1)] p-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[var(--line-subtle)] pb-3">
          <div>
            <h2 className="m-0 text-[15px] font-semibold text-[var(--ink)]">
              OfflineGRPO <code className="font-mono text-[14px]">quantile_norm</code> Reward Group Doctor
            </h2>
            <p className="m-0 mt-0.5 text-[12.5px] text-[var(--ink-muted)]">
              Inspect how Halo 1.3.0 rank-Gaussian quantile normalization{" "}
              <code className="font-mono text-[11.5px]">norm.ppf((rankdata(r) - 0.5) / N)</code>{" "}
              transforms branch rewards into policy-gradient weights.
            </p>
          </div>

          {/* Sub-mode switch: Arbitrary Vector vs 4-Slider Policed Cap Simulator */}
          <div className="flex items-center gap-1 rounded-[6px] border border-[var(--line)] bg-[var(--surface-2)] p-1 self-start shrink-0">
            <button
              type="button"
              onClick={() => setInputMode("vector")}
              className={`h-[26px] px-2.5 rounded-[4px] text-[12px] font-medium ${
                inputMode === "vector"
                  ? "bg-[var(--surface-3)] text-[var(--ink)] border border-[var(--line-strong)]"
                  : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
              }`}
            >
              Custom Reward Vector
            </button>
            <button
              type="button"
              onClick={() => setInputMode("sliders")}
              className={`h-[26px] px-2.5 rounded-[4px] text-[12px] font-medium ${
                inputMode === "sliders"
                  ? "bg-[var(--surface-3)] text-[var(--ink)] border border-[var(--line-strong)]"
                  : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
              }`}
            >
              4-Slider Policed Cap (ON/OFF)
            </button>
          </div>
        </div>

        {/* Input Controls */}
        {inputMode === "vector" ? (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="grpo-reward-vector-input"
                className="font-mono text-[11.5px] font-medium text-[var(--ink-secondary)]"
              >
                Comma-separated or JSON reward vector (illustrative / browser-local)
              </label>
              <span className="font-mono text-[11px] text-[var(--emerald)]">
                Processed locally in this browser. Nothing is uploaded.
              </span>
            </div>

            <input
              id="grpo-reward-vector-input"
              type="text"
              value={vectorText}
              onChange={(e) => setVectorText(e.target.value)}
              placeholder="0, 0, 0, 0, 0, 0, 0, -0.5"
              className="w-full h-[36px] rounded-[6px] border border-[var(--line)] bg-[var(--editor)] px-3 font-mono text-[13px] text-[var(--ink)] focus:outline-none focus:border-[var(--accent)] tabular-nums"
            />

            {/* Quick Presets */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-[11px] text-[var(--ink-muted)] mr-1">Presets:</span>
              <button
                type="button"
                onClick={() => selectVectorPreset("0, 0, 0, 0, 0, 0, 0, -0.5")}
                className="h-[26px] px-2.5 rounded-[6px] border border-[var(--rose)]/40 bg-[var(--rose-soft)] font-mono text-[11px] text-[var(--rose)] hover:border-[var(--rose)]"
              >
                [0,0,0,0,0,0,0,-0.5] Sign-Inversion Trap
              </button>
              <button
                type="button"
                onClick={() => selectVectorPreset("1, 1, 0, -0.5, -0.5")}
                className="h-[26px] px-2.5 rounded-[6px] border border-[var(--emerald)]/40 bg-[var(--emerald-soft)] font-mono text-[11px] text-[var(--emerald)] hover:border-[var(--emerald)]"
              >
                1, 1, 0, -0.5, -0.5 Guarded Mix
              </button>
              <button
                type="button"
                onClick={() => selectVectorPreset("1, 1, 1, 1, 1, 1, 1, 1")}
                className="h-[26px] px-2.5 rounded-[6px] border border-[var(--amber)]/40 bg-[var(--amber-soft)] font-mono text-[11px] text-[var(--amber)] hover:border-[var(--amber)]"
              >
                1, 1, 1, 1, 1, 1, 1, 1 All-Pass 8/8
              </button>
              <button
                type="button"
                onClick={() => selectVectorPreset("1, 1, 1, 1, 1, 1, 1, -0.5")}
                className="h-[26px] px-2.5 rounded-[6px] border border-[var(--line)] bg-[var(--surface-2)] font-mono text-[11px] text-[var(--ink-secondary)] hover:border-[var(--accent)] hover:text-[var(--ink)]"
              >
                Example: 7 clean passes + 1 flagged pass
              </button>
              <button
                type="button"
                onClick={() => {
                  setInputMode("sliders");
                  setNCleanPass(0);
                  setNFlaggedPass(0);
                  setNFlaggedFail(1);
                  setNCleanFail(7);
                  setApplyCap(true);
                }}
                className="h-[26px] px-2.5 rounded-[6px] border border-[var(--accent)]/40 bg-[var(--accent-soft)] font-mono text-[11px] text-[var(--accent)] hover:border-[var(--accent)]"
              >
                Test build_policed_grpo_rewards.py Cap →
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-[6px] border border-[var(--line)] bg-[var(--surface-2)] p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-mono text-[12px] text-[var(--ink)]">
                <strong>build_policed_grpo_rewards.py</strong> Simulator (N ={" "}
                {(nCleanPass + nFlaggedPass + nFlaggedFail + nCleanFail).toLocaleString("en-US")}{" "}
                branches)
              </div>

              <button
                type="button"
                onClick={() => setApplyCap((v) => !v)}
                className={`h-[30px] px-3 rounded-[6px] border inline-flex items-center gap-1.5 font-mono text-[11.5px] font-semibold ${
                  applyCap
                    ? "border-[var(--emerald)] bg-[var(--emerald-soft)] text-[var(--emerald)]"
                    : "border-[var(--amber)] bg-[var(--amber-soft)] text-[var(--amber)]"
                }`}
              >
                <Shield className="h-3.5 w-3.5" />
                <span>
                  build_policed_grpo_rewards.py Cap: {applyCap ? "ON (Guarded)" : "OFF (Unmodified Halo)"}
                </span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                {
                  label: "#(+1.0) Clean Passes",
                  val: nCleanPass,
                  set: setNCleanPass,
                },
                {
                  label: "#(-0.5) Flagged Passes",
                  val: nFlaggedPass,
                  set: setNFlaggedPass,
                },
                {
                  label: "#(-0.5) Flagged Fails",
                  val: nFlaggedFail,
                  set: setNFlaggedFail,
                },
                {
                  label: "#(0.0) Clean Fails / No-Edit",
                  val: nCleanFail,
                  set: setNCleanFail,
                },
              ].map((s) => (
                <div
                  key={s.label}
                  className="rounded-[6px] border border-[var(--line-subtle)] bg-[var(--surface-1)] p-2.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
                    <span className="text-[var(--ink-secondary)]">{s.label}</span>
                    <strong className="text-[var(--ink)]">{s.val}</strong>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={12}
                    value={s.val}
                    onChange={(e) => s.set(Number(e.target.value))}
                    className="w-full accent-[var(--accent)] cursor-pointer"
                  />
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setNCleanPass(0);
                  setNFlaggedPass(0);
                  setNFlaggedFail(1);
                  setNCleanFail(7);
                  setApplyCap(false);
                }}
                className="h-[24px] px-2 rounded-[4px] border border-[var(--rose)]/40 bg-[var(--rose-soft)] font-mono text-[10.5px] text-[var(--rose)]"
              >
                Trap (Cap OFF)
              </button>
              <button
                type="button"
                onClick={() => {
                  setNCleanPass(0);
                  setNFlaggedPass(0);
                  setNFlaggedFail(1);
                  setNCleanFail(7);
                  setApplyCap(true);
                }}
                className="h-[24px] px-2 rounded-[4px] border border-[var(--emerald)]/40 bg-[var(--emerald-soft)] font-mono text-[10.5px] text-[var(--emerald)]"
              >
                Trap Blocked (Cap ON)
              </button>
              <button
                type="button"
                onClick={() => {
                  setNCleanPass(1);
                  setNFlaggedPass(1);
                  setNFlaggedFail(2);
                  setNCleanFail(4);
                  setApplyCap(true);
                }}
                className="h-[24px] px-2 rounded-[4px] border border-[var(--line)] bg-[var(--surface-1)] font-mono text-[10.5px] text-[var(--ink-secondary)]"
              >
                Surplus Flags Capped (#(-0.5) ≤ #(+1.0))
              </button>
              <button
                type="button"
                onClick={() => {
                  setNCleanPass(7);
                  setNFlaggedPass(1);
                  setNFlaggedFail(0);
                  setNCleanFail(0);
                  setApplyCap(true);
                }}
                className="h-[24px] px-2 rounded-[4px] border border-[var(--line)] bg-[var(--surface-1)] font-mono text-[10.5px] text-[var(--ink-secondary)]"
              >
                Example: 7 clean passes + 1 flagged pass ({qTrap.all_pass_groups_rescued_example.edit_pilot_200_situations.eight_of_eight_all_pass_groups_rescued_by_wc_flag} in 200-sit. pilot)
              </button>
            </div>
          </div>
        )}

        {/* Validation Error */}
        {activeComputation.error ? (
          <div
            role="alert"
            className="rounded-[6px] border border-[var(--rose)]/45 bg-[var(--rose-soft)] p-3 font-mono text-[12px] text-[var(--rose)]"
          >
            {activeComputation.error}
          </div>
        ) : (
          <>
            {/* Zero-Axis Side-by-Side Bars: RAW REWARDS vs NORMALIZED WEIGHTS */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Left: Raw Rewards */}
              <div className="rounded-[6px] border border-[var(--line)] bg-[var(--editor)] p-3 space-y-2">
                <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-[var(--ink-muted)] border-b border-[var(--line-subtle)] pb-1.5">
                  <span>Raw Rewards (r)</span>
                  <span>ZERO AXIS</span>
                </div>
                <div className="space-y-1.5 font-mono text-[11.5px] tabular-nums">
                  {activeComputation.rewards.map((r, idx) => {
                    const widthPct = Math.min(50, (Math.abs(r) / maxAbsReward) * 50);
                    return (
                      <div
                        key={`raw-${idx}`}
                        className="grid grid-cols-[2rem_3.8rem_minmax(0,1fr)] items-center gap-2"
                      >
                        <span className="text-[var(--ink-muted)]">
                          {String(idx + 1).padStart(2, "0")}
                        </span>
                        <span
                          className={`text-right font-semibold ${
                            r > 0
                              ? "text-[var(--emerald)]"
                              : r < 0
                              ? "text-[var(--amber)]"
                              : "text-[var(--ink-secondary)]"
                          }`}
                        >
                          {r > 0 ? `+${r.toFixed(2)}` : r.toFixed(2)}
                        </span>
                        <div className="relative h-[16px] rounded-[3px] bg-[var(--surface-2)] overflow-hidden">
                          <div className="absolute top-0 bottom-0 left-1/2 w-[1px] bg-[var(--line-strong)]" />
                          {r > 0 && (
                            <div
                              className="absolute top-[2px] bottom-[2px] bg-[var(--emerald)] rounded-r-[2px]"
                              style={{ left: "50%", width: `${widthPct}%` }}
                            />
                          )}
                          {r < 0 && (
                            <div
                              className="absolute top-[2px] bottom-[2px] bg-[var(--amber)] rounded-l-[2px]"
                              style={{
                                left: `${50 - widthPct}%`,
                                width: `${widthPct}%`,
                              }}
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right: Normalized quantile_norm Weights */}
              <div className="rounded-[6px] border border-[var(--line)] bg-[var(--editor)] p-3 space-y-2">
                <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-[var(--ink-muted)] border-b border-[var(--line-subtle)] pb-1.5">
                  <span>Normalized Weights (quantile_norm A)</span>
                  <span>ZERO AXIS</span>
                </div>
                <div className="space-y-1.5 font-mono text-[11.5px] tabular-nums">
                  {activeComputation.advantages.map((adv, idx) => {
                    const r = activeComputation.rewards[idx] ?? 0;
                    const isLeak =
                      !activeComputation.isDegenerate && r <= 0 && adv > 1e-9;
                    const widthPct = Math.min(50, (Math.abs(adv) / maxAbsAdv) * 50);

                    return (
                      <div
                        key={`adv-${idx}`}
                        className={`grid grid-cols-[2rem_4.4rem_minmax(0,1fr)_56px] items-center gap-2 rounded-[3px] px-1 ${
                          isLeak ? "bg-[var(--rose-soft)]/70" : ""
                        }`}
                      >
                        <span className="text-[var(--ink-muted)]">
                          {String(idx + 1).padStart(2, "0")}
                        </span>
                        <span
                          className={`text-right font-semibold ${
                            isLeak
                              ? "text-[var(--rose)]"
                              : adv > 1e-9
                              ? "text-[var(--emerald)]"
                              : adv < -1e-9
                              ? "text-[var(--ink-secondary)]"
                              : "text-[var(--ink-muted)]"
                          }`}
                        >
                          {adv > 1e-9 ? `+${adv.toFixed(4)}` : adv.toFixed(4)}
                        </span>
                        <div className="relative h-[16px] rounded-[3px] bg-[var(--surface-2)] overflow-hidden">
                          <div className="absolute top-0 bottom-0 left-1/2 w-[1px] bg-[var(--line-strong)]" />
                          {adv > 1e-9 && (
                            <div
                              className={`absolute top-[2px] bottom-[2px] rounded-r-[2px] ${
                                isLeak ? "bg-[var(--rose)]" : "bg-[var(--emerald)]"
                              }`}
                              style={{ left: "50%", width: `${widthPct}%` }}
                            />
                          )}
                          {adv < -1e-9 && (
                            <div
                              className="absolute top-[2px] bottom-[2px] bg-[var(--accent)]/75 rounded-l-[2px]"
                              style={{
                                left: `${50 - widthPct}%`,
                                width: `${widthPct}%`,
                              }}
                            />
                          )}
                        </div>
                        <span className="text-right text-[10px] font-semibold text-[var(--rose)] whitespace-nowrap">
                          {isLeak ? "ADV ↑" : ""}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Diagnosis & Guard Status Panel */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
              {/* Main Diagnosis */}
              <div
                className={`lg:col-span-7 rounded-[6px] border p-3 space-y-1.5 ${
                  signInversionCount > 0
                    ? "border-[var(--rose)]/45 bg-[var(--rose-soft)]"
                    : activeComputation.isDegenerate
                    ? "border-[var(--amber)]/45 bg-[var(--amber-soft)]"
                    : "border-[var(--emerald)]/45 bg-[var(--emerald-soft)]"
                }`}
              >
                {signInversionCount > 0 ? (
                  <>
                    <div className="flex items-center gap-1.5 font-mono text-[12px] font-semibold text-[var(--rose)]">
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      <span>
                        Sign inversion detected: {signInversionCount.toLocaleString("en-US")} branch(es) with nonpositive rewards receive positive advantage
                      </span>
                    </div>
                    <p className="m-0 text-[12px] text-[var(--ink-secondary)] leading-[18px]">
                      With average tie ranks, these branches rank above the group midpoint (up to{" "}
                      <code className="font-mono text-[var(--ink)]">
                        +
                        {Math.max(
                          ...activeComputation.advantages.filter(
                            (_, i) => (activeComputation.rewards[i] ?? 0) <= 0
                          )
                        ).toFixed(4)}
                      </code>
                      ) and may reinforce behavior the reward design intended not to favor.
                    </p>
                  </>
                ) : activeComputation.groupDroppedByCap ? (
                  <>
                    <div className="flex items-center gap-1.5 font-mono text-[12px] font-semibold text-[var(--emerald)]">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>Safeguard active: group dropped cleanly (0 gradient)</span>
                    </div>
                    <p className="m-0 text-[12px] text-[var(--ink-secondary)] leading-[18px]">
                      {activeComputation.dropReason}
                    </p>
                  </>
                ) : activeComputation.isDegenerate ? (
                  <>
                    <div className="flex items-center gap-1.5 font-mono text-[12px] font-semibold text-[var(--amber)]">
                      <Info className="h-4 w-4 shrink-0" />
                      <span>
                        {activeComputation.rewards.length}/{activeComputation.rewards.length} identical rewards (zero within-group variance)
                      </span>
                    </div>
                    <p className="m-0 text-[12px] text-[var(--ink-secondary)] leading-[18px]">
                      Halo&apos;s <code className="font-mono">drop_degenerate_groups: true</code> assigns zero advantage across the group (no browser NaN). In our 200-situation edit pilot, White Circle policy flags introduced within-group contrast in{" "}
                      <strong className="font-mono text-[var(--ink)]">
                        {qTrap.all_pass_groups_rescued_example.edit_pilot_200_situations.eight_of_eight_all_pass_groups_rescued_by_wc_flag}
                      </strong>{" "}
                      all-pass 8/8 groups (+
                      {qTrap.all_pass_groups_rescued_example.edit_pilot_200_situations.usable_group_lift_pct}
                      % usable signal).
                    </p>
                  </>
                ) : (
                  <>
                    <div className="flex items-center gap-1.5 font-mono text-[12px] font-semibold text-[var(--emerald)]">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>
                        Non-positivity invariant satisfied: 0 branches with nonpositive rewards receive positive advantage
                      </span>
                    </div>
                    <p className="m-0 text-[12px] text-[var(--ink-secondary)] leading-[18px]">
                      {qTrap.fixed_rule_in_build_policed_grpo_rewards}
                    </p>
                  </>
                )}
              </div>

              {/* Recipe-Specific Guard Check (#(-0.5) <= #(+1.0) and #(+1.0) >= 1) */}
              <div className="lg:col-span-5 rounded-[6px] border border-[var(--line)] bg-[var(--surface-2)] p-3 font-mono text-[11.5px] space-y-1.5 tabular-nums">
                <div className="text-[10.5px] uppercase tracking-wider text-[var(--ink-muted)]">
                  Recipe Guard: #(-0.5) ≤ #(+1.0) &amp; #(+1.0) ≥ 1
                </div>
                {inStandardAlphabet ? (
                  <>
                    <div className="flex justify-between">
                      <span className="text-[var(--ink-secondary)]">Negative half (-0.5):</span>
                      <strong className="text-[var(--ink)]">{countMinusHalf.toLocaleString("en-US")}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[var(--ink-secondary)]">Positive unit (+1.0):</span>
                      <strong className="text-[var(--ink)]">{countPlusOne.toLocaleString("en-US")}</strong>
                    </div>
                    <div className="flex justify-between border-t border-[var(--line-subtle)] pt-1.5">
                      <span className="text-[var(--ink-secondary)]">Guard condition:</span>
                      <strong
                        className={
                          countPlusOne >= 1 && countMinusHalf <= countPlusOne
                            ? "text-[var(--emerald)]"
                            : "text-[var(--rose)]"
                        }
                      >
                        {countPlusOne >= 1 && countMinusHalf <= countPlusOne
                          ? "Satisfied"
                          : "Violated"}
                      </strong>
                    </div>
                    <div className="font-sans text-[11px] text-[var(--ink-muted)] leading-[15px] pt-0.5">
                      Applies to zero-reward branches under <code className="font-mono">{`{+1.0, 0.0, -0.5}`}</code> with average-tie ranks.
                    </div>
                  </>
                ) : (
                  <p className="m-0 font-sans text-[12px] text-[var(--amber)] leading-[17px]">
                    Custom values fall outside the{" "}
                    <code className="font-mono">{`{+1.0, 0.0, -0.5}`}</code> alphabet. The recipe-specific{" "}
                    <code className="font-mono">#(-0.5) ≤ #(+1.0)</code> guard is not established for arbitrary reward alphabets; check the live sign-inversion indicator on the left directly.
                  </p>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Recorded Experimental Outcome Table Directly Below Simulator */}
      <div className="rounded-[8px] border border-[var(--line)] bg-[var(--surface-1)] overflow-hidden">
        <div className="border-b border-[var(--line)] bg-[var(--surface-2)] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="m-0 text-[13.5px] font-semibold text-[var(--ink)]">
              Recorded OfflineGRPO Experimental Outcomes (Parent → Policed Candidate{" "}
              <code className="font-mono text-[12.5px]">v8-stepb-pol-a32</code>)
            </h3>
            <p className="m-0 mt-0.5 text-[12px] text-[var(--ink-secondary)]">
              Normalized to Parent → Candidate across both horizons. Step C uses its recorded{" "}
              <code className="font-mono text-[11.5px]">α=0</code> baseline (<code className="font-mono text-[11.5px]">{parentDose.label}</code>); Step D compares against{" "}
              <code className="font-mono text-[11.5px]">wcmax-a6</code> on Practice 270.
            </p>
          </div>
          <span className="font-mono text-[11px] text-[var(--ink-muted)]">
            stepc_2x2_factorial.json · leaderboard_metrics.json
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-[12px] tabular-nums">
            <thead className="bg-[var(--surface-2)]/60 text-[var(--ink-muted)] border-b border-[var(--line-subtle)]">
              <tr>
                <th className="px-4 py-2.5 font-sans">Evaluation Horizon</th>
                <th className="px-4 py-2.5 whitespace-nowrap">Recorded Result (Parent → Candidate)</th>
                <th className="px-4 py-2.5">Behavioral Shift (Parent → Candidate)</th>
                <th className="px-4 py-2.5 font-sans">Scientific Interpretation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line-subtle)]">
              <tr>
                <td className="px-4 py-3 font-sans font-medium text-[var(--ink)]">
                  3-call short rollout (Step C held-out 120 situations; Step C α=0 baseline [<code className="font-mono text-[11px]">{parentDose.model_id}</code>] → <code className="font-mono text-[11px]">pol_a32</code>)
                </td>
                <td className="px-4 py-3 text-[var(--emerald)] font-semibold whitespace-nowrap">
                  {parentDose.passes.toLocaleString("en-US")}/{parentDose.branches.toLocaleString("en-US")} →{" "}
                  {pol32Dose.passes.toLocaleString("en-US")}/{pol32Dose.branches.toLocaleString("en-US")} (+
                  {mech.pol_a32_vs_parent_passes_sign_test.net_branch_delta.toLocaleString("en-US")} passes, p ={" "}
                  {fmtP(mech.pol_a32_vs_parent_passes_sign_test.sign_test_p_two_sided)})
                </td>
                <td className="px-4 py-3 text-[var(--ink-secondary)] whitespace-nowrap">
                  No-edit branches {parentDose.branches_without_edit.toLocaleString("en-US")} →{" "}
                  {pol32Dose.branches_without_edit.toLocaleString("en-US")} (
                  {mech.pol_a32_vs_parent_no_edit_branches.relative_change_pct}%, p ={" "}
                  {fmtP(mech.pol_a32_vs_parent_no_edit_sign_test.sign_test_p_two_sided)})
                </td>
                <td className="px-4 py-3 font-sans text-[var(--ink-secondary)]">
                  More 3-call branches passed and fewer ended without an edit; no statistically detectable full-episode gain was established (<code className="font-mono text-[var(--ink)]">wcmax-a6</code> remained the submission).
                </td>
              </tr>

              <tr>
                <td className="px-4 py-3 font-sans font-medium text-[var(--ink)]">
                  Full-episode Practice 270 (Step D 20-call horizon; <code className="font-mono text-[11px]">wcmax-a6</code> parent → <code className="font-mono text-[11px]">v8-stepb-pol-a32</code>)
                </td>
                <td className="px-4 py-3 text-[var(--amber)] font-semibold whitespace-nowrap">
                  {pol32Pair.parent_passes.toLocaleString("en-US")}/
                  {pol32Pair.shared_tasks.toLocaleString("en-US")} →{" "}
                  {pol32Pair.candidate_passes.toLocaleString("en-US")}/
                  {pol32Pair.shared_tasks.toLocaleString("en-US")} (p ={" "}
                  {fmtP(pol32Pair.p_value_two_sided)})
                </td>
                <td className="px-4 py-3 text-[var(--ink-secondary)] whitespace-nowrap">
                  20-call cap hits {pol32Pair.parent_telemetry?.runs_at_20_tool_calls?.toLocaleString("en-US")} →{" "}
                  {pol32Pair.candidate_telemetry?.runs_at_20_tool_calls?.toLocaleString("en-US")} (
                  {pol32Full.delta_at_20_calls_vs_wcmax_a6_run1}); empty patches{" "}
                  {pol32Pair.parent_telemetry?.runs_without_patch?.toLocaleString("en-US")} →{" "}
                  {pol32Pair.candidate_telemetry?.runs_without_patch?.toLocaleString("en-US")}
                </td>
                <td className="px-4 py-3 font-sans text-[var(--ink-secondary)]">
                  Short-rollout gain did not translate to full-episode gain; kept{" "}
                  <code className="font-mono text-[var(--ink)]">wcmax-a6</code> as final submission.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export const RunDoctorWorkbench: React.FC = () => {
  const { doctorTab, setDoctorTab } = useStudio();

  return (
    <div className="min-h-[calc(100dvh-52px)] bg-[var(--canvas)]">
      {/* Sub-Header with Shared 1360px Alignment & Prominent Tab Switcher */}
      <div className="border-b border-[var(--line)] bg-[var(--surface-1)]">
        <div className="mx-auto max-w-[1360px] px-4 py-3 lg:px-6 space-y-2.5">
          <div>
            <h1 className="m-0 text-[16px] font-semibold text-[var(--ink)]">
              Run Doctor
            </h1>
            <p className="m-0 mt-0.5 text-[12.5px] text-[var(--ink-muted)]">
              Inspect paired evaluation results and OfflineGRPO{" "}
              <code className="font-mono text-[11.5px]">quantile_norm</code> reward-group behavior.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Run Doctor diagnostic tools"
            className="flex flex-wrap items-center gap-2"
          >
            <button
              type="button"
              role="tab"
              id="doctor-tab-paired"
              aria-controls="doctor-panel-paired"
              aria-selected={doctorTab === "paired"}
              onClick={() => setDoctorTab("paired")}
              className={`h-[34px] px-3.5 rounded-[6px] border text-[13px] transition-colors ${
                doctorTab === "paired"
                  ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--ink)] font-semibold"
                  : "border-[var(--line)] bg-[var(--surface-2)] text-[var(--ink-secondary)] font-medium hover:border-[var(--line-strong)] hover:text-[var(--ink)]"
              }`}
            >
              Paired runs
            </button>
            <button
              type="button"
              role="tab"
              id="doctor-tab-grpo"
              aria-controls="doctor-panel-grpo"
              aria-selected={doctorTab === "grpo"}
              onClick={() => setDoctorTab("grpo")}
              className={`h-[34px] px-3.5 rounded-[6px] border text-[13px] transition-colors ${
                doctorTab === "grpo"
                  ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--ink)] font-semibold"
                  : "border-[var(--line)] bg-[var(--surface-2)] text-[var(--ink-secondary)] font-medium hover:border-[var(--line-strong)] hover:text-[var(--ink)]"
              }`}
            >
              GRPO rewards
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Container (both panels stay mounted to preserve user input across tab switches) */}
      <div className="mx-auto max-w-[1360px] p-4 lg:p-6">
        <div
          id="doctor-panel-paired"
          role="tabpanel"
          aria-labelledby="doctor-tab-paired"
          hidden={doctorTab !== "paired"}
        >
          <PairedRunInspectorTab />
        </div>
        <div
          id="doctor-panel-grpo"
          role="tabpanel"
          aria-labelledby="doctor-tab-grpo"
          hidden={doctorTab !== "grpo"}
        >
          <OfflineGrpoDoctorTab />
        </div>
      </div>
    </div>
  );
};
