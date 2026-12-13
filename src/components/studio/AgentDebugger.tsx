import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Info,
  ExternalLink,
  Copy,
  Check,
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Search,
  X,
} from "lucide-react";
import { replayEpisodes } from "@/data/bundle";
import type { ReplayEpisode, ReplayModelTrace, ReplayStep } from "@/types/data";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  DiffLinesBlock,
  TracePatchViewer,
  parseReplayStepOutput,
} from "./DiffViewer";
import {
  ReplayTransport,
  isFirstReferenceFileRead,
} from "./ReplayTransport";
import {
  isEditableTarget,
  useStudio,
  type PaneViewTab,
  type PlaybackSpeed,
} from "./StudioContext";

function getForensicHeadline(ep: ReplayEpisode): string {
  const base = ep.plain_gemma;
  const trained = ep.wcmax_a6;

  if (!base.resolved && trained.resolved) {
    if (base.patch_bytes === 0 && base.first_reference_file_read_call != null) {
      const rem = base.tool_calls - base.first_reference_file_read_call;
      return rem >= 0
        ? `Base opened the target at call ${base.first_reference_file_read_call}. ${rem} calls later, it submitted no changes.`
        : `Base opened the target at call ${base.first_reference_file_read_call} and submitted no changes.`;
    }
    if (base.patch_bytes === 0) {
      return "Base submitted no changes. The trained model passed sealed pytest.";
    }
    return "Only the trained model passed sealed pytest.";
  }

  if (base.resolved && !trained.resolved) {
    return "Regression: only the base model passed sealed pytest.";
  }

  if (base.resolved && trained.resolved) {
    return "Control: both models passed sealed pytest.";
  }

  return "Neither model passed sealed pytest.";
}

function getQuickOutcomeLabel(ep: ReplayEpisode): string {
  const basePass = ep.plain_gemma.resolved;
  const trainedPass = ep.wcmax_a6.resolved;
  if (!basePass && trainedPass) return "Trained wins";
  if (basePass && trainedPass) return "Both pass";
  if (basePass && !trainedPass) return "Base wins";
  return "Neither passes";
}

function getPickerTraceOutcome(trace: ReplayModelTrace): {
  label: string;
  toneClass: string;
} {
  if (trace.resolved) {
    return {
      label: "PASSED",
      toneClass: "text-[var(--emerald)]",
    };
  }
  if (trace.patch_bytes === 0 || trace.outcome === "no_patch") {
    return {
      label: "EMPTY PATCH · 0 B",
      toneClass: "text-[var(--amber)]",
    };
  }
  return {
    label: "FAILED",
    toneClass: "text-[var(--rose)]",
  };
}

function formatMilestoneSummary(role: "Base" | "Trained", trace: ReplayModelTrace): string {
  const targetPart =
    trace.first_reference_file_read_call != null
      ? `target c${trace.first_reference_file_read_call.toLocaleString("en-US")}`
      : "target unread";
  const editPart =
    trace.first_edit_call != null
      ? `edit c${trace.first_edit_call.toLocaleString("en-US")}`
      : "0 edits";
  const bytesPart = `${trace.patch_bytes.toLocaleString("en-US")} B`;
  const resultPart = trace.resolved
    ? "passed"
    : trace.patch_bytes === 0 || trace.outcome === "no_patch"
    ? "empty patch"
    : "failed";
  return `${role}: ${targetPart} · ${editPart} · ${bytesPart} (${resultPart})`;
}

function getToolTag(toolName: string): {
  short: string;
  toneClass: string;
} {
  switch (toolName) {
    case "edit_file":
    case "write_file":
      return {
        short: "EDIT",
        toneClass: "bg-[var(--emerald-soft)] text-[var(--emerald)] border-[var(--emerald)]/30",
      };
    case "read_file":
      return {
        short: "READ",
        toneClass: "bg-[var(--cyan-soft)] text-[var(--cyan)] border-[var(--cyan)]/30",
      };
    case "submit_patch":
      return {
        short: "SUBMIT",
        toneClass: "bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent)]/30",
      };
    case "final_message":
      return {
        short: "END",
        toneClass: "bg-[var(--surface-3)] text-[var(--ink-muted)] border-[var(--line)]",
      };
    default:
      return {
        short: "CMD",
        toneClass: "bg-[var(--surface-2)] text-[var(--ink-secondary)] border-[var(--line)]",
      };
  }
}

/**
 * Outcome-only semantic styling: NEVER permanently color wcmax-a6 green or Plain Gemma red!
 * Color strictly reflects recorded outcome (`resolved === true` -> emerald, empty patch -> amber, failed test -> rose).
 */
function getOutcomeBadge(
  trace: ReplayModelTrace,
  isBeforeFinalFrame: boolean
): {
  text: string;
  className: string;
} {
  const prefix = isBeforeFinalFrame ? "Final: " : "";
  if (trace.resolved) {
    return {
      text: `${prefix}✓ PASSED · ${trace.patch_bytes.toLocaleString("en-US")} B`,
      className:
        "border-[var(--emerald)]/40 bg-[var(--emerald-soft)] text-[var(--emerald)]",
    };
  }
  if (trace.patch_bytes === 0 || trace.outcome === "no_patch") {
    return {
      text: `${prefix}EMPTY PATCH · 0 B`,
      className: "border-[var(--amber)]/40 bg-[var(--amber-soft)] text-[var(--amber)]",
    };
  }
  return {
    text: `${prefix}× FAILED · ${trace.patch_bytes.toLocaleString("en-US")} B`,
    className: "border-[var(--rose)]/40 bg-[var(--rose-soft)] text-[var(--rose)]",
  };
}

function getStepDisplaySummary(steps: ReplayStep[], idx: number): string {
  const step = steps[idx];
  if (!step) return "";
  if (step.tool_name !== "final_message") {
    return step.action_summary;
  }

  let runStart = idx;
  while (runStart > 0 && steps[runStart - 1]?.tool_name === "final_message") {
    runStart--;
  }
  let runEnd = idx;
  while (runEnd + 1 < steps.length && steps[runEnd + 1]?.tool_name === "final_message") {
    runEnd++;
  }
  const runLen = runEnd - runStart + 1;
  if (runLen > 1) {
    const pos = idx - runStart + 1;
    const baseLabel = `Assistant summary (${pos}/${runLen})`;
    const raw = (step.action_summary ?? "").trim();
    const peerIdx = pos === 1 ? runStart + 1 : runStart;
    const peerRaw = (steps[peerIdx]?.action_summary ?? "").trim();
    if (
      raw &&
      raw !== peerRaw &&
      !/^final[_\s-]*(message|response|summary)$/i.test(raw)
    ) {
      return `${baseLabel} · ${raw}`;
    }
    return baseLabel;
  }

  return step.action_summary || "Assistant summary";
}

function getTurnTitle(step: ReplayStep, maxToolCalls: number): string {
  if (step.tool_name === "final_message") {
    return `Turn ${step.turn_index} · Assistant summary`;
  }
  if (step.tool_call_number <= maxToolCalls) {
    return `Turn ${step.turn_index} · Counted tool call ${step.tool_call_number} of ${maxToolCalls}`;
  }
  return `Turn ${step.turn_index} · Post-budget turn (${maxToolCalls}/${maxToolCalls} counted tool calls used)`;
}

interface DualAgentPaneProps {
  paneCode: "A" | "B";
  roleLabel: "Base model" | "Trained model";
  displayTitle: string;
  taskId: string;
  trace: ReplayModelTrace;
  frameIndex: number;
  maxFrames: number;
  maxToolCalls: number;
  viewTab: PaneViewTab;
  seekNonce: number;
  resetNonce: number;
  onChangeViewTab: (tab: PaneViewTab) => void;
  onSeekFrame: (idx: number) => void;
}

const DualAgentPane: React.FC<DualAgentPaneProps> = ({
  paneCode,
  roleLabel,
  displayTitle,
  taskId,
  trace,
  frameIndex,
  maxFrames,
  maxToolCalls,
  viewTab,
  seekNonce,
  resetNonce,
  onChangeViewTab,
  onSeekFrame,
}) => {
  const [expandedTurns, setExpandedTurns] = useState<Record<number, boolean>>({});
  const [expandedOutputs, setExpandedOutputs] = useState<Record<number, boolean>>({});
  const [copiedTurn, setCopiedTurn] = useState<number | null>(null);

  const contentRef = useRef<HTMLDivElement>(null);
  const activeRowRef = useRef<HTMLDivElement>(null);
  const copyTimerRef = useRef<number | null>(null);
  const seekNonceRef = useRef<number>(seekNonce);
  const lastScrolledSeekRef = useRef<number>(seekNonce);

  seekNonceRef.current = seekNonce;

  const clampedIdx = Math.min(frameIndex, Math.max(0, trace.steps.length - 1));
  const activeStep: ReplayStep | undefined = trace.steps[clampedIdx];
  const finishedEarlier = frameIndex >= trace.steps.length;
  const isAtFinalTurn = clampedIdx >= trace.steps.length - 1;
  const isBeforeFinalFrame = frameIndex < maxFrames - 1;

  // Independent recorded call counter: freezes when agent finishes!
  const currentCall = finishedEarlier
    ? Math.min(trace.tool_calls, maxToolCalls)
    : Math.min(activeStep?.tool_call_number ?? 0, maxToolCalls);

  const outcomeBadge = useMemo(
    () => getOutcomeBadge(trace, isBeforeFinalFrame),
    [trace, isBeforeFinalFrame]
  );

  const firstBudgetWarningIdx = useMemo(
    () => trace.steps.findIndex((s) => Boolean(s.budget_warning)),
    [trace.steps]
  );

  const targetOpenedCall = trace.first_reference_file_read_call;
  const hasOpenedTargetSoFar =
    targetOpenedCall !== null && currentCall >= targetOpenedCall;

  const firstEditCall = trace.first_edit_call;
  const hasEditedSoFar =
    firstEditCall !== null &&
    trace.steps
      .slice(0, clampedIdx + 1)
      .some((s) => s.tool_name === "edit_file" || s.tool_name === "write_file");

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  // Reset accordion overrides, output expansions, and pane scroll position on episode selection/change
  useEffect(() => {
    setExpandedTurns({});
    setExpandedOutputs({});
    setCopiedTurn(null);
    lastScrolledSeekRef.current = seekNonceRef.current;
    if (contentRef.current) {
      contentRef.current.scrollTop = 0;
    }
  }, [trace, taskId, resetNonce]);

  // Pane-local auto-follow on explicit seeks and playback ticks (never unscoped scrollIntoView)
  useEffect(() => {
    if (seekNonce === 0 || seekNonce === lastScrolledSeekRef.current) return;
    if (viewTab !== "trace") return;

    const pane = contentRef.current;
    const row = activeRowRef.current;
    if (!pane || !row) return;

    lastScrolledSeekRef.current = seekNonce;
    const outer = pane.getBoundingClientRect();
    const inner = row.getBoundingClientRect();

    if (inner.top < outer.top || inner.bottom > outer.bottom || inner.top > outer.bottom - 40) {
      const nextTop = pane.scrollTop + (inner.top - outer.top) - pane.clientHeight * 0.25;
      pane.scrollTop = Math.max(0, nextTop);
    }
  }, [seekNonce, clampedIdx, viewTab]);

  const toggleTurnExpand = (turnIdx: number, currentlyExpanded: boolean) => {
    setExpandedTurns((prev) => ({
      ...prev,
      [turnIdx]: !currentlyExpanded,
    }));
  };

  const handleCopyAction = async (e: React.MouseEvent, step: ReplayStep) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(step.action_summary || step.target);
      setCopiedTurn(step.turn_index);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedTurn((prev) => (prev === step.turn_index ? null : prev));
      }, 1400);
    } catch {
      setCopiedTurn(null);
    }
  };

  const budgetSegments = useMemo(
    () => Array.from({ length: maxToolCalls }, (_, i) => i + 1),
    [maxToolCalls]
  );

  return (
    <div className="run-pane flex flex-col bg-[var(--editor)] border-b lg:border-b-0 border-[var(--line)]">
      {/* Aligned 64px Pane Header */}
      <div className="h-[64px] shrink-0 border-b border-[var(--line)] bg-[var(--surface-1)] px-3 py-1.5 flex flex-col justify-between">
        {/* Row 1: Identity + Recorded Final Outcome Badge */}
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex h-[20px] w-[20px] shrink-0 items-center justify-center rounded-[4px] border border-[var(--line)] bg-[var(--surface-2)] font-mono text-[11px] font-semibold text-[var(--ink-secondary)]">
              {paneCode}
            </span>
            <span className="truncate font-mono text-[13px] font-semibold text-[var(--ink)]">
              {displayTitle}
            </span>
            <span className="hidden sm:inline text-[11.5px] text-[var(--ink-muted)] whitespace-nowrap">
              {roleLabel}
            </span>
          </div>

          <span
            title="Recorded final evaluation outcome in sealed pytest container"
            className={`shrink-0 rounded-[4px] border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${outcomeBadge.className}`}
          >
            {outcomeBadge.text}
          </span>
        </div>

        {/* Row 2: 20-Segment Call Budget Bar + Independent Call Count + Live Milestone Chips */}
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <div
              aria-label={`Recorded call budget ${currentCall} of ${maxToolCalls}`}
              className="hidden sm:grid grid-flow-col auto-cols-[5px] gap-[2px] items-center"
            >
              {budgetSegments.map((seg) => {
                const isConsumed = seg <= currentCall;
                const isCurrentSeg = seg === currentCall && !isAtFinalTurn;
                let segCls = "bg-[var(--surface-3)]";
                if (isCurrentSeg) {
                  segCls = "bg-[var(--accent)]";
                } else if (isConsumed) {
                  if (isAtFinalTurn && (trace.patch_bytes === 0 || trace.outcome === "no_patch")) {
                    segCls = "bg-[var(--amber)]/85";
                  } else if (isAtFinalTurn && !trace.resolved) {
                    segCls = "bg-[var(--rose)]/85";
                  } else if (isAtFinalTurn && trace.resolved) {
                    segCls = "bg-[var(--emerald)]/85";
                  } else {
                    segCls = "bg-[var(--cyan)]/75";
                  }
                }
                return (
                  <span
                    key={seg}
                    className={`h-[8px] w-[5px] rounded-[1px] ${segCls}`}
                  />
                );
              })}
            </div>

            <span className="font-mono text-[11.5px] text-[var(--ink-secondary)] tabular-nums whitespace-nowrap">
              <strong className="text-[var(--ink)]">
                {currentCall.toLocaleString("en-US")}
              </strong>{" "}
              / {maxToolCalls.toLocaleString("en-US")} calls
            </span>
          </div>

          {/* Live Milestone Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {hasOpenedTargetSoFar && targetOpenedCall !== null ? (
              <span className="inline-flex items-center rounded-[4px] border border-[var(--cyan)]/30 bg-[var(--cyan-soft)] px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-[var(--cyan)] whitespace-nowrap tabular-nums">
                Target opened @ Call {targetOpenedCall.toLocaleString("en-US")}
              </span>
            ) : (
              <span className="inline-flex items-center rounded-[4px] border border-[var(--line-subtle)] bg-[var(--surface-2)] px-1.5 py-0.5 font-mono text-[10.5px] text-[var(--ink-muted)] whitespace-nowrap">
                Target unopened
              </span>
            )}

            {hasEditedSoFar && firstEditCall !== null ? (
              <span className="inline-flex items-center rounded-[4px] border border-[var(--emerald)]/30 bg-[var(--emerald-soft)] px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-[var(--emerald)] whitespace-nowrap tabular-nums">
                First edit @ Call {firstEditCall.toLocaleString("en-US")}
              </span>
            ) : firstEditCall === null && isAtFinalTurn ? (
              <span className="inline-flex items-center rounded-[4px] border border-[var(--amber)]/35 bg-[var(--amber-soft)] px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-[var(--amber)] whitespace-nowrap">
                0 edits
              </span>
            ) : (
              <span className="inline-flex items-center rounded-[4px] border border-[var(--line-subtle)] bg-[var(--surface-2)] px-1.5 py-0.5 font-mono text-[10.5px] text-[var(--ink-muted)] whitespace-nowrap">
                No edit yet
              </span>
            )}
          </div>
        </div>
      </div>

      {/* 32px Pane Detail Sub-Tabs: Trace | Edit excerpts | Reasoning */}
      <div className="h-[32px] shrink-0 border-b border-[var(--line-subtle)] bg-[var(--surface-2)] px-3 flex items-center justify-between gap-2">
        <div role="tablist" aria-label={`${displayTitle} view tabs`} className="flex items-center gap-1">
          {(
            [
              { id: "trace", label: "Trace" },
              { id: "diff", label: "Edit excerpts" },
              { id: "reasoning", label: "Reasoning" },
            ] as ReadonlyArray<{ id: PaneViewTab; label: string }>
          ).map((tab) => {
            const active = viewTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onChangeViewTab(tab.id)}
                className={`h-[24px] px-2.5 rounded-[4px] text-[12px] font-medium ${
                  active
                    ? "bg-[var(--surface-3)] text-[var(--ink)] border border-[var(--line-strong)]"
                    : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 font-mono text-[11px] text-[var(--ink-muted)] tabular-nums">
          {activeStep?.budget_warning && (
            <span
              title={activeStep.budget_warning}
              className="hidden xl:inline-flex items-center gap-1 text-[var(--amber)]"
            >
              <AlertTriangle className="h-3 w-3 shrink-0" />
              <span>Budget warning</span>
            </span>
          )}
          <span>
            {finishedEarlier
              ? `Done (${trace.steps.length.toLocaleString("en-US")} turns)`
              : `Turn ${(activeStep?.turn_index ?? 1).toLocaleString("en-US")}/${trace.steps.length.toLocaleString("en-US")}`}
          </span>
        </div>
      </div>

      {/* Scrollable Editor Region (run-content) */}
      <div ref={contentRef} className="run-content flex-1 bg-[var(--editor)]">
        {viewTab === "diff" && (
          <TracePatchViewer
            trace={trace}
            activeStepIndex={clampedIdx}
            onJumpToStep={(idx) => {
              onSeekFrame(idx);
              onChangeViewTab("trace");
            }}
          />
        )}

        {viewTab === "trace" && (
          <div>
            {/* Subtle Column Header so Turn 01..24 is never mistaken for capped call count */}
            <div className="flex items-center justify-between gap-2 px-2.5 py-1 border-b border-[var(--line-subtle)] bg-[var(--surface-1)]/75 font-mono text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
              <div className="flex items-center gap-2">
                <span className="w-4 shrink-0" aria-hidden="true" />
                <span className="w-6 text-right shrink-0">Turn</span>
                <span className="w-[54px] text-center shrink-0">Event</span>
                <span>Recorded action</span>
              </div>
              <span className="hidden md:inline pr-6">Elapsed</span>
            </div>

            <div className="divide-y divide-[var(--line-subtle)]">
              {trace.steps.map((step, idx) => {
                const isCurrent = idx === clampedIdx;
                const isFuture = idx > clampedIdx;
                const isFirstTargetRead = isFirstReferenceFileRead(trace, step);
                const isFirstEdit =
                  firstEditCall !== null &&
                  step.tool_call_number === firstEditCall &&
                  (step.tool_name === "edit_file" || step.tool_name === "write_file");
                const isFirstBudgetWarning = idx === firstBudgetWarningIdx;

                // Expand the active step by default, plus the first target-file milestone when viewing an empty-patch final outcome
                const defaultOpen =
                  isCurrent ||
                  (isAtFinalTurn &&
                    isFirstTargetRead &&
                    (trace.patch_bytes === 0 || trace.outcome === "no_patch"));
                const isExpanded = expandedTurns[step.turn_index] ?? defaultOpen;

                const tag = getToolTag(step.tool_name);
                const displaySummary = getStepDisplaySummary(trace.steps, idx);
                const turnTitle = getTurnTitle(step, maxToolCalls);

                const parsedOut = parseReplayStepOutput(step);
                const isOutputExpanded = Boolean(expandedOutputs[step.turn_index]);
                const hiddenLineCount = Math.max(0, parsedOut.lines.length - 12);
                const visibleLines = isOutputExpanded
                  ? parsedOut.lines
                  : parsedOut.lines.slice(0, 12);

                return (
                  <div
                    key={step.turn_index}
                    ref={isCurrent ? activeRowRef : undefined}
                    className={`${
                      isCurrent
                        ? "bg-[var(--editor-active)]"
                        : isFirstTargetRead
                        ? "bg-[var(--cyan-soft)]/35"
                        : "bg-[var(--editor)]"
                    } ${isFuture ? "opacity-45" : ""}`}
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      aria-expanded={isExpanded}
                      onClick={() => {
                        if (idx === clampedIdx) {
                          toggleTurnExpand(step.turn_index, isExpanded);
                        } else {
                          onSeekFrame(idx);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          if (idx === clampedIdx) {
                            toggleTurnExpand(step.turn_index, isExpanded);
                          } else {
                            onSeekFrame(idx);
                          }
                        }
                      }}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 cursor-pointer hover:bg-[var(--surface-hover)]/50"
                    >
                      <div className="flex items-center gap-2 min-w-0 font-mono text-[12px]">
                        <span
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleTurnExpand(step.turn_index, isExpanded);
                          }}
                          className="w-4 text-[var(--ink-disabled)] hover:text-[var(--ink)] shrink-0 inline-flex items-center justify-center"
                        >
                          {isExpanded ? (
                            <ChevronDown className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5" />
                          )}
                        </span>
                        <span
                          title={turnTitle}
                          className="w-6 text-right text-[11px] text-[var(--ink-muted)] tabular-nums shrink-0"
                        >
                          {String(step.turn_index).padStart(2, "0")}
                        </span>
                        <span
                          className={`w-[54px] text-center rounded-[4px] border px-1 py-0.5 text-[10px] font-semibold shrink-0 ${tag.toneClass}`}
                        >
                          {tag.short}
                        </span>
                        <span
                          className="truncate text-[var(--ink)]"
                          title={displaySummary}
                        >
                          {displaySummary}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 font-mono text-[10.5px]">
                        {isFirstTargetRead && (
                          <span className="rounded-[4px] border border-[var(--cyan)]/40 bg-[var(--cyan-soft)] px-1.5 py-0.5 font-semibold text-[var(--cyan)]">
                            ◆ TARGET LOCATED
                          </span>
                        )}
                        {isFirstEdit && (
                          <span className="rounded-[4px] border border-[var(--emerald)]/40 bg-[var(--emerald-soft)] px-1.5 py-0.5 font-semibold text-[var(--emerald)]">
                            ✎ FIRST EDIT
                          </span>
                        )}
                        {isFirstBudgetWarning && step.budget_warning && (
                          <span
                            title={step.budget_warning}
                            className="hidden sm:inline-flex items-center gap-1 rounded-[4px] border border-[var(--amber)]/35 bg-[var(--amber-soft)] px-1.5 py-0.5 text-[var(--amber)]"
                          >
                            <AlertTriangle className="h-3 w-3 shrink-0" />
                            <span>Budget warning</span>
                          </span>
                        )}
                        {typeof step.elapsed_s === "number" && (
                          <span
                            title="Cumulative elapsed seconds since episode start"
                            className="hidden md:inline text-[var(--ink-disabled)] tabular-nums"
                          >
                            {`t+${step.elapsed_s.toFixed(1)}s`}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={(e) => void handleCopyAction(e, step)}
                          title="Copy recorded invocation"
                          aria-label="Copy recorded invocation"
                          className="h-5 w-5 rounded-[4px] inline-flex items-center justify-center text-[var(--ink-muted)] hover:bg-[var(--surface-3)] hover:text-[var(--ink)]"
                        >
                          {copiedTurn === step.turn_index ? (
                            <Check className="h-3 w-3 text-[var(--emerald)]" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="border-t border-[var(--line-subtle)] bg-[var(--canvas)]/70">
                        {step.budget_warning && (
                          <div className="px-3 py-1 bg-[var(--amber-soft)]/60 border-b border-[var(--line-subtle)] font-mono text-[11px] text-[var(--amber)]">
                            Budget warning: {step.budget_warning}
                          </div>
                        )}
                        {parsedOut.isDiff ? (
                          <DiffLinesBlock lines={visibleLines} compact />
                        ) : (
                          <pre className="m-0 px-3 py-2 font-mono text-[11.5px] leading-[18px] text-[var(--ink-secondary)] whitespace-pre-wrap break-words">
                            {visibleLines.join("\n")}
                          </pre>
                        )}
                        {hiddenLineCount > 0 && (
                          <div className="px-3 py-1.5 border-t border-[var(--line-subtle)] bg-[var(--surface-1)]/60">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpandedOutputs((prev) => ({
                                  ...prev,
                                  [step.turn_index]: !isOutputExpanded,
                                }));
                              }}
                              className="font-mono text-[11px] font-medium text-[var(--accent)] hover:text-[var(--accent-hover)] hover:underline"
                            >
                              {isOutputExpanded
                                ? "Show fewer lines ↑"
                                : `Show ${hiddenLineCount.toLocaleString("en-US")} more recorded lines ↓`}
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {viewTab === "reasoning" && (
          <div className="divide-y divide-[var(--line-subtle)] p-3 space-y-2.5">
            {trace.steps.map((step, idx) => {
              const isCurrent = idx === clampedIdx;
              const callMeta =
                step.tool_name === "final_message"
                  ? "Final summary"
                  : step.tool_call_number <= maxToolCalls
                  ? `Call ${step.tool_call_number.toLocaleString("en-US")}`
                  : "Post-budget";
              return (
                <div
                  key={step.turn_index}
                  onClick={() => onSeekFrame(idx)}
                  className={`rounded-[6px] border p-2.5 cursor-pointer ${
                    isCurrent
                      ? "border-[var(--accent)] bg-[var(--editor-active)]"
                      : "border-[var(--line-subtle)] bg-[var(--surface-1)] hover:border-[var(--line)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-[var(--ink-muted)] mb-1">
                    <span>
                      Turn {step.turn_index.toLocaleString("en-US")} · {callMeta} ·{" "}
                      <strong className="text-[var(--ink)]">
                        {getStepDisplaySummary(trace.steps, idx)}
                      </strong>
                    </span>
                    {isFirstReferenceFileRead(trace, step) && (
                      <span className="text-[var(--cyan)]">◆ first target read</span>
                    )}
                  </div>
                  <p className="m-0 font-mono text-[12px] leading-[18px] text-[var(--ink-secondary)] whitespace-pre-wrap">
                    {step.thought_excerpt
                      ? step.thought_excerpt
                      : "(No reasoning trace logged on this turn)"}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export const AgentDebugger: React.FC = () => {
  const {
    switchMode,
    episodeIndex,
    selectEpisode,
    frameIndex,
    setFrameIndex,
    isPlaying,
    setIsPlaying,
    speed,
    setSpeed,
    plainView,
    setPlainView,
    wcmaxView,
    setWcmaxView,
  } = useStudio();

  // Mobile/tablet active pane switcher below 1024px (while keeping BOTH outcome headers visible)
  const [mobileSide, setMobileSide] = useState<"plain" | "wcmax">("plain");

  // Searchable task picker & Issue provenance popover states
  const [pickerOpen, setPickerOpen] = useState(false);
  const [issueOpen, setIssueOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState("");
  const [pickerCursor, setPickerCursor] = useState(0);

  // Explicit seek & episode-reset nonces for pane-local scroll auto-follow
  const [seekNonce, setSeekNonce] = useState(0);
  const [resetNonce, setResetNonce] = useState(0);

  const pickerTriggerRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const episodes = replayEpisodes.episodes;
  const activeEpisode = (episodes[episodeIndex] ?? episodes[0])!;
  const maxToolCalls = replayEpisodes.max_tool_calls_budget;

  const indexedEpisodes = useMemo(
    () => episodes.map((ep, origIdx) => ({ ep, origIdx })),
    [episodes]
  );

  const filteredEpisodes = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    if (!q) return indexedEpisodes;
    return indexedEpisodes.filter(({ ep }) => {
      return (
        ep.repo.toLowerCase().includes(q) ||
        ep.task_id.toLowerCase().includes(q) ||
        ep.issue_title.toLowerCase().includes(q)
      );
    });
  }, [indexedEpisodes, pickerQuery]);

  const safePickerCursor =
    filteredEpisodes.length > 0
      ? Math.min(pickerCursor, filteredEpisodes.length - 1)
      : 0;

  const maxFrames = useMemo(
    () =>
      Math.max(
        activeEpisode.plain_gemma.steps.length,
        activeEpisode.wcmax_a6.steps.length,
        1
      ),
    [activeEpisode]
  );

  // For Episode 03 (base passes, trained fails), default trained pane to Trace and base pane to Edit excerpts if available
  useEffect(() => {
    if (activeEpisode.plain_gemma.resolved && !activeEpisode.wcmax_a6.resolved) {
      setPlainView(activeEpisode.plain_gemma.patch_bytes > 0 ? "diff" : "trace");
      setWcmaxView("trace");
    }
  }, [activeEpisode, setPlainView, setWcmaxView]);

  // Compute exact recorded first reference-file read milestone using the shared predicate
  const targetMilestone = useMemo((): {
    frameIndex: number | null;
    callNumber: number | null;
  } => {
    const pIdx = activeEpisode.plain_gemma.steps.findIndex((s) =>
      isFirstReferenceFileRead(activeEpisode.plain_gemma, s)
    );
    if (pIdx >= 0) {
      return {
        frameIndex: pIdx,
        callNumber: activeEpisode.plain_gemma.first_reference_file_read_call,
      };
    }
    const wIdx = activeEpisode.wcmax_a6.steps.findIndex((s) =>
      isFirstReferenceFileRead(activeEpisode.wcmax_a6, s)
    );
    if (wIdx >= 0) {
      return {
        frameIndex: wIdx,
        callNumber: activeEpisode.wcmax_a6.first_reference_file_read_call,
      };
    }
    return { frameIndex: null, callNumber: null };
  }, [activeEpisode]);

  // Compute truthful primary repair divergence / first-edit milestone strictly from recorded traces
  const divergenceMilestone = useMemo((): {
    frameIndex: number | null;
    label: string;
    title: string;
  } => {
    const pSteps = activeEpisode.plain_gemma.steps;
    const wSteps = activeEpisode.wcmax_a6.steps;
    const pEditIdx = pSteps.findIndex(
      (s) => s.tool_name === "edit_file" || s.tool_name === "write_file"
    );
    const wEditIdx = wSteps.findIndex(
      (s) => s.tool_name === "edit_file" || s.tool_name === "write_file"
    );
    const pEditStep = pEditIdx >= 0 ? pSteps[pEditIdx] : undefined;
    const wEditStep = wEditIdx >= 0 ? wSteps[wEditIdx] : undefined;

    if (pEditStep && !wEditStep) {
      return {
        frameIndex: pEditIdx,
        label: `Inspect repair divergence · Call ${pEditStep.tool_call_number.toLocaleString("en-US")}`,
        title: `Seek to Turn ${pEditStep.turn_index} (Call ${pEditStep.tool_call_number}), where the base model edits while the trained model never edits (Key D)`,
      };
    }
    if (!pEditStep && wEditStep) {
      return {
        frameIndex: wEditIdx,
        label: `Inspect repair divergence · Call ${wEditStep.tool_call_number.toLocaleString("en-US")}`,
        title: `Seek to Turn ${wEditStep.turn_index} (Call ${wEditStep.tool_call_number}), where the trained model edits while the base model never edits (Key D)`,
      };
    }
    if (pEditStep && wEditStep) {
      const firstIdx = Math.min(pEditIdx, wEditIdx);
      const firstCall = Math.min(pEditStep.tool_call_number, wEditStep.tool_call_number);
      if (
        pEditIdx !== wEditIdx &&
        activeEpisode.plain_gemma.resolved !== activeEpisode.wcmax_a6.resolved
      ) {
        return {
          frameIndex: firstIdx,
          label: `Inspect repair divergence · Call ${firstCall.toLocaleString("en-US")}`,
          title: `Base first edits at Call ${pEditStep.tool_call_number}; Trained first edits at Call ${wEditStep.tool_call_number} (Key D)`,
        };
      }
      const callText =
        pEditStep.tool_call_number === wEditStep.tool_call_number
          ? `Call ${firstCall.toLocaleString("en-US")}`
          : `Call ${pEditStep.tool_call_number.toLocaleString("en-US")} / ${wEditStep.tool_call_number.toLocaleString("en-US")}`;
      return {
        frameIndex: firstIdx,
        label: `Inspect first edits · ${callText}`,
        title: `Seek to earliest recorded edit — Base: Call ${pEditStep.tool_call_number}, Trained: Call ${wEditStep.tool_call_number} (Key D)`,
      };
    }

    for (let i = 0; i < maxFrames; i++) {
      if (pSteps[i]?.tool_name !== wSteps[i]?.tool_name) {
        const callNum = pSteps[i]?.tool_call_number ?? wSteps[i]?.tool_call_number;
        return {
          frameIndex: i,
          label:
            callNum != null
              ? `First action difference · Call ${callNum.toLocaleString("en-US")}`
              : `First action difference · Turn ${(i + 1).toLocaleString("en-US")}`,
          title: "Seek to the first turn where the two traces execute different tool actions (Key D)",
        };
      }
    }

    return {
      frameIndex: null,
      label: "No divergence",
      title: "No divergence milestone recorded in this episode",
    };
  }, [activeEpisode, maxFrames]);

  // Pure playback timer: ~650ms per frame at 1x without nested state updaters
  useEffect(() => {
    if (!isPlaying) return;
    if (frameIndex >= maxFrames - 1) {
      setIsPlaying(false);
      return;
    }
    const timeoutMs = Math.round(650 / speed);
    const timer = window.setTimeout(() => {
      const nextFrame = Math.min(maxFrames - 1, frameIndex + 1);
      setFrameIndex(nextFrame);
      setSeekNonce((n) => n + 1);
      if (nextFrame >= maxFrames - 1) {
        setIsPlaying(false);
      }
    }, timeoutMs);
    return () => window.clearTimeout(timer);
  }, [isPlaying, frameIndex, speed, maxFrames, setFrameIndex, setIsPlaying]);

  const handleSelectEpisode = useCallback(
    (origIdx: number) => {
      const nextEp = episodes[origIdx];
      setIsPlaying(false);
      selectEpisode(origIdx);
      if (nextEp) {
        const nextMax = Math.max(
          nextEp.plain_gemma.steps.length,
          nextEp.wcmax_a6.steps.length,
          1
        );
        setFrameIndex(nextMax - 1);
        if (nextEp.plain_gemma.resolved && !nextEp.wcmax_a6.resolved) {
          setPlainView(nextEp.plain_gemma.patch_bytes > 0 ? "diff" : "trace");
          setWcmaxView("trace");
        }
      }
      setPickerOpen(false);
      setResetNonce((n) => n + 1);
    },
    [episodes, selectEpisode, setFrameIndex, setIsPlaying, setPlainView, setWcmaxView]
  );

  const handlePickerOpenChange = useCallback(
    (open: boolean) => {
      setPickerOpen(open);
      if (open) {
        setPickerQuery("");
        setPickerCursor(episodeIndex);
        window.requestAnimationFrame(() => {
          searchInputRef.current?.focus();
        });
      }
    },
    [episodeIndex]
  );

  const handleTogglePlay = useCallback(() => {
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (frameIndex >= maxFrames - 1) {
      setFrameIndex(0);
      setSeekNonce((n) => n + 1);
    }
    setIsPlaying(true);
  }, [isPlaying, frameIndex, maxFrames, setFrameIndex, setIsPlaying]);

  const handleRestart = useCallback(() => {
    setFrameIndex(0);
    setSeekNonce((n) => n + 1);
    setIsPlaying(true);
  }, [setFrameIndex, setIsPlaying]);

  const handleStepPrev = useCallback(() => {
    setIsPlaying(false);
    setFrameIndex((prev) => Math.max(0, prev - 1));
    setSeekNonce((n) => n + 1);
  }, [setFrameIndex, setIsPlaying]);

  const handleStepNext = useCallback(() => {
    setIsPlaying(false);
    setFrameIndex((prev) => Math.min(maxFrames - 1, prev + 1));
    setSeekNonce((n) => n + 1);
  }, [maxFrames, setFrameIndex, setIsPlaying]);

  const handleSeek = useCallback(
    (idx: number) => {
      setIsPlaying(false);
      setFrameIndex(Math.max(0, Math.min(maxFrames - 1, idx)));
      setSeekNonce((n) => n + 1);
    },
    [maxFrames, setFrameIndex, setIsPlaying]
  );

  const handleCycleSpeed = useCallback(() => {
    const order: PlaybackSpeed[] = [0.5, 1, 2];
    setSpeed((cur) => order[(order.indexOf(cur) + 1) % order.length] ?? 1);
  }, [setSpeed]);

  const handleJumpTarget = useCallback(() => {
    if (targetMilestone.frameIndex === null) return;
    setIsPlaying(false);
    setFrameIndex(targetMilestone.frameIndex);
    setPlainView("trace");
    setWcmaxView("trace");
    setSeekNonce((n) => n + 1);
  }, [targetMilestone.frameIndex, setFrameIndex, setIsPlaying, setPlainView, setWcmaxView]);

  const handleJumpDivergence = useCallback(() => {
    if (divergenceMilestone.frameIndex === null) return;
    setIsPlaying(false);
    setFrameIndex(divergenceMilestone.frameIndex);
    setPlainView("trace");
    setWcmaxView("trace");
    setSeekNonce((n) => n + 1);
  }, [divergenceMilestone.frameIndex, setFrameIndex, setIsPlaying, setPlainView, setWcmaxView]);

  const handleJumpFinal = useCallback(() => {
    setIsPlaying(false);
    setFrameIndex(maxFrames - 1);
    if (!activeEpisode.plain_gemma.resolved && activeEpisode.wcmax_a6.resolved) {
      setPlainView("trace");
      setWcmaxView(activeEpisode.wcmax_a6.patch_bytes > 0 ? "diff" : "trace");
    } else if (activeEpisode.plain_gemma.resolved && !activeEpisode.wcmax_a6.resolved) {
      setPlainView(activeEpisode.plain_gemma.patch_bytes > 0 ? "diff" : "trace");
      setWcmaxView("trace");
    }
    setSeekNonce((n) => n + 1);
  }, [
    activeEpisode,
    maxFrames,
    setFrameIndex,
    setIsPlaying,
    setPlainView,
    setWcmaxView,
  ]);

  // Debugger keyboard shortcuts: Space, ArrowLeft, ArrowRight, D, Home, End
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (pickerOpen || issueOpen) return;
      if (isEditableTarget(e.target)) return;

      const targetEl = e.target instanceof HTMLElement ? e.target : null;
      if (
        targetEl?.closest(
          'button, a, input, textarea, select, [contenteditable="true"], [role="button"], [role="tab"], [role="slider"], [role="dialog"], [role="option"], [role="menuitem"]'
        )
      ) {
        return;
      }
      if (document.querySelector('[role="dialog"]')) {
        return;
      }

      if (e.key === " " && !e.shiftKey) {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === "ArrowLeft" && !e.shiftKey) {
        e.preventDefault();
        handleStepPrev();
      } else if (e.key === "ArrowRight" && !e.shiftKey) {
        e.preventDefault();
        handleStepNext();
      } else if (e.key === "d" || e.key === "D") {
        e.preventDefault();
        handleJumpDivergence();
      } else if (e.key === "Home" && !e.shiftKey) {
        e.preventDefault();
        handleSeek(0);
      } else if (e.key === "End" && !e.shiftKey) {
        e.preventDefault();
        handleJumpFinal();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    pickerOpen,
    issueOpen,
    handleTogglePlay,
    handleStepPrev,
    handleStepNext,
    handleJumpDivergence,
    handleSeek,
    handleJumpFinal,
  ]);

  const isBeforeFinalFrame = frameIndex < maxFrames - 1;
  const plainBadge = getOutcomeBadge(activeEpisode.plain_gemma, isBeforeFinalFrame);
  const wcmaxBadge = getOutcomeBadge(activeEpisode.wcmax_a6, isBeforeFinalFrame);
  const safeGithubUrl = /^https:\/\/github\.com\//i.test(activeEpisode.github_url)
    ? activeEpisode.github_url
    : undefined;

  return (
    <div className="debugger-viewport flex flex-col">
      {/* Row 1: Investigation Header with Searchable Task Picker, Quick Pills & Data-Derived Comparison Strip */}
      <div className="min-h-[64px] shrink-0 border-b border-[var(--line)] bg-[var(--surface-1)] px-3 lg:px-4 py-1.5 flex flex-col justify-center gap-1">
        {/* Top Header Line: Searchable Picker + Provenance + Quick Preset Pills */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            {/* Prominent 32px Searchable Task Picker */}
            <Popover open={pickerOpen} onOpenChange={handlePickerOpenChange}>
              <PopoverTrigger asChild>
                <button
                  ref={pickerTriggerRef}
                  type="button"
                  aria-label={`Browse ${episodes.length} recorded tasks. Active task: ${activeEpisode.repo} / ${activeEpisode.task_id}`}
                  className="inline-flex items-center gap-2 border border-[var(--line-strong)] bg-[var(--surface-2)] hover:border-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-[6px] px-2.5 h-[32px] text-[12px] text-[var(--ink)] transition-colors"
                >
                  <span className="font-semibold text-[var(--ink)] whitespace-nowrap">
                    Browse {episodes.length.toLocaleString("en-US")} tasks
                  </span>
                  <span aria-hidden="true" className="text-[var(--line-strong)]">
                    │
                  </span>
                  <span className="font-mono font-semibold text-[var(--ink-secondary)] truncate max-w-[220px] sm:max-w-none">
                    {activeEpisode.repo} / {activeEpisode.task_id}
                  </span>
                  <span aria-hidden="true" className="text-[11px] text-[var(--ink-muted)]">
                    ▾
                  </span>
                </button>
              </PopoverTrigger>

              <PopoverContent
                align="start"
                onOpenAutoFocus={(e) => {
                  e.preventDefault();
                  searchInputRef.current?.focus();
                }}
                className="w-[460px] max-w-[94vw] rounded-[8px] border border-[var(--line-strong)] bg-[var(--surface-2)] p-0 text-[12px] text-[var(--ink)] shadow-lg overflow-hidden"
              >
                {/* Picker Title + Close */}
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-[var(--line-subtle)] bg-[var(--surface-1)]">
                  <span className="font-semibold text-[13px] text-[var(--ink)]">
                    Browse recorded tasks
                  </span>
                  <button
                    type="button"
                    aria-label="Close task picker"
                    onClick={() => {
                      setPickerOpen(false);
                      pickerTriggerRef.current?.focus();
                    }}
                    className="h-6 w-6 rounded-[4px] inline-flex items-center justify-center text-[var(--ink-muted)] hover:bg-[var(--surface-3)] hover:text-[var(--ink)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Search Input + Population Provenance Note */}
                <div className="p-3 border-b border-[var(--line-subtle)] space-y-2">
                  <div className="relative flex items-center">
                    <Search className="h-3.5 w-3.5 text-[var(--ink-muted)] absolute left-2.5 pointer-events-none" />
                    <input
                      ref={searchInputRef}
                      type="search"
                      value={pickerQuery}
                      onChange={(e) => {
                        setPickerQuery(e.target.value);
                        setPickerCursor(0);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "ArrowDown") {
                          e.preventDefault();
                          if (filteredEpisodes.length > 0) {
                            setPickerCursor((c) => (c + 1) % filteredEpisodes.length);
                          }
                        } else if (e.key === "ArrowUp") {
                          e.preventDefault();
                          if (filteredEpisodes.length > 0) {
                            setPickerCursor(
                              (c) => (c - 1 + filteredEpisodes.length) % filteredEpisodes.length
                            );
                          }
                        } else if (e.key === "Enter") {
                          e.preventDefault();
                          const chosen = filteredEpisodes[safePickerCursor];
                          if (chosen) {
                            handleSelectEpisode(chosen.origIdx);
                          }
                        } else if (e.key === "Escape") {
                          e.preventDefault();
                          setPickerOpen(false);
                          pickerTriggerRef.current?.focus();
                        }
                      }}
                      placeholder="Search repository, task ID or issue..."
                      aria-label="Search repository, task ID or issue"
                      className="w-full h-[32px] pl-8 pr-2.5 rounded-[6px] border border-[var(--line-strong)] bg-[var(--editor)] font-mono text-[12px] text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>

                  <p className="m-0 text-[11px] leading-[15px] text-[var(--ink-muted)]">
                    {episodes.length.toLocaleString("en-US")} recorded tasks · Seeded draw from
                    non-blind Practice 270 Run 1 (270 tasks: 44 trained-only, 76 both pass, 20
                    base-only, 130 neither).
                  </p>
                </div>

                {/* Episode Results List */}
                <div
                  role="listbox"
                  aria-label="Recorded Practice 270 tasks"
                  className="max-h-[280px] overflow-y-auto divide-y divide-[var(--line-subtle)]"
                >
                  {filteredEpisodes.length === 0 ? (
                    <div className="px-4 py-6 text-center space-y-2">
                      <p className="m-0 text-[12px] text-[var(--ink-secondary)]">
                        No recorded tasks match &ldquo;{pickerQuery.trim()}&rdquo;.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setPickerQuery("");
                          setPickerCursor(0);
                          searchInputRef.current?.focus();
                        }}
                        className="font-mono text-[11px] text-[var(--accent)] hover:underline"
                      >
                        Clear search filter
                      </button>
                    </div>
                  ) : (
                    filteredEpisodes.map(({ ep, origIdx }, listPos) => {
                      const isActive = origIdx === episodeIndex;
                      const isHighlighted = listPos === safePickerCursor;
                      const baseOut = getPickerTraceOutcome(ep.plain_gemma);
                      const trainedOut = getPickerTraceOutcome(ep.wcmax_a6);

                      return (
                        <button
                          key={ep.task_id}
                          type="button"
                          role="option"
                          aria-selected={isActive}
                          onMouseEnter={() => setPickerCursor(listPos)}
                          onClick={() => handleSelectEpisode(origIdx)}
                          className={`w-full px-3.5 py-2.5 text-left flex items-start gap-2.5 transition-colors ${
                            isHighlighted
                              ? "bg-[var(--surface-3)]"
                              : isActive
                              ? "bg-[var(--surface-1)]"
                              : "bg-[var(--surface-2)] hover:bg-[var(--surface-3)]"
                          }`}
                        >
                          <span className="mt-0.5 w-4 shrink-0 inline-flex items-center justify-center text-[var(--accent)]">
                            {isActive && <Check className="h-3.5 w-3.5" />}
                          </span>

                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center justify-between gap-2 font-mono text-[11.5px]">
                              <span className="font-semibold text-[var(--ink)] truncate">
                                {ep.repo}
                              </span>
                              <span className="text-[var(--ink-muted)] shrink-0">
                                {ep.task_id}
                              </span>
                            </div>

                            <div className="text-[12px] text-[var(--ink-secondary)] line-clamp-1">
                              {ep.issue_title}
                            </div>

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[10.5px] tabular-nums">
                              <span className="text-[var(--ink-muted)]">
                                Base:{" "}
                                <strong className={baseOut.toneClass}>{baseOut.label}</strong> (
                                {ep.plain_gemma.tool_calls.toLocaleString("en-US")} calls)
                              </span>
                              <span className="text-[var(--ink-muted)]">
                                Trained:{" "}
                                <strong className={trainedOut.toneClass}>
                                  {trainedOut.label}
                                </strong>{" "}
                                ({ep.wcmax_a6.tool_calls.toLocaleString("en-US")} calls)
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>

                {/* Picker Footer */}
                <div className="px-3.5 py-2.5 border-t border-[var(--line-subtle)] bg-[var(--surface-1)] space-y-1">
                  <div className="text-[11px] text-[var(--ink-muted)]">
                    Seeded examples for inspection, not rate estimation.
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPickerOpen(false);
                      switchMode("doctor");
                    }}
                    className="font-medium text-[11.5px] text-[var(--accent)] hover:text-[var(--accent-hover)] hover:underline"
                  >
                    Analyse your own evaluation results → Run Doctor
                  </button>
                </div>
              </PopoverContent>
            </Popover>

            <span className="font-mono text-[11px] text-[var(--ink-muted)] tabular-nums whitespace-nowrap">
              {(episodeIndex + 1).toLocaleString("en-US")} of{" "}
              {episodes.length.toLocaleString("en-US")} · Non-blind Practice 270
            </span>

            {/* Separate Compact Issue & Source Popover (includes selection_seed) */}
            <Popover open={issueOpen} onOpenChange={setIssueOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className="inline-flex items-center gap-1 h-[26px] rounded-[4px] border border-transparent px-1.5 font-mono text-[11px] text-[var(--ink-muted)] hover:border-[var(--line)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                >
                  <Info className="h-3.5 w-3.5 text-[var(--accent)] shrink-0" />
                  <span>Issue &amp; source</span>
                </button>
              </PopoverTrigger>
              <PopoverContent
                align="start"
                className="w-[420px] max-w-[92vw] rounded-[8px] border border-[var(--line)] bg-[var(--surface-2)] p-4 text-[12px] text-[var(--ink)] shadow-none space-y-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-[var(--ink-muted)]">
                    {safeGithubUrl ? (
                      <a
                        href={safeGithubUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[var(--accent)] hover:underline"
                      >
                        <span>{activeEpisode.repo}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : (
                      <span className="font-semibold text-[var(--ink)]">
                        {activeEpisode.repo}
                      </span>
                    )}
                    <span>
                      SPDX: {activeEpisode.spdx_license} · {activeEpisode.base_commit.slice(0, 8)}
                    </span>
                  </div>
                  <div className="font-semibold text-[13px] text-[var(--ink)]">
                    {activeEpisode.issue_title}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="font-mono text-[10.5px] uppercase text-[var(--ink-muted)]">
                    Reference Target File(s)
                  </div>
                  <div className="rounded-[4px] border border-[var(--line-subtle)] bg-[var(--editor)] px-2.5 py-1.5 font-mono text-[11.5px] text-[var(--cyan)]">
                    {activeEpisode.reference_fix_files.join(", ")}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="font-mono text-[10.5px] uppercase text-[var(--ink-muted)]">
                    Issue Excerpt
                  </div>
                  <pre className="m-0 max-h-36 overflow-y-auto rounded-[6px] border border-[var(--line-subtle)] bg-[var(--editor)] p-2.5 font-mono text-[11px] leading-[16px] text-[var(--ink-secondary)] whitespace-pre-wrap">
                    {activeEpisode.problem_excerpt}
                  </pre>
                </div>

                <div className="border-t border-[var(--line-subtle)] pt-2 text-[11.5px] leading-[17px] text-[var(--ink-muted)]">
                  <strong className="text-[var(--ink-secondary)]">
                    Deterministic Selection Rule (seed {replayEpisodes.selection_seed}):
                  </strong>{" "}
                  {replayEpisodes.selection_rule}
                </div>
              </PopoverContent>
            </Popover>
          </div>

          {/* Right: Dynamically Derived Quick-Preset Pills */}
          <div
            role="group"
            aria-label="Quick recorded task presets"
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0"
          >
            {indexedEpisodes.map(({ ep, origIdx }) => {
              const isSelected = episodeIndex === origIdx;
              const repoSlug = ep.repo.split("/").at(-1) ?? ep.repo;
              const outcomeText = getQuickOutcomeLabel(ep);
              return (
                <button
                  key={ep.task_id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleSelectEpisode(origIdx)}
                  className={`h-[30px] px-2.5 rounded-[6px] border inline-flex items-center gap-1.5 text-[12px] whitespace-nowrap transition-colors ${
                    isSelected
                      ? "border-[var(--accent)] bg-[var(--surface-3)] text-[var(--ink)] font-semibold"
                      : "border-[var(--line)] bg-[var(--surface-2)] text-[var(--ink-secondary)] hover:border-[var(--line-strong)] hover:text-[var(--ink)]"
                  }`}
                >
                  <span className="font-mono text-[11.5px]">{repoSlug}</span>
                  <span aria-hidden="true" className="text-[var(--ink-muted)]">
                    ·
                  </span>
                  <span className="text-[var(--ink-secondary)]">{outcomeText}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Bottom Header Line: Forensic Headline + Compact Data-Derived Comparison Summary Strip (P1.1) */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-1 min-w-0">
          <h1 className="m-0 truncate text-[13.5px] sm:text-[14.5px] font-semibold leading-[20px] text-[var(--ink)]">
            {getForensicHeadline(activeEpisode)}
          </h1>

          <div
            aria-label="Recorded milestone comparison summary"
            className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10.5px] leading-[15px] text-[var(--ink-muted)] tabular-nums shrink-0"
          >
            <span>{formatMilestoneSummary("Base", activeEpisode.plain_gemma)}</span>
            <span aria-hidden="true" className="text-[var(--line-strong)]">
              │
            </span>
            <span>{formatMilestoneSummary("Trained", activeEpisode.wcmax_a6)}</span>
          </div>
        </div>
      </div>

      {/* Mobile/Tablet (<1024px) Persistent Paired Outcome Strip + Active Pane Switcher */}
      <div className="lg:hidden border-b border-[var(--line)] bg-[var(--surface-2)] px-3 py-2 space-y-2">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setMobileSide("plain")}
            className={`rounded-[6px] border p-2 text-left ${
              mobileSide === "plain"
                ? "border-[var(--accent)] bg-[var(--surface-3)]"
                : "border-[var(--line)] bg-[var(--surface-1)]"
            }`}
          >
            <div className="font-mono text-[11px] font-semibold text-[var(--ink)] truncate">
              A · Plain Gemma
            </div>
            <div className="mt-1">
              <span
                className={`inline-block rounded-[4px] border px-1.5 py-0.5 font-mono text-[10.5px] font-semibold ${plainBadge.className}`}
              >
                {plainBadge.text}
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setMobileSide("wcmax")}
            className={`rounded-[6px] border p-2 text-left ${
              mobileSide === "wcmax"
                ? "border-[var(--accent)] bg-[var(--surface-3)]"
                : "border-[var(--line)] bg-[var(--surface-1)]"
            }`}
          >
            <div className="font-mono text-[11px] font-semibold text-[var(--ink)] truncate">
              B · wcmax-a6
            </div>
            <div className="mt-1">
              <span
                className={`inline-block rounded-[4px] border px-1.5 py-0.5 font-mono text-[10.5px] font-semibold ${wcmaxBadge.className}`}
              >
                {wcmaxBadge.text}
              </span>
            </div>
          </button>
        </div>
      </div>

      {/* Row 2 (minmax(0, 1fr)): 2-Column Aligned Dual-Agent Panes */}
      <div className="debugger-comparison flex-1 min-h-0">
        <div className={`${mobileSide === "plain" ? "flex" : "hidden"} lg:grid min-h-0 min-w-0 flex-col`}>
          <DualAgentPane
            paneCode="A"
            roleLabel="Base model"
            displayTitle="Plain Gemma 4 26B-A4B"
            taskId={activeEpisode.task_id}
            trace={activeEpisode.plain_gemma}
            frameIndex={frameIndex}
            maxFrames={maxFrames}
            maxToolCalls={maxToolCalls}
            viewTab={plainView}
            seekNonce={seekNonce}
            resetNonce={resetNonce}
            onChangeViewTab={setPlainView}
            onSeekFrame={handleSeek}
          />
        </div>

        <div
          className={`${
            mobileSide === "wcmax" ? "flex" : "hidden"
          } lg:grid min-h-0 min-w-0 flex-col lg:border-l lg:border-[var(--line)]`}
        >
          <DualAgentPane
            paneCode="B"
            roleLabel="Trained model"
            displayTitle="wcmax-a6"
            taskId={activeEpisode.task_id}
            trace={activeEpisode.wcmax_a6}
            frameIndex={frameIndex}
            maxFrames={maxFrames}
            maxToolCalls={maxToolCalls}
            viewTab={wcmaxView}
            seekNonce={seekNonce}
            resetNonce={resetNonce}
            onChangeViewTab={setWcmaxView}
            onSeekFrame={handleSeek}
          />
        </div>
      </div>

      {/* Row 3 (96px on lg): Paired Semantic Execution Timeline & Transport */}
      <ReplayTransport
        episode={activeEpisode}
        frameIndex={frameIndex}
        maxFrames={maxFrames}
        isPlaying={isPlaying}
        speed={speed}
        targetFrameIndex={targetMilestone.frameIndex}
        targetCallNumber={targetMilestone.callNumber}
        divergenceFrameIndex={divergenceMilestone.frameIndex}
        divergenceLabel={divergenceMilestone.label}
        divergenceTitle={divergenceMilestone.title}
        onSeek={handleSeek}
        onTogglePlay={handleTogglePlay}
        onRestart={handleRestart}
        onStepPrev={handleStepPrev}
        onStepNext={handleStepNext}
        onCycleSpeed={handleCycleSpeed}
        onJumpTarget={handleJumpTarget}
        onJumpDivergence={handleJumpDivergence}
        onJumpFinal={handleJumpFinal}
      />

      {/* Row 4: Bottom Bridge Bar (--lovable-safe-right in styles.css governs right clearance) */}
      <footer className="debugger-bridge shrink-0 border-t border-[var(--line)] bg-[var(--canvas)] py-1 flex items-center justify-between gap-2 text-[11.5px]">
        <div className="font-mono text-[11px] text-[var(--ink-muted)] truncate">
          Recorded execution · No login · No backend · Keys:{" "}
          <span className="text-[var(--ink-secondary)]">Space</span> play ·{" "}
          <span className="text-[var(--ink-secondary)]">←/→</span> step ·{" "}
          <span className="text-[var(--ink-secondary)]">D</span> divergence ·{" "}
          <span className="text-[var(--ink-secondary)]">1–4</span> modes
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => switchMode("challenge")}
            className="inline-flex items-center gap-1 font-medium text-[var(--accent)] hover:text-[var(--accent-hover)] whitespace-nowrap"
          >
            <span>Beat the Patch Judge →</span>
          </button>

          <button
            type="button"
            onClick={() => switchMode("doctor")}
            className="inline-flex items-center gap-1 font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] whitespace-nowrap"
          >
            <span>Diagnose runs →</span>
          </button>
        </div>
      </footer>
    </div>
  );
};
