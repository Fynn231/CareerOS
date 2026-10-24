import { render, screen, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { redirect } from "next/navigation";
import { getVerifiedUser } from "@/lib/supabase/server";
import { getSupabasePublicConfig } from "@/lib/supabase/config";
import {
  loadContactApplicationOptions,
  loadWorkspaceContacts,
} from "@/lib/contacts-query";
import ContactsPage from "./page";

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
  createContactAction: vi.fn(async () => ({})),
  updateContactAction: vi.fn(async () => ({})),
  deleteContactAction: vi.fn(async () => ({})),
}));
vi.mock("@/lib/contacts-query", () => ({
  CONTACTS_UNAVAILABLE_NOTICE:
    "Contacts are unavailable until the database migration is applied.",
  CONTACTS_LOAD_ERROR: "Unable to load contacts right now.",
  loadWorkspaceContacts: vi.fn(),
  loadContactApplicationOptions: vi.fn(),
}));

const contact = {
  id: "contact-1",
  name: "Ada Lovelace",
  company: "Analytical Engines",
  email: "ada@example.com",
  notes: "Met at conference",
  application_id: "app-1",
  updated_at: "2026-10-21T00:00:00.000Z",
  applications: { company: "Aurora", role: "Designer" },
};

const client = { from: vi.fn() };
const mockedGetUser = vi.mocked(getVerifiedUser);
const mockedConfig = vi.mocked(getSupabasePublicConfig);
const mockedLoadContacts = vi.mocked(loadWorkspaceContacts);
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
  mockedLoadContacts.mockResolvedValue({
    contacts: [contact],
    error: null,
    contactsAvailable: true,
  });
  mockedLoadOptions.mockResolvedValue({
    applications: [{ id: "app-1", company: "Aurora", role: "Designer" }],
    error: null,
  });
});

it("renders owner contacts, linked applications, and owned application options", async () => {
  render(await ContactsPage({}));

  expect(mockedGetUser).toHaveBeenCalledWith({ readOnly: true });
  expect(mockedLoadContacts).toHaveBeenCalledWith(client);
  expect(mockedLoadOptions).toHaveBeenCalledWith(client);
  expect(screen.getByRole("heading", { name: "Contacts" })).toBeInTheDocument();
  expect(screen.getByText("Ada Lovelace")).toBeInTheDocument();
  expect(
    screen.getByText("Linked application: Aurora — Designer"),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Create contact" }),
  ).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Return to workspace" })).toHaveAttribute(
    "href",
    "/workspace",
  );
});

it("shows feature-unavailable instead of empty when the contacts table is missing", async () => {
  mockedLoadContacts.mockResolvedValue({
    contacts: null,
    error: null,
    contactsAvailable: false,
    notice: "Contacts are unavailable until the database migration is applied.",
  });

  render(await ContactsPage({}));

  expect(
    screen.getByText(/Contacts are unavailable until the database migration is applied/),
  ).toHaveAttribute("role", "status");
  expect(screen.queryByText("No contacts yet.")).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Create contact" }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("searchbox", { name: "Search contacts" }),
  ).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Return to workspace" })).toBeInTheDocument();
  expect(mockedLoadOptions).not.toHaveBeenCalled();
});

it("shows a query error instead of empty success", async () => {
  mockedLoadContacts.mockResolvedValue({
    contacts: null,
    error: "Unable to load contacts right now.",
    contactsAvailable: false,
  });

  render(await ContactsPage({}));

  expect(screen.getByText("Unable to load contacts right now.")).toHaveAttribute(
    "role",
    "alert",
  );
  expect(screen.queryByText("No contacts yet.")).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Create contact" }),
  ).not.toBeInTheDocument();
  expect(mockedLoadOptions).not.toHaveBeenCalled();
});

it("fails closed when application options fail rather than clearing an existing link", async () => {
  mockedLoadOptions.mockResolvedValueOnce({ applications: null, error: "Unable to load contacts right now." });
  render(await ContactsPage({}));
  expect(screen.getByRole("alert")).toHaveTextContent("Unable to load contacts right now.");
  expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Create contact" })).not.toBeInTheDocument();
});

it("renders the real empty state when the owner has no contacts", async () => {
  mockedLoadContacts.mockResolvedValue({
    contacts: [],
    error: null,
    contactsAvailable: true,
  });

  render(await ContactsPage({}));

  expect(screen.getByText("No contacts yet.")).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Create contact" }),
  ).toBeInTheDocument();
  expect(mockedLoadOptions).toHaveBeenCalledWith(client);
});

it("shows a configuration notice without touching the provider", async () => {
  mockedConfig.mockReturnValueOnce(null);

  render(await ContactsPage({}));

  expect(screen.getByText(/Supabase is not configured/)).toBeInTheDocument();
  expect(mockedGetUser).not.toHaveBeenCalled();
  expect(mockedLoadContacts).not.toHaveBeenCalled();
});

it("redirects unauthenticated visitors without loading contacts", async () => {
  mockedGetUser.mockResolvedValue({
    user: null,
    client: null,
    error: new Error("bad session"),
  });

  await expect(ContactsPage({})).rejects.toThrow("NEXT_REDIRECT");

  expect(redirect).toHaveBeenCalledWith("/login");
  expect(mockedLoadContacts).not.toHaveBeenCalled();
});

it('carries a preparation application into the new contact form only when owned options contain it', async () => {
  const {unmount} = render(await ContactsPage({searchParams: Promise.resolve({application:'app-1'})}));
  expect(within(screen.getByRole('button', {name:'Create contact'}).closest('form')!).getByRole('combobox', {name:'Linked application'})).toHaveValue('app-1');
  unmount();
  render(await ContactsPage({searchParams: Promise.resolve({application:'another-owner-id'})}));
  expect(within(screen.getByRole('button', {name:'Create contact'}).closest('form')!).getByRole('combobox', {name:'Linked application'})).toHaveValue('');
});
