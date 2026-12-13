import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { z } from "zod";
import { replayEpisodes } from "@/data/bundle";
import { useStudio } from "@/components/studio/StudioContext";
import { StudioWorkspace } from "@/components/studio/StudioWorkspace";

export const Route = createFileRoute("/replay")({
  validateSearch: z.object({ ep: z.string().optional() }),
  head: () => ({
    meta: [
      { title: "Agent Debugger — Halo Repair Lab" },
      {
        name: "description",
        content:
          "Synchronized side-by-side execution debugger for paired Gemma 4 26B-A4B and wcmax-a6 software engineering trajectories.",
      },
    ],
  }),
  component: ReplayStudioRoute,
});

function ReplayStudioRoute() {
  const { ep } = Route.useSearch();
  const { selectEpisode } = useStudio();

  useEffect(() => {
    if (!ep) return;
    const byId = replayEpisodes.episodes.findIndex(
      (item) => item.task_id === ep || item.category_key === ep
    );
    if (byId >= 0) {
      selectEpisode(byId);
      return;
    }
    const asNum = Number(ep);
    if (Number.isInteger(asNum) && asNum >= 1 && asNum <= replayEpisodes.episodes.length) {
      selectEpisode(asNum - 1);
    }
  }, [ep, selectEpisode]);

  return <StudioWorkspace mode="debugger" />;
}
