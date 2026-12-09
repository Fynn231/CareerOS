import { render, screen, within, act, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi, it, expect, beforeEach } from "vitest";
import { FollowUpControls } from "./FollowUpControls";

vi.mock("./followup-actions", () => ({ updateFollowUpAction: vi.fn(async () => ({})) }));

const scheduled = {
  id: "fiction-1",
  follow_up_date: "2026-10-21",
  follow_up_completed: false,
};

beforeEach(() => vi.clearAllMocks());

it.each(["before", "after"] as const)("allows native action reset and retains date when refreshed props arrive %s completion", async (order) => {
  const { updateFollowUpAction } = await import("./followup-actions");
  const user = userEvent.setup();
  let finish!: (value: { message: string }) => void;
  vi.mocked(updateFollowUpAction).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const { rerender } = render(<FollowUpControls application={scheduled} />);
  const input = screen.getByLabelText("Follow-up date");
  fireEvent.change(input, { target: { value: "2026-10-25" } });
  const form = screen.getByRole("button", { name: "Save follow-up" }).closest("form")!;
  const reset = vi.fn(); form.addEventListener("reset", reset);
  await user.click(screen.getByRole("button", { name: "Save follow-up" }));
  if (order === "before") rerender(<FollowUpControls application={{ ...scheduled, follow_up_date: "2026-10-25" }} />);
  await act(async () => finish({ message: "Follow-up updated." }));
  if (order === "after") rerender(<FollowUpControls application={{ ...scheduled, follow_up_date: "2026-10-25" }} />);
  expect(reset).toHaveBeenCalledTimes(1);
  expect(reset.mock.calls[0][0].defaultPrevented).toBe(false);
  expect(screen.getByLabelText("Follow-up date")).toBe(input);
  expect(input).toHaveValue("2026-10-25");
});

it("same-value prop refresh preserves a draft and an uncancelled manual reset repairs only the date", async () => {
  const { rerender } = render(<FollowUpControls application={scheduled} />);
  const input = screen.getByLabelText("Follow-up date");
  fireEvent.change(input, { target: { value: "2026-10-27" } });
  rerender(<FollowUpControls application={{ ...scheduled }} />);
  const form = screen.getByRole("button", { name: "Save follow-up" }).closest("form")!;
  const reset = vi.fn(); form.addEventListener("reset", reset);
  await act(async () => { form.reset(); await Promise.resolve(); });
  expect(reset.mock.calls[0][0].defaultPrevented).toBe(false);
  expect(input).toHaveValue("2026-10-27");
});

it("controlled follow-up date survives native reset before and after refreshed props", async () => {
  const user = userEvent.setup();
  const { rerender } = render(<FollowUpControls application={scheduled} />);
  const input = screen.getByLabelText("Follow-up date");
  await user.clear(input);
  await user.type(input, "2026-10-25");
  expect(input).toHaveValue("2026-10-25");
  rerender(<FollowUpControls application={{ ...scheduled, follow_up_date: "2026-10-25" }} />);
  const form = screen.getByRole("button", { name: "Save follow-up" }).closest("form")!;
  await act(async () => {
    form.reset();
    await Promise.resolve();
  });
  expect(screen.getByLabelText("Follow-up date")).toHaveValue("2026-10-25");
  expect(screen.getByLabelText("Follow-up date")).toBeInTheDocument();
  fireEvent.reset(form);
  await act(async () => Promise.resolve());
  expect(screen.getByLabelText("Follow-up date")).toHaveValue("2026-10-25");
});

it("submits schedule edits with strict false completion and exposes pending state", async () => {
  const { updateFollowUpAction } = await import("./followup-actions");
  const user = userEvent.setup();
  let finish!: (value: { message?: string; error?: string }) => void;
  vi.mocked(updateFollowUpAction).mockImplementationOnce(
    () => new Promise((resolve) => { finish = resolve; }),
  );
  render(<FollowUpControls application={scheduled} />);
  const input = screen.getByLabelText("Follow-up date");
  await user.clear(input);
  await user.type(input, "2026-10-29");
  const save = screen.getByRole("button", { name: "Save follow-up" });
  await user.click(save);
  expect(save).toBeDisabled();
  expect(screen.getByRole("button", { name: "Clear follow-up" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Mark follow-up done" })).toBeDisabled();
  const submitted = vi.mocked(updateFollowUpAction).mock.calls[0][1];
  expect(submitted.get("id")).toBe("fiction-1");
  expect(submitted.get("followUpDate")).toBe("2026-10-29");
  expect(submitted.get("followUpCompleted")).toBe("false");
  await act(async () => finish({ message: "Follow-up updated." }));
  expect(screen.getByText("Follow-up updated.")).toHaveAttribute("role", "status");
});

it("announces errors and supports mark done/reopen through sibling forms", async () => {
  const { updateFollowUpAction } = await import("./followup-actions");
  const user = userEvent.setup();
  vi.mocked(updateFollowUpAction).mockResolvedValueOnce({ error: "Unable to update follow-up." });
  const { rerender } = render(<FollowUpControls application={scheduled} />);
  await user.click(screen.getByRole("button", { name: "Mark follow-up done" }));
  expect(screen.getByText("Unable to update follow-up.")).toHaveAttribute("role", "alert");
  const doneForm = screen.getByRole("button", { name: "Mark follow-up done" }).closest("form")!;
  const doneData = vi.mocked(updateFollowUpAction).mock.calls[0][1];
  expect(doneData.get("followUpDate")).toBe("2026-10-21");
  expect(doneData.get("followUpCompleted")).toBe("true");
  expect(within(doneForm).getByText("Scheduled")).toBeInTheDocument();
  rerender(<FollowUpControls application={{ ...scheduled, follow_up_completed: true }} />);
  const reopen = screen.getByRole("button", { name: "Reopen follow-up" });
  const reopenData = reopen.closest("form")!;
  const hidden = within(reopenData).getByDisplayValue("false") as HTMLInputElement;
  expect(hidden.name).toBe("followUpCompleted");
});

it("clears a scheduled follow-up with empty date and false completion", async () => {
  const { updateFollowUpAction } = await import("./followup-actions");
  const user = userEvent.setup();
  render(<FollowUpControls application={scheduled} />);
  await user.click(screen.getByRole("button", { name: "Clear follow-up" }));
  const data = vi.mocked(updateFollowUpAction).mock.calls[0][1];
  expect(data.get("followUpDate")).toBe("");
  expect(data.get("followUpCompleted")).toBe("false");
  expect(data.get("id")).toBe("fiction-1");
});

it("disables mark done until a date exists and renders the unavailable notice", async () => {
  const user = userEvent.setup();
  const { rerender } = render(
    <FollowUpControls application={{ ...scheduled, follow_up_date: null }} />,
  );
  expect(screen.getByRole("button", { name: "Mark follow-up done" })).toBeDisabled();
  expect(screen.getByText("Not scheduled")).toBeInTheDocument();
  await user.type(screen.getByLabelText("Follow-up date"), "2026-11-01");
  expect(screen.getByRole("button", { name: "Mark follow-up done" })).toBeEnabled();
  rerender(<FollowUpControls application={scheduled} available={false} />);
  expect(screen.getByText(/unavailable until the database migration/i)).toHaveAttribute("role", "status");
  expect(screen.queryByLabelText("Follow-up date")).not.toBeInTheDocument();
});
