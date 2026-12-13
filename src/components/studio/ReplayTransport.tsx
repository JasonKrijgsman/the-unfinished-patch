import React from "react";
import { RotateCcw, SkipBack, SkipForward, Play, Pause } from "lucide-react";
import type { ReplayEpisode, ReplayModelTrace, ReplayStep } from "@/types/data";
import type { PlaybackSpeed } from "./StudioContext";
import "./ReplayTransport.css";

interface ReplayTransportProps {
  episode: ReplayEpisode;
  frameIndex: number;
  maxFrames: number;
  isPlaying: boolean;
  speed: PlaybackSpeed;
  targetFrameIndex: number;
  divergenceFrameIndex: number;
  onSeek: (frame: number) => void;
  onTogglePlay: () => void;
  onRestart: () => void;
  onStepPrev: () => void;
  onStepNext: () => void;
  onCycleSpeed: () => void;
  onJumpTarget: () => void;
  onJumpDivergence: () => void;
  onJumpFinal: () => void;
}

function getTimelineGlyph(
  trace: ReplayModelTrace,
  step: ReplayStep | undefined,
  idx: number
): {
  glyph: string;
  toneClass: string;
  label: string;
} {
  if (!step) {
    return {
      glyph: "·",
      toneClass: "replay-node-btn--idle",
      label: `${trace.model_label}: episode already complete (${trace.tool_calls} tool calls)`,
    };
  }

  const isTerminal = idx === trace.steps.length - 1;
  if (isTerminal) {
    if (trace.resolved) {
      return {
        glyph: "✓",
        toneClass: "replay-node-btn--pass",
        label: `Turn ${step.turn_index} · Final outcome: PASSED sealed pytest (${trace.patch_bytes} B)`,
      };
    }
    if (trace.outcome === "no_patch") {
      return {
        glyph: "■",
        toneClass: "replay-node-btn--exhausted",
        label: `Turn ${step.turn_index} · Budget exhausted without patch (0 B)`,
      };
    }
    return {
      glyph: "×",
      toneClass: "replay-node-btn--fail",
      label: `Turn ${step.turn_index} · Final outcome: FAILED sealed pytest (${trace.patch_bytes} B)`,
    };
  }

  if (step.tool_name === "edit_file" || step.tool_name === "write_file") {
    return {
      glyph: "▰",
      toneClass: "replay-node-btn--edit",
      label: `Turn ${step.turn_index} (Call ${step.tool_call_number}) · ${step.action_summary}`,
    };
  }

  if (step.touched_reference_file && step.tool_name === "read_file") {
    return {
      glyph: "◆",
      toneClass: "replay-node-btn--located",
      label: `Turn ${step.turn_index} (Call ${step.tool_call_number}) · Target file read: ${step.target}`,
    };
  }

  if (step.tool_name === "read_file") {
    return {
      glyph: "●",
      toneClass: "replay-node-btn--read",
      label: `Turn ${step.turn_index} (Call ${step.tool_call_number}) · ${step.action_summary}`,
    };
  }

  return {
    glyph: "•",
    toneClass: "replay-node-btn--cmd",
    label: `Turn ${step.turn_index} (Call ${step.tool_call_number}) · ${step.action_summary}`,
  };
}

export const ReplayTransport: React.FC<ReplayTransportProps> = ({
  episode,
  frameIndex,
  maxFrames,
  isPlaying,
  speed,
  targetFrameIndex,
  divergenceFrameIndex,
  onSeek,
  onTogglePlay,
  onRestart,
  onStepPrev,
  onStepNext,
  onCycleSpeed,
  onJumpTarget,
  onJumpDivergence,
  onJumpFinal,
}) => {
  const frames = React.useMemo(
    () => Array.from({ length: maxFrames }, (_, i) => i),
    [maxFrames]
  );

  const playheadPercent =
    maxFrames > 1 ? ((frameIndex + 0.5) / maxFrames) * 100 : 50;

  const plainRefCall = episode.plain_gemma.first_reference_file_read_call;
  const plainCalls = episode.plain_gemma.tool_calls;
  const showEmptyStallCallout =
    episode.category_key === "wcmax_only_win" &&
    plainRefCall !== null &&
    plainCalls > plainRefCall;

  return (
    <section
      aria-label="Paired semantic execution timeline and replay transport"
      className="replay-transport"
    >
      {/* 2-Row Paired Semantic Event Timeline */}
      <div className="replay-timeline-wrap">
        {/* Row A: Base Model */}
        <div className="replay-timeline-row">
          <span className="replay-timeline-label">A · Base</span>
          <div className="replay-timeline-track">
            <div
              aria-hidden="true"
              className="replay-playhead-marker"
              style={{ left: `calc(${playheadPercent}% - 1px)` }}
            />
            {frames.map((idx) => {
              const step = episode.plain_gemma.steps[idx];
              const meta = getTimelineGlyph(episode.plain_gemma, step, idx);
              const isCurrent = idx === frameIndex;
              const isFuture = idx > frameIndex;
              return (
                <button
                  key={`a-${idx}`}
                  type="button"
                  onClick={() => onSeek(idx)}
                  title={meta.label}
                  aria-label={`Base model frame ${idx + 1}: ${meta.label}`}
                  className={`replay-node-btn ${meta.toneClass} ${
                    isCurrent ? "replay-node-btn--active" : ""
                  } ${isFuture ? "replay-node-btn--future" : ""}`}
                >
                  {meta.glyph}
                </button>
              );
            })}
          </div>
        </div>

        {/* Row B: Trained Model */}
        <div className="replay-timeline-row">
          <span className="replay-timeline-label">B · Trained</span>
          <div className="replay-timeline-track">
            <div
              aria-hidden="true"
              className="replay-playhead-marker"
              style={{ left: `calc(${playheadPercent}% - 1px)` }}
            />
            {frames.map((idx) => {
              const step = episode.wcmax_a6.steps[idx];
              const meta = getTimelineGlyph(episode.wcmax_a6, step, idx);
              const isCurrent = idx === frameIndex;
              const isFuture = idx > frameIndex;
              return (
                <button
                  key={`b-${idx}`}
                  type="button"
                  onClick={() => onSeek(idx)}
                  title={meta.label}
                  aria-label={`Trained model frame ${idx + 1}: ${meta.label}`}
                  className={`replay-node-btn ${meta.toneClass} ${
                    isCurrent ? "replay-node-btn--active" : ""
                  } ${isFuture ? "replay-node-btn--future" : ""}`}
                >
                  {meta.glyph}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Transport Controls & Milestone Jumps */}
      <div className="replay-controls-bar">
        {/* Left: Playback Transport */}
        <div className="replay-controls-group">
          <button
            type="button"
            onClick={onRestart}
            title="Restart from Turn 1 (Home)"
            aria-label="Restart replay"
            className="replay-ctrl-btn"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onStepPrev}
            disabled={frameIndex <= 0}
            title="Previous step (←)"
            aria-label="Previous step"
            className="replay-ctrl-btn"
          >
            <SkipBack className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            title="Play or pause synchronized replay (Space)"
            aria-label={isPlaying ? "Pause replay" : "Play replay"}
            className={`replay-ctrl-btn tabular-nums ${
              isPlaying ? "replay-ctrl-btn--playing" : "replay-ctrl-btn--primary"
            }`}
          >
            {isPlaying ? (
              <>
                <Pause className="h-3.5 w-3.5 shrink-0" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 shrink-0" />
                <span>Replay</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onStepNext}
            disabled={frameIndex >= maxFrames - 1}
            title="Next step (→)"
            aria-label="Next step"
            className="replay-ctrl-btn"
          >
            <SkipForward className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onCycleSpeed}
            title="Cycle replay speed (0.5× / 1× / 2×)"
            aria-label={`Playback speed ${speed}x`}
            className="replay-ctrl-btn font-mono tabular-nums min-w-[44px]"
          >
            {speed}×
          </button>

          {/* Subtle Forensic Legend & Ep 1 Callout */}
          {showEmptyStallCallout ? (
            <span className="hidden xl:inline-flex items-center gap-1.5 ml-1.5 rounded-[4px] border border-[var(--amber)]/30 bg-[var(--amber-soft)] px-2 py-0.5 font-mono text-[11px] text-[var(--amber)] tabular-nums">
              <span>
                Call {plainRefCall} → Call {plainCalls}: {plainCalls - plainRefCall} further calls · 0 B patch
              </span>
            </span>
          ) : (
            <span className="hidden xl:inline-flex items-center gap-2.5 ml-1.5 font-mono text-[11px] text-[var(--ink-muted)]">
              <span>
                <span className="text-[var(--cyan)]">◆</span> target
              </span>
              <span>
                <span className="text-[var(--emerald)]">▰</span> edit
              </span>
              <span>
                <span className="text-[var(--emerald)]">✓</span> pass
              </span>
              <span>
                <span className="text-[var(--rose)]">×</span> fail
              </span>
            </span>
          )}
        </div>

        {/* Right: Milestone Jump Buttons + Frame Counter */}
        <div className="replay-controls-group">
          <button
            type="button"
            onClick={onJumpTarget}
            className={`replay-milestone-btn ${
              frameIndex === targetFrameIndex ? "replay-milestone-btn--active" : ""
            }`}
            title="Seek to the turn where Plain Gemma opens the target reference file"
          >
            <span className="font-mono text-[var(--cyan)]">◆</span>
            <span>Jump to Target</span>
          </button>

          <button
            type="button"
            onClick={onJumpDivergence}
            className={`replay-milestone-btn ${
              frameIndex === divergenceFrameIndex ? "replay-milestone-btn--active" : ""
            }`}
            title="Seek to the repair divergence turn (Key D)"
          >
            <span className="font-mono text-[var(--emerald)]">▰</span>
            <span>Jump to Divergence</span>
          </button>

          <button
            type="button"
            onClick={onJumpFinal}
            className={`replay-milestone-btn ${
              frameIndex === maxFrames - 1 ? "replay-milestone-btn--active" : ""
            }`}
            title="Seek to recorded final comparison (End)"
          >
            <span>Final Outcome</span>
          </button>

          <span className="ml-1 font-mono text-[11.5px] text-[var(--ink-muted)] tabular-nums whitespace-nowrap">
            Turn <strong className="text-[var(--ink)]">{frameIndex + 1}</strong>/{maxFrames}
          </span>
        </div>
      </div>
    </section>
  );
};
