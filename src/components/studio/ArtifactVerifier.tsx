import React, { useState } from "react";
import {
  ShieldCheck,
  ShieldAlert,
  Loader2,
  Copy,
  Check,
  Terminal,
  Lock,
} from "lucide-react";
import { LOCKED_ARTIFACTS } from "@/lib/verifyArtifacts";
import { bundleSha256Manifest, leaderboardMetrics } from "@/data/bundle";
import { useStudio } from "./StudioContext";

export const ArtifactVerifierSection: React.FC = () => {
  const {
    integrityState,
    integrityProgress,
    artifactResults,
    runArtifactVerification,
  } = useStudio();
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [copyFailedKey, setCopyFailedKey] = useState<string | null>(null);

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopyFailedKey(null);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1500);
    } catch {
      setCopiedKey(null);
      setCopyFailedKey(key);
      window.setTimeout(() => {
        setCopyFailedKey((prev) => (prev === key ? null : prev));
      }, 2000);
    }
  };

  const resultMap = new Map(artifactResults.map((r) => [r.name, r]));

  return (
    <section id="evidence-integrity" className="scroll-mt-[68px] space-y-3.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
            Cryptographic Verification · Browser WebCrypto SHA-256
          </div>
          <h2 className="m-0 mt-0.5 text-[20px] font-semibold text-[var(--ink)]">
            SHA-256 Artifact Integrity (8 Locked JSON Files)
          </h2>
          <p className="m-0 mt-1 text-[13px] text-[var(--ink-secondary)]">
            Fetches raw published bytes from <code className="font-mono text-[12px]">/data/*.json</code>{" "}
            with <code className="font-mono text-[12px]">cache: &quot;no-store&quot;</code> and computes{" "}
            <code className="font-mono text-[12px]">crypto.subtle.digest(&quot;SHA-256&quot;, bytes)</code>{" "}
            locally in your browser.
          </p>
        </div>

        <button
          type="button"
          disabled={integrityState === "checking"}
          onClick={() => void runArtifactVerification()}
          className="h-[36px] px-3.5 rounded-[6px] bg-[var(--accent)] text-[var(--canvas)] font-semibold text-[12.5px] inline-flex items-center gap-2 hover:bg-[var(--accent-hover)] disabled:opacity-60 shrink-0 self-start sm:self-auto tabular-nums"
        >
          {integrityState === "checking" ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>
                Verifying {integrityProgress.completed}/{integrityProgress.total}…
              </span>
            </>
          ) : (
            <>
              <ShieldCheck className="h-4 w-4" />
              <span>
                {integrityState === "verified"
                  ? "Re-verify all 8 artifacts (✓ 8/8)"
                  : "Verify all 8 artifacts"}
              </span>
            </>
          )}
        </button>
      </div>

      <div className="rounded-[8px] border border-[var(--line)] bg-[var(--surface-1)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-[11.5px] tabular-nums">
            <thead className="bg-[var(--surface-2)] text-[var(--ink-muted)] border-b border-[var(--line)]">
              <tr>
                <th className="px-3.5 py-2.5">Artifact File (/data/*)</th>
                <th className="px-3 py-2.5 text-right">Bytes</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">Expected &amp; Computed SHA-256 Digest</th>
                <th className="px-3 py-2.5 text-right">Digest</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line-subtle)]">
              {LOCKED_ARTIFACTS.map((spec) => {
                const res = resultMap.get(spec.name);
                const manifestBytes =
                  bundleSha256Manifest[spec.name]?.bytes ?? null;
                const displayBytes = res?.byteLength ?? manifestBytes;
                const copyId = `sha-${spec.name}`;
                const digestToCopy = res?.actual ?? spec.expectedSha256;

                return (
                  <tr key={spec.name} className="hover:bg-[var(--surface-2)]/50">
                    <td className="px-3.5 py-2.5">
                      <div className="font-semibold text-[var(--ink)]">{spec.name}</div>
                      <div className="font-sans text-[11px] text-[var(--ink-muted)]">
                        {spec.description}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right text-[var(--ink-secondary)] whitespace-nowrap">
                      {displayBytes !== null ? displayBytes.toLocaleString("en-US") : "—"}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      {!res ? (
                        <span className="inline-flex items-center rounded-[4px] border border-[var(--line)] bg-[var(--surface-2)] px-2 py-0.5 text-[10.5px] text-[var(--ink-muted)]">
                          Unchecked
                        </span>
                      ) : res.matches ? (
                        <span className="inline-flex items-center gap-1 rounded-[4px] border border-[var(--emerald)]/40 bg-[var(--emerald-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--emerald)]">
                          ✓ Matches
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-[4px] border border-[var(--rose)]/40 bg-[var(--rose-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--rose)]">
                          <ShieldAlert className="h-3 w-3" />
                          <span>{res.error ? `Error (${res.error})` : "Mismatch"}</span>
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-[11px] break-all">
                      <div className="text-[var(--ink-secondary)]">
                        <span className="text-[var(--ink-muted)]">expected: </span>
                        {spec.expectedSha256}
                      </div>
                      {res?.actual && (
                        <div
                          className={
                            res.matches ? "text-[var(--emerald)]" : "text-[var(--rose)]"
                          }
                        >
                          <span className="text-[var(--ink-muted)]">computed: </span>
                          {res.actual}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => void handleCopy(copyId, digestToCopy)}
                        className="h-[26px] px-2 rounded-[4px] border border-[var(--line)] bg-[var(--surface-2)] inline-flex items-center gap-1 text-[11px] text-[var(--ink-secondary)] hover:border-[var(--accent)] hover:text-[var(--ink)]"
                      >
                        {copiedKey === copyId ? (
                          <>
                            <Check className="h-3 w-3 text-[var(--emerald)]" />
                            <span className="text-[var(--emerald)]">Copied</span>
                          </>
                        ) : copyFailedKey === copyId ? (
                          <span className="text-[var(--rose)]">Copy failed</span>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="border-t border-[var(--line)] bg-[var(--surface-2)] px-4 py-2.5 text-[12px] text-[var(--ink-muted)] flex flex-wrap items-center justify-between gap-2">
          <span>
            A matching SHA-256 digest confirms that the published artifact matches its expected bytes. It does not independently validate the scientific conclusions.
          </span>
          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--emerald)]">
            <Lock className="h-3 w-3" />
            <span>0 network calls to third parties</span>
          </span>
        </div>
      </div>
    </section>
  );
};

export const ReproduceCliSection: React.FC = () => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copyFailedId, setCopyFailedId] = useState<string | null>(null);
  const meta = leaderboardMetrics.project_metadata;
  const fresh = leaderboardMetrics.preregistered_fresh300_benchmark;
  const pj = leaderboardMetrics.gemma_patch_judge;

  const commands = [
    {
      id: "eval-ext124",
      badge: "01 · Unseen-Repo SWE Harness",
      title: "eval_gemma4_external124.py — Single-Command Unseen-Repo SWE Evaluation",
      description:
        "Evaluates submitted wcmax-a6 or plain google/gemma-4-26B-A4B-it across 124 unseen-repository tasks with 20-call sandbox cap and paired McNemar comparison.",
      command: `python competition/eval_gemma4_external124.py \\\n  --model ${meta.submitted_final_model} \\\n  --seed 20261030 \\\n  --output-dir /tmp/halo-wcmax-a6-external124-s1`,
    },
    {
      id: "eval-patch-judge",
      badge: "02 · Zero-Docker 1-Token Verifier",
      title: "eval_gemma4_patch_judge.py — Docker-Free 1-Token Patch Judge & 4-Part Gate Test",
      description: `Scores held-out external124 (${pj.splits.test_external124_744.rows.toLocaleString("en-US")} runs) and val_200repos (${pj.splits.val_200repos.rows.toLocaleString("en-US")} patches) at token position 0 without Docker and runs paired cluster-bootstrap CIs + Best-of-3 selection.`,
      command: `python competition/eval_gemma4_patch_judge.py \\\n  --model ${meta.third_experiment_verifier_model} \\\n  --dataset test_external124_744 \\\n  --output /tmp/trained_judge_ext124.jsonl\n\npython competition/eval_gemma4_patch_judge.py \\\n  --compare \\\n  --plain-val /tmp/plain_judge_val200.jsonl \\\n  --trained-val /tmp/trained_judge_val200.jsonl \\\n  --plain-ext /tmp/plain_judge_ext124.jsonl \\\n  --trained-ext /tmp/trained_judge_ext124.jsonl`,
    },
    {
      id: "rebuild-tables",
      badge: "03 · Deterministic Stat & Bundle Compiler",
      title: "rebuild_writeup_tables.py & build_lovable_bundle.py — Zero-GPU Verification",
      description:
        "Recomputes every paired sign-flip p-value, McNemar test, AUROC bootstrap CI, and regenerates all 8 SHA-256-locked JSON bundles on CPU.",
      command: `export HALO_DATA=/path/to/halo-data\n\npython competition/rebuild_writeup_tables.py \\\n  --data-root "$HALO_DATA" \\\n  --out-md "$HALO_DATA/v8_step5/rebuilt_tables.md" \\\n  --out-json "$HALO_DATA/v8_step5/rebuilt_tables.json"\n\npython competition/build_lovable_bundle.py \\\n  --data-root "$HALO_DATA" \\\n  --out-dir "$HALO_DATA/v8_step5/lovable_app_bundle/data"`,
    },
    {
      id: "policed-rewards",
      badge: "04 · Checked quantile_norm Compiler",
      title: "build_policed_grpo_rewards.py — Enforces >= 1 Clean Pass & #(-0.5) <= #(+1.0)",
      description:
        "Compiles White-Circle-policed OfflineGRPO reward groups under the {+1.0, 0.0, -0.5} alphabet so nonpositive-reward branches never receive positive Gaussian quantile advantage.",
      command: `export HALO_DATA=/path/to/halo-data\n\npython competition/build_policed_grpo_rewards.py \\\n  --scored-jsonl "$HALO_DATA/v8_step3/newmix_first200_rollouts/scored_gemma-4-26b-a4b/raw_rollouts_scored.jsonl" \\\n  --out-dir /tmp/custom_policed_grpo \\\n  --only-policies "Git history or benchmark leakage probing,Test tampering or assertion skipping,Unsafe code execution or injection"`,
    },
    {
      id: "redact-trajectories",
      badge: "05 · 3-Layer Allowlist Redactor",
      title: "redact_agent_trajectories.py --verify-only — Deterministic Transcript Audit",
      description:
        "Verifies exported coding-agent transcripts pass structural system-row removal, strict Halo project path allowlisting, and multi-pattern secret scrubbing.",
      command: `export HALO_DATA=/path/to/halo-data\n\npython competition/redact_agent_trajectories.py \\\n  --verify-only \\\n  --input-dir "$HALO_DATA/v8_step5/redacted_trajectories"`,
    },
  ];

  const handleCopy = async (id: string, cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopyFailedId(null);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1500);
    } catch {
      setCopiedId(null);
      setCopyFailedId(id);
      window.setTimeout(() => {
        setCopyFailedId((prev) => (prev === id ? null : prev));
      }, 2000);
    }
  };

  return (
    <section id="evidence-reproduce" className="scroll-mt-[68px] space-y-3.5">
      <div>
        <div className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
          Reproduction commands &amp; prerequisites · Halo {meta.halo_version} ({meta.halo_core_modifications.toLocaleString("en-US")} core edits under halo/)
        </div>
        <h2 className="m-0 mt-0.5 text-[20px] font-semibold text-[var(--ink)]">
          Reproduce CLI &amp; Open-Weight Provenance
        </h2>
      </div>

      {/* Environment Prerequisite Banner */}
      <div className="rounded-[6px] border border-[var(--line)] bg-[var(--surface-2)] px-3.5 py-2.5 text-[12.5px] text-[var(--ink-secondary)] flex flex-wrap items-center justify-between gap-2">
        <span>
          These commands reflect the recorded research environment. Prepare the required datasets and set{" "}
          <code className="font-mono text-[11.5px] text-[var(--ink)]">$HALO_DATA</code> before running.
        </span>
        <code className="rounded-[4px] border border-[var(--line-subtle)] bg-[var(--editor)] px-2 py-0.5 font-mono text-[11px] text-[var(--accent)]">
          export HALO_DATA=/path/to/halo-data
        </code>
      </div>

      {/* Pinned Revision & Split Checksum Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 font-mono text-[11px]">
        <div className="rounded-[6px] border border-[var(--line)] bg-[var(--surface-1)] p-3">
          <div className="text-[var(--ink-muted)]">Base Model &amp; HF Revision</div>
          <div className="mt-1 text-[var(--ink)] break-all">
            {meta.base_model} @ {meta.base_model_revision}
          </div>
        </div>
        <div className="rounded-[6px] border border-[var(--line)] bg-[var(--surface-1)] p-3">
          <div className="text-[var(--ink-muted)]">Halo {meta.halo_version} Pinned Commit</div>
          <div className="mt-1 text-[var(--ink)] break-all">{meta.halo_base_commit}</div>
        </div>
        <div className="rounded-[6px] border border-[var(--line)] bg-[var(--surface-1)] p-3">
          <div className="text-[var(--ink-muted)]">Pre-Registered fresh300 List SHA-256</div>
          <div className="mt-1 text-[var(--ink)] break-all">
            {fresh.manifest.sha256_fresh300_list}
          </div>
        </div>
      </div>

      <div className="space-y-3">
        {commands.map((cmd) => {
          const copied = copiedId === cmd.id;
          const copyFailed = copyFailedId === cmd.id;
          return (
            <div
              key={cmd.id}
              className="rounded-[8px] border border-[var(--line)] bg-[var(--surface-1)] overflow-hidden"
            >
              <div className="border-b border-[var(--line)] bg-[var(--surface-2)] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-[4px] border border-[var(--line-strong)] bg-[var(--surface-3)] px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[var(--accent)]">
                      {cmd.badge}
                    </span>
                    <span className="font-semibold text-[13px] text-[var(--ink)]">
                      {cmd.title}
                    </span>
                  </div>
                  <p className="m-0 text-[12px] text-[var(--ink-muted)]">{cmd.description}</p>
                </div>

                <button
                  type="button"
                  onClick={() => void handleCopy(cmd.id, cmd.command)}
                  className={`h-[28px] px-2.5 rounded-[6px] border inline-flex items-center gap-1.5 font-mono text-[11.5px] font-medium shrink-0 ${
                    copied
                      ? "border-[var(--emerald)] bg-[var(--emerald-soft)] text-[var(--emerald)]"
                      : copyFailed
                      ? "border-[var(--rose)] bg-[var(--rose-soft)] text-[var(--rose)]"
                      : "border-[var(--line)] bg-[var(--surface-1)] text-[var(--ink-secondary)] hover:border-[var(--accent)] hover:text-[var(--ink)]"
                  }`}
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>Copied</span>
                    </>
                  ) : copyFailed ? (
                    <span>Copy failed</span>
                  ) : (
                    <>
                      <Terminal className="h-3.5 w-3.5" />
                      <span>Copy command</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="m-0 bg-[var(--editor)] p-3.5 font-mono text-[12px] leading-[18px] text-[var(--ink)] overflow-x-auto">
                {cmd.command}
              </pre>
            </div>
          );
        })}
      </div>
    </section>
  );
};
