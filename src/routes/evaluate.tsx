import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { FileUp, ShieldCheck } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { EmptyState, PageHeader } from "@/components/halo/chrome";
import { RunColumn } from "@/components/halo/timeline";
import { firstDivergence, judgeRun, parseRun, type Run } from "@/lib/trajectory";

export const Route = createFileRoute("/evaluate")({
  head: () => ({ meta: [{ title: "Paired Run Inspector — Halo Repair Lab" }, { name: "description", content: "Compare two agent runs locally in your browser." }] }),
  component: EvaluatePage,
});

type Slot = { run?: Run; name?: string; error?: string };

function EvaluatePage() {
  const [slots, setSlots] = useState<[Slot, Slot]>([{}, {}]);
  const [target, setTarget] = useState("");
  const [cursor, setCursor] = useState(0);
  const [a, b] = [slots[0].run, slots[1].run];
  const len = Math.max(a?.steps.length ?? 0, b?.steps.length ?? 0, 1);
  const div = useMemo(() => (a && b ? firstDivergence(a, b) : null), [a, b]);

  const load = async (i: 0 | 1, file?: File) => {
    if (!file) return;
    const text = await file.text();
    let slot: Slot;
    try { slot = { run: parseRun(text, i === 0 ? "Run A" : "Run B"), name: file.name }; }
    catch (e) { slot = { name: file.name, error: e instanceof Error ? e.message : "Could not read file." }; }
    setSlots((s) => { const n = [...s] as [Slot, Slot]; n[i] = slot; return n; });
    setCursor(Number.MAX_SAFE_INTEGER);
  };

  return (
    <div className="space-y-10">
      <PageHeader kicker="03 · Evaluate Your Runs" title="Paired Run Inspector">
        Load two trajectories of the same task. The inspector flags whether each run located the target file, edited it, and finished — and where the runs diverge.
      </PageHeader>
      <p className="flex items-center gap-2 text-sm text-muted-foreground"><ShieldCheck className="h-4 w-4 text-success" /> Files are read with the browser's File API and never uploaded.</p>
      <div className="grid gap-4 md:grid-cols-3">
        {([0, 1] as const).map((i) => (
          <label key={i} className="flex cursor-pointer flex-col gap-2 rounded-sm border border-dashed border-border bg-card p-5 transition-colors hover:border-foreground/40"
            onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void load(i, e.dataTransfer.files[0]); }}>
            <span className="flex items-center gap-2 font-medium"><FileUp className="h-4 w-4 text-accent" /> {i === 0 ? "Run A" : "Run B"}</span>
            <span className="truncate font-mono text-xs text-muted-foreground">{slots[i].name ?? "Drop or choose .json / .jsonl"}</span>
            {slots[i].error && <span className="text-xs text-destructive">{slots[i].error}</span>}
            {slots[i].run && <span className="text-xs text-success">{slots[i].run!.steps.length} steps parsed</span>}
            <input type="file" accept=".json,.jsonl,application/json" className="sr-only" aria-label={`Upload ${i === 0 ? "Run A" : "Run B"}`} onChange={(e) => void load(i, e.target.files?.[0])} />
          </label>
        ))}
        <div className="flex flex-col gap-2 rounded-sm border border-border bg-card p-5">
          <Label htmlFor="target">Target file (ground-truth location)</Label>
          <Input id="target" placeholder="e.g. src/pkg/module.py" value={target} onChange={(e) => setTarget(e.target.value)} className="font-mono text-xs" />
          <span className="text-xs text-muted-foreground">Suffix match; used for the located / edited flags.</span>
        </div>
      </div>
      <details className="rounded-sm border border-border bg-card p-4 text-sm">
        <summary className="cursor-pointer font-medium">Accepted format</summary>
        <pre className="mt-3 overflow-x-auto font-mono text-xs text-muted-foreground">{`{ "label": "...", "model": "...", "steps": [
  { "kind": "search|read|edit|run|think|finish", "target": "path/to/file", "content": "..." }
] }
// Also: a bare array of steps, or JSONL with one step per line.
// Aliases: action/type/tool → kind, path/file → target, observation/text/command → content.`}</pre>
      </details>
      {!a && !b ? (
        <EmptyState title="Load a pair of runs to begin">Nothing is analysed until you provide files. No sample data is shown.</EmptyState>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-px overflow-hidden rounded-sm border border-border bg-border sm:grid-cols-3">
            <Stat label="First divergence" value={a && b ? (div === null ? "identical" : `step ${div + 1}`) : "needs both runs"} />
            {[a, b].map((r, i) => {
              const v = r && judgeRun(r, target || undefined);
              return <Stat key={i} label={i === 0 ? "Run A verdict" : "Run B verdict"} value={!r ? "—" : !target ? "set target file" : v!.locatedNotRepaired ? "located, not repaired" : v!.editedAt !== null ? `edited at step ${v!.editedAt + 1}` : v!.locatedAt !== null ? "located, unfinished" : "never located"} />;
            })}
          </div>
          <Slider aria-label="Reveal steps" min={0} max={len - 1} step={1} value={[Math.min(cursor, len - 1)]} onValueChange={([v]) => setCursor(v ?? 0)} />
          <div className="grid gap-4 lg:grid-cols-2">
            {[a, b].map((r, i) => r
              ? <RunColumn key={i} run={r} targetFile={target || undefined} cursor={Math.min(cursor, len - 1)} divergence={div} onSelect={setCursor} />
              : <EmptyState key={i} title={`Waiting for ${i === 0 ? "Run A" : "Run B"}`} />)}
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-card p-4">
      <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="mt-1 font-serif text-xl">{value}</p>
    </div>
  );
}
