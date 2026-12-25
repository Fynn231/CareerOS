import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { ContactsWorkspace } from "./ContactsWorkspace";

vi.mock("./actions", () => ({
  createContactAction: vi.fn(async () => ({})),
  updateContactAction: vi.fn(async () => ({})),
  deleteContactAction: vi.fn(async () => ({})),
}));

const contacts = [
  {
    id: "contact-1",
    name: "Ada Lovelace",
    company: "Analytical Engines",
    email: "ada@example.com",
    notes: "Met at conference",
    application_id: "app-1",
    applications: { company: "Aurora", role: "Designer" },
  },
  {
    id: "contact-2",
    name: "Grace Hopper",
    company: "Navy",
    email: null,
    notes: null,
    application_id: "app-2",
    applications: { company: "Imaginary Labs", role: "Moon Engineer" },
  },
];

const applications = [
  { id: "app-1", company: "Aurora", role: "Designer" },
  { id: "app-2", company: "Imaginary Labs", role: "Moon Engineer" },
];

const view = (props: Partial<Parameters<typeof ContactsWorkspace>[0]> = {}) =>
  render(
    <ContactsWorkspace contacts={contacts} applications={applications} {...props} />,
  );

beforeEach(() => {
  vi.clearAllMocks();
});

it("lists contacts with linked application company and role, and searches every field", async () => {
  const user = userEvent.setup();
  view();

  expect(screen.getByRole("heading", { name: "Contacts" })).toBeInTheDocument();
  expect(screen.getByText("2 of 2 contacts")).toHaveAttribute("role", "status");

  const rows = screen.getAllByRole("article");
  expect(within(rows[0]).getByText("Ada Lovelace")).toBeInTheDocument();
  expect(within(rows[0]).getByText("Analytical Engines")).toBeInTheDocument();
  expect(within(rows[0]).getByText("ada@example.com")).toBeInTheDocument();
  expect(within(rows[0]).getByText("Met at conference")).toBeInTheDocument();
  expect(
    within(rows[0]).getByText("Linked application: Aurora — Designer"),
  ).toBeInTheDocument();
  expect(within(rows[1]).getByText("Grace Hopper")).toBeInTheDocument();

  const search = screen.getByRole("searchbox", { name: "Search contacts" });
  for (const [query, expected] of [
    ["moon", "Grace Hopper"],
    ["AURORA", "Ada Lovelace"],
    ["conference", "Ada Lovelace"],
    ["example", "Ada Lovelace"],
    ["navy", "Grace Hopper"],
  ]) {
    await user.clear(search);
    await user.type(search, query);
    expect(screen.getAllByRole("article"), query).toHaveLength(1);
    expect(screen.getByText(expected), query).toBeInTheDocument();
  }
});

it("distinguishes a real empty list from no search matches", async () => {
  const user = userEvent.setup();
  const { rerender } = render(
    <ContactsWorkspace contacts={[]} applications={applications} />,
  );

  expect(screen.getByText("No contacts yet.")).toBeInTheDocument();
  expect(screen.queryByText("No contacts match your search.")).not.toBeInTheDocument();
  expect(screen.getByText("0 of 0 contacts")).toBeInTheDocument();

  rerender(<ContactsWorkspace contacts={contacts} applications={applications} />);
  await user.type(
    screen.getByRole("searchbox", { name: "Search contacts" }),
    "nonexistent",
  );

  expect(screen.getByText("No contacts match your search.")).toBeInTheDocument();
  expect(screen.queryByText("No contacts yet.")).not.toBeInTheDocument();
  expect(screen.getByText("0 of 2 contacts")).toBeInTheDocument();
});

it.each([
  [
    "feature unavailable",
    {
      contacts: null,
      contactsAvailable: false,
      notice: "Contacts are unavailable until the database migration is applied.",
    },
    "status",
    /unavailable until the database migration/,
  ],
  [
    "query error",
    {
      contacts: null,
      error: "Unable to load contacts right now.",
    },
    "alert",
    "Unable to load contacts right now.",
  ],
])("shows %s instead of an empty list", (_label, props, role, text) => {
  render(<ContactsWorkspace applications={applications} {...props} />);

  expect(screen.getByText(text)).toHaveAttribute("role", role);
  expect(screen.queryByText("No contacts yet.")).not.toBeInTheDocument();
  expect(
    screen.queryByRole("searchbox", { name: "Search contacts" }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Create contact" }),
  ).not.toBeInTheDocument();
});

it("submits create drafts once, disables the submit while pending, and announces success", async () => {
  const { createContactAction } = await import("./actions");
  const user = userEvent.setup();
  let finish!: (value: { message?: string; error?: string }) => void;
  vi.mocked(createContactAction).mockImplementationOnce(
    () => new Promise((resolve) => { finish = resolve; }),
  );
  view();

  const form = screen
    .getByRole("button", { name: "Create contact" })
    .closest("form")!;
  await user.type(within(form).getByLabelText("Name"), "Ada Lovelace");
  await user.type(within(form).getByLabelText("Company"), "Analytical Engines");
  await user.type(within(form).getByLabelText("Email"), "ada@example.com");
  await user.type(within(form).getByLabelText("Notes"), "Met at conference");
  await user.selectOptions(within(form).getByLabelText("Linked application"), "app-2");

  const create = within(form).getByRole("button", { name: "Create contact" });
  await user.click(create);
  expect(create).toBeDisabled();

  const submitted = vi.mocked(createContactAction).mock.calls[0][1];
  expect(submitted.get("name")).toBe("Ada Lovelace");
  expect(submitted.get("company")).toBe("Analytical Engines");
  expect(submitted.get("email")).toBe("ada@example.com");
  expect(submitted.get("notes")).toBe("Met at conference");
  expect(submitted.get("applicationId")).toBe("app-2");

  await act(async () => finish({ message: "Contact created." }));
  expect(screen.getByText("Contact created.")).toHaveAttribute("role", "status");
});

it("preserves all create drafts on failed actions and same-value refreshes", async () => {
  const { createContactAction } = await import("./actions");
  vi.mocked(createContactAction).mockResolvedValueOnce({ error: "Unable to save contact." });
  const user = userEvent.setup();
  const { rerender } = view();
  const form = screen.getByRole("button", { name: "Create contact" }).closest("form")!;
  await user.type(within(form).getByLabelText("Name"), "New recruiter");
  await user.type(within(form).getByLabelText("Company"), "Fictional company");
  await user.type(within(form).getByLabelText("Email"), "recruiter@example.com");
  await user.type(within(form).getByLabelText("Notes"), "Important draft");
  await user.selectOptions(within(form).getByLabelText("Linked application"), "app-2");
  await user.click(within(form).getByRole("button", { name: "Create contact" }));
  expect(await screen.findByText("Unable to save contact.")).toHaveAttribute("role", "alert");
  rerender(<ContactsWorkspace contacts={contacts.map(c => ({ ...c }))} applications={applications} />);
  expect(within(form).getByLabelText("Name")).toHaveValue("New recruiter");
  expect(within(form).getByLabelText("Company")).toHaveValue("Fictional company");
  expect(within(form).getByLabelText("Email")).toHaveValue("recruiter@example.com");
  expect(within(form).getByLabelText("Notes")).toHaveValue("Important draft");
  expect(within(form).getByLabelText("Linked application")).toHaveValue("app-2");
});

it("announces create errors with role alert", async () => {
  const { createContactAction } = await import("./actions");
  const user = userEvent.setup();
  vi.mocked(createContactAction).mockResolvedValueOnce({
    error: "Name is required.",
  });
  view();

  const form = screen
    .getByRole("button", { name: "Create contact" })
    .closest("form")!;
  await user.type(within(form).getByLabelText("Name"), "Ada");
  await user.click(within(form).getByRole("button", { name: "Create contact" }));

  expect(await screen.findByText("Name is required.")).toHaveAttribute("role", "alert");
});

it("preserves unsaved edit drafts across a native action reset and same-value refreshes", async () => {
  const user = userEvent.setup();
  const { rerender } = view();
  const row = screen.getAllByRole("article")[0];

  const name = within(row).getByLabelText("Name");
  const company = within(row).getByLabelText("Company");
  const email = within(row).getByLabelText("Email");
  const notes = within(row).getByLabelText("Notes");
  const link = within(row).getByLabelText("Linked application");

  await user.clear(name);
  await user.type(name, "Ada Byron");
  await user.clear(company);
  await user.type(company, "New Co");
  await user.clear(email);
  await user.type(email, "ada.byron@example.com");
  await user.clear(notes);
  await user.type(notes, "Draft note");
  await user.selectOptions(link, "app-2");

  rerender(
    <ContactsWorkspace
      contacts={contacts.map((contact) => ({ ...contact }))}
      applications={applications}
    />,
  );

  expect(within(row).getByLabelText("Name")).toHaveValue("Ada Byron");
  expect(within(row).getByLabelText("Company")).toHaveValue("New Co");
  expect(within(row).getByLabelText("Email")).toHaveValue("ada.byron@example.com");
  expect(within(row).getByLabelText("Notes")).toHaveValue("Draft note");
  expect(within(row).getByLabelText("Linked application")).toHaveValue("app-2");

  const form = within(row).getByRole("button", { name: "Save" }).closest("form")!;
  await act(async () => {
    form.reset();
    await Promise.resolve();
  });

  expect(within(row).getByLabelText("Name")).toHaveValue("Ada Byron");
  expect(within(row).getByLabelText("Company")).toHaveValue("New Co");
  expect(within(row).getByLabelText("Email")).toHaveValue("ada.byron@example.com");
  expect(within(row).getByLabelText("Notes")).toHaveValue("Draft note");
  expect(within(row).getByLabelText("Linked application")).toHaveValue("app-2");
});

it("applies refreshed server values after an action reset", async () => {
  const user = userEvent.setup();
  const { rerender } = view();
  const row = screen.getAllByRole("article")[0];

  const name = within(row).getByLabelText("Name");
  await user.clear(name);
  await user.type(name, "Unsaved Draft");

  rerender(
    <ContactsWorkspace
      contacts={[
        {
          ...contacts[0],
          name: "Ada Byron",
          company: "Updated Co",
          updated_at: "2026-10-21T12:00:00.000Z",
        },
        contacts[1],
      ]}
      applications={applications}
    />,
  );

  expect(within(row).getByLabelText("Name")).toHaveValue("Ada Byron");
  expect(within(row).getByLabelText("Company")).toHaveValue("Updated Co");

  const form = within(row).getByRole("button", { name: "Save" }).closest("form")!;
  await act(async () => {
    form.reset();
    await Promise.resolve();
  });

  expect(within(row).getByLabelText("Name")).toHaveValue("Ada Byron");
  expect(within(row).getByLabelText("Company")).toHaveValue("Updated Co");
});

it("disables edit and delete while saving and preserves the draft after an error", async () => {
  const { updateContactAction } = await import("./actions");
  const user = userEvent.setup();
  let finish!: (value: { message?: string; error?: string }) => void;
  vi.mocked(updateContactAction).mockImplementationOnce(
    () => new Promise((resolve) => { finish = resolve; }),
  );
  view();

  const row = screen.getAllByRole("article")[0];
  const name = within(row).getByLabelText("Name");
  await user.clear(name);
  await user.type(name, "Ada Byron");

  const save = within(row).getByRole("button", { name: "Save" });
  const remove = within(row).getByRole("button", { name: "Delete" });
  await user.click(save);

  expect(save).toBeDisabled();
  expect(remove).toBeDisabled();
  const submitted = vi.mocked(updateContactAction).mock.calls[0][1];
  expect(submitted.get("id")).toBe("contact-1");
  expect(submitted.get("name")).toBe("Ada Byron");

  await act(async () => finish({ error: "Unable to update contact." }));

  expect(screen.getByText("Unable to update contact.")).toHaveAttribute(
    "role",
    "alert",
  );
  expect(within(row).getByLabelText("Name")).toHaveValue("Ada Byron");
});

it("requires confirmation before deleting and restores focus on cancel and Escape", async () => {
  const { deleteContactAction } = await import("./actions");
  const user = userEvent.setup();
  const { container } = view();

  const opener = screen.getAllByRole("button", { name: "Delete" })[0];
  await user.click(opener);
  expect(deleteContactAction).not.toHaveBeenCalled();

  const dialog = screen.getByRole("dialog", { name: "Delete contact?" });
  expect(within(dialog).getByText("Delete Ada Lovelace?")).toBeInTheDocument();

  await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
  expect(opener).toHaveFocus();

  await user.click(opener);
  await user.keyboard("{Escape}");
  expect(opener).toHaveFocus();
  expect(dialog).not.toHaveAttribute("open");
  expect(deleteContactAction).not.toHaveBeenCalled();

  await user.click(opener);
  await user.click(within(dialog).getByRole("button", { name: "Delete" }));
  expect(deleteContactAction).toHaveBeenCalledTimes(1);
  expect(vi.mocked(deleteContactAction).mock.calls[0][0].get("id")).toBe(
    "contact-1",
  );
  expect(container.querySelector("form form")).toBeNull();
});

it("disables edit and delete while deletion is pending and announces success", async () => {
  const { deleteContactAction } = await import("./actions");
  const user = userEvent.setup();
  let finish!: (value: { message?: string; error?: string }) => void;
  vi.mocked(deleteContactAction).mockImplementationOnce(
    () => new Promise((resolve) => { finish = resolve; }),
  );
  view();

  const row = screen.getAllByRole("article")[0];
  const save = within(row).getByRole("button", { name: "Save" });
  const remove = within(row).getByRole("button", { name: "Delete" });
  await user.click(remove);
  await user.click(
    within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }),
  );

  expect(remove).toBeDisabled();
  expect(save).toBeDisabled();

  await act(async () => finish({ message: "Contact deleted." }));
  expect(screen.getByText("Contact deleted.")).toHaveAttribute("role", "status");
});

it('only looks up a selected fictional company and waits for an explicit create after editable review', async()=>{
  const user=userEvent.setup();
  const {createContactAction}=await import('./actions');
  const rows=[{id:'role',company:'Copper Kite Observatory',role:'Operations analyst'}];
  const {rerender}=render(<ContactsWorkspace contacts={[]} applications={rows}/>);
  expect(screen.queryByRole('complementary')).toBeNull();
  rerender(<ContactsWorkspace contacts={[]} applications={rows} showDirectory/>);
  await user.selectOptions(screen.getByRole('combobox',{name:'Linked application'}),'role');
  await user.click(screen.getByRole('button',{name:'Find contacts at Copper Kite Observatory'}));
  await user.click(await screen.findByRole('button',{name:'Review Kit Alder'}));
  expect(screen.getByLabelText('Name')).toHaveFocus();
  expect(screen.getByLabelText('Email')).toHaveValue('');
  expect(screen.getByLabelText('Notes')).toHaveValue('Fictional directory · Night shift lead');
  expect(screen.getByRole('button',{name:'Review Rowan Lark'})).toBeDisabled();
  await user.type(screen.getByLabelText('Name'),' II');
  expect(createContactAction).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button',{name:'Create contact'}));
  const data=vi.mocked(createContactAction).mock.calls[0][1];
  expect(Object.fromEntries(data)).toMatchObject({name:'Kit Alder II',applicationId:'role',email:'',company:rows[0].company});
});
