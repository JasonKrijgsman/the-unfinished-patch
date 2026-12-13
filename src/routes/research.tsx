import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { BookOpen, Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { EmptyState, PageHeader } from "@/components/halo/chrome";
import evidence from "@/data/evidence.json";
import reproduce from "@/data/reproduce.json";

interface Evidence { id: string; title: string; kind?: string; summary?: string; path?: string }
interface Command { label: string; command: string; note?: string }
const EVIDENCE = evidence as unknown as Evidence[];
const COMMANDS = reproduce as unknown as Command[];

export const Route = createFileRoute("/research")({
  head: () => ({ meta: [{ title: "Research & Reproduce — Halo Repair Lab" }, { name: "description", content: "Methodology, evidence and reproduction commands." }] }),
  component: ResearchPage,
});

const METHOD = [
  ["Question", "When an agent's trajectory reaches the file that the reference fix modifies, why does it sometimes finish without modifying it?"],
  ["Located", "A run counts as having located the fix if it reads or searches the file that the verified reference patch changes."],
  ["Repaired", "A run counts as repaired only if it issues an edit to that file. Whether the edit is correct is checked separately against the task's tests."],
  ["Located, not repaired", "The run located the file, issued no edit to it, and still ended the episode. This is the failure this lab is about."],
  ["Divergence", "For paired runs of the same task, the first step at which the action type or target differs."],
] as const;

function ResearchPage() {
  return (
    <div className="space-y-14">
      <PageHeader kicker="04 · Research & Reproduce" title="Definitions first, numbers only when verified.">
        This page states how each label in the lab is computed. Results appear only once verified artefacts are synced from the standalone repository.
      </PageHeader>
      <section className="grid gap-10 lg:grid-cols-[14rem_minmax(0,1fr)]">
        <h2 className="text-2xl font-medium">Methodology</h2>
        <dl className="divide-y divide-border border-y border-border">
          {METHOD.map(([t, d]) => (
            <div key={t} className="grid gap-2 py-5 sm:grid-cols-[12rem_minmax(0,1fr)]">
              <dt className="font-serif text-lg">{t}</dt>
              <dd className="leading-relaxed text-muted-foreground">{d}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="grid gap-10 lg:grid-cols-[14rem_minmax(0,1fr)]">
        <h2 className="text-2xl font-medium">Evidence</h2>
        <div className="space-y-4">
          <p className="text-muted-foreground">Every claim the lab makes links to an artefact in the evidence drawer.</p>
          <Sheet>
            <SheetTrigger asChild><Button variant="outline"><BookOpen /> Open evidence drawer ({EVIDENCE.length})</Button></SheetTrigger>
            <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
              <SheetHeader>
                <SheetTitle className="font-serif text-2xl">Evidence drawer</SheetTitle>
                <SheetDescription>Verified artefacts synced from the repository.</SheetDescription>
              </SheetHeader>
              <div className="px-4 pb-6">
                {EVIDENCE.length === 0 ? (
                  <EmptyState title="Drawer is empty" file="src/data/evidence.json">No artefacts have been synced yet.</EmptyState>
                ) : (
                  <ul className="divide-y divide-border">
                    {EVIDENCE.map((e) => (
                      <li key={e.id} className="py-4">
                        {e.kind && <p className="font-mono text-[11px] uppercase text-accent">{e.kind}</p>}
                        <p className="font-medium">{e.title}</p>
                        {e.summary && <p className="mt-1 text-sm text-muted-foreground">{e.summary}</p>}
                        {e.path && <p className="mt-1 font-mono text-xs text-muted-foreground">{e.path}</p>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </section>
      <section className="grid gap-10 lg:grid-cols-[14rem_minmax(0,1fr)]">
        <h2 className="text-2xl font-medium">Reproduce</h2>
        {COMMANDS.length === 0 ? (
          <EmptyState title="Commands not yet published" file="src/data/reproduce.json">
            Exact commands are synced together with the repository so they always match the code that produced the artefacts.
          </EmptyState>
        ) : (
          <ol className="space-y-4">{COMMANDS.map((c, i) => <CommandBlock key={i} n={i + 1} c={c} />)}</ol>
        )}
      </section>
    </div>
  );
}

function CommandBlock({ n, c }: { n: number; c: Command }) {
  const [copied, setCopied] = useState(false);
  return (
    <li className="rounded-sm border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border px-4 py-2">
        <span className="text-sm font-medium"><span className="mr-2 font-mono text-xs text-accent">{n}</span>{c.label}</span>
        <Button size="sm" variant="ghost" onClick={() => { void navigator.clipboard.writeText(c.command); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
          {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-xs">{c.command}</pre>
      {c.note && <p className="px-4 pb-3 text-xs text-muted-foreground">{c.note}</p>}
    </li>
  );
}
