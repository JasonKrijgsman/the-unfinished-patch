import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { StudioProvider } from "../components/studio/StudioContext";
import { StudioTopBar } from "../components/studio/StudioTopBar";

const HALO_SVG_FAVICON =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20' fill='none'%3E%3Crect width='20' height='20' rx='4' fill='%230D0F12'/%3E%3Cpath d='M15.66 5.84A7 7 0 1 0 16.92 11.15' stroke='%23F0F3F7' stroke-width='1.8' stroke-linecap='round'/%3E%3Ccircle cx='16.4' cy='8.4' r='2.2' fill='%2380ABFF'/%3E%3C/svg%3E";

function NotFoundComponent() {
  return (
    <div className="flex min-h-[calc(100dvh-52px)] items-center justify-center bg-[var(--canvas)] px-4">
      <div className="max-w-md rounded-[8px] border border-[var(--line)] bg-[var(--surface-1)] p-6 text-center">
        <h1 className="font-mono text-3xl font-semibold text-[var(--ink)]">404</h1>
        <h2 className="mt-2 text-base font-semibold text-[var(--ink)]">Workspace route not found</h2>
        <p className="mt-1.5 text-[13px] text-[var(--ink-muted)]">
          Return to the Agent Debugger workspace to inspect paired executions.
        </p>
        <div className="mt-4">
          <Link
            to="/"
            className="inline-flex h-[32px] items-center justify-center rounded-[6px] bg-[var(--accent)] px-3.5 text-[12.5px] font-semibold text-[var(--canvas)] hover:bg-[var(--accent-hover)]"
          >
            Open Agent Debugger
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[var(--canvas)] px-4">
      <div className="max-w-md rounded-[8px] border border-[var(--line)] bg-[var(--surface-1)] p-6 text-center">
        <h1 className="text-base font-semibold text-[var(--ink)]">
          Workspace failed to render
        </h1>
        <p className="mt-2 text-[13px] text-[var(--ink-muted)]">
          An unexpected client error occurred. Reload or return to the root debugger.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex h-[32px] items-center justify-center rounded-[6px] bg-[var(--accent)] px-3.5 text-[12.5px] font-semibold text-[var(--canvas)] hover:bg-[var(--accent-hover)]"
          >
            Retry
          </button>
          <a
            href="/"
            className="inline-flex h-[32px] items-center justify-center rounded-[6px] border border-[var(--line)] bg-[var(--surface-2)] px-3.5 text-[12.5px] font-medium text-[var(--ink)] hover:border-[var(--accent)]"
          >
            Reset to Debugger
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Halo Repair Lab — The Unfinished Patch" },
      {
        name: "description",
        content:
          "Interactive coding-agent debugger and evaluation workbench for Halo: replay paired Gemma 4 26B-A4B executions, challenge our 1-token Patch Judge across 40 diffs, diagnose paired runs & OfflineGRPO quantile_norm groups locally, and verify 8 SHA-256 research artifacts.",
      },
      { property: "og:title", content: "Halo Repair Lab — The Unfinished Patch" },
      {
        property: "og:description",
        content:
          "Gemma found the target file on call 5. Fifteen calls later, it finished without a patch. Replay paired executions, test your patch intuition, and diagnose your own Halo runs locally.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      ...(appCss
        ? [
            {
              rel: "stylesheet",
              href: appCss,
            },
          ]
        : []),
      { rel: "icon", href: HALO_SVG_FAVICON, type: "image/svg+xml" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark">
      <head>
        <HeadContent />
      </head>
      <body className="bg-[var(--canvas)] text-[var(--ink)] antialiased">
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      <StudioProvider>
        <div className="flex min-h-dvh flex-col bg-[var(--canvas)] text-[var(--ink)]">
          <StudioTopBar />
          <main className="flex-1 min-h-0 min-w-0">
            <Outlet />
          </main>
        </div>
      </StudioProvider>
    </QueryClientProvider>
  );
}
