import { render, screen, within, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import WorkspacePage from "./page";
import { FollowUpQueue } from "./FollowUpQueue";
import { getVerifiedUser } from "@/lib/supabase/server";

vi.mock("@/lib/supabase/server", () => ({ getVerifiedUser: vi.fn() }));
vi.mock("@/lib/supabase/config", () => ({ getSupabasePublicConfig: () => ({ url: "https://example.invalid", anonKey: "fictional" }) }));
vi.mock("./SignOutForm", () => ({ SignOutForm: () => <button>Sign out</button> }));
vi.mock("./actions", () => ({ createApplicationAction: vi.fn(async () => ({})), updateApplicationAction: vi.fn(async () => ({})), deleteApplicationAction: vi.fn(async () => ({})) }));
vi.mock("./followup-actions", () => ({ updateFollowUpAction: vi.fn(async () => ({})) }));

const legacy = { id: "fiction-1", company: "Aurora", role: "Designer", stage: "saved", notes: "draft", posting_url: null, applied_date: null };
const mockGetUser = vi.mocked(getVerifiedUser);
beforeEach(() => vi.clearAllMocks());

function queryClient(results: Array<{ data?: unknown[] | null; error?: unknown; count?: number | null }>) {
  const order = vi.fn(); results.forEach(result => order.mockResolvedValueOnce(result));
  const select = vi.fn<(columns: string) => { order: typeof order }>(() => ({ order }));
  const client = { from: vi.fn(() => ({ select })) };
  mockGetUser.mockResolvedValue({ user: { id: "owner-a" } as never, client: client as never, error: null });
  return { client, select };
}

it("renders the migrated owner workspace with sibling follow-up forms and editable original fields", async () => {
  queryClient([{ data: [{ ...legacy, follow_up_date: "2026-10-21", follow_up_completed: false }] }]);
  const { container } = render(await WorkspacePage());
  expect(mockGetUser).toHaveBeenCalledWith({ readOnly: true });
  expect(screen.getByRole("heading", { name: "Follow-up queue" })).toBeInTheDocument();
  expect(screen.getByText(/calendar date in America\/New_York/)).toBeInTheDocument();
  expect(screen.getByLabelText("Follow-up date")).toHaveValue("2026-10-21");
  expect(container.querySelector("form form")).toBeNull();
  expect(within(screen.getByRole("article")).getByRole("button", { name: "Save" })).toBeEnabled();
});

it("keeps original application editing/search/create/delete available on a pre-migration schema", async () => {
  const user = userEvent.setup();
  const { select } = queryClient([
    { error: { code: "42703", message: "column applications.follow_up_date does not exist" } },
    { data: [legacy] },
  ]);
  render(await WorkspacePage());
  expect(select).toHaveBeenCalledTimes(2);
  expect(select.mock.calls[1][0]).not.toContain("follow_up_");
  expect(screen.getAllByText(/Follow-ups are unavailable/).length).toBeGreaterThan(0);
  expect(screen.queryByLabelText("Follow-up date")).not.toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Follow-up queue" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Create" })).toBeEnabled();
  const row = screen.getByRole("article");
  expect(within(row).getByRole("button", { name: "Delete" })).toBeEnabled();
  fireEvent.change(within(row).getByLabelText("Company"), { target: { value: "New Aurora" } });
  expect(within(row).getByLabelText("Company")).toHaveValue("New Aurora");
  await user.selectOptions(within(row).getByLabelText("Stage"), "applied");
  expect(within(row).getByRole("button", { name: "Save" })).toBeEnabled();
  await user.type(screen.getByRole("searchbox"), "no-match");
  expect(screen.getByText("No applications match your filters.")).toBeInTheDocument();
});

it("renders a known exact-count snapshot and keeps CRUD and follow-up forms usable when the count is incomplete", async () => {
  queryClient([{ data: [{ ...legacy, follow_up_date: "2026-10-21", follow_up_completed: false }], count: 1 }]);
  const first = render(await WorkspacePage());
  expect(screen.getByRole("heading", { name: "Current application record snapshot" })).toBeInTheDocument();
  expect(screen.getByText("Records currently stored: 1")).toBeInTheDocument();
  expect(screen.getByText("saved (1)")).toBeInTheDocument();
  first.unmount();

  queryClient([{ data: [{ ...legacy, follow_up_date: "2026-10-21", follow_up_completed: false }], count: 3 }]);
  render(await WorkspacePage());
  expect(screen.getByText("Snapshot unavailable — counts unavailable.")).toBeInTheDocument();
  expect(screen.queryByText(/Records currently stored/)).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Create" })).toBeEnabled();
  const row = screen.getByRole("article");
  expect(within(row).getByRole("button", { name: "Save" })).toBeEnabled();
  expect(screen.getByLabelText("Follow-up date")).toHaveValue("2026-10-21");
  expect(screen.queryByText("0 of 0 applications")).not.toBeInTheDocument();
});

it.each(["unrelated", "fallback"])("shows load errors rather than empty success for %s query failures", async (kind) => {
  const { select } = queryClient(kind === "unrelated"
    ? [{ error: { code: "42501", message: "permission denied" } }]
    : [{ error: { code: "42703", message: 'column "follow_up_date" does not exist' } }, { error: { code: "XX000", message: "failure" } }]);
  render(await WorkspacePage());
  expect(screen.getByText("Unable to load applications right now.")).toBeInTheDocument();
  expect(screen.queryByText("No applications yet.")).not.toBeInTheDocument();
  expect(select).toHaveBeenCalledTimes(kind === "unrelated" ? 1 : 2);
});

it("renders sorted overdue/today/upcoming/done buckets on an injected NY date without treating unknowns as overdue", () => {
  const app = (id: string, date: string | null, completed = false) => ({ id, company: id, role: "Role", follow_up_date: date, follow_up_completed: completed });
  render(<FollowUpQueue today="2026-10-20" applications={[
    app("Soon", "2026-10-22"), app("Old", "2026-10-18"), app("Older", "2026-10-17"),
    app("Today role", "2026-10-20"), app("Completed role", "2026-10-01", true),
    app("Unscheduled role", null), app("Unknown role", "bad-date"),
  ]} />);
  const overdue = screen.getByRole("heading", { name: "Overdue (2)" }).parentElement!;
  expect(within(overdue).getAllByRole("listitem").map(item => item.textContent)).toEqual(["Older — Role (2026-10-17)", "Old — Role (2026-10-18)"]);
  for (const label of ["Today (1)", "Upcoming (1)", "Done (1)", "Unscheduled (2)"]) expect(screen.getByRole("heading", { name: label })).toBeInTheDocument();
  expect(screen.getByText(/America\/New_York \(2026-10-20\)/)).toBeInTheDocument();
});
