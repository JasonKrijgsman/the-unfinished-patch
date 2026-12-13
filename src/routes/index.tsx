import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Halo Repair Lab — found the file, never made the repair" },
      { name: "description", content: "Interactive research lab on software agents that locate the faulty file yet finish without patching it." },
    ],
  }),
  component: Index,
});

const SECTIONS = [
  { to: "/replay", n: "01", title: "Replay", body: "Step through paired agent trajectories side by side, pause, and jump straight to where they part ways." },
  { to: "/patch-challenge", n: "02", title: "Patch Challenge", body: "Read the located file, choose the patch you believe repairs it, and check your call against the verified answer." },
  { to: "/evaluate", n: "03", title: "Evaluate Your Runs", body: "Drop two trajectory files into the Paired Run Inspector. Everything is parsed locally; nothing leaves the tab." },
  { to: "/research", n: "04", title: "Research & Reproduce", body: "The definitions, the evidence drawer, and the exact commands to regenerate every artefact." },
] as const;

function Index() {
  return (
    <div>
      <section className="grid gap-12 border-b border-border pb-16 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-end">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-accent">Research note · agent failure analysis</p>
          <h1 className="mt-4 text-5xl font-medium leading-[1.02] md:text-7xl">
            Gemma found the file.<br />
            <em className="text-muted-foreground">Then it stopped.</em>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted-foreground">
            Halo Repair Lab studies one specific gap in software agents: the trajectory reaches the relevant
            file, reads it, and then ends the episode without an edit. Localisation succeeded; repair never happened.
          </p>
        </div>
        <figure aria-label="Located-not-repaired pattern" className="rounded-sm border border-border bg-card p-6 font-mono text-xs">
          {[
            ["search", "query → candidate files", "text-halo"],
            ["read", "target file opened", "text-halo"],
            ["think", "diagnosis written", "text-muted-foreground"],
            ["edit", "— no edit issued —", "text-muted-foreground line-through"],
            ["finish", "episode ends", "text-accent"],
          ].map(([k, d, c]) => (
            <div key={k} className="grid grid-cols-[4.5rem_minmax(0,1fr)] border-b border-border/60 py-2.5 last:border-0">
              <span className="uppercase text-muted-foreground">{k}</span>
              <span className={c}>{d}</span>
            </div>
          ))}
          <figcaption className="mt-4 font-sans text-[11px] text-muted-foreground">Schematic of the failure shape, not data.</figcaption>
        </figure>
      </section>
      <section className="grid gap-px border-b border-border bg-border md:grid-cols-2">
        {SECTIONS.map((s) => (
          <Link key={s.to} to={s.to} className="group bg-background p-8 transition-colors hover:bg-card">
            <span className="font-mono text-xs text-accent">{s.n}</span>
            <h2 className="mt-2 text-3xl font-medium group-hover:underline group-hover:decoration-accent group-hover:underline-offset-4">{s.title}</h2>
            <p className="mt-3 max-w-md text-muted-foreground">{s.body}</p>
          </Link>
        ))}
      </section>
    </div>
  );
}
