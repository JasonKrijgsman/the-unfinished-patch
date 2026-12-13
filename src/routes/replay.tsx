import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Pause, Play, SkipBack, SkipForward, GitFork, RotateCcw } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState, PageHeader } from "@/components/halo/chrome";
import { RunColumn } from "@/components/halo/timeline";
import { firstDivergence, type Episode } from "@/lib/trajectory";
import replays from "@/data/replays.json";

const EPISODES = replays as unknown as Episode[];

export const Route = createFileRoute("/replay")({
  validateSearch: z.object({ ep: z.string().optional() }),
  head: () => ({ meta: [{ title: "Replay — Halo Repair Lab" }, { name: "description", content: "Side-by-side replay of paired agent trajectories." }] }),
  component: ReplayPage,
});

function ReplayPage() {
  const { ep } = Route.useSearch();
  const navigate = Route.useNavigate();
  const episode = EPISODES.find((e) => e.id === ep) ?? EPISODES[0];
  return (
    <div className="space-y-10">
      <PageHeader kicker="01 · Replay" title="Two runs, one file, different endings.">
        Step through paired trajectories in lockstep. The divergence marker shows the first step where the runs take a different action.
      </PageHeader>
      {!episode ? (
        <EmptyState title="No verified replays yet" file="src/data/replays.json">
          Failure examples are synced from the project's standalone repository as verified JSON. Once they land, each
          becomes selectable here. To view your own runs now, use Evaluate Your Runs.
        </EmptyState>
      ) : (
        <Player key={episode.id} episode={episode} onPick={(id) => navigate({ search: { ep: id } })} />
      )}
    </div>
  );
}

function Player({ episode, onPick }: { episode: Episode; onPick: (id: string) => void }) {
  const [a, b] = episode.runs;
  const len = Math.max(...episode.runs.map((r) => r.steps.length), 1);
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const div = useMemo(() => (a && b ? firstDivergence(a, b) : null), [a, b]);

  useEffect(() => {
    if (!playing) return;
    if (cursor >= len - 1) { setPlaying(false); return; }
    const t = setTimeout(() => setCursor((c) => c + 1), 900);
    return () => clearTimeout(t);
  }, [playing, cursor, len]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input,textarea,[role=combobox]")) return;
      if (e.key === "ArrowRight") setCursor((c) => Math.min(len - 1, c + 1));
      if (e.key === "ArrowLeft") setCursor((c) => Math.max(0, c - 1));
      if (e.key === " ") { e.preventDefault(); setPlaying((p) => !p); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [len]);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 rounded-sm border border-border bg-card p-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] sm:items-center">
          <Select value={episode.id} onValueChange={onPick}>
            <SelectTrigger aria-label="Failure example"><SelectValue /></SelectTrigger>
            <SelectContent>
              {EPISODES.map((e) => <SelectItem key={e.id} value={e.id}>{e.title}</SelectItem>)}
            </SelectContent>
          </Select>
          <div className="min-w-0 text-sm text-muted-foreground">
            {episode.task && <p className="line-clamp-2">{episode.task}</p>}
            {episode.targetFile && <p className="font-mono text-xs">target: <span className="text-foreground">{episode.targetFile}</span></p>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="icon" aria-label="Restart" onClick={() => { setPlaying(false); setCursor(0); }}><RotateCcw /></Button>
          <Button variant="outline" size="icon" aria-label="Previous step" onClick={() => setCursor((c) => Math.max(0, c - 1))}><SkipBack /></Button>
          <Button size="icon" aria-label={playing ? "Pause" : "Play"} onClick={() => { if (cursor >= len - 1) setCursor(0); setPlaying((p) => !p); }}>
            {playing ? <Pause /> : <Play />}
          </Button>
          <Button variant="outline" size="icon" aria-label="Next step" onClick={() => setCursor((c) => Math.min(len - 1, c + 1))}><SkipForward /></Button>
          <Button variant="outline" disabled={div === null} onClick={() => { setPlaying(false); if (div !== null) setCursor(div); }}>
            <GitFork /> {div === null ? "Runs identical" : "Jump to divergence"}
          </Button>
          <span className="ml-1 font-mono text-xs text-muted-foreground">step {cursor + 1}/{len}</span>
        </div>
      </div>
      <input type="range" aria-label="Scrub timeline" min={0} max={len - 1} value={cursor} onChange={(e) => setCursor(Number(e.target.value))} className="w-full accent-accent" />
      <div className="grid gap-4 lg:grid-cols-2">
        {episode.runs.slice(0, 2).map((r, i) => (
          <RunColumn key={i} run={r} targetFile={episode.targetFile} cursor={cursor} divergence={div} onSelect={setCursor} />
        ))}
      </div>
      {episode.source && <p className="font-mono text-xs text-muted-foreground">source: {episode.source}</p>}
    </div>
  );
}
