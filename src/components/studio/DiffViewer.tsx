import React from "react";
import type { ReplayModelTrace, ReplayStep } from "@/types/data";

export interface ExtractedDiffHunk {
  stepIndex: number;
  turnIndex: number;
  callNumber: number;
  toolName: string;
  filepath: string;
  strategy?: string | undefined;
  occurrences?: number | undefined;
  lines: string[];
  truncatedExcerpt: boolean;
}

export function unescapeJsonStringFragment(raw: string): string {
  let out = "";
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === "\\" && i + 1 < raw.length) {
      const next = raw[i + 1];
      if (next === "n") {
        out += "\n";
        i++;
        continue;
      }
      if (next === "r") {
        i++;
        continue;
      }
      if (next === "t") {
        out += "  ";
        i++;
        continue;
      }
      if (next === '"' || next === "\\" || next === "/") {
        out += next;
        i++;
        continue;
      }
    }
    out += ch;
  }
  return out;
}

export function parseReplayStepOutput(step: ReplayStep): {
  isDiff: boolean;
  filepath?: string | undefined;
  metaNote?: string | undefined;
  lines: string[];
  truncatedExcerpt: boolean;
} {
  const raw = step.output_excerpt ?? "";
  const isEditTool = step.tool_name === "edit_file" || step.tool_name === "write_file";

  if (isEditTool && raw.trim().startsWith("{")) {
    try {
      const parsed = JSON.parse(raw) as {
        status?: string;
        filepath?: string;
        occurrences?: number;
        strategy?: string;
        diff?: string;
      };
      if (typeof parsed.diff === "string") {
        const metaParts = [
          parsed.filepath,
          parsed.strategy
            ? `strategy=${parsed.strategy === "exact" ? "exact string match" : parsed.strategy}`
            : null,
          parsed.occurrences !== undefined ? `occurrences=${parsed.occurrences}` : null,
        ].filter(Boolean);
        return {
          isDiff: true,
          filepath: parsed.filepath ?? step.target,
          metaNote: metaParts.join(" · "),
          lines: parsed.diff.replace(/\s+$/, "").split("\n"),
          truncatedExcerpt: false,
        };
      }
    } catch {
      const diffMarker = '"diff": "';
      const markerIdx = raw.indexOf(diffMarker);
      if (markerIdx !== -1) {
        let fragment = raw.slice(markerIdx + diffMarker.length);
        fragment = fragment.replace(/"\s*\}?\s*$/, "");
        const fpMatch = raw.match(/"filepath":\s*"([^"]+)"/);
        const stratMatch = raw.match(/"strategy":\s*"([^"]+)"/);
        const occMatch = raw.match(/"occurrences":\s*(\d+)/);
        const filepath = fpMatch?.[1] ?? step.target;
        const metaParts = [
          filepath,
          stratMatch?.[1]
            ? `strategy=${stratMatch[1] === "exact" ? "exact string match" : stratMatch[1]}`
            : null,
          occMatch?.[1] ? `occurrences=${occMatch[1]}` : null,
        ].filter(Boolean);
        const unescaped = unescapeJsonStringFragment(fragment);
        const rawLines = unescaped.split("\n");
        // Drop trailing blank space line if truncated right on indentation
        while (rawLines.length > 1 && (rawLines[rawLines.length - 1] ?? "").trim() === "") {
          rawLines.pop();
        }
        return {
          isDiff: true,
          filepath,
          metaNote: metaParts.join(" · "),
          lines: rawLines,
          truncatedExcerpt: true,
        };
      }
    }
  }

  if (!raw.trim()) {
    return {
      isDiff: false,
      lines: [
        step.status === "error"
          ? "(command exited with error and empty output)"
          : "(ok — empty output)",
      ],
      truncatedExcerpt: false,
    };
  }

  const lines = raw.split("\n");
  const looksLikeDiff =
    isEditTool ||
    lines.some(
      (l) => l.startsWith("@@ ") || l.startsWith("--- a/") || l.startsWith("+++ b/")
    );

  return {
    isDiff: looksLikeDiff,
    filepath: step.target || undefined,
    lines,
    truncatedExcerpt: false,
  };
}

export function extractTraceDiffHunks(trace: ReplayModelTrace): ExtractedDiffHunk[] {
  const hunks: ExtractedDiffHunk[] = [];
  trace.steps.forEach((step, idx) => {
    if (step.tool_name === "edit_file" || step.tool_name === "write_file") {
      const parsed = parseReplayStepOutput(step);
      if (parsed.lines.length > 0) {
        const occMatch = (step.output_excerpt ?? "").match(/"occurrences":\s*(\d+)/);
        const stratMatch = (step.output_excerpt ?? "").match(/"strategy":\s*"([^"]+)"/);
        hunks.push({
          stepIndex: idx,
          turnIndex: step.turn_index,
          callNumber: step.tool_call_number,
          toolName: step.tool_name,
          filepath: parsed.filepath ?? step.target ?? "unknown",
          strategy: stratMatch?.[1],
          occurrences: occMatch?.[1] ? Number(occMatch[1]) : undefined,
          lines: parsed.lines,
          truncatedExcerpt: parsed.truncatedExcerpt,
        });
      }
    }
  });
  return hunks;
}

export function classifyDiffLine(
  line: string
): "added" | "removed" | "hunk" | "header" | "context" {
  if (
    line.startsWith("diff --git") ||
    line.startsWith("index ") ||
    line.startsWith("--- ") ||
    line.startsWith("+++ ")
  ) {
    return "header";
  }
  if (line.startsWith("@@")) {
    return "hunk";
  }
  if (line.startsWith("+")) {
    return "added";
  }
  if (line.startsWith("-")) {
    return "removed";
  }
  return "context";
}

interface DiffLinesBlockProps {
  lines: string[];
  compact?: boolean | undefined;
  showLineNumbers?: boolean | undefined;
}

export const DiffLinesBlock: React.FC<DiffLinesBlockProps> = ({
  lines,
  compact = false,
  showLineNumbers = !compact,
}) => {
  return (
    <div
      className={`font-mono ${
        compact ? "text-[12px] leading-[18px]" : "text-[12.5px] leading-[19px]"
      } bg-[var(--editor)] select-text`}
    >
      {lines.map((line, idx) => {
        const kind = classifyDiffLine(line);
        const rowClass =
          kind === "added"
            ? "diff-line--added"
            : kind === "removed"
            ? "diff-line--removed"
            : kind === "hunk"
            ? "diff-line--hunk font-medium"
            : kind === "header"
            ? "diff-line--header font-medium"
            : "diff-line--context";

        if (!showLineNumbers) {
          return (
            <div key={idx} className={rowClass}>
              <pre className="m-0 px-3 whitespace-pre-wrap break-words font-mono text-inherit leading-inherit">
                {line || " "}
              </pre>
            </div>
          );
        }

        return (
          <div key={idx} className={`grid grid-cols-[2.5rem_minmax(0,1fr)] ${rowClass}`}>
            <span className="select-none bg-[var(--editor-gutter)] px-2 text-right text-[11px] text-[var(--ink-disabled)] tabular-nums border-r border-[var(--line-subtle)]">
              {(idx + 1).toLocaleString("en-US")}
            </span>
            <pre className="m-0 px-2.5 whitespace-pre-wrap break-words font-mono text-inherit leading-inherit">
              {line || " "}
            </pre>
          </div>
        );
      })}
    </div>
  );
};

interface EmptyPatchForensicCardProps {
  firstReferenceReadCall: number | null;
  totalToolCalls: number;
  patchBytes: number;
  outcome: string;
}

export const EmptyPatchForensicCard: React.FC<EmptyPatchForensicCardProps> = ({
  firstReferenceReadCall,
  totalToolCalls,
  patchBytes,
  outcome,
}) => {
  return (
    <div className="flex h-full min-h-[220px] flex-col items-center justify-center p-6 text-center bg-[var(--editor)]">
      <div className="w-full max-w-md rounded-[8px] border border-[var(--line)] bg-[var(--surface-1)] p-5 text-left space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 font-mono text-[13px] font-semibold text-[var(--amber)]">
            <span aria-hidden="true" className="text-[15px]">
              ∅
            </span>
            <span>Empty patch · No submitted changes</span>
          </span>
          <span className="rounded-[4px] border border-[var(--amber)]/30 bg-[var(--amber-soft)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--amber)] tabular-nums">
            {patchBytes.toLocaleString("en-US")} B
          </span>
        </div>

        <div className="space-y-1.5 text-[12.5px] text-[var(--ink-secondary)]">
          {firstReferenceReadCall !== null ? (
            <p className="m-0">
              Target file opened at{" "}
              <span className="font-mono font-semibold text-[var(--cyan)] tabular-nums">
                call {firstReferenceReadCall.toLocaleString("en-US")}
              </span>
              .
            </p>
          ) : (
            <p className="m-0">Target reference file was not opened before termination.</p>
          )}
          <p className="m-0">
            Run ended after{" "}
            <span className="font-mono font-semibold text-[var(--ink)] tabular-nums">
              {totalToolCalls.toLocaleString("en-US")}
            </span>{" "}
            tool calls ({outcome === "no_patch" ? "no edit issued" : outcome}).
          </p>
        </div>

        <div className="border-t border-[var(--line-subtle)] pt-2.5 flex items-center justify-between font-mono text-[11.5px] text-[var(--ink-muted)] tabular-nums">
          <span>0 bytes changed</span>
          {firstReferenceReadCall !== null && totalToolCalls > firstReferenceReadCall && (
            <span className="text-[var(--amber)]">
              {(totalToolCalls - firstReferenceReadCall).toLocaleString("en-US")} post-target calls · 0 edits
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

interface TracePatchViewerProps {
  trace: ReplayModelTrace;
  activeStepIndex: number;
  onJumpToStep?: (stepIdx: number) => void;
}

export const TracePatchViewer: React.FC<TracePatchViewerProps> = ({
  trace,
  activeStepIndex,
  onJumpToStep,
}) => {
  const hunks = React.useMemo(() => extractTraceDiffHunks(trace), [trace]);

  if (trace.patch_bytes === 0 || hunks.length === 0) {
    return (
      <EmptyPatchForensicCard
        firstReferenceReadCall={trace.first_reference_file_read_call}
        totalToolCalls={trace.tool_calls}
        patchBytes={trace.patch_bytes}
        outcome={trace.outcome}
      />
    );
  }

  return (
    <div className="divide-y divide-[var(--line)] bg-[var(--editor)]">
      {/* Top Patch Summary Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[var(--surface-1)] px-3 py-2 text-[11.5px]">
        <div className="flex items-center gap-2 font-mono">
          <span
            className={`inline-flex items-center gap-1 rounded-[4px] px-1.5 py-0.5 font-semibold ${
              trace.resolved
                ? "bg-[var(--emerald-soft)] text-[var(--emerald)] border border-[var(--emerald)]/30"
                : "bg-[var(--rose-soft)] text-[var(--rose)] border border-[var(--rose)]/30"
            }`}
          >
            {trace.resolved ? "✓ Sealed pytest PASSED" : "× Sealed pytest FAILED"}
          </span>
          <span className="text-[var(--ink-secondary)] tabular-nums">
            {trace.patch_bytes.toLocaleString("en-US")} B submitted ·{" "}
            {hunks.length.toLocaleString("en-US")} recorded edit{" "}
            {hunks.length === 1 ? "excerpt" : "excerpts"}
          </span>
        </div>
        <span className="font-mono text-[11px] text-[var(--ink-muted)]">
          Recorded edit_file excerpts
        </span>
      </div>

      {hunks.map((hunk, i) => {
        const isReached = activeStepIndex >= hunk.stepIndex;
        const isCurrent = activeStepIndex === hunk.stepIndex;
        const strategyLabel =
          hunk.strategy === "exact" ? "exact string match" : hunk.strategy;

        return (
          <div key={`${hunk.turnIndex}-${i}`} className="bg-[var(--editor)]">
            <div
              className={`flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 border-b border-[var(--line-subtle)] font-mono text-[11.5px] ${
                isCurrent ? "bg-[var(--editor-active)]" : "bg-[var(--surface-2)]"
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="rounded-[4px] bg-[var(--emerald-soft)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--emerald)] tabular-nums">
                  Call {hunk.callNumber.toLocaleString("en-US")}
                </span>
                <span className="truncate font-semibold text-[var(--ink)]">{hunk.filepath}</span>
                {strategyLabel && (
                  <span className="text-[11px] text-[var(--ink-muted)]">({strategyLabel})</span>
                )}
              </div>
              <div className="flex items-center gap-2">
                {!isReached && (
                  <span className="text-[10.5px] text-[var(--amber)]">
                    Ahead of playhead
                  </span>
                )}
                {onJumpToStep && (
                  <button
                    type="button"
                    onClick={() => onJumpToStep(hunk.stepIndex)}
                    className="rounded-[4px] border border-[var(--line)] bg-[var(--surface-1)] px-2 py-0.5 text-[10.5px] text-[var(--ink-secondary)] hover:border-[var(--accent)] hover:text-[var(--ink)]"
                  >
                    Inspect Turn {hunk.turnIndex.toLocaleString("en-US")}
                  </button>
                )}
              </div>
            </div>

            {hunk.truncatedExcerpt && (
              <div className="px-3 py-1.5 bg-[var(--amber-soft)]/45 border-b border-[var(--line-subtle)] font-mono text-[11px] text-[var(--ink-secondary)] tabular-nums">
                Recorded edit excerpt · 420 B captured in trace · Full submitted patch ={" "}
                {trace.patch_bytes.toLocaleString("en-US")} B
              </div>
            )}

            <DiffLinesBlock lines={hunk.lines} compact />

            {hunk.truncatedExcerpt && (
              <div className="px-3 py-1.5 bg-[var(--surface-1)] border-t border-[var(--line-subtle)] font-mono text-[10.5px] text-[var(--ink-muted)] text-center">
                ── End of recorded excerpt · remaining submitted patch evaluated in sealed pytest ──
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
