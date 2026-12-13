import React from "react";
import { render, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { describe, expect, it } from "vitest";
import { StudioProvider } from "@/components/studio/StudioContext";
import { StudioTopBar } from "@/components/studio/StudioTopBar";
import { StudioWorkspace } from "@/components/studio/StudioWorkspace";

function buildDomCleanTestRouter(initialPath: string) {
  const queryClient = new QueryClient();
  const rootRoute = createRootRoute({
    component: () => (
      <QueryClientProvider client={queryClient}>
        <StudioProvider>
          <div className="flex min-h-dvh flex-col">
            <StudioTopBar />
            <main className="flex-1 min-h-0 min-w-0">
              <Outlet />
            </main>
          </div>
        </StudioProvider>
      </QueryClientProvider>
    ),
  });

  const indexRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/",
    component: () => <StudioWorkspace mode="debugger" />,
  });
  const replayRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/replay",
    component: () => <StudioWorkspace mode="debugger" />,
  });
  const judgeRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/patch-challenge",
    component: () => <StudioWorkspace mode="challenge" />,
  });
  const evalRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/evaluate",
    component: () => <StudioWorkspace mode="doctor" />,
  });
  const researchRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/research",
    component: () => <StudioWorkspace mode="evidence" />,
  });

  const testTree = rootRoute.addChildren([
    indexRoute,
    replayRoute,
    judgeRoute,
    evalRoute,
    researchRoute,
  ]);

  return createRouter({
    routeTree: testTree,
    history: createMemoryHistory({ initialEntries: [initialPath] }),
  });
}

function renderWorkspaceRoute(initialPath: string) {
  const router = buildDomCleanTestRouter(initialPath);
  return render(<RouterProvider router={router} />);
}

describe("Full Studio 4-Mode Render Smoke Test", () => {
  it("renders / (Mode 1 Debugger) across all 3 episodes and pane tabs without runtime errors", async () => {
    const { container, getAllByRole } = renderWorkspaceRoute("/");
    await waitFor(() => {
      expect(container.textContent).toContain("Halo Repair Lab");
      expect(container.textContent).toContain("pallets/click");
    });
    const buttons = getAllByRole("button");
    for (const btn of buttons) {
      const txt = btn.textContent ?? "";
      if (
        txt.includes("Both pass") ||
        txt.includes("Base wins") ||
        txt.includes("Trained wins") ||
        txt === "Trace" ||
        txt === "Edit excerpts" ||
        txt === "Diff / Patch" ||
        txt === "Reasoning"
      ) {
        fireEvent.click(btn);
      }
    }
  });

  it("renders /patch-challenge (Mode 2) without runtime errors", async () => {
    const { container } = renderWorkspaceRoute("/patch-challenge");
    await waitFor(() => {
      expect(container.textContent).toContain("Patch Judge");
    });
  });

  it("renders /evaluate (Mode 3 Run & GRPO Doctor) without runtime errors", async () => {
    const { container, getAllByRole } = renderWorkspaceRoute("/evaluate");
    await waitFor(() => {
      expect(container.textContent).toContain("Doctor");
    });
    for (const btn of getAllByRole("button")) {
      const txt = btn.textContent ?? "";
      if (txt.includes("GRPO") || txt.includes("Reward")) {
        fireEvent.click(btn);
      }
    }
  });

  it("renders /research (Mode 4 Evidence & Paper) across all sections without runtime errors", async () => {
    const { container, getAllByRole } = renderWorkspaceRoute("/research");
    await waitFor(() => {
      expect(container.textContent).toContain("148");
    });
    for (const btn of getAllByRole("button")) {
      const txt = btn.textContent ?? "";
      if (
        txt.includes("Practice") ||
        txt.includes("Factorial") ||
        txt.includes("White Circle") ||
        txt.includes("Modal") ||
        txt.includes("Artifact") ||
        txt.includes("Reproduce") ||
        txt.includes("Paper")
      ) {
        fireEvent.click(btn);
      }
    }
  });
});
