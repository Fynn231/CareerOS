import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { ResumeReferencesWorkspace } from "./ResumeReferencesWorkspace";

vi.mock("./actions", () => ({
  createResumeReferenceAction: vi.fn(async () => ({})),
  deleteResumeReferenceAction: vi.fn(async () => ({})),
}));

const MIXED_HASH = "aB".repeat(32);

const references = [
  {
    id: "ref-1",
    application_id: "app-1",
    version_key: "Release-2026.v1:Final",
    source_sha256: MIXED_HASH,
    rationale: "Reviewed packaging",
    created_at: "2026-10-21T00:00:00.000Z",
    applications: { company: "Aurora", role: "Designer" },
  },
  {
    id: "ref-2",
    application_id: "app-2",
    version_key: "draft-2",
    source_sha256: null,
    rationale: "",
    created_at: "2026-10-20T00:00:00.000Z",
    applications: { company: "Imaginary Labs", role: "Moon Engineer" },
  },
];

const applications = [
  { id: "app-1", company: "Aurora", role: "Designer" },
  { id: "app-2", company: "Imaginary Labs", role: "Moon Engineer" },
];

const view = (
  props: Partial<Parameters<typeof ResumeReferencesWorkspace>[0]> = {},
) =>
  render(
    <ResumeReferencesWorkspace
      references={references}
      applications={applications}
      {...props}
    />,
  );

beforeEach(() => {
  vi.clearAllMocks();
});

it("lists manual references, linked applications, exact hashes, and honest scope labels", async () => {
  const user = userEvent.setup();
  view();

  expect(
    screen.getByRole("heading", { name: "Resume references" }),
  ).toBeInTheDocument();
  expect(screen.getByText("2 of 2 references")).toHaveAttribute(
    "role",
    "status",
  );
  expect(
    screen.getByText(/Source and SHA-256 values are manually recorded/),
  ).toBeInTheDocument();
  expect(
    screen.getByText(/No document uploads or application submission occurs/),
  ).toBeInTheDocument();
  expect(
    screen.getByText(/not verified source approval/i),
  ).toBeInTheDocument();

  const rows = screen.getAllByRole("article");
  expect(within(rows[0]).getByText("Release-2026.v1:Final")).toBeInTheDocument();
  expect(within(rows[0]).getByText("Aurora — Designer")).toBeInTheDocument();
  expect(within(rows[0]).getByText(MIXED_HASH)).toBeInTheDocument();
  expect(within(rows[0]).getByText("Reviewed packaging")).toBeInTheDocument();
  expect(within(rows[0]).getByText("Manually recorded")).toBeInTheDocument();

  expect(within(rows[1]).getByText("draft-2")).toBeInTheDocument();
  expect(
    within(rows[1]).getByText("No SHA-256 recorded"),
  ).toBeInTheDocument();

  const search = screen.getByRole("searchbox", {
    name: "Search resume references",
  });
  for (const [query, expected] of [
    ["moon", "draft-2"],
    ["AURORA", "Release-2026.v1:Final"],
    ["packaging", "Release-2026.v1:Final"],
    [MIXED_HASH.slice(0, 8), "Release-2026.v1:Final"],
  ]) {
    await user.clear(search);
    await user.type(search, query);
    expect(screen.getAllByRole("article"), query).toHaveLength(1);
    expect(screen.getByText(expected), query).toBeInTheDocument();
  }
});

it("distinguishes a real empty history from no search matches", async () => {
  const user = userEvent.setup();
  const { rerender } = render(
    <ResumeReferencesWorkspace references={[]} applications={applications} />,
  );

  expect(screen.getByText("No resume references yet.")).toBeInTheDocument();
  expect(
    screen.queryByText("No resume references match your search."),
  ).not.toBeInTheDocument();
  expect(screen.getByText("0 of 0 references")).toBeInTheDocument();

  rerender(
    <ResumeReferencesWorkspace
      references={references}
      applications={applications}
    />,
  );
  await user.type(
    screen.getByRole("searchbox", { name: "Search resume references" }),
    "nonexistent",
  );

  expect(
    screen.getByText("No resume references match your search."),
  ).toBeInTheDocument();
  expect(
    screen.queryByText("No resume references yet."),
  ).not.toBeInTheDocument();
  expect(screen.getByText("0 of 2 references")).toBeInTheDocument();
});

it.each([
  [
    "feature unavailable",
    {
      references: null,
      referencesAvailable: false,
      notice:
        "Resume references are unavailable until the database migration is applied.",
    },
    "status",
    /unavailable until the database migration/,
  ],
  [
    "query error",
    {
      references: null,
      error: "Unable to load resume references right now.",
    },
    "alert",
    "Unable to load resume references right now.",
  ],
])("shows %s instead of an empty history", (_label, props, role, text) => {
  render(<ResumeReferencesWorkspace applications={applications} {...props} />);

  expect(screen.getByText(text)).toHaveAttribute("role", role);
  expect(
    screen.queryByText("No resume references yet."),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("searchbox", { name: "Search resume references" }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Save reference" }),
  ).not.toBeInTheDocument();
});

it("keeps the history readable but hides mutations when application options fail", () => {
  view({ applicationOptionsError: "Unable to load application options." });

  expect(
    screen.getByText(/Application links are unavailable right now/),
  ).toHaveAttribute("role", "alert");
  expect(
    screen.getByRole("heading", { name: "Resume references" }),
  ).toBeInTheDocument();
  expect(screen.getAllByRole("article")).toHaveLength(2);
  expect(
    screen.queryByRole("button", { name: "Save reference" }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Delete" }),
  ).not.toBeInTheDocument();
});

it("submits an explicit owned-application draft once, disables while pending, and announces success", async () => {
  const { createResumeReferenceAction } = await import("./actions");
  const user = userEvent.setup();
  let finish!: (value: { message?: string; error?: string }) => void;
  vi.mocked(createResumeReferenceAction).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  view();

  const form = screen
    .getByRole("button", { name: "Save reference" })
    .closest("form")!;
  const select = within(form).getByLabelText("Application");
  expect(select).toHaveValue("");
  await user.selectOptions(select, "app-2");
  await user.type(
    within(form).getByLabelText("Version key"),
    "Release-2026.v1:Final",
  );
  await user.type(
    within(form).getByLabelText("Source SHA-256 (optional)"),
    MIXED_HASH,
  );
  await user.type(
    within(form).getByLabelText("Rationale (optional)"),
    "Reviewed packaging",
  );

  const save = within(form).getByRole("button", { name: "Save reference" });
  await user.click(save);
  expect(save).toBeDisabled();

  const submitted = vi.mocked(createResumeReferenceAction).mock.calls[0][1];
  expect(submitted.get("applicationId")).toBe("app-2");
  expect(submitted.get("versionKey")).toBe("Release-2026.v1:Final");
  expect(submitted.get("sourceSha256")).toBe(MIXED_HASH);
  expect(submitted.get("rationale")).toBe("Reviewed packaging");

  await act(async () => finish({ message: "Resume reference saved." }));
  expect(screen.getByText("Resume reference saved.")).toHaveAttribute(
    "role",
    "status",
  );
  expect(within(form).getByLabelText("Version key")).toHaveValue("");
});

it("preserves every failed create draft through the native action reset and same-value refresh", async () => {
  const { createResumeReferenceAction } = await import("./actions");
  vi.mocked(createResumeReferenceAction).mockResolvedValueOnce({
    error: "Unable to save resume reference.",
  });
  const user = userEvent.setup();
  const { rerender } = view();
  const form = screen
    .getByRole("button", { name: "Save reference" })
    .closest("form")!;

  await user.selectOptions(
    within(form).getByLabelText("Application"),
    "app-2",
  );
  await user.type(within(form).getByLabelText("Version key"), "draft-9");
  await user.type(
    within(form).getByLabelText("Source SHA-256 (optional)"),
    MIXED_HASH,
  );
  await user.type(
    within(form).getByLabelText("Rationale (optional)"),
    "Important draft",
  );
  await user.click(
    within(form).getByRole("button", { name: "Save reference" }),
  );

  expect(
    await screen.findByText("Unable to save resume reference."),
  ).toHaveAttribute("role", "alert");

  rerender(
    <ResumeReferencesWorkspace
      references={references.map((reference) => ({ ...reference }))}
      applications={applications}
    />,
  );

  expect(within(form).getByLabelText("Application")).toHaveValue("app-2");
  expect(within(form).getByLabelText("Version key")).toHaveValue("draft-9");
  expect(within(form).getByLabelText("Source SHA-256 (optional)")).toHaveValue(
    MIXED_HASH,
  );
  expect(within(form).getByLabelText("Rationale (optional)")).toHaveValue(
    "Important draft",
  );

  await act(async () => {
    form.reset();
    await Promise.resolve();
  });

  expect(within(form).getByLabelText("Application")).toHaveValue("app-2");
  expect(within(form).getByLabelText("Version key")).toHaveValue("draft-9");
  expect(within(form).getByLabelText("Source SHA-256 (optional)")).toHaveValue(
    MIXED_HASH,
  );
  expect(within(form).getByLabelText("Rationale (optional)")).toHaveValue(
    "Important draft",
  );
});

it("requires confirmation before deleting and restores focus on cancel and Escape", async () => {
  const { deleteResumeReferenceAction } = await import("./actions");
  const user = userEvent.setup();
  view();

  const opener = screen.getAllByRole("button", { name: "Delete" })[0];
  await user.click(opener);
  expect(deleteResumeReferenceAction).not.toHaveBeenCalled();

  const dialog = screen.getByRole("dialog", {
    name: "Delete resume reference?",
  });
  expect(
    within(dialog).getByText(/Delete Release-2026\.v1:Final\?/),
  ).toBeInTheDocument();
  expect(
    within(dialog).getByText(/does not delete a document or application/i),
  ).toBeInTheDocument();

  await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
  expect(opener).toHaveFocus();

  await user.click(opener);
  await user.keyboard("{Escape}");
  expect(opener).toHaveFocus();
  expect(dialog).not.toHaveAttribute("open");
  expect(deleteResumeReferenceAction).not.toHaveBeenCalled();

  await user.click(opener);
  await user.click(within(dialog).getByRole("button", { name: "Delete" }));
  expect(deleteResumeReferenceAction).toHaveBeenCalledTimes(1);
  expect(
    vi.mocked(deleteResumeReferenceAction).mock.calls[0][0].get("id"),
  ).toBe("ref-1");
});

it("disables deletion while pending and announces the result", async () => {
  const { deleteResumeReferenceAction } = await import("./actions");
  const user = userEvent.setup();
  let finish!: (value: { message?: string; error?: string }) => void;
  vi.mocked(deleteResumeReferenceAction).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  view();

  const row = screen.getAllByRole("article")[0];
  const remove = within(row).getByRole("button", { name: "Delete" });
  await user.click(remove);
  await user.click(
    within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }),
  );

  expect(remove).toBeDisabled();

  await act(async () => finish({ message: "Resume reference deleted." }));
  expect(screen.getByText("Resume reference deleted.")).toHaveAttribute(
    "role",
    "status",
  );
});
