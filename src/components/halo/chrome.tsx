import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

const NAV = [
  { to: "/replay", n: "01", label: "Replay" },
  { to: "/patch-challenge", n: "02", label: "Patch Challenge" },
  { to: "/evaluate", n: "03", label: "Evaluate Your Runs" },
  { to: "/research", n: "04", label: "Research & Reproduce" },
] as const;

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-6 py-4 lg:flex-row lg:items-center lg:justify-between">
        <Link to="/" className="flex items-baseline gap-3">
          <span aria-hidden className="relative inline-block h-4 w-4 shrink-0 rounded-full border-2 border-accent">
            <span className="absolute inset-[3px] rounded-full bg-foreground" />
          </span>
          <span className="font-serif text-xl font-semibold tracking-tight">Halo Repair Lab</span>
        </Link>
        <nav aria-label="Primary" className="-mx-1 flex gap-1 overflow-x-auto">
          {NAV.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="group whitespace-nowrap rounded-sm px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
              activeProps={{ className: "bg-secondary text-foreground" }}
            >
              <span className="mr-1.5 font-mono text-[11px] text-accent">{item.n}</span>
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-border">
      <div className="mx-auto flex max-w-7xl flex-col gap-2 px-6 py-8 font-mono text-xs text-muted-foreground sm:flex-row sm:justify-between">
        <span>Halo Repair Lab · runs entirely in your browser</span>
        <span>No login · no backend · no external model calls · no analytics</span>
      </div>
    </footer>
  );
}

export function PageHeader({ kicker, title, children }: { kicker: string; title: string; children?: ReactNode }) {
  return (
    <div className="border-b border-border pb-8">
      <p className="font-mono text-xs uppercase tracking-[0.2em] text-accent">{kicker}</p>
      <h1 className="mt-3 max-w-4xl text-4xl font-medium leading-[1.05] md:text-6xl">{title}</h1>
      {children && <div className="mt-5 max-w-2xl text-lg leading-relaxed text-muted-foreground">{children}</div>}
    </div>
  );
}

export function EmptyState({ title, file, children }: { title: string; file?: string; children?: ReactNode }) {
  return (
    <div className="rule-grid rounded-sm border border-dashed border-border bg-card/60 px-8 py-14 text-center">
      <div aria-hidden className="mx-auto mb-5 h-10 w-10 rounded-full border-2 border-dashed border-accent/60" />
      <h3 className="text-2xl font-medium">{title}</h3>
      {children && <div className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-muted-foreground">{children}</div>}
      {file && (
        <p className="mt-5 inline-block rounded-sm bg-secondary px-3 py-1.5 font-mono text-xs text-secondary-foreground">
          awaiting sync → {file}
        </p>
      )}
    </div>
  );
}
