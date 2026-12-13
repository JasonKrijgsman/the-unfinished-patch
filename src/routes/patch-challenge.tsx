import { createFileRoute } from "@tanstack/react-router";
import { StudioWorkspace } from "@/components/studio/StudioWorkspace";

export const Route = createFileRoute("/patch-challenge")({
  head: () => ({
    meta: [
      { title: "Beat the Patch Judge — Halo Repair Lab" },
      {
        name: "description",
        content:
          "Predict sealed pytest outcomes across 40 held-out candidate diffs against a fine-tuned 1-token Patch Judge.",
      },
    ],
  }),
  component: PatchChallengeStudioRoute,
});

function PatchChallengeStudioRoute() {
  return <StudioWorkspace mode="challenge" />;
}
