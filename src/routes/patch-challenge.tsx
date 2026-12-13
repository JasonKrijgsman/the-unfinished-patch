import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/halo/chrome";
import { cn } from "@/lib/utils";
import challenges from "@/data/challenges.json";

interface Challenge {
  id: string; title: string; file: string; context?: string; excerpt?: string;
  patches: { id: string; label: string; diff: string }[];
  correctPatchId: string; rationale?: string; source?: string;
}
const CHALLENGES = challenges as unknown as Challenge[];

export const Route = createFileRoute("/patch-challenge")({
  head: () => ({ meta: [{ title: "Patch Challenge — Halo Repair Lab" }, { name: "description", content: "Pick the patch the agent should have written." }] }),
  component: ChallengePage,
});

function ChallengePage() {
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<Record<string, string>>({});
  const c = CHALLENGES[idx];
  const answered = Object.entries(picked);
  const correct = answered.filter(([id, p]) => CHALLENGES.find((x) => x.id === id)?.correctPatchId === p).length;
  return (
    <div className="space-y-10">
      <PageHeader kicker="02 · Patch Challenge" title="The agent stopped here. Would you?">
        Each round shows the file an agent located. Choose the patch you believe repairs the bug, then reveal the verified answer.
      </PageHeader>
      {!c ? (
        <EmptyState title="No verified challenges yet" file="src/data/challenges.json">
          Rounds are built from verified repair cases in the standalone repository. Each round needs the located file, candidate
          patches and the patch that passed the hidden tests.
        </EmptyState>
      ) : (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_16rem]">
          <Round key={c.id} c={c} pick={picked[c.id]} onPick={(p) => setPicked((s) => ({ ...s, [c.id]: p }))} />
          <aside className="space-y-4">
            <div className="rounded-sm border border-border bg-card p-4">
              <p className="font-mono text-xs uppercase text-muted-foreground">Your score</p>
              <p className="mt-1 font-serif text-4xl">{correct}<span className="text-muted-foreground">/{answered.length}</span></p>
            </div>
            <ol className="space-y-1">
              {CHALLENGES.map((x, i) => (
                <li key={x.id}>
                  <button type="button" onClick={() => setIdx(i)} className={cn("w-full truncate rounded-sm px-3 py-2 text-left text-sm", i === idx ? "bg-secondary" : "hover:bg-secondary/60")}>
                    <span className="mr-2 font-mono text-xs text-accent">{String(i + 1).padStart(2, "0")}</span>{x.title}
                  </button>
                </li>
              ))}
            </ol>
            {idx < CHALLENGES.length - 1 && picked[c.id] && <Button className="w-full" onClick={() => setIdx(idx + 1)}>Next round</Button>}
          </aside>
        </div>
      )}
    </div>
  );
}

function Round({ c, pick, onPick }: { c: Challenge; pick?: string | undefined; onPick: (id: string) => void }) {
  const [sel, setSel] = useState(pick);
  const revealed = !!pick;
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-3xl font-medium">{c.title}</h2>
        <p className="mt-1 font-mono text-xs text-muted-foreground">{c.file}</p>
        {c.context && <p className="mt-3 text-muted-foreground">{c.context}</p>}
      </div>
      {c.excerpt && <pre className="overflow-x-auto rounded-sm border border-border bg-card p-4 font-mono text-xs leading-relaxed">{c.excerpt}</pre>}
      <div role="radiogroup" aria-label="Candidate patches" className="space-y-3">
        {c.patches.map((p) => {
          const isRight = p.id === c.correctPatchId;
          return (
            <button key={p.id} type="button" role="radio" aria-checked={sel === p.id} disabled={revealed} onClick={() => setSel(p.id)}
              className={cn("block w-full rounded-sm border bg-card text-left transition-colors",
                sel === p.id ? "border-foreground" : "border-border hover:border-foreground/40",
                revealed && isRight && "border-success", revealed && pick === p.id && !isRight && "border-destructive")}>
              <div className="flex items-center justify-between border-b border-border px-4 py-2 text-sm font-medium">
                {p.label}
                {revealed && (isRight ? <Check className="h-4 w-4 text-success" /> : pick === p.id ? <X className="h-4 w-4 text-destructive" /> : null)}
              </div>
              <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed">
                {p.diff.split("\n").map((l, i) => (
                  <span key={i} className={cn("block", l.startsWith("+") && "text-success", l.startsWith("-") && "text-destructive")}>{l || " "}</span>
                ))}
              </pre>
            </button>
          );
        })}
      </div>
      {!revealed ? (
        <Button disabled={!sel} onClick={() => sel && onPick(sel)}>Verify my patch</Button>
      ) : (
        <div className={cn("rounded-sm border p-4", pick === c.correctPatchId ? "border-success/50 bg-success/10" : "border-destructive/40 bg-destructive/10")}>
          <p className="font-medium">{pick === c.correctPatchId ? "Correct — this is the verified repair." : "Not this one — the verified repair is highlighted."}</p>
          {c.rationale && <p className="mt-2 text-sm text-muted-foreground">{c.rationale}</p>}
          {c.source && <p className="mt-2 font-mono text-xs text-muted-foreground">source: {c.source}</p>}
        </div>
      )}
    </div>
  );
}
