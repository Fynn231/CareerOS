import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { buildWorkspaceSnapshot } from "@/lib/workspace-snapshot";
import { WorkspaceSnapshot } from "./WorkspaceSnapshot";

const row = (overrides: Record<string, unknown> = {}) => ({
  stage: "saved",
  applied_date: null,
  follow_up_date: null,
  follow_up_completed: false,
  ...overrides,
});

it("renders the current-record snapshot with exact totals, stage counts, date coverage, and follow-up buckets", () => {
  const snapshot = buildWorkspaceSnapshot({
    rows: [
      row({ stage: "saved", applied_date: "2026-10-21", follow_up_date: "2026-10-20" }),
      row({ stage: "applied", follow_up_date: "2026-10-21" }),
    ],
    totalCount: 2,
    complete: true,
    asOf: new Date("2026-10-21T15:00:00Z"),
    followUpsAvailable: true,
  });

  render(<WorkspaceSnapshot snapshot={snapshot} />);

  expect(screen.getByRole("heading", { name: "Current application record snapshot" })).toBeInTheDocument();
  expect(screen.getByText("Snapshot as of 2026-10-21 (America/New_York).")).toBeInTheDocument();
  expect(screen.getByText("Records currently stored: 2")).toBeInTheDocument();
  expect(screen.getByText("saved (1)")).toBeInTheDocument();
  expect(screen.getByText("applied (1)")).toBeInTheDocument();
  expect(screen.getByText("Applied date recorded: 1 of 2")).toBeInTheDocument();
  expect(screen.getByText("Not recorded: 1")).toBeInTheDocument();
  expect(screen.getByText("Overdue (1)")).toBeInTheDocument();
  expect(screen.getByText("Today (1)")).toBeInTheDocument();
});

it("fails closed for incomplete counts, distinguishes a known empty account, and never invents follow-up zeros on legacy schemas", () => {
  const asOf = new Date("2026-10-21T15:00:00Z");
  const unavailable = buildWorkspaceSnapshot({
    rows: [row()],
    totalCount: 5,
    complete: false,
    asOf,
    followUpsAvailable: true,
  });
  const { container, rerender } = render(<WorkspaceSnapshot snapshot={unavailable} />);

  expect(screen.getByRole("heading", { name: "Current application record snapshot" })).toBeInTheDocument();
  expect(screen.getByText("Snapshot unavailable — counts unavailable.")).toBeInTheDocument();
  expect(screen.queryByText(/Records currently stored/)).not.toBeInTheDocument();
  expect(container.textContent).not.toContain("Overdue (0)");
  expect(container.textContent).not.toContain("saved (0)");

  const knownZero = buildWorkspaceSnapshot({
    rows: [],
    totalCount: 0,
    complete: true,
    asOf,
    followUpsAvailable: true,
  });
  rerender(<WorkspaceSnapshot snapshot={knownZero} />);
  expect(screen.getByText("Records currently stored: 0")).toBeInTheDocument();
  expect(screen.getByText("No current application records yet.")).toBeInTheDocument();

  const legacy = buildWorkspaceSnapshot({
    rows: [row({ follow_up_date: null })],
    totalCount: 1,
    complete: true,
    asOf,
    followUpsAvailable: false,
  });
  rerender(<WorkspaceSnapshot snapshot={legacy} />);
  expect(screen.getByText("Follow-ups are unavailable until the database migration is applied.")).toBeInTheDocument();
  expect(screen.queryByText("Overdue (1)")).not.toBeInTheDocument();
  expect(container.textContent).not.toContain("Overdue (0)");
});

it("shows aggregate counts only, with no PII, percentages, or prepared/submitted/verified metrics", () => {
  const snapshot = buildWorkspaceSnapshot({
    rows: [
      row({ stage: "applied", applied_date: "2026-10-21", company: "Fictional Aurora", role: "Designer", notes: "Fictional notes", posting_url: "https://example.invalid/private", id: "private-row-id", email: "private@example.invalid", source_sha256: "a".repeat(64) }),
      row({ stage: "saved" }),
    ],
    totalCount: 2,
    complete: true,
    asOf: new Date("2026-10-21T15:00:00Z"),
    followUpsAvailable: true,
  });

  const { container } = render(<WorkspaceSnapshot snapshot={snapshot} />);
  const text = container.textContent ?? "";

  expect(text).not.toContain("Fictional Aurora");
  expect(text).not.toContain("Designer");
  expect(text).not.toContain("Fictional notes");
  expect(text).not.toContain("https://example.invalid/private");
  expect(text).not.toContain("private-row-id");
  expect(text).not.toContain("private@example.invalid");
  expect(text).not.toContain("a".repeat(64));
  expect(text).not.toContain("%");
  expect(text).not.toMatch(/Prepared \(\d+\)/);
  expect(text).not.toMatch(/Submitted \(\d+\)/);
  expect(text).not.toMatch(/Verified \(\d+\)/);
  expect(text).toContain("Prepared, submitted, and verified milestones are not tracked here.");
});
