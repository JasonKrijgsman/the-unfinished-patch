import React from "react";
import { ShieldCheck, ShieldAlert, Loader2, HelpCircle } from "lucide-react";
import { leaderboardMetrics } from "@/data/bundle";
import { fmtP } from "@/utils/math";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useStudio, type StudioMode } from "./StudioContext";

const MODE_TABS: ReadonlyArray<{
  id: StudioMode;
  keyHint: string;
  label: string;
  shortLabel: string;
}> = [
  { id: "debugger", keyHint: "1", label: "Debugger", shortLabel: "Debugger" },
  { id: "challenge", keyHint: "2", label: "Patch Judge", shortLabel: "Judge" },
  { id: "doctor", keyHint: "3", label: "Run & GRPO Doctor", shortLabel: "Doctor" },
  { id: "evidence", keyHint: "4", label: "Evidence & Paper", shortLabel: "Evidence" },
];

export const HaloMarkSvg: React.FC<{ className?: string }> = ({ className = "h-[18px] w-[18px]" }) => (
  <svg
    viewBox="0 0 20 20"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    className={className}
  >
    {/* Incomplete ring symbolizing the unfinished patch */}
    <path
      d="M 15.66 5.84 A 7 7 0 1 0 16.92 11.15"
      stroke="var(--ink)"
      strokeWidth="1.75"
      strokeLinecap="round"
    />
    {/* Short perpendicular calibration tick */}
    <line
      x1="10"
      y1="1.5"
      x2="10"
      y2="4.2"
      stroke="var(--ink-muted)"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
    {/* Execution point dot at the repair gap */}
    <circle cx="16.4" cy="8.4" r="2.1" fill="var(--accent)" />
  </svg>
);

export const StudioTopBar: React.FC = () => {
  const {
    activeMode,
    switchMode,
    integrityState,
    integrityProgress,
    artifactResults,
    runArtifactVerification,
  } = useStudio();

  const meta = leaderboardMetrics.project_metadata;
  const fresh = leaderboardMetrics.preregistered_fresh300_benchmark;
  const fresh3 = fresh.three_run_paired_report;
  const fresh2 = fresh.two_run_paired_report;
  const freshMean = fresh3?.fresh300_task_level_3run_mean ?? fresh2.fresh300_task_level_2run_mean;
  const freshPooled = fresh3?.fresh300_pooled_900 ?? fresh2.fresh300_pooled_600;
  const seedCount = fresh3?.fresh300_seed3_s20261101 ? 3 : 2;
  const emptyReductionPct =
    freshMean.empty_patch_reduction_pct ??
    (((freshPooled.wcmax_empty_patch - freshPooled.plain_empty_patch) /
      freshPooled.plain_empty_patch) *
      100);

  const matchedCount = artifactResults.filter((r) => r.matches).length;

  const handleIntegrityClick = () => {
    if (integrityState === "unchecked" || integrityState === "error" || integrityState === "mismatch") {
      void runArtifactVerification();
    }
    switchMode("evidence", { evidenceSection: "integrity" });
  };

  return (
    <header className="h-[52px] shrink-0 border-b border-[var(--line)] bg-[var(--surface-1)] px-3 lg:px-4 flex items-center justify-between gap-2 select-none z-30">
      {/* Left: Halo incomplete-ring mark + wordmark */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => switchMode("debugger")}
          className="inline-flex items-center gap-2 rounded-[6px] px-1.5 py-1 text-left hover:bg-[var(--surface-2)]"
          title="Return to Agent Debugger (Key 1)"
        >
          <HaloMarkSvg />
          <span className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--ink)] whitespace-nowrap">
            Halo Repair Lab
          </span>
        </button>
      </div>

      {/* Center: 4 persistent studio mode tabs */}
      <nav
        aria-label="Studio workspace modes"
        className="flex items-center gap-1 overflow-x-auto no-scrollbar py-1"
      >
        {MODE_TABS.map((tab) => {
          const isActive = activeMode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-current={isActive ? "page" : undefined}
              onClick={() => switchMode(tab.id)}
              className={`relative h-[32px] px-2.5 lg:px-3 rounded-[6px] inline-flex items-center gap-1.5 text-[12.5px] font-medium whitespace-nowrap ${
                isActive
                  ? "bg-[var(--surface-3)] text-[var(--ink)]"
                  : "text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-2)]"
              }`}
            >
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  isActive ? "text-[var(--accent)] font-semibold" : "text-[var(--ink-disabled)]"
                }`}
              >
                {tab.keyHint} ·
              </span>
              <span className="hidden md:inline">{tab.label}</span>
              <span className="md:hidden">{tab.shortLabel}</span>
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 left-2 right-2 h-[2px] rounded-full bg-[var(--accent)]"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Right: 3 clickable research KPI pills + WebCrypto SHA-256 badge + ? Shortcuts popover */}
      <div className="flex items-center gap-1.5 shrink-0">
        {/* KPI Pill 1: fresh300 mean per seed */}
        <button
          type="button"
          onClick={() => switchMode("evidence", { evidenceSection: "overview" })}
          title={`Mean solved tasks per seed across ${seedCount} blind fresh300 evaluations. Aggregate: ${freshPooled.plain_passes} → ${freshPooled.wcmax_passes} solved out of ${freshPooled.n} per model.`}
          className="hidden xl:inline-flex h-[26px] items-center gap-1.5 rounded-[6px] border border-[var(--line)] bg-[var(--surface-2)] px-2 font-mono text-[11.5px] text-[var(--ink-secondary)] hover:border-[var(--accent)] hover:text-[var(--ink)] tabular-nums"
        >
          <span className="text-[var(--ink-muted)]">fresh300</span>
          <span className="font-semibold text-[var(--ink)]">
            {freshMean.plain_mean_passes.toFixed(2)} → {freshMean.wcmax_mean_passes.toFixed(2)}
          </span>
          <span className="text-[var(--ink-muted)]">/ {freshMean.tasks}</span>
        </button>

        {/* KPI Pill 2: p-value */}
        <button
          type="button"
          onClick={() => switchMode("evidence", { evidenceSection: "overview" })}
          title="Repository-level exact paired two-sided sign-flip test across 300 unseen repositories."
          className="hidden 2xl:inline-flex h-[26px] items-center rounded-[6px] border border-[var(--line)] bg-[var(--surface-2)] px-2 font-mono text-[11.5px] font-medium text-[var(--ink)] hover:border-[var(--accent)] tabular-nums"
        >
          p = {fmtP(freshMean.task_exact_paired_signflip_p_two_sided)}
        </button>

        {/* KPI Pill 3: empty patches drop */}
        <button
          type="button"
          onClick={() => switchMode("evidence", { evidenceSection: "overview" })}
          title={`Empty submitted patches per seed: ${(freshMean.plain_mean_empty_patch ?? 70.33).toFixed(2)} → ${(freshMean.wcmax_mean_empty_patch ?? 43.33).toFixed(2)} (${emptyReductionPct.toFixed(2)}%).`}
          className="hidden lg:inline-flex h-[26px] items-center rounded-[6px] border border-[var(--line)] bg-[var(--surface-2)] px-2 font-mono text-[11.5px] text-[var(--emerald)] hover:border-[var(--emerald)] tabular-nums"
        >
          {emptyReductionPct < 0 ? `−${Math.abs(emptyReductionPct).toFixed(1)}%` : `${emptyReductionPct.toFixed(1)}%`}{" "}
          empty patches
        </button>

        {/* WebCrypto SHA-256 Live Verifier Badge */}
        <button
          type="button"
          onClick={handleIntegrityClick}
          title="Verify raw /data/*.json bytes locally via browser WebCrypto SHA-256 against the 8 locked digests"
          className={`h-[28px] px-2.5 rounded-[6px] border inline-flex items-center gap-1.5 font-mono text-[11.5px] font-medium whitespace-nowrap tabular-nums ${
            integrityState === "verified"
              ? "border-[var(--emerald)]/40 bg-[var(--emerald-soft)] text-[var(--emerald)] hover:border-[var(--emerald)]"
              : integrityState === "mismatch" || integrityState === "error"
              ? "border-[var(--rose)]/40 bg-[var(--rose-soft)] text-[var(--rose)] hover:border-[var(--rose)]"
              : integrityState === "checking"
              ? "border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]"
              : "border-[var(--line)] bg-[var(--surface-2)] text-[var(--ink-secondary)] hover:border-[var(--accent)] hover:text-[var(--ink)]"
          }`}
        >
          {integrityState === "checking" ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
              <span>
                Checking {integrityProgress.completed}/{integrityProgress.total}
              </span>
            </>
          ) : integrityState === "verified" ? (
            <>
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <span>✓ SHA-256 {matchedCount}/8</span>
            </>
          ) : integrityState === "mismatch" || integrityState === "error" ? (
            <>
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
              <span>Integrity error</span>
            </>
          ) : (
            <>
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
              <span>Verify data</span>
            </>
          )}
        </button>

        {/* Keyboard Shortcuts & Provenance Popover */}
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label="Keyboard shortcuts and workbench info"
              title="Keyboard shortcuts & provenance"
              className="h-[28px] w-[28px] rounded-[6px] border border-[var(--line)] bg-[var(--surface-2)] inline-flex items-center justify-center text-[var(--ink-secondary)] hover:border-[var(--accent)] hover:text-[var(--ink)]"
            >
              <HelpCircle className="h-3.5 w-3.5" />
            </button>
          </PopoverTrigger>
          <PopoverContent
            align="end"
            className="w-80 rounded-[8px] border border-[var(--line)] bg-[var(--surface-2)] p-3.5 text-[12px] text-[var(--ink)] shadow-none"
          >
            <div className="space-y-3">
              <div className="border-b border-[var(--line-subtle)] pb-2">
                <div className="font-semibold text-[13px] text-[var(--ink)]">
                  Halo Repair Lab — The Unfinished Patch
                </div>
                <div className="mt-0.5 text-[11.5px] text-[var(--ink-muted)]">
                  Interactive coding-agent debugger &amp; evaluation workbench
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="font-mono text-[10.5px] uppercase tracking-wider text-[var(--ink-muted)]">
                  Keyboard Shortcuts
                </div>
                <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-y-1 text-[11.5px]">
                  <kbd className="font-mono text-[var(--accent)]">1 – 4</kbd>
                  <span className="text-[var(--ink-secondary)]">Switch workspace modes</span>
                  <kbd className="font-mono text-[var(--accent)]">Space</kbd>
                  <span className="text-[var(--ink-secondary)]">Play / pause execution replay</span>
                  <kbd className="font-mono text-[var(--accent)]">← / →</kbd>
                  <span className="text-[var(--ink-secondary)]">Step backward / forward</span>
                  <kbd className="font-mono text-[var(--accent)]">D</kbd>
                  <span className="text-[var(--ink-secondary)]">Jump to repair divergence</span>
                  <kbd className="font-mono text-[var(--accent)]">Home / End</kbd>
                  <span className="text-[var(--ink-secondary)]">First turn / final outcome</span>
                  <kbd className="font-mono text-[var(--accent)]">A / R / ↵</kbd>
                  <span className="text-[var(--ink-secondary)]">Ship / Reject / Next in Patch Judge</span>
                </div>
              </div>

              <div className="border-t border-[var(--line-subtle)] pt-2 space-y-1 font-mono text-[11px] text-[var(--ink-muted)]">
                <div>Lead: {meta.team_lead} · Track: {meta.track}</div>
                <div>Submitted: {meta.submitted_final_model} (base {meta.base_model})</div>
                <div>
                  Halo {meta.halo_version} @ {meta.halo_base_commit.slice(0, 8)} ·{" "}
                  {meta.closed_model_traces_used} closed traces
                </div>
                <div className="text-[var(--emerald)]">
                  Zero external runtime calls · 100% browser-local
                </div>
              </div>
            </div>
          </PopoverContent>
        </Popover>
      </div>
    </header>
  );
};
