import { render, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient } from "@tanstack/react-query";
import { RouterProvider, createMemoryHistory, createRouter } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";
import { routeTree } from "@/routeTree.gen";

function renderRoute(initialPath: string) {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [initialPath] }),
    context: { queryClient: new QueryClient() },
  });
  return render(<RouterProvider router={router} />);
}

describe("Full Studio 4-Mode Render Smoke Test", () => {
  it("renders / (Mode 1 Debugger) across all 3 episodes and pane tabs without runtime errors", async () => {
    const { container, getAllByRole } = renderRoute("/");
    await waitFor(() => {
      expect(container.textContent).toContain("Halo Repair Lab");
      expect(container.textContent).toContain("pallets/click");
    });
    const buttons = getAllByRole("button");
    for (const btn of buttons) {
      const txt = btn.textContent ?? "";
      if (
        txt.includes("Control") ||
        txt.includes("Regression") ||
        txt.includes("Empty patch") ||
        txt === "Trace" ||
        txt === "Diff / Patch" ||
        txt === "Reasoning"
      ) {
        fireEvent.click(btn);
      }
    }
  });

  it("renders /patch-challenge (Mode 2) without runtime errors", async () => {
    const { container } = renderRoute("/patch-challenge");
    await waitFor(() => {
      expect(container.textContent).toContain("Patch Judge");
    });
  });

  it("renders /evaluate (Mode 3 Run & GRPO Doctor) without runtime errors", async () => {
    const { container, getAllByRole } = renderRoute("/evaluate");
    await waitFor(() => {
      expect(container.textContent).toContain("Doctor");
    });
    for (const btn of getAllByRole("button")) {
      if ((btn.textContent ?? "").includes("OfflineGRPO") || (btn.textContent ?? "").includes("Reward")) {
        fireEvent.click(btn);
      }
    }
  });

  it("renders /research (Mode 4 Evidence & Paper) across all sections without runtime errors", async () => {
    const { container, getAllByRole } = renderRoute("/research");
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
