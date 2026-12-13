export type ArtifactSpec = {
  name: string;
  url: string;
  expectedSha256: string;
  description: string;
};

export type ArtifactVerification = {
  name: string;
  url: string;
  byteLength: number | null;
  actual: string | null;
  expected: string;
  matches: boolean;
  error?: string;
};

export type IntegrityState =
  | "unchecked"
  | "checking"
  | "verified"
  | "mismatch"
  | "error";

/**
 * Independently locked SHA-256 digests matching S:\halo-data\v8_step5\lovable_trusted_data_sha256.json.
 * Stored outside src/data/ so verification hashes the raw published /data/*.json bytes via WebCrypto.
 */
export const LOCKED_ARTIFACTS: readonly ArtifactSpec[] = [
  {
    name: "replay_episodes.json",
    url: "/data/replay_episodes.json",
    expectedSha256: "0d2e882c49b20187b69b5d0949fdc85be3057b8d43e3ce997f12fb3fd6fef756",
    description: "3 seeded Practice 270 paired execution replays (seed 20261210)",
  },
  {
    name: "judge_deck.json",
    url: "/data/judge_deck.json",
    expectedSha256: "eb8f7091174575bfbf27052ac3c657d94d4b850f314a016495a0744c76d25366",
    description: "40 held-out 50/50 candidate diffs from val_200repos (seed 20261210)",
  },
  {
    name: "leaderboard_metrics.json",
    url: "/data/leaderboard_metrics.json",
    expectedSha256: "897690a11cbcfefa5889e61afa6a9d6213330d914a370d81ac7f51fb16905561",
    description: "Blind 3-seed fresh300, Practice 270, external124, Patch Judge & guardrails",
  },
  {
    name: "stepc_2x2_factorial.json",
    url: "/data/stepc_2x2_factorial.json",
    expectedSha256: "593175567282f625e76388b7790330a21a2eef610339454c5992745d4387c664",
    description: "4,608-branch 2x2 Policed vs Unpoliced x alpha in {0,16,32} factorial sweep",
  },
  {
    name: "whitecircle_policy_findings.json",
    url: "/data/whitecircle_policy_findings.json",
    expectedSha256: "28e0485a969af70decc5d0c351b7b56cc9a71a9616ab67e710ae6bec0fb9a82a",
    description: "12,514 completed White Circle 7-policy checks & quantile_norm receipts",
  },
  {
    name: "failure_taxonomy.json",
    url: "/data/failure_taxonomy.json",
    expectedSha256: "869ab6b0f0f876cdd945414e246beb8642b3edad05f017edcd79d2b104a60ae3",
    description: "79.25% (42/53) fix-in-view by Call 12 & calls 15-20 budget_warning audit",
  },
  {
    name: "modal_b200_telemetry.json",
    url: "/data/modal_b200_telemetry.json",
    expectedSha256: "2166f7a17eb1e9ade5308c02ae99707eb56a9257ad211e6488be2f853f3be044",
    description: "463-sample [vllm-load 10s] Modal B200 concurrency series & credit ledger",
  },
  {
    name: "bundle_sha256_manifest.json",
    url: "/data/bundle_sha256_manifest.json",
    expectedSha256: "43e0c6128be4bed8ea3533e890a9986d161564707e6727af3d831cd472f71ea6",
    description: "Compiler manifest of locked byte sizes and SHA-256 digests",
  },
] as const;

export function bufferToHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export async function sha256ArrayBuffer(bytes: ArrayBuffer): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error("Web Crypto API (crypto.subtle) is unavailable in this context.");
  }
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return bufferToHex(digest);
}

export async function verifyArtifact(
  artifact: ArtifactSpec,
  fetchImpl: typeof fetch = globalThis.fetch
): Promise<ArtifactVerification> {
  const expected = artifact.expectedSha256.toLowerCase();

  if (!globalThis.crypto?.subtle) {
    return {
      name: artifact.name,
      url: artifact.url,
      byteLength: null,
      actual: null,
      expected,
      matches: false,
      error: "Web Crypto unavailable",
    };
  }

  try {
    const response = await fetchImpl(artifact.url, {
      cache: "no-store",
      credentials: "same-origin",
    });

    if (!response.ok) {
      return {
        name: artifact.name,
        url: artifact.url,
        byteLength: null,
        actual: null,
        expected,
        matches: false,
        error: `HTTP ${response.status}`,
      };
    }

    const bytes = await response.arrayBuffer();
    const actual = await sha256ArrayBuffer(bytes);

    return {
      name: artifact.name,
      url: artifact.url,
      byteLength: bytes.byteLength,
      actual,
      expected,
      matches: actual === expected,
    };
  } catch (err) {
    return {
      name: artifact.name,
      url: artifact.url,
      byteLength: null,
      actual: null,
      expected,
      matches: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function verifyAllArtifacts(
  onProgress?: (completed: number, total: number) => void,
  fetchImpl: typeof fetch = globalThis.fetch
): Promise<{
  state: IntegrityState;
  results: ArtifactVerification[];
  matchedCount: number;
}> {
  const results: ArtifactVerification[] = [];
  const total = LOCKED_ARTIFACTS.length;

  for (let i = 0; i < total; i++) {
    const spec = LOCKED_ARTIFACTS[i];
    if (!spec) continue;
    const res = await verifyArtifact(spec, fetchImpl);
    results.push(res);
    onProgress?.(i + 1, total);
  }

  const hasError = results.some((r) => Boolean(r.error));
  const matchedCount = results.filter((r) => r.matches).length;

  let state: IntegrityState = "error";
  if (!hasError && results.length === 8 && matchedCount === 8) {
    state = "verified";
  } else if (!hasError) {
    state = "mismatch";
  }

  return { state, results, matchedCount };
}
