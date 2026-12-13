// Shared schema + analysis for agent trajectories. Pure functions, browser-only, no network.
export type StepKind = "think" | "search" | "read" | "edit" | "run" | "finish" | "other";

export interface Step {
  kind: StepKind;
  target?: string | undefined;
  content?: string | undefined;
}

export interface Run {
  label: string;
  model?: string | undefined;
  steps: Step[];
}

export interface Episode {
  id: string;
  title: string;
  task?: string;
  targetFile?: string;
  source?: string;
  runs: Run[];
}

const KINDS: StepKind[] = ["think", "search", "read", "edit", "run", "finish", "other"];

export function normalizeKind(raw: unknown): StepKind {
  const k = String(raw ?? "").toLowerCase();
  if ((KINDS as string[]).includes(k)) return k as StepKind;
  if (/(open|view|cat|read)/.test(k)) return "read";
  if (/(grep|find|search|ls)/.test(k)) return "search";
  if (/(edit|write|patch|replace|create|str_replace|apply)/.test(k)) return "edit";
  if (/(bash|exec|run|test|python)/.test(k)) return "run";
  if (/(submit|finish|done|stop)/.test(k)) return "finish";
  if (/(thought|reason|plan|think)/.test(k)) return "think";
  return "other";
}

function toStep(raw: unknown): Step {
  if (typeof raw === "string") return { kind: "other", content: raw };
  const r = (raw ?? {}) as Record<string, unknown>;
  const target = r["target"] ?? r["path"] ?? r["file"];
  const content = r["content"] ?? r["observation"] ?? r["text"] ?? r["command"];
  return {
    kind: normalizeKind(r["kind"] ?? r["action"] ?? r["type"] ?? r["tool"]),
    target: target == null ? undefined : String(target),
    content: content == null ? undefined : typeof content === "string" ? content : JSON.stringify(content),
  };
}

/** Parse a single run from JSON (object with steps / array of steps) or JSONL. Throws a readable Error. */
export function parseRun(text: string, fallbackLabel: string): Run {
  const trimmed = text.trim();
  if (!trimmed) throw new Error("File is empty.");
  let data: unknown;
  try {
    data = JSON.parse(trimmed);
  } catch {
    const lines = trimmed.split(/\r?\n/).filter((l) => l.trim());
    try {
      data = lines.map((l) => JSON.parse(l));
    } catch {
      throw new Error("Not valid JSON or JSONL.");
    }
  }
  if (Array.isArray(data)) return { label: fallbackLabel, steps: data.map(toStep) };
  if (data && typeof data === "object") {
    const o = data as Record<string, unknown>;
    const steps = o["steps"] ?? o["trajectory"] ?? o["history"];
    if (!Array.isArray(steps)) throw new Error('Expected an array of steps, or an object with a "steps" array.');
    return {
      label: typeof o["label"] === "string" ? o["label"] : fallbackLabel,
      model: typeof o["model"] === "string" ? o["model"] : undefined,
      steps: steps.map(toStep),
    };
  }
  throw new Error("Unsupported structure.");
}

const sameFile = (a?: string, b?: string) => {
  if (!a || !b) return false;
  const na = a.replace(/^\.?\//, "");
  const nb = b.replace(/^\.?\//, "");
  return na === nb || na.endsWith("/" + nb) || nb.endsWith("/" + na);
};

export interface RunVerdict {
  locatedAt: number | null; // first read/search of target file
  editedAt: number | null; // first edit of target file
  finished: boolean;
  /** Found the file, never edited it, yet finished — the central failure mode. */
  locatedNotRepaired: boolean;
}

export function judgeRun(run: Run, targetFile?: string | undefined): RunVerdict {
  let locatedAt: number | null = null;
  let editedAt: number | null = null;
  run.steps.forEach((s, i) => {
    if (!targetFile || !sameFile(s.target, targetFile)) return;
    if (locatedAt === null && (s.kind === "read" || s.kind === "search")) locatedAt = i;
    if (editedAt === null && s.kind === "edit") editedAt = i;
  });
  const finished = run.steps.some((s) => s.kind === "finish");
  return { locatedAt, editedAt, finished, locatedNotRepaired: locatedAt !== null && editedAt === null && finished };
}

/** Index of first step where the two runs differ in action kind or target; null if identical. */
export function firstDivergence(a: Run, b: Run): number | null {
  const n = Math.max(a.steps.length, b.steps.length);
  for (let i = 0; i < n; i++) {
    const x = a.steps[i];
    const y = b.steps[i];
    if (!x || !y) return i;
    if (x.kind !== y.kind || (x.target ?? "") !== (y.target ?? "")) return i;
  }
  return null;
}
