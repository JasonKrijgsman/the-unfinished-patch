# Halo Repair Lab: The Unfinished Patch

Live studio: https://halo-repair-lab.lovable.app
License: Apache-2.0
Team lead: @JasonKrijgsman

Interactive software-agent debugging, patch verification, and evaluation workbench built with [Lovable](https://lovable.dev) for the White Circle Halo Competition (`ft-gemma` and `lovable` partner track).

## What is inside

1. **Agent Debugger (`/`)**: Searchable paired replay across three recorded `Practice 270` Run 1 software-repair episodes (`pallets/click / click_2935`, `joke2k/faker / faker_2088`, and `materialsproject/custodian / custodian_362`), comparing base `google/gemma-4-26B-A4B-it` against Halo surgical-edit LoRA `wcmax-a6` (`lora_alpha=6`).
2. **Patch Judge (`/judge`)**: Balanced 40-diff interactive challenge (`20` passing and `20` failing non-empty patches from `val_200repos.jsonl`) comparing human verdicts against base Gemma (`0.5486` AUROC on 200 unseen repositories) and our 1-token Halo Patch Judge (`0.7782` AUROC on 200 unseen repositories; `0.8816` AUROC on `external124`).
3. **Run Doctor (`/doctor`)**: Browser-local paired JSONL/CSV evaluation comparator (exact two-sided McNemar test and zero-byte diff diagnostics) plus an interactive `OfflineGRPO` `quantile_norm` Reward Doctor demonstrating why `#(-0.5) <= #(+1.0)` prevents negative-reward sign inversion.
4. **Evidence and Reproduce (`/evidence`)**: Blind 3-seed `fresh300` primary inference (`49.33` to `57.33` resolved tasks out of 300 unseen repositories, `+16.22%` relative, repository-level paired sign-flip `p = 0.00456`), `12,514` completed `WhiteCircleScorer` checks across 7 policies, Modal `B200` execution telemetry, and live in-browser WebCrypto SHA-256 verification across all 8 static JSON bundles in `public/data/`.

## Linked White Circle Halo Competition Artifacts

- Halo public fork (`work` branch): https://github.com/JasonKrijgsman/halo/tree/work
- Post-trained Gemma 4 26B-A4B LoRA checkpoint: https://huggingface.co/JasonKrijgsman/gemma-4-26b-a4b-halo-swe
- Post-training and Patch Judge dataset: https://huggingface.co/datasets/JasonKrijgsman/halo-gemma4-swe-posttrain
- Blind `fresh300` evaluation dataset: https://huggingface.co/datasets/JasonKrijgsman/halo-gemma4-fresh300-eval
- Static writeup mirror: https://huggingface.co/spaces/JasonKrijgsman/halo-gemma4-swe-writeup

## Run locally

```bash
bun install
bun run test
bun run build
bun run preview
```

Zero backend services, zero user tracking, zero external API calls, and zero blind `fresh300` transcripts are bundled; every displayed metric verifies in-browser against locked JSON artifacts via WebCrypto SHA-256.
