import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { TutorialPanel } from "../app/workspace/prepare/tutorial/tutorial-panel";

afterEach(() => vi.restoreAllMocks());

it("guides Discover through explicit tracking with Next, Back, and focused headings", async () => {
  const user = userEvent.setup();
  render(<TutorialPanel />);
  expect(screen.getByRole("heading", { name: "Discover real openings" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Back" })).toBeDisabled();
  expect(screen.getByRole("link", { name: "Open Discover" })).toHaveAttribute("href", "/workspace/discover");
  await user.click(screen.getByRole("button", { name: "Next" }));
  expect(screen.getByRole("heading", { name: "Review the requirements yourself" })).toHaveFocus();
  expect(screen.getByText(/Qualification is in development/)).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Back" }));
  expect(screen.getByRole("heading", { name: "Discover real openings" })).toHaveFocus();
  await user.click(screen.getByRole("button", { name: "Next" }));
  await user.click(screen.getByRole("button", { name: "Next" }));
  expect(screen.getByRole("heading", { name: "Plan today’s applications" })).toHaveFocus();
  expect(screen.getByRole("link", { name: "Open Today" })).toHaveAttribute("href", "/workspace/today");
  await user.click(screen.getByRole("button", { name: "Next" }));
  expect(screen.getByRole("link", { name: "Open Resume Library" })).toHaveAttribute("href", "/workspace/resume-library");
  expect(screen.getByRole("link", { name: "Open Prepare" })).toHaveAttribute("href", "/workspace/prepare");
  expect(screen.getByText(/PDF or DOCX.*5 MiB/)).toBeInTheDocument();
  expect(screen.getByText(/not an attachment.*not an application submission/)).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Next" }));
  expect(screen.getByRole("heading", { name: "Record what actually happened" })).toHaveFocus();
  expect(screen.getByRole("link", { name: "Open application tracking" })).toHaveAttribute("href", "/workspace");
  await user.click(screen.getByRole("button", { name: "Finish" }));
  expect(screen.getByRole("heading", { name: "You’re ready to choose your next action" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Return to workspace" })).toHaveFocus();
});

it("skips immediately, returns safely, and reopens at step one", async () => {
  const user = userEvent.setup();
  window.history.replaceState({}, "", "/workspace/prepare/tutorial?returnTo=https://untrusted.example");
  render(<TutorialPanel />);
  await user.click(screen.getByRole("button", { name: "Skip tutorial" }));
  expect(screen.getByRole("heading", { name: "Tutorial skipped" })).toBeInTheDocument();
  const returnLink = screen.getByRole("link", { name: "Return to workspace" });
  expect(returnLink).toHaveAttribute("href", "/workspace");
  expect(returnLink).toHaveFocus();
  await user.click(screen.getByRole("button", { name: "Reopen quick start" }));
  expect(screen.getByRole("heading", { name: "Discover real openings" })).toHaveFocus();
  expect(screen.getByRole("link", { name: "Help" })).toHaveAttribute("href", "/workspace/help");
});

it("supports keyboard Next and Escape without requests, storage, cookies, or mutations", async () => {
  const user = userEvent.setup();
  const fetchSpy = vi.spyOn(globalThis, "fetch");
  const xhr = vi.spyOn(XMLHttpRequest.prototype, "open");
  const storage = vi.spyOn(Storage.prototype, "setItem");
  const cookie = vi.spyOn(Document.prototype, "cookie", "set");
  render(<TutorialPanel />);
  screen.getByRole("button", { name: "Next" }).focus();
  await user.keyboard("{Enter}");
  expect(screen.getByRole("heading", { name: "Review the requirements yourself" })).toHaveFocus();
  await user.keyboard("{Escape}");
  expect(screen.getByRole("link", { name: "Return to workspace" })).toHaveFocus();
  await user.click(screen.getByRole("button", { name: "Reopen quick start" }));
  for (let step = 0; step < 4; step++) await user.click(screen.getByRole("button", { name: "Next" }));
  await user.click(screen.getByRole("button", { name: "Finish" }));
  expect(fetchSpy).not.toHaveBeenCalled(); expect(xhr).not.toHaveBeenCalled();
  expect(storage).not.toHaveBeenCalled(); expect(cookie).not.toHaveBeenCalled();
});
