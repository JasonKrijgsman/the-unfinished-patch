import { createFileRoute } from "@tanstack/react-router";
import { StudioWorkspace } from "@/components/studio/StudioWorkspace";

export const Route = createFileRoute("/research")({
  head: () => ({
    meta: [
      { title: "Evidence & Paper — Halo Repair Lab" },
      {
        name: "description",
        content:
          "Blind fresh300 evaluation, 2x2 OfflineGRPO factorial sweep, 12,514 White Circle policy checks, Modal B200 telemetry, WebCrypto SHA-256 verification, and full research paper.",
      },
    ],
  }),
  component: ResearchStudioRoute,
});

function ResearchStudioRoute() {
  return <StudioWorkspace mode="evidence" />;
}
