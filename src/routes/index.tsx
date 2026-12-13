import { createFileRoute } from "@tanstack/react-router";
import { StudioWorkspace } from "@/components/studio/StudioWorkspace";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Halo Repair Lab — The Unfinished Patch" },
      {
        name: "description",
        content:
          "Interactive coding-agent debugger and evaluation workbench: replay paired Gemma 4 26B-A4B executions, challenge our 1-token Patch Judge across 40 diffs, diagnose paired runs & OfflineGRPO quantile_norm groups locally, and verify 8 SHA-256 research artifacts.",
      },
    ],
  }),
  component: IndexStudioRoute,
});

function IndexStudioRoute() {
  return <StudioWorkspace mode="debugger" />;
}
