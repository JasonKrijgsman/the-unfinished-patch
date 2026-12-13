import { createFileRoute } from "@tanstack/react-router";
import { StudioWorkspace } from "@/components/studio/StudioWorkspace";

export const Route = createFileRoute("/evaluate")({
  head: () => ({
    meta: [
      { title: "Run & GRPO Doctor — Halo Repair Lab" },
      {
        name: "description",
        content:
          "Client-side Paired Run Inspector and Halo 1.3.0 OfflineGRPO quantile_norm Reward Group Doctor. Zero server uploads.",
      },
    ],
  }),
  component: EvaluateStudioRoute,
});

function EvaluateStudioRoute() {
  return <StudioWorkspace mode="doctor" />;
}
