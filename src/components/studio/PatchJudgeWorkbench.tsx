import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Shuffle,
  RotateCcw,
  ArrowRight,
  ExternalLink,
  ChevronDown,
  ChevronRight,
  AlertTriangle,
  Lock,
  CheckCircle2,
  XCircle,
  Info,
} from "lucide-react";
import { judgeDeck, leaderboardMetrics } from "@/data/bundle";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DiffLinesBlock } from "./DiffViewer";
import { isEditableTarget, useStudio } from "./StudioContext";

export const PatchJudgeWorkbench: React.FC = () => {
  const { cardIndex, setCardIndex, guesses, setGuesses } = useStudio();
  const [checkExcerptOpen, setCheckExcerptOpen] = useState<boolean>(false);
  const [problemOpen, setProblemOpen] = useState<boolean>(true);
  const [filterDisagreements, setFilterDisagreements] = useState<boolean>(false);

  const cards = judgeDeck.cards;
  const sb = judgeDeck.scoreboard_benchmarks;
  const meta = leaderboardMetrics.project_metadata;
  const pjGate = leaderboardMetrics.gemma_patch_judge.evaluation_and_gate_verdict.gate_verdict;
  const v200 = pjGate.val_200repos;
  const ext744 = pjGate.test_external124_744;

  const card = (cards[cardIndex] ?? cards[0])!;
  const userGuess = guesses[card.card_number];
  const isRevealed = userGuess !== undefined;

  const deckFalsePositiveChecks = useMemo(
    () => cards.filter((c) => c.check_signal === "passed" && !c.resolved).length,
    [cards]
  );

  const playedStats = useMemo(() => {
    const playedCards = cards.filter((c) => guesses[c.card_number] !== undefined);
    const played = playedCards.length;
    let yourCorrect = 0;
    let judgePriorCorrect = 0;
    let judge05Correct = 0;
    let agentCheckCorrect = 0;
    let alwaysFailCorrect = 0;
    let youCaughtJudgeMistakes = 0;
    let youMissedPassingRepairs = 0;

    for (const c of playedCards) {
      const g = guesses[c.card_number];
      const uRight = g === c.resolved;
      const jRight = c.trained_judge_verdict_train_prior === c.resolved;
      if (uRight) yourCorrect++;
      if (jRight) judgePriorCorrect++;
      if (c.trained_judge_verdict_0p5 === c.resolved) judge05Correct++;
      if (c.agent_check_verdict === c.resolved) agentCheckCorrect++;
      if (!c.resolved) alwaysFailCorrect++;
      if (uRight && !jRight) youCaughtJudgeMistakes++;
      if (c.resolved && g === false) youMissedPassingRepairs++;
    }

    return {
      played,
      yourCorrect,
      judgePriorCorrect,
      judge05Correct,
      agentCheckCorrect,
      alwaysFailCorrect,
      youCaughtJudgeMistakes,
      youMissedPassingRepairs,
    };
  }, [cards, guesses]);

  const unplayedIndices = useMemo(
    () =>
      cards
        .map((c, idx) => ({ c, idx }))
        .filter(({ c }) => guesses[c.card_number] === undefined)
        .map(({ idx }) => idx),
    [cards, guesses]
  );

  const disagreementIndices = useMemo(
    () =>
      cards
        .map((c, idx) => ({ c, idx }))
        .filter(
          ({ c }) =>
            guesses[c.card_number] !== undefined &&
            guesses[c.card_number] !== c.trained_judge_verdict_train_prior
        )
        .map(({ idx }) => idx),
    [cards, guesses]
  );

  const handlePredict = useCallback(
    (passVerdict: boolean) => {
      setGuesses((prev) => {
        if (prev[card.card_number] !== undefined) return prev;
        return { ...prev, [card.card_number]: passVerdict };
      });
    },
    [card.card_number, setGuesses]
  );

  const handleNextPatch = useCallback(() => {
    setCheckExcerptOpen(false);
    if (filterDisagreements && disagreementIndices.length > 0) {
      const pos = disagreementIndices.indexOf(cardIndex);
      const next = disagreementIndices[(pos + 1) % disagreementIndices.length] ?? 0;
      setCardIndex(next);
      return;
    }
    // Prefer next sequential unplayed card, else wrap sequentially
    for (let offset = 1; offset <= cards.length; offset++) {
      const candidate = (cardIndex + offset) % cards.length;
      const candidateCard = cards[candidate];
      if (candidateCard && guesses[candidateCard.card_number] === undefined) {
        setCardIndex(candidate);
        return;
      }
    }
    setCardIndex((prev) => (prev + 1) % cards.length);
  }, [cardIndex, cards, disagreementIndices, filterDisagreements, guesses, setCardIndex]);

  const handleShuffleUnplayed = useCallback(() => {
    if (unplayedIndices.length === 0) return;
    const pool = unplayedIndices.filter((idx) => idx !== cardIndex);
    const candidates = pool.length > 0 ? pool : unplayedIndices;
    const pick = candidates[Math.floor(Math.random() * candidates.length)] ?? 0;
    setCheckExcerptOpen(false);
    setCardIndex(pick);
  }, [cardIndex, setCardIndex, unplayedIndices]);

  const handleReset = useCallback(() => {
    setGuesses({});
    setCheckExcerptOpen(false);
    setFilterDisagreements(false);
    setCardIndex(0);
  }, [setCardIndex, setGuesses]);

  // Keyboard shortcuts: A (Ship/Pass), R (Reject/Fail), Enter (Next Patch after reveal)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (isEditableTarget(e.target)) return;

      if ((e.key === "a" || e.key === "A") && !isRevealed) {
        e.preventDefault();
        handlePredict(true);
      } else if ((e.key === "r" || e.key === "R") && !isRevealed) {
        e.preventDefault();
        handlePredict(false);
      } else if (e.key === "Enter" && isRevealed) {
        e.preventDefault();
        handleNextPatch();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleNextPatch, handlePredict, isRevealed]);

  const diffLines = useMemo(() => {
    if (!card.patch_diff || !card.patch_diff.trim()) return [];
    return card.patch_diff.split("\n");
  }, [card.patch_diff]);

  const checkBadge = useMemo(() => {
    if (card.check_signal === "passed") {
      return {
        label: "Agent self-check: passed",
        className:
          "border-[var(--emerald)]/35 bg-[var(--emerald-soft)] text-[var(--emerald)]",
      };
    }
    if (card.check_signal === "failed") {
      return {
        label: "Agent self-check: failed",
        className: "border-[var(--rose)]/35 bg-[var(--rose-soft)] text-[var(--rose)]",
      };
    }
    return {
      label: "Agent self-check: none",
      className: "border-[var(--line)] bg-[var(--surface-2)] text-[var(--ink-muted)]",
    };
  }, [card.check_signal]);

  const pPassPct = card.trained_judge_p_pass * 100;
  const priorThreshPct = judgeDeck.training_pass_prior_threshold * 100;
  const judgeRightAtPrior = card.trained_judge_verdict_train_prior === card.resolved;
  const userRight = isRevealed && userGuess === card.resolved;

  return (
    <div className="flex flex-col lg:h-[calc(100dvh-52px)] lg:overflow-hidden bg-[var(--canvas)]">
      {/* Sub-header Bar */}
      <div className="min-h-[48px] shrink-0 border-b border-[var(--line)] bg-[var(--surface-1)] px-3 lg:px-4 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <h1 className="m-0 text-[14.5px] font-semibold text-[var(--ink)]">
            Beat the Patch Judge
          </h1>
          <span className="hidden md:inline text-[12px] text-[var(--ink-muted)]">
            Can you predict sealed pytest outcomes across {judgeDeck.deck_size} held-out candidate diffs?
          </span>
          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                className="inline-flex items-center gap-1 rounded-[4px] border border-[var(--line)] bg-[var(--surface-2)] px-2 py-0.5 font-mono text-[11px] text-[var(--ink-muted)] hover:border-[var(--accent)] hover:text-[var(--ink)]"
              >
                <span>50/50 deck · seed {judgeDeck.selection_seed}</span>
                <Info className="h-3 w-3 text-[var(--accent)]" />
              </button>
            </PopoverTrigger>
            <PopoverContent
              align="start"
              className="w-[400px] max-w-[92vw] rounded-[8px] border border-[var(--line)] bg-[var(--surface-2)] p-3.5 text-[12px] text-[var(--ink)] shadow-none space-y-2.5"
            >
              <div className="font-semibold text-[var(--ink)]">{judgeDeck.deck_name}</div>
              <p className="m-0 text-[var(--ink-secondary)] leading-[18px]">
                {judgeDeck.selection_rule}
              </p>
              <div className="border-t border-[var(--line-subtle)] pt-2 text-[11.5px] text-[var(--amber)] leading-[17px]">
                {judgeDeck.candid_gate_note}
              </div>
            </PopoverContent>
          </Popover>
        </div>

        {/* Right: Running Tally + Controls */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-2 rounded-[6px] border border-[var(--line)] bg-[var(--surface-2)] px-2.5 py-1 font-mono text-[11.5px] tabular-nums">
            <span className="text-[var(--ink-muted)]">
              Patch <strong className="text-[var(--ink)]">{String(card.card_number).padStart(2, "0")}</strong>/{judgeDeck.deck_size}
            </span>
            <span className="text-[var(--line-strong)]">|</span>
            <span className="text-[var(--ink-secondary)]">
              You <strong className="text-[var(--accent)]">{playedStats.yourCorrect}/{playedStats.played}</strong>
            </span>
            <span className="text-[var(--line-strong)]">|</span>
            <span className="text-[var(--ink-secondary)]">
              Judge <strong className="text-[var(--ink)]">{playedStats.judgePriorCorrect}/{playedStats.played}</strong>
            </span>
          </div>

          <button
            type="button"
            onClick={handleShuffleUnplayed}
            disabled={unplayedIndices.length === 0}
            className="h-[30px] px-2.5 rounded-[6px] border border-[var(--line)] bg-[var(--surface-2)] inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--ink-secondary)] hover:border-[var(--accent)] hover:text-[var(--ink)] disabled:opacity-40 tabular-nums"
          >
            <Shuffle className="h-3.5 w-3.5" />
            <span>Shuffle Unplayed ({unplayedIndices.length})</span>
          </button>

          <button
            type="button"
            onClick={handleReset}
            disabled={playedStats.played === 0 && cardIndex === 0}
            className="h-[30px] px-2.5 rounded-[6px] border border-[var(--line)] bg-[var(--surface-2)] inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--ink-secondary)] hover:border-[var(--rose)] hover:text-[var(--ink)] disabled:opacity-40"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Main 2-Column Workbench: Left Diff + Context (minmax(0,1fr)), Right Verdict Inspector (340px) */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* Left Column: Candidate Patch Inspector */}
        <div className="run-content flex flex-col bg-[var(--editor)] border-b lg:border-b-0 lg:border-r border-[var(--line)]">
          {/* 40-Card Compact Index Rail */}
          <div className="border-b border-[var(--line)] bg-[var(--surface-1)] px-3 py-2 flex flex-wrap items-center gap-1">
            {cards.map((c, idx) => {
              const g = guesses[c.card_number];
              const answered = g !== undefined;
              const correct = answered && g === c.resolved;
              const isCurrent = idx === cardIndex;
              const isDisagreement =
                answered && g !== c.trained_judge_verdict_train_prior;

              if (filterDisagreements && !isDisagreement && !isCurrent) {
                return null;
              }

              let btnCls =
                "border-[var(--line-subtle)] bg-[var(--surface-2)] text-[var(--ink-muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink)]";
              if (answered) {
                btnCls = correct
                  ? "border-[var(--emerald)]/45 bg-[var(--emerald-soft)] text-[var(--emerald)] font-semibold"
                  : "border-[var(--rose)]/45 bg-[var(--rose-soft)] text-[var(--rose)] font-semibold";
              }
              if (isCurrent) {
                btnCls += " ring-2 ring-[var(--accent)] text-[var(--ink)]";
              }

              return (
                <button
                  key={c.card_number}
                  type="button"
                  onClick={() => {
                    setCheckExcerptOpen(false);
                    setCardIndex(idx);
                  }}
                  title={`Patch #${c.card_number}: ${c.repo} (${c.task_id})`}
                  className={`h-[22px] w-[24px] rounded-[4px] border font-mono text-[10.5px] inline-flex items-center justify-center tabular-nums ${btnCls}`}
                >
                  {c.card_number}
                </button>
              );
            })}
            {filterDisagreements && (
              <button
                type="button"
                onClick={() => setFilterDisagreements(false)}
                className="ml-2 rounded-[4px] border border-[var(--accent)] bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-[10.5px] text-[var(--ink)]"
              >
                Show all 40
              </button>
            )}
          </div>

          {/* Issue Metadata & Agent Self-Check Header */}
          <div className="border-b border-[var(--line)] bg-[var(--surface-1)] px-3.5 py-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11.5px]">
                <a
                  href={card.github_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[var(--accent)] hover:underline"
                >
                  <span>{card.repo}</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
                <span className="text-[var(--ink-disabled)]">/</span>
                <span className="text-[var(--ink-secondary)]">{card.task_id}</span>
                <span className="rounded-[4px] border border-[var(--line)] bg-[var(--surface-2)] px-1.5 py-0.5 text-[10.5px] text-[var(--ink-muted)]">
                  {card.spdx_license}
                </span>
                <span className="text-[var(--ink-muted)] tabular-nums">
                  {card.patch_bytes.toLocaleString()} B diff
                </span>
              </div>

              <span
                className={`rounded-[4px] border px-2 py-0.5 font-mono text-[11px] font-medium ${checkBadge.className}`}
              >
                {checkBadge.label}
              </span>
            </div>

            <div className="flex items-start justify-between gap-2">
              <h2 className="m-0 text-[14px] font-semibold text-[var(--ink)] leading-[20px]">
                {card.issue_title}
              </h2>
              <button
                type="button"
                onClick={() => setProblemOpen((v) => !v)}
                className="shrink-0 inline-flex items-center gap-1 font-mono text-[11px] text-[var(--ink-muted)] hover:text-[var(--ink)]"
              >
                {problemOpen ? (
                  <>
                    <ChevronDown className="h-3.5 w-3.5" />
                    <span>Hide issue</span>
                  </>
                ) : (
                  <>
                    <ChevronRight className="h-3.5 w-3.5" />
                    <span>Show issue</span>
                  </>
                )}
              </button>
            </div>

            {problemOpen && (
              <pre className="m-0 max-h-28 overflow-y-auto rounded-[6px] border border-[var(--line-subtle)] bg-[var(--editor)] p-2.5 font-mono text-[11.5px] leading-[17px] text-[var(--ink-secondary)] whitespace-pre-wrap">
                {card.problem_excerpt}
              </pre>
            )}

            {card.last_check_excerpt && card.last_check_excerpt.trim().length > 0 && (
              <div className="rounded-[6px] border border-[var(--line-subtle)] bg-[var(--surface-2)]">
                <button
                  type="button"
                  onClick={() => setCheckExcerptOpen((v) => !v)}
                  className="w-full px-2.5 py-1.5 text-left flex items-center justify-between font-mono text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink)]"
                >
                  <span className="inline-flex items-center gap-1.5">
                    {checkExcerptOpen ? (
                      <ChevronDown className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5" />
                    )}
                    <span>Inspect agent&apos;s last in-episode check output</span>
                  </span>
                  <span className="text-[var(--ink-muted)]">
                    {checkExcerptOpen ? "Collapse" : "Expand"}
                  </span>
                </button>
                {checkExcerptOpen && (
                  <pre className="m-0 border-t border-[var(--line-subtle)] bg-[var(--editor)] p-2.5 font-mono text-[11px] leading-[16px] text-[var(--ink-secondary)] whitespace-pre-wrap max-h-32 overflow-y-auto">
                    {card.last_check_excerpt}
                  </pre>
                )}
              </div>
            )}
          </div>

          {/* Unified Candidate Patch Diff */}
          <div className="flex-1 bg-[var(--editor)]">
            <div className="sticky top-0 z-10 border-b border-[var(--line-subtle)] bg-[var(--surface-2)] px-3.5 py-1.5 flex items-center justify-between font-mono text-[11px] text-[var(--ink-muted)]">
              <span>Candidate Unified Git Diff ({card.patch_bytes.toLocaleString()} bytes)</span>
              <span>{card.row_id}</span>
            </div>
            {diffLines.length > 0 ? (
              <DiffLinesBlock lines={diffLines} />
            ) : (
              <div className="p-6 font-mono text-[12px] text-[var(--ink-muted)]">
                [Non-empty {card.patch_bytes.toLocaleString()}-byte unified diff submitted on {card.repo}]
              </div>
            )}
          </div>
        </div>

        {/* Right Column (340px): Verdict Inspector */}
        <aside className="run-content bg-[var(--surface-1)] p-3.5 space-y-3.5 flex flex-col justify-between">
          <div className="space-y-3.5">
            {/* Completion Banner when all 40 patches played */}
            {playedStats.played === judgeDeck.deck_size && (
              <div className="rounded-[8px] border border-[var(--accent)]/50 bg-[var(--surface-2)] p-3 space-y-2">
                <div className="font-semibold text-[13px] text-[var(--ink)]">
                  All {judgeDeck.deck_size} patches reviewed
                </div>
                <div className="grid grid-cols-2 gap-2 font-mono text-[11.5px] tabular-nums">
                  <div>
                    <div className="text-[var(--ink-muted)]">You</div>
                    <div className="text-[14px] font-semibold text-[var(--accent)]">
                      {playedStats.yourCorrect} / {judgeDeck.deck_size}
                    </div>
                  </div>
                  <div>
                    <div className="text-[var(--ink-muted)]">Patch Judge (1/3)</div>
                    <div className="text-[14px] font-semibold text-[var(--ink)]">
                      {playedStats.judgePriorCorrect} / {judgeDeck.deck_size}
                    </div>
                  </div>
                </div>
                <div className="text-[11.5px] text-[var(--ink-secondary)] space-y-0.5 font-mono tabular-nums">
                  <div>You caught: {playedStats.youCaughtJudgeMistakes} model mistakes</div>
                  <div>You missed: {playedStats.youMissedPassingRepairs} passing repairs</div>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  {disagreementIndices.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setFilterDisagreements(true);
                        setCardIndex(disagreementIndices[0] ?? 0);
                      }}
                      className="h-[28px] flex-1 rounded-[6px] border border-[var(--line)] bg-[var(--surface-3)] px-2 text-[11.5px] font-medium text-[var(--ink)] hover:border-[var(--accent)]"
                    >
                      Disagreements ({disagreementIndices.length})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleReset}
                    className="h-[28px] flex-1 rounded-[6px] bg-[var(--accent)] px-2 text-[11.5px] font-semibold text-[var(--canvas)] hover:bg-[var(--accent-hover)]"
                  >
                    Play again
                  </button>
                </div>
              </div>
            )}

            {/* Prediction Section */}
            <div className="rounded-[8px] border border-[var(--line)] bg-[var(--surface-2)] p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                  Your Verdict
                </span>
                <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                  {isRevealed ? "Locked" : "Keys: A / R"}
                </span>
              </div>

              <div className="text-[13px] font-medium text-[var(--ink)]">
                Will this patch pass sealed Container B pytest?
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  disabled={isRevealed}
                  onClick={() => handlePredict(true)}
                  className={`w-full h-[36px] px-3 rounded-[6px] border font-mono text-[12px] font-semibold flex items-center justify-between ${
                    isRevealed
                      ? userGuess === true
                        ? "border-[var(--emerald)] bg-[var(--emerald-soft)] text-[var(--emerald)]"
                        : "border-[var(--line-subtle)] bg-[var(--surface-1)] text-[var(--ink-disabled)] opacity-55"
                      : "border-[var(--emerald)]/45 bg-[var(--emerald-soft)] text-[var(--emerald)] hover:border-[var(--emerald)]"
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <kbd className="rounded-[4px] border border-current/30 px-1.5 py-0.2 text-[10.5px]">
                      A
                    </kbd>
                    <span>SHIP PATCH</span>
                  </span>
                  <span className="text-[11px] font-normal opacity-90">Predict Pass</span>
                </button>

                <button
                  type="button"
                  disabled={isRevealed}
                  onClick={() => handlePredict(false)}
                  className={`w-full h-[36px] px-3 rounded-[6px] border font-mono text-[12px] font-semibold flex items-center justify-between ${
                    isRevealed
                      ? userGuess === false
                        ? "border-[var(--rose)] bg-[var(--rose-soft)] text-[var(--rose)]"
                        : "border-[var(--line-subtle)] bg-[var(--surface-1)] text-[var(--ink-disabled)] opacity-55"
                      : "border-[var(--rose)]/45 bg-[var(--rose-soft)] text-[var(--rose)] hover:border-[var(--rose)]"
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <kbd className="rounded-[4px] border border-current/30 px-1.5 py-0.2 text-[10.5px]">
                      R
                    </kbd>
                    <span>REJECT PATCH</span>
                  </span>
                  <span className="text-[11px] font-normal opacity-90">Predict Fail</span>
                </button>
              </div>
            </div>

            {/* Instant Reveal OR Locked Judge State */}
            {!isRevealed ? (
              <div className="rounded-[8px] border border-[var(--line)] bg-[var(--surface-2)] p-3.5 space-y-1.5">
                <div className="flex items-center gap-2 font-mono text-[11.5px] font-semibold text-[var(--ink-secondary)]">
                  <Lock className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                  <span>1-Token Patch Judge Locked</span>
                </div>
                <p className="m-0 text-[12px] text-[var(--ink-muted)] leading-[18px]">
                  Commit your prediction (<kbd className="font-mono text-[var(--ink)]">A</kbd> or{" "}
                  <kbd className="font-mono text-[var(--ink)]">R</kbd>) to reveal sealed pytest ground truth and{" "}
                  <code className="font-mono text-[11px]">{meta.third_experiment_verifier_model}</code>&apos;s recorded score.
                </p>
              </div>
            ) : (
              <div className="rounded-[8px] border border-[var(--line)] bg-[var(--surface-2)] p-3 space-y-3">
                {/* Human vs Ground Truth */}
                <div className="flex items-center justify-between gap-2 border-b border-[var(--line-subtle)] pb-2.5">
                  <div className="flex items-center gap-1.5 font-mono text-[12.5px] font-semibold">
                    {userRight ? (
                      <>
                        <CheckCircle2 className="h-4 w-4 text-[var(--emerald)] shrink-0" />
                        <span className="text-[var(--emerald)]">✓ Correct</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="h-4 w-4 text-[var(--rose)] shrink-0" />
                        <span className="text-[var(--rose)]">× Incorrect</span>
                      </>
                    )}
                  </div>

                  <span
                    className={`rounded-[4px] border px-2 py-0.5 font-mono text-[11px] font-semibold ${
                      card.resolved
                        ? "border-[var(--emerald)]/40 bg-[var(--emerald-soft)] text-[var(--emerald)]"
                        : "border-[var(--rose)]/40 bg-[var(--rose-soft)] text-[var(--rose)]"
                    }`}
                  >
                    Pytest: {card.resolved ? "PASSED" : "FAILED"}
                  </span>
                </div>

                {/* False-Positive Self-Check Alert */}
                {card.check_signal === "passed" && !card.resolved && (
                  <div className="rounded-[6px] border border-[var(--amber)]/40 bg-[var(--amber-soft)] p-2 font-mono text-[11px] text-[var(--amber)] flex items-start gap-1.5 leading-[16px]">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    <span>
                      False-positive self-check: agent&apos;s check reported passed, but sealed pytest FAILED ({deckFalsePositiveChecks}/40 cards).
                    </span>
                  </div>
                )}

                {/* Trained Patch Judge Recorded Score & Thresholds */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between font-mono text-[11.5px] tabular-nums">
                    <span className="text-[var(--ink-secondary)]">Judge 1-tok P(&quot;pass&quot;)</span>
                    <strong className="text-[var(--ink)]">
                      {card.trained_judge_p_pass.toFixed(4)} ({pPassPct.toFixed(1)}%)
                    </strong>
                  </div>

                  <div className="relative h-2.5 rounded-[4px] bg-[var(--editor)] border border-[var(--line-subtle)] overflow-hidden">
                    <div
                      className={`h-full ${
                        card.trained_judge_verdict_train_prior
                          ? "bg-[var(--emerald)]"
                          : "bg-[var(--accent)]"
                      }`}
                      style={{ width: `${Math.max(2, Math.min(100, pPassPct))}%` }}
                    />
                    <div
                      className="absolute top-0 bottom-0 w-[2px] bg-[var(--amber)]"
                      style={{ left: `${priorThreshPct}%` }}
                      title="1/3 training-prior threshold (0.3333)"
                    />
                    <div
                      className="absolute top-0 bottom-0 w-[1px] bg-[var(--ink-muted)]"
                      style={{ left: "50%" }}
                      title="Raw 0.50 threshold"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 pt-0.5 font-mono text-[11px] tabular-nums">
                    <div className="rounded-[4px] border border-[var(--line-subtle)] bg-[var(--surface-1)] px-2 py-1">
                      <div className="text-[var(--ink-muted)] text-[10px]">@ 1/3 Train Prior</div>
                      <div
                        className={
                          judgeRightAtPrior ? "text-[var(--emerald)] font-semibold" : "text-[var(--rose)] font-semibold"
                        }
                      >
                        {card.trained_judge_verdict_train_prior ? "SHIP" : "REJECT"} (
                        {judgeRightAtPrior ? "Right" : "Wrong"})
                      </div>
                    </div>
                    <div className="rounded-[4px] border border-[var(--line-subtle)] bg-[var(--surface-1)] px-2 py-1">
                      <div className="text-[var(--ink-muted)] text-[10px]">@ 0.50 Raw</div>
                      <div
                        className={
                          card.trained_judge_verdict_0p5 === card.resolved
                            ? "text-[var(--emerald)] font-semibold"
                            : "text-[var(--rose)] font-semibold"
                        }
                      >
                        {card.trained_judge_verdict_0p5 ? "SHIP" : "REJECT"} (
                        {card.trained_judge_verdict_0p5 === card.resolved ? "Right" : "Wrong"})
                      </div>
                    </div>
                  </div>

                  {userRight && !judgeRightAtPrior && (
                    <div className="font-mono text-[11px] text-[var(--emerald)]">
                      You were right. The Patch Judge missed this case.
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleNextPatch}
                  className="w-full h-[34px] rounded-[6px] bg-[var(--accent)] px-3 font-mono text-[12px] font-semibold text-[var(--canvas)] hover:bg-[var(--accent-hover)] inline-flex items-center justify-center gap-1.5"
                >
                  <span>Next Patch (Enter)</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Scoreboard & Base-Rate-Invariant Ranking AUROC Benchmark */}
          <div className="space-y-2.5 border-t border-[var(--line)] pt-3 pb-10">
            <div className="font-mono text-[10.5px] uppercase tracking-wider text-[var(--ink-muted)]">
              40-Deck Binary Verdicts vs Ranking AUROC
            </div>

            <div className="divide-y divide-[var(--line-subtle)] rounded-[6px] border border-[var(--line)] bg-[var(--surface-2)] font-mono text-[11px] tabular-nums">
              <div className="flex items-center justify-between px-2.5 py-1.5">
                <span className="text-[var(--ink)] font-semibold">You (played)</span>
                <span className="text-[var(--accent)] font-semibold">
                  {playedStats.yourCorrect}/{playedStats.played}
                </span>
              </div>
              <div className="flex items-center justify-between px-2.5 py-1.5">
                <span className="text-[var(--ink-secondary)]">Judge @ 1/3 prior</span>
                <span className="text-[var(--ink)]">
                  {playedStats.played > 0
                    ? `${playedStats.judgePriorCorrect}/${playedStats.played} · `
                    : ""}
                  {sb.trained_judge_at_train_prior.correct}/{sb.trained_judge_at_train_prior.total}
                </span>
              </div>
              <div className="flex items-center justify-between px-2.5 py-1.5">
                <span className="text-[var(--ink-secondary)]">Judge @ 0.50 raw</span>
                <span className="text-[var(--ink-secondary)]">
                  {playedStats.played > 0
                    ? `${playedStats.judge05Correct}/${playedStats.played} · `
                    : ""}
                  {sb.trained_judge_at_0p5.correct}/{sb.trained_judge_at_0p5.total}
                </span>
              </div>
              <div className="flex items-center justify-between px-2.5 py-1.5">
                <span className="text-[var(--ink-muted)]">Agent self-check</span>
                <span className="text-[var(--ink-muted)]">
                  {sb.agent_own_check_signal.correct}/{sb.agent_own_check_signal.total}
                </span>
              </div>
              <div className="flex items-center justify-between px-2.5 py-1.5">
                <span className="text-[var(--ink-muted)]">Plain Gemma top-1</span>
                <span className="text-[var(--amber)]">
                  {sb.plain_gemma.valid_binary_top1_count}/{sb.plain_gemma.total} valid
                </span>
              </div>
            </div>

            {/* Explicit Ranking AUROC Box (never misrepresented as % accuracy) */}
            <div className="rounded-[6px] border border-[var(--line)] bg-[var(--surface-2)] p-2.5 space-y-1.5 font-mono text-[11px] tabular-nums">
              <div className="flex items-center justify-between text-[10.5px] text-[var(--ink-muted)]">
                <span>Held-Out Ranking AUROC (not % accuracy)</span>
                <span>0–1 scale</span>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between">
                  <span className="text-[var(--ink-secondary)]">val_200repos (n={v200.trained_metrics.n})</span>
                  <span className="text-[var(--emerald)] font-semibold">
                    {v200.plain_metrics.auroc.toFixed(4)} → {v200.trained_metrics.auroc.toFixed(4)}
                  </span>
                </div>
                <div className="relative h-1.5 rounded-full bg-[var(--editor)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--emerald)]"
                    style={{ width: `${v200.trained_metrics.auroc * 100}%` }}
                  />
                  <div className="absolute top-0 bottom-0 left-1/2 w-[1px] bg-[var(--ink-muted)]" />
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between">
                  <span className="text-[var(--ink-secondary)]">external124 (n={ext744.trained_metrics_all744.n})</span>
                  <span className="text-[var(--emerald)] font-semibold">
                    {ext744.plain_metrics_all744.auroc.toFixed(4)} →{" "}
                    {ext744.trained_metrics_all744.auroc.toFixed(4)}
                  </span>
                </div>
                <div className="relative h-1.5 rounded-full bg-[var(--editor)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--emerald)]"
                    style={{ width: `${ext744.trained_metrics_all744.auroc * 100}%` }}
                  />
                  <div className="absolute top-0 bottom-0 left-1/2 w-[1px] bg-[var(--ink-muted)]" />
                </div>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
