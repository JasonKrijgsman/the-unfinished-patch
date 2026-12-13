import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { replayEpisodes } from "@/data/bundle";
import {
  verifyAllArtifacts,
  type ArtifactVerification,
  type IntegrityState,
} from "@/lib/verifyArtifacts";

export type StudioMode = "debugger" | "challenge" | "doctor" | "evidence";
export type PaneViewTab = "trace" | "diff" | "reasoning";
export type DoctorTab = "paired" | "grpo";
export type PlaybackSpeed = 0.5 | 1 | 2;

export type EvidenceSectionId =
  | "overview"
  | "practice270"
  | "factorial"
  | "whitecircle"
  | "modal_b200"
  | "integrity"
  | "reproduce"
  | "paper";

interface SwitchModeOptions {
  evidenceSection?: EvidenceSectionId;
  doctorTab?: DoctorTab;
}

interface StudioContextValue {
  activeMode: StudioMode;
  switchMode: (mode: StudioMode, options?: SwitchModeOptions) => void;

  // Artifact SHA-256 verification
  integrityState: IntegrityState;
  integrityProgress: { completed: number; total: number };
  artifactResults: ArtifactVerification[];
  runArtifactVerification: () => Promise<void>;

  // Mode 1: Agent Debugger
  episodeIndex: number;
  selectEpisode: (idx: number) => void;
  frameIndex: number;
  setFrameIndex: React.Dispatch<React.SetStateAction<number>>;
  isPlaying: boolean;
  setIsPlaying: React.Dispatch<React.SetStateAction<boolean>>;
  speed: PlaybackSpeed;
  setSpeed: React.Dispatch<React.SetStateAction<PlaybackSpeed>>;
  plainView: PaneViewTab;
  setPlainView: React.Dispatch<React.SetStateAction<PaneViewTab>>;
  wcmaxView: PaneViewTab;
  setWcmaxView: React.Dispatch<React.SetStateAction<PaneViewTab>>;

  // Mode 2: Patch Judge
  cardIndex: number;
  setCardIndex: React.Dispatch<React.SetStateAction<number>>;
  guesses: Record<number, boolean>;
  setGuesses: React.Dispatch<React.SetStateAction<Record<number, boolean>>>;

  // Mode 3: Run & GRPO Doctor
  doctorTab: DoctorTab;
  setDoctorTab: React.Dispatch<React.SetStateAction<DoctorTab>>;

  // Mode 4: Evidence & Paper
  evidenceSection: EvidenceSectionId;
  setEvidenceSection: React.Dispatch<React.SetStateAction<EvidenceSectionId>>;
}

const StudioContext = createContext<StudioContextValue | null>(null);

function getMaxFramesForEpisode(epIdx: number): number {
  const ep = replayEpisodes.episodes[epIdx] ?? replayEpisodes.episodes[0];
  if (!ep) return 1;
  return Math.max(ep.plain_gemma.steps.length, ep.wcmax_a6.steps.length, 1);
}

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return Boolean(
    target.closest(
      'input, textarea, select, [contenteditable="true"], [role="combobox"], [role="slider"], [role="textbox"]'
    )
  );
}

export function pathnameToMode(pathname: string): StudioMode {
  if (pathname.startsWith("/patch-challenge")) return "challenge";
  if (pathname.startsWith("/evaluate")) return "doctor";
  if (pathname.startsWith("/research")) return "evidence";
  return "debugger";
}

export function modeToRoute(mode: StudioMode): "/" | "/patch-challenge" | "/evaluate" | "/research" {
  switch (mode) {
    case "challenge":
      return "/patch-challenge";
    case "doctor":
      return "/evaluate";
    case "evidence":
      return "/research";
    default:
      return "/";
  }
}

export const StudioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const activeMode = useMemo(() => pathnameToMode(location.pathname), [location.pathname]);

  // SHA-256 verification state (never shows verified until actual WebCrypto digest check passes)
  const [integrityState, setIntegrityState] = useState<IntegrityState>("unchecked");
  const [integrityProgress, setIntegrityProgress] = useState<{ completed: number; total: number }>({
    completed: 0,
    total: 8,
  });
  const [artifactResults, setArtifactResults] = useState<ArtifactVerification[]>([]);

  // Mode 1 state: opens on Episode 0 final comparison (Plain = Trace, wcmax-a6 = Diff)
  const [episodeIndex, setEpisodeIndex] = useState<number>(0);
  const [frameIndex, setFrameIndex] = useState<number>(() => getMaxFramesForEpisode(0) - 1);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [speed, setSpeed] = useState<PlaybackSpeed>(1);
  const [plainView, setPlainView] = useState<PaneViewTab>("trace");
  const [wcmaxView, setWcmaxView] = useState<PaneViewTab>("diff");

  // Mode 2 state
  const [cardIndex, setCardIndex] = useState<number>(0);
  const [guesses, setGuesses] = useState<Record<number, boolean>>({});

  // Mode 3 state
  const [doctorTab, setDoctorTab] = useState<DoctorTab>("paired");

  // Mode 4 state
  const [evidenceSection, setEvidenceSection] = useState<EvidenceSectionId>("overview");

  const selectEpisode = useCallback((idx: number) => {
    const safeIdx = Math.max(0, Math.min(replayEpisodes.episodes.length - 1, idx));
    const ep = replayEpisodes.episodes[safeIdx];
    setIsPlaying(false);
    setEpisodeIndex(safeIdx);
    setFrameIndex(getMaxFramesForEpisode(safeIdx) - 1);
    if (ep?.category_key === "wcmax_only_win") {
      setPlainView("trace");
      setWcmaxView("diff");
    } else if (ep?.category_key === "plain_only_win") {
      setPlainView("diff");
      setWcmaxView("trace");
    } else {
      setPlainView("trace");
      setWcmaxView("diff");
    }
  }, []);

  const switchMode = useCallback(
    (mode: StudioMode, options?: SwitchModeOptions) => {
      if (mode !== "debugger") {
        setIsPlaying(false);
      }
      if (options?.evidenceSection) {
        setEvidenceSection(options.evidenceSection);
      }
      if (options?.doctorTab) {
        setDoctorTab(options.doctorTab);
      }
      const target = modeToRoute(mode);
      if (location.pathname !== target && !(mode === "debugger" && location.pathname === "/replay")) {
        void navigate({ to: target });
      } else if (mode === "debugger" && location.pathname === "/replay") {
        // Keep /replay working directly if already on /replay
      }
    },
    [location.pathname, navigate]
  );

  const didAutoVerifyRef = useRef(false);

  const runArtifactVerification = useCallback(async () => {
    setIntegrityState("checking");
    setIntegrityProgress({ completed: 0, total: 8 });
    const res = await verifyAllArtifacts((completed, total) => {
      setIntegrityProgress({ completed, total });
    });
    setArtifactResults(res.results);
    setIntegrityState(res.state);
  }, []);

  // Automatically verify raw /data/*.json bytes once during client idle time after mount
  useEffect(() => {
    if (didAutoVerifyRef.current) return;
    if (import.meta.env.MODE === "test") return;
    if (typeof window === "undefined") return;
    didAutoVerifyRef.current = true;
    const timer = window.setTimeout(() => {
      void runArtifactVerification();
    }, 350);
    return () => window.clearTimeout(timer);
  }, [runArtifactVerification]);

  // Global mode keyboard shortcuts: 1..4
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isEditableTarget(e.target)) return;

      if (e.key === "1") {
        e.preventDefault();
        switchMode("debugger");
      } else if (e.key === "2") {
        e.preventDefault();
        switchMode("challenge");
      } else if (e.key === "3") {
        e.preventDefault();
        switchMode("doctor");
      } else if (e.key === "4") {
        e.preventDefault();
        switchMode("evidence");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [switchMode]);

  const value = useMemo<StudioContextValue>(
    () => ({
      activeMode,
      switchMode,
      integrityState,
      integrityProgress,
      artifactResults,
      runArtifactVerification,
      episodeIndex,
      selectEpisode,
      frameIndex,
      setFrameIndex,
      isPlaying,
      setIsPlaying,
      speed,
      setSpeed,
      plainView,
      setPlainView,
      wcmaxView,
      setWcmaxView,
      cardIndex,
      setCardIndex,
      guesses,
      setGuesses,
      doctorTab,
      setDoctorTab,
      evidenceSection,
      setEvidenceSection,
    }),
    [
      activeMode,
      switchMode,
      integrityState,
      integrityProgress,
      artifactResults,
      runArtifactVerification,
      episodeIndex,
      selectEpisode,
      frameIndex,
      isPlaying,
      speed,
      plainView,
      wcmaxView,
      cardIndex,
      guesses,
      doctorTab,
      evidenceSection,
    ]
  );

  return <StudioContext.Provider value={value}>{children}</StudioContext.Provider>;
};

export function useStudio(): StudioContextValue {
  const ctx = useContext(StudioContext);
  if (!ctx) {
    throw new Error("useStudio must be used inside StudioProvider");
  }
  return ctx;
}
