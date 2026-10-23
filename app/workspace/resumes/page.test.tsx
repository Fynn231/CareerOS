import { render, screen, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { redirect } from "next/navigation";
import { getVerifiedUser } from "@/lib/supabase/server";
import { getSupabasePublicConfig } from "@/lib/supabase/config";
import {
  loadContactApplicationOptions,
} from "@/lib/contacts-query";
import {
  loadWorkspaceResumeReferences,
  RESUME_REFERENCES_LOAD_ERROR,
  RESUME_REFERENCES_UNAVAILABLE_NOTICE,
} from "@/lib/resume-references-query";
import ResumeReferencesPage from "./page";

vi.mock("@/lib/supabase/server", () => ({ getVerifiedUser: vi.fn() }));
vi.mock("@/lib/supabase/config", () => ({
  getSupabasePublicConfig: vi.fn(() => ({
    url: "https://example.invalid",
    anonKey: "fictional",
  })),
}));
vi.mock("next/navigation", () => ({
  redirect: vi.fn(() => {
    throw new Error("NEXT_REDIRECT");
  }),
}));
vi.mock("../SignOutForm", () => ({
  SignOutForm: () => <button>Sign out</button>,
}));
vi.mock("./actions", () => ({
  createResumeReferenceAction: vi.fn(async () => ({})),
  deleteResumeReferenceAction: vi.fn(async () => ({})),
}));
vi.mock("@/lib/resume-references-query", () => ({
  RESUME_REFERENCES_UNAVAILABLE_NOTICE:
    "Resume references are unavailable until the database migration is applied.",
  RESUME_REFERENCES_LOAD_ERROR:
    "Unable to load resume references right now.",
  loadWorkspaceResumeReferences: vi.fn(),
}));
vi.mock("@/lib/contacts-query", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/contacts-query")>();
  return {
    ...actual,
    loadContactApplicationOptions: vi.fn(),
  };
});

const reference = {
  id: "ref-1",
  application_id: "app-1",
  version_key: "Release-2026.v1:Final",
  source_sha256: "aB".repeat(32),
  rationale: "Reviewed packaging",
  created_at: "2026-10-21T00:00:00.000Z",
  applications: { company: "Aurora", role: "Designer" },
};

const client = { from: vi.fn() };
const mockedGetUser = vi.mocked(getVerifiedUser);
const mockedConfig = vi.mocked(getSupabasePublicConfig);
const mockedLoadReferences = vi.mocked(loadWorkspaceResumeReferences);
const mockedLoadOptions = vi.mocked(loadContactApplicationOptions);

beforeEach(() => {
  vi.clearAllMocks();
  mockedConfig.mockReturnValue({
    url: "https://example.invalid",
    anonKey: "fictional",
  });
  mockedGetUser.mockResolvedValue({
    user: { id: "owner-a" } as never,
    client: client as never,
    error: null,
  });
  mockedLoadReferences.mockResolvedValue({
    references: [reference],
    error: null,
    available: true,
  });
  mockedLoadOptions.mockResolvedValue({
    applications: [{ id: "app-1", company: "Aurora", role: "Designer" }],
    error: null,
  });
});

it("renders owner references, owned application options, and honest manual-entry labels", async () => {
  render(await ResumeReferencesPage());

  expect(mockedGetUser).toHaveBeenCalledWith({ readOnly: true });
  expect(mockedLoadReferences).toHaveBeenCalledWith(client);
  expect(mockedLoadOptions).toHaveBeenCalledWith(client);
  expect(
    screen.getByRole("heading", { name: "Resume references" }),
  ).toBeInTheDocument();
  expect(screen.getByText("Release-2026.v1:Final")).toBeInTheDocument();
  expect(
    within(screen.getByRole("article")).getByText("Aurora — Designer"),
  ).toBeInTheDocument();
  expect(
    screen.getByText(/Source and SHA-256 values are manually recorded/),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Save reference" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "Return to workspace" }),
  ).toHaveAttribute("href", "/workspace");
});

it("shows feature-unavailable instead of empty when the references table is missing", async () => {
  mockedLoadReferences.mockResolvedValue({
    references: null,
    error: null,
    available: false,
    notice: RESUME_REFERENCES_UNAVAILABLE_NOTICE,
  });

  render(await ResumeReferencesPage());

  expect(
    screen.getByText(new RegExp(RESUME_REFERENCES_UNAVAILABLE_NOTICE)),
  ).toHaveAttribute("role", "status");
  expect(
    screen.queryByText("No resume references yet."),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Save reference" }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("searchbox", { name: "Search resume references" }),
  ).not.toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "Return to workspace" }),
  ).toBeInTheDocument();
  expect(mockedLoadOptions).not.toHaveBeenCalled();
});

it("shows a query error instead of empty success", async () => {
  mockedLoadReferences.mockResolvedValue({
    references: null,
    error: RESUME_REFERENCES_LOAD_ERROR,
    available: false,
  });

  render(await ResumeReferencesPage());

  expect(
    screen.getByText(RESUME_REFERENCES_LOAD_ERROR),
  ).toHaveAttribute("role", "alert");
  expect(
    screen.queryByText("No resume references yet."),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Save reference" }),
  ).not.toBeInTheDocument();
  expect(mockedLoadOptions).not.toHaveBeenCalled();
});

it("keeps history visible but disables mutations when owned application options fail", async () => {
  mockedLoadOptions.mockResolvedValueOnce({
    applications: null,
    error: RESUME_REFERENCES_LOAD_ERROR,
  });

  render(await ResumeReferencesPage());

  expect(
    screen.getByText(/Application links are unavailable right now/),
  ).toHaveAttribute("role", "alert");
  expect(screen.getByText("Release-2026.v1:Final")).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Save reference" }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Delete" }),
  ).not.toBeInTheDocument();
});

it("renders the real empty state when the owner has no references", async () => {
  mockedLoadReferences.mockResolvedValue({
    references: [],
    error: null,
    available: true,
  });

  render(await ResumeReferencesPage());

  expect(
    screen.getByText("No resume references yet."),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Save reference" }),
  ).toBeInTheDocument();
  expect(mockedLoadOptions).toHaveBeenCalledWith(client);
});

it("shows a configuration notice without touching the provider", async () => {
  mockedConfig.mockReturnValueOnce(null);

  render(await ResumeReferencesPage());

  expect(screen.getByText(/Supabase is not configured/)).toBeInTheDocument();
  expect(mockedGetUser).not.toHaveBeenCalled();
  expect(mockedLoadReferences).not.toHaveBeenCalled();
});

it("redirects unauthenticated visitors without loading references", async () => {
  mockedGetUser.mockResolvedValue({
    user: null,
    client: null,
    error: new Error("bad session"),
  });

  await expect(ResumeReferencesPage()).rejects.toThrow("NEXT_REDIRECT");

  expect(redirect).toHaveBeenCalledWith("/login");
  expect(mockedLoadReferences).not.toHaveBeenCalled();
});
