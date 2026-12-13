import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Info,
  ExternalLink,
  Copy,
  Check,
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  ArrowRight,
} from "lucide-react";
import { replayEpisodes } from "@/data/bundle";
import type { ReplayEpisode, ReplayModelTrace, ReplayStep } from "@/types/data";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  DiffLinesBlock,
  TracePatchViewer,
  parseReplayStepOutput,
} from "./DiffViewer";
import { ReplayTransport } from "./ReplayTransport";
import {
  isEditableTarget,
  useStudio,
  type PaneViewTab,
  type PlaybackSpeed,
} from "./StudioContext";

const EPISODE_BUTTONS: ReadonlyArray<{
  index: number;
  num: string;
  label: string;
  outcomeHint: string;
}> = [
  { index: 0, num: "01", label: "Empty patch", outcomeHint: "Trained wins" },
  { index: 1, num: "02", label: "Control", outcomeHint: "Both pass" },
  { index: 2, num: "03", label: "Regression", outcomeHint: "Base wins" },
];

function getForensicHeadline(episode: ReplayEpisode): string {
  if (episode.category_key === "wcmax_only_win") {
    const refCall = episode.plain_gemma.first_reference_file_read_call ?? 5;
    const remaining = Math.max(0, episode.plain_gemma.tool_calls - refCall);
    const remWord = remaining === 15 ? "Fifteen" : String(remaining);
    return `Gemma found the target file on call ${refCall}. ${remWord} calls later, it finished without a patch.`;
  }
  if (episode.category_key === "both_pass") {
    return "Control case: both models locate the target file, edit, and pass sealed pytest.";
  }
  return "Counterexample: base Gemma passes sealed pytest while trained wcmax-a6 regresses.";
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
 * Color strictly reflects recorded outcome (`resolved === true` -> emerald, `no_patch` -> amber, failed test -> rose).
 */
function getOutcomeBadge(trace: ReplayModelTrace): {
  text: string;
  className: string;
} {
  if (trace.resolved) {
    return {
      text: `✓ PASSED · ${trace.patch_bytes.toLocaleString()} B`,
      className:
        "border-[var(--emerald)]/40 bg-[var(--emerald-soft)] text-[var(--emerald)]",
    };
  }
  if (trace.outcome === "no_patch") {
    return {
      text: "NO PATCH · 0 B",
      className: "border-[var(--amber)]/40 bg-[var(--amber-soft)] text-[var(--amber)]",
    };
  }
  return {
    text: `× FAILED · ${trace.patch_bytes.toLocaleString()} B`,
    className: "border-[var(--rose)]/40 bg-[var(--rose-soft)] text-[var(--rose)]",
  };
}

interface DualAgentPaneProps {
  paneCode: "A" | "B";
  roleLabel: "Base model" | "Trained model";
  displayTitle: string;
  trace: ReplayModelTrace;
  frameIndex: number;
  maxToolCalls: number;
  viewTab: PaneViewTab;
  onChangeViewTab: (tab: PaneViewTab) => void;
  onSeekFrame: (idx: number) => void;
}

const DualAgentPane: React.FC<DualAgentPaneProps> = ({
  paneCode,
  roleLabel,
  displayTitle,
  trace,
  frameIndex,
  maxToolCalls,
  viewTab,
  onChangeViewTab,
  onSeekFrame,
}) => {
  const [expandedTurns, setExpandedTurns] = useState<Record<number, boolean>>({});
  const [copiedTurn, setCopiedTurn] = useState<number | null>(null);

  const clampedIdx = Math.min(frameIndex, Math.max(0, trace.steps.length - 1));
  const activeStep: ReplayStep | undefined = trace.steps[clampedIdx];
  const finishedEarlier = frameIndex >= trace.steps.length;
  const isAtFinalTurn = clampedIdx >= trace.steps.length - 1;

  // Independent recorded call counter: freezes when agent finishes!
  const currentCall = finishedEarlier
    ? Math.min(trace.tool_calls, maxToolCalls)
    : Math.min(activeStep?.tool_call_number ?? 0, maxToolCalls);

  const outcomeBadge = useMemo(() => getOutcomeBadge(trace), [trace]);

  const targetOpenedCall = trace.first_reference_file_read_call;
  const hasOpenedTargetSoFar =
    targetOpenedCall !== null && currentCall >= targetOpenedCall;

  const firstEditCall = trace.first_edit_call;
  const hasEditedSoFar =
    firstEditCall !== null &&
    trace.steps
      .slice(0, clampedIdx + 1)
      .some((s) => s.tool_name === "edit_file" || s.tool_name === "write_file");

  // Reset manual accordion overrides when trace changes
  useEffect(() => {
    setExpandedTurns({});
  }, [trace]);

  const toggleTurnExpand = (turnIdx: number) => {
    setExpandedTurns((prev) => ({
      ...prev,
      [turnIdx]: !(prev[turnIdx] ?? false),
    }));
  };

  const handleCopyAction = async (e: React.MouseEvent, step: ReplayStep) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(step.action_summary || step.target);
    } catch {
      // Ignore clipboard failures in restricted environments
    }
    setCopiedTurn(step.turn_index);
    window.setTimeout(() => {
      setCopiedTurn((prev) => (prev === step.turn_index ? null : prev));
    }, 1400);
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
                  if (isAtFinalTurn && trace.outcome === "no_patch") {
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
              <strong className="text-[var(--ink)]">{currentCall}</strong> / {maxToolCalls} calls
            </span>
          </div>

          {/* Live Milestone Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {hasOpenedTargetSoFar && targetOpenedCall !== null ? (
              <span className="inline-flex items-center rounded-[4px] border border-[var(--cyan)]/30 bg-[var(--cyan-soft)] px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-[var(--cyan)] whitespace-nowrap tabular-nums">
                Target opened @ Call {targetOpenedCall}
              </span>
            ) : (
              <span className="inline-flex items-center rounded-[4px] border border-[var(--line-subtle)] bg-[var(--surface-2)] px-1.5 py-0.5 font-mono text-[10.5px] text-[var(--ink-muted)] whitespace-nowrap">
                Target unopened
              </span>
            )}

            {hasEditedSoFar && firstEditCall !== null ? (
              <span className="inline-flex items-center rounded-[4px] border border-[var(--emerald)]/30 bg-[var(--emerald-soft)] px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-[var(--emerald)] whitespace-nowrap tabular-nums">
                First edit @ Call {firstEditCall}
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

      {/* 32px Pane Detail Sub-Tabs: Trace | Diff / Patch | Reasoning */}
      <div className="h-[32px] shrink-0 border-b border-[var(--line-subtle)] bg-[var(--surface-2)] px-3 flex items-center justify-between gap-2">
        <div role="tablist" aria-label={`${displayTitle} view tabs`} className="flex items-center gap-1">
          {(
            [
              { id: "trace", label: "Trace" },
              { id: "diff", label: "Diff / Patch" },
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
              <span>budget_warning</span>
            </span>
          )}
          <span>
            {finishedEarlier
              ? `Done (${trace.steps.length} turns)`
              : `Turn ${activeStep?.turn_index ?? 1}/${trace.steps.length}`}
          </span>
        </div>
      </div>

      {/* Scrollable Editor Region (run-content) */}
      <div className="run-content flex-1 bg-[var(--editor)]">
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
          <div className="divide-y divide-[var(--line-subtle)]">
            {trace.steps.map((step, idx) => {
              const isCurrent = idx === clampedIdx;
              const isFuture = idx > clampedIdx;
              const isFirstTargetRead =
                targetOpenedCall !== null &&
                step.tool_call_number === targetOpenedCall &&
                step.touched_reference_file &&
                step.tool_name === "read_file";
              const isFirstEdit =
                firstEditCall !== null &&
                step.tool_call_number === firstEditCall &&
                (step.tool_name === "edit_file" || step.tool_name === "write_file");

              // Expand the active step by default, plus the target-file Call 5 milestone when viewing final outcome
              const defaultOpen =
                isCurrent || (isAtFinalTurn && isFirstTargetRead && trace.outcome === "no_patch");
              const isExpanded = expandedTurns[step.turn_index] ?? defaultOpen;

              const tag = getToolTag(step.tool_name);
              const parsedOut = parseReplayStepOutput(step);
              const previewLines = parsedOut.lines.slice(0, 12);

              return (
                <div
                  key={step.turn_index}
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
                    onClick={() => {
                      if (idx === clampedIdx) {
                        toggleTurnExpand(step.turn_index);
                      } else {
                        onSeekFrame(idx);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        if (idx === clampedIdx) {
                          toggleTurnExpand(step.turn_index);
                        } else {
                          onSeekFrame(idx);
                        }
                      }
                    }}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 cursor-pointer hover:bg-[var(--surface-hover)]/50"
                  >
                    <div className="flex items-center gap-2 min-w-0 font-mono text-[12px]">
                      <span className="w-4 text-[var(--ink-disabled)] shrink-0">
                        {isExpanded ? (
                          <ChevronDown className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5" />
                        )}
                      </span>
                      <span className="w-6 text-right text-[11px] text-[var(--ink-muted)] tabular-nums shrink-0">
                        {String(Math.min(step.tool_call_number, maxToolCalls)).padStart(2, "0")}
                      </span>
                      <span
                        className={`w-[54px] text-center rounded-[4px] border px-1 py-0.5 text-[10px] font-semibold shrink-0 ${tag.toneClass}`}
                      >
                        {tag.short}
                      </span>
                      <span
                        className="truncate text-[var(--ink)]"
                        title={step.action_summary}
                      >
                        {step.action_summary}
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
                          ▰ FIRST EDIT
                        </span>
                      )}
                      {step.budget_warning && (
                        <span
                          title={step.budget_warning}
                          className="hidden sm:inline rounded-[4px] bg-[var(--amber-soft)] px-1 py-0.5 text-[var(--amber)]"
                        >
                          warn
                        </span>
                      )}
                      {typeof step.elapsed_s === "number" && (
                        <span className="hidden md:inline text-[var(--ink-disabled)] tabular-nums">
                          {step.elapsed_s.toFixed(1)}s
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
                          Harness warning: {step.budget_warning}
                        </div>
                      )}
                      {parsedOut.isDiff ? (
                        <DiffLinesBlock lines={previewLines} compact />
                      ) : (
                        <pre className="m-0 px-3 py-2 font-mono text-[11.5px] leading-[18px] text-[var(--ink-secondary)] whitespace-pre-wrap break-words">
                          {previewLines.join("\n")}
                          {parsedOut.lines.length > 12
                            ? `\n… (${parsedOut.lines.length - 12} additional recorded lines)`
                            : ""}
                        </pre>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {viewTab === "reasoning" && (
          <div className="divide-y divide-[var(--line-subtle)] p-3 space-y-2.5">
            {trace.steps.map((step, idx) => {
              const isCurrent = idx === clampedIdx;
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
                      Turn {step.turn_index} · Call {Math.min(step.tool_call_number, maxToolCalls)} ·{" "}
                      <strong className="text-[var(--ink)]">{step.tool_name}</strong>
                    </span>
                    {step.touched_reference_file && (
                      <span className="text-[var(--cyan)]">◆ target file</span>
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

  const episodes = replayEpisodes.episodes;
  const activeEpisode = (episodes[episodeIndex] ?? episodes[0])!;
  const maxToolCalls = replayEpisodes.max_tool_calls_budget;

  const maxFrames = useMemo(
    () =>
      Math.max(
        activeEpisode.plain_gemma.steps.length,
        activeEpisode.wcmax_a6.steps.length,
        1
      ),
    [activeEpisode]
  );

  // Compute exact recorded Target milestone frame (baseline first target read)
  const targetFrameIndex = useMemo(() => {
    const pSteps = activeEpisode.plain_gemma.steps;
    const idx = pSteps.findIndex((s) => s.touched_reference_file);
    return idx >= 0 ? idx : 0;
  }, [activeEpisode]);

  // Compute exact recorded Repair Divergence frame
  const divergenceFrameIndex = useMemo(() => {
    const pSteps = activeEpisode.plain_gemma.steps;
    const wSteps = activeEpisode.wcmax_a6.steps;

    if (activeEpisode.category_key === "wcmax_only_win") {
      const wEdit = wSteps.findIndex(
        (s) => s.tool_name === "edit_file" || s.tool_name === "write_file"
      );
      if (wEdit >= 0) return wEdit;
    }
    if (activeEpisode.category_key === "plain_only_win") {
      const pEdit = pSteps.findIndex(
        (s) => s.tool_name === "edit_file" || s.tool_name === "write_file"
      );
      const wEdit = wSteps.findIndex(
        (s) => s.tool_name === "edit_file" || s.tool_name === "write_file"
      );
      if (pEdit >= 0 && wEdit >= 0) return Math.min(pEdit, wEdit);
      if (pEdit >= 0) return pEdit;
    }
    const wEdit = wSteps.findIndex(
      (s) => s.tool_name === "edit_file" || s.tool_name === "write_file"
    );
    if (wEdit >= 0) return wEdit;

    for (let i = 0; i < maxFrames; i++) {
      if (pSteps[i]?.tool_name !== wSteps[i]?.tool_name) return i;
    }
    return 0;
  }, [activeEpisode, maxFrames]);

  // Playback timer: ~650ms per frame at 1x
  useEffect(() => {
    if (!isPlaying) return;
    const intervalMs = Math.round(650 / speed);
    const timer = window.setInterval(() => {
      setFrameIndex((prev) => {
        if (prev >= maxFrames - 1) {
          setIsPlaying(false);
          return maxFrames - 1;
        }
        return prev + 1;
      });
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [isPlaying, speed, maxFrames, setFrameIndex, setIsPlaying]);

  const handleTogglePlay = useCallback(() => {
    setIsPlaying((playing) => {
      if (!playing && frameIndex >= maxFrames - 1) {
        setFrameIndex(0);
      }
      return !playing;
    });
  }, [frameIndex, maxFrames, setFrameIndex, setIsPlaying]);

  const handleRestart = useCallback(() => {
    setFrameIndex(0);
    setIsPlaying(true);
  }, [setFrameIndex, setIsPlaying]);

  const handleStepPrev = useCallback(() => {
    setIsPlaying(false);
    setFrameIndex((prev) => Math.max(0, prev - 1));
  }, [setFrameIndex, setIsPlaying]);

  const handleStepNext = useCallback(() => {
    setIsPlaying(false);
    setFrameIndex((prev) => Math.min(maxFrames - 1, prev + 1));
  }, [maxFrames, setFrameIndex, setIsPlaying]);

  const handleSeek = useCallback(
    (idx: number) => {
      setIsPlaying(false);
      setFrameIndex(Math.max(0, Math.min(maxFrames - 1, idx)));
    },
    [maxFrames, setFrameIndex, setIsPlaying]
  );

  const handleCycleSpeed = useCallback(() => {
    const order: PlaybackSpeed[] = [0.5, 1, 2];
    setSpeed((cur) => order[(order.indexOf(cur) + 1) % order.length] ?? 1);
  }, [setSpeed]);

  const handleJumpTarget = useCallback(() => {
    setIsPlaying(false);
    setFrameIndex(targetFrameIndex);
    setPlainView("trace");
  }, [targetFrameIndex, setFrameIndex, setIsPlaying, setPlainView]);

  const handleJumpDivergence = useCallback(() => {
    setIsPlaying(false);
    setFrameIndex(divergenceFrameIndex);
    setPlainView("trace");
    setWcmaxView("trace");
  }, [divergenceFrameIndex, setFrameIndex, setIsPlaying, setPlainView, setWcmaxView]);

  const handleJumpFinal = useCallback(() => {
    setIsPlaying(false);
    setFrameIndex(maxFrames - 1);
    if (activeEpisode.category_key === "wcmax_only_win") {
      setPlainView("trace");
      setWcmaxView("diff");
    }
  }, [
    activeEpisode.category_key,
    maxFrames,
    setFrameIndex,
    setIsPlaying,
    setPlainView,
    setWcmaxView,
  ]);

  // Debugger keyboard shortcuts: Space, ArrowLeft, ArrowRight, D, Home, End
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isEditableTarget(e.target)) return;

      if (e.key === " ") {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        handleStepPrev();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        handleStepNext();
      } else if (e.key === "d" || e.key === "D") {
        e.preventDefault();
        handleJumpDivergence();
      } else if (e.key === "Home") {
        e.preventDefault();
        handleSeek(0);
      } else if (e.key === "End") {
        e.preventDefault();
        handleJumpFinal();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    handleTogglePlay,
    handleStepPrev,
    handleStepNext,
    handleJumpDivergence,
    handleSeek,
    handleJumpFinal,
  ]);

  const plainBadge = getOutcomeBadge(activeEpisode.plain_gemma);
  const wcmaxBadge = getOutcomeBadge(activeEpisode.wcmax_a6);

  return (
    <div className="debugger-viewport flex flex-col">
      {/* Row 1 (64px on lg): Investigation Header */}
      <div className="min-h-[64px] lg:h-[64px] shrink-0 border-b border-[var(--line)] bg-[var(--surface-1)] px-3 lg:px-4 py-2 flex flex-col lg:flex-row lg:items-center justify-between gap-2">
        {/* Left: Repo/Task + Seeded Provenance Popover + Dynamic 1-Line Forensic Headline */}
        <div className="min-w-0 flex flex-col justify-center">
          <div className="flex flex-wrap items-center gap-2 text-[11.5px] leading-[16px]">
            <span className="font-mono font-semibold text-[var(--ink-secondary)]">
              {activeEpisode.repo} / {activeEpisode.task_id}
            </span>
            <span className="text-[var(--ink-disabled)]">·</span>
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className="inline-flex items-center gap-1 rounded-[4px] px-1.5 py-0.5 font-mono text-[11px] text-[var(--ink-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)]"
                >
                  <span>
                    Practice replay · Seeded draw ({replayEpisodes.selection_seed})
                  </span>
                  <Info className="h-3 w-3 text-[var(--accent)]" />
                </button>
              </PopoverTrigger>
              <PopoverContent
                align="start"
                className="w-[420px] max-w-[92vw] rounded-[8px] border border-[var(--line)] bg-[var(--surface-2)] p-4 text-[12px] text-[var(--ink)] shadow-none space-y-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-[var(--ink-muted)]">
                    <a
                      href={activeEpisode.github_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-[var(--accent)] hover:underline"
                    >
                      <span>{activeEpisode.repo}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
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

          <h1 className="m-0 mt-0.5 truncate text-[14.5px] sm:text-[15.5px] font-semibold leading-[22px] text-[var(--ink)]">
            {getForensicHeadline(activeEpisode)}
          </h1>
        </div>

        {/* Right: 3 Directly Visible Segmented Episode Buttons */}
        <div
          role="group"
          aria-label="Recorded replay investigations"
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0"
        >
          {EPISODE_BUTTONS.map((btn) => {
            const isSelected = episodeIndex === btn.index;
            return (
              <button
                key={btn.index}
                type="button"
                aria-pressed={isSelected}
                onClick={() => selectEpisode(btn.index)}
                className={`h-[34px] px-2.5 rounded-[6px] border inline-flex items-center gap-1.5 text-[12px] whitespace-nowrap ${
                  isSelected
                    ? "border-[var(--accent)] bg-[var(--surface-3)] text-[var(--ink)] font-semibold"
                    : "border-[var(--line)] bg-[var(--surface-2)] text-[var(--ink-secondary)] hover:border-[var(--line-strong)] hover:text-[var(--ink)]"
                }`}
              >
                <span className="font-mono text-[11px] text-[var(--accent)] tabular-nums">
                  {btn.num} ·
                </span>
                <span>{btn.label}</span>
                <span className="hidden xl:inline text-[var(--ink-muted)]">
                  · {btn.outcomeHint}
                </span>
              </button>
            );
          })}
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
            trace={activeEpisode.plain_gemma}
            frameIndex={frameIndex}
            maxToolCalls={maxToolCalls}
            viewTab={plainView}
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
            trace={activeEpisode.wcmax_a6}
            frameIndex={frameIndex}
            maxToolCalls={maxToolCalls}
            viewTab={wcmaxView}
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
        targetFrameIndex={targetFrameIndex}
        divergenceFrameIndex={divergenceFrameIndex}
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

      {/* Row 4 (36px on lg): Bottom Bridge Bar (lg:pr-44 clears Lovable's fixed bottom-right badge) */}
      <footer className="min-h-[36px] lg:h-[36px] shrink-0 border-t border-[var(--line)] bg-[var(--canvas)] px-3 lg:pl-4 lg:pr-44 py-1 flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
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
            className="inline-flex items-center gap-1 font-medium text-[var(--accent)] hover:text-[var(--accent-hover)]"
          >
            <span>Beat the Patch Judge (40 diffs)</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => switchMode("doctor")}
            className="inline-flex items-center gap-1 font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)]"
          >
            <span>Diagnose Your Halo Runs</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </footer>
    </div>
  );
};
