import React from "react";
import { AgentDebugger } from "./AgentDebugger";
import { PatchJudgeWorkbench } from "./PatchJudgeWorkbench";
import { RunDoctorWorkbench } from "./RunDoctorWorkbench";
import { EvidenceWorkbench } from "./EvidenceWorkbench";
import type { StudioMode } from "./StudioContext";

interface StudioWorkspaceProps {
  mode: StudioMode;
}

export const StudioWorkspace: React.FC<StudioWorkspaceProps> = ({ mode }) => {
  switch (mode) {
    case "challenge":
      return <PatchJudgeWorkbench />;
    case "doctor":
      return <RunDoctorWorkbench />;
    case "evidence":
      return <EvidenceWorkbench />;
    case "debugger":
    default:
      return <AgentDebugger />;
  }
};
