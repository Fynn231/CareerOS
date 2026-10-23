import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { HelpPanel } from "../app/workspace/help/help-panel";

it("explains the real private file library separately from advanced manual references", () => {
  render(<HelpPanel />);
  const text = screen.getByRole("main").textContent!;
  expect(text).toMatch(/owner-private PDF and DOCX uploads/);
  expect(text).toMatch(/5 MiB/);
  expect(text).toMatch(/immutable friendly name and version/);
  expect(text).toMatch(/escaped body-text DOCX preview/);
  expect(text).toMatch(/isolated native PDF preview/);
  expect(text).toMatch(/original download/);
  expect(text).toMatch(/confirmed deletion/);
  expect(text).toMatch(/Manual reference history is separate/);
  expect(text).not.toMatch(/CareerOS is a fictional demo|app does not store documents|library records reference metadata/);
});

it("links the real workflow and distinguishes pending qualification and unavailable saves", () => {
  render(<HelpPanel />);
  for (const href of ["/workspace", "/workspace/discover", "/workspace/today", "/workspace/prepare", "/workspace/resume-library", "/workspace/resumes", "/workspace/contacts", "/login", "/quest", "/tracker", "/workspace/prepare/tutorial"]) {
    expect(screen.getAllByRole("link").some(link => link.getAttribute("href") === href)).toBe(true);
  }
  const text = screen.getByRole("main").textContent!;
  expect(text).toMatch(/Cloudflare and Figma.*Greenhouse.*Spotify.*Lever/);
  expect(text).toMatch(/Qualification is in development/);
  expect(text).toMatch(/manual review/);
  expect(text).toMatch(/Save for later.*Add to Today/);
  expect(text).toMatch(/may be unavailable/);
  expect(text).toMatch(/not yet approved or applied to the hosted database/);
  expect(text).toMatch(/America\/New_York/);
  expect(text).toMatch(/not a follow-up bucket/);
  expect(text).toMatch(/does not mark.*Applied/);
});

it("offers a reopenable quick start without executing requests or storing anything", () => {
  const fetchSpy = vi.spyOn(globalThis, "fetch");
  const storage = vi.spyOn(Storage.prototype, "setItem");
  render(<HelpPanel />);
  expect(screen.getByRole("link", { name: /open quick start/i })).toHaveAttribute("href", "/workspace/prepare/tutorial");
  expect(screen.getByRole("heading", { name: "Data & privacy" })).toBeInTheDocument();
  expect(fetchSpy).not.toHaveBeenCalled();
  expect(storage).not.toHaveBeenCalled();
  fetchSpy.mockRestore(); storage.mockRestore();
});
