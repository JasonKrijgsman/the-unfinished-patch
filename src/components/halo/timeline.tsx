import { cn } from "@/lib/utils";
import { judgeRun, type Run, type Step } from "@/lib/trajectory";

const KIND_STYLE: Record<Step["kind"], string> = {
  think: "text-muted-foreground border-border",
  search: "text-halo border-halo/40",
  read: "text-halo border-halo/40",
  edit: "text-success border-success/50",
  run: "text-foreground border-foreground/30",
  finish: "text-accent border-accent/50",
  other: "text-muted-foreground border-border",
};

export function RunColumn({
  run, targetFile, cursor, divergence, onSelect,
}: { run: Run; targetFile?: string | undefined; cursor: number; divergence: number | null; onSelect?: (i: number) => void }) {
  const v = judgeRun(run, targetFile);
  return (
    <section className="min-w-0 rounded-sm border border-border bg-card">
      <header className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
        <div className="min-w-0">
          <h3 className="truncate text-lg font-medium">{run.label}</h3>
          {run.model && <p className="truncate font-mono text-xs text-muted-foreground">{run.model}</p>}
        </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-1 font-mono text-[10px] uppercase tracking-wider">
          <Flag on={v.locatedAt !== null} label="located" />
          <Flag on={v.editedAt !== null} label="edited" />
          <Flag on={v.finished} label="finished" />
        </div>
      </header>
      {v.locatedNotRepaired && (
        <p className="border-b border-accent/30 bg-accent/10 px-4 py-2 text-xs text-accent">
          Located the target file, finished without editing it.
        </p>
      )}
      <ol className="max-h-[560px] overflow-y-auto">
        {run.steps.length === 0 && <li className="px-4 py-6 text-sm text-muted-foreground">No steps in this run.</li>}
        {run.steps.map((s, i) => {
          const hidden = i > cursor;
          const isTarget = !!targetFile && !!s.target && s.target.endsWith(targetFile.replace(/^\.?\//, ""));
          return (
            <li key={i}>
              <button
                type="button"
                onClick={() => onSelect?.(i)}
                className={cn(
                  "grid w-full grid-cols-[2.5rem_minmax(0,1fr)] gap-2 border-b border-border/60 px-4 py-2.5 text-left transition-opacity",
                  hidden && "opacity-25",
                  i === cursor && "bg-secondary",
                  i === divergence && "border-l-2 border-l-accent",
                )}
              >
                <span className="font-mono text-xs text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className={cn("rounded-sm border px-1.5 py-px font-mono text-[10px] uppercase", KIND_STYLE[s.kind])}>{s.kind}</span>
                    {s.target && (
                      <span className={cn("truncate font-mono text-xs", isTarget ? "font-semibold text-foreground" : "text-muted-foreground")}>
                        {s.target}
                      </span>
                    )}
                    {i === divergence && <span className="font-mono text-[10px] uppercase text-accent">divergence</span>}
                  </span>
                  {s.content && !hidden && (
                    <span className="mt-1 line-clamp-3 block whitespace-pre-wrap font-mono text-xs leading-relaxed text-muted-foreground">{s.content}</span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Flag({ on, label }: { on: boolean; label: string }) {
  return (
    <span className={cn("rounded-sm border px-1.5 py-0.5", on ? "border-foreground/40 text-foreground" : "border-border text-muted-foreground line-through")}>
      {label}
    </span>
  );
}
