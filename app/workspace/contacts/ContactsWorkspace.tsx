"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Directory } from "./Directory";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import {
  filterContacts,
  getLinkedContactApplication,
  type ContactRow,
} from "@/lib/contacts";
import {
  CONTACTS_UNAVAILABLE_NOTICE,
  type ContactApplicationOption,
} from "@/lib/contacts-query";
import {
  createContactAction,
  deleteContactAction,
  updateContactAction,
  type ContactFormState,
} from "./actions";

const emptyState: ContactFormState = {};

type ContactsWorkspaceProps = {
  contacts: ContactRow[] | null;
  applications: ContactApplicationOption[];
  error?: string | null;
  contactsAvailable?: boolean;
  notice?: string;
  showDirectory?: boolean;
  initialApplicationId?: string;
};

type ApplicationSelectProps = {
  applications: ContactApplicationOption[];
  value?: string;
  onChange?: (value: string) => void;
};

function ApplicationSelect({
  applications,
  value,
  onChange,
}: ApplicationSelectProps) {
  return (
    <label className="grid gap-1 text-sm">
      <span className="font-medium text-slate-700">Linked application</span>
      <select
        name="applicationId"
        {...(value === undefined
          ? { defaultValue: "" }
          : {
              value,
              onChange: (event: React.ChangeEvent<HTMLSelectElement>) =>
                onChange?.(event.target.value),
            })}
        className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
      >
        <option value="">No linked application</option>
        {applications.map((application) => (
          <option key={application.id} value={application.id}>
            {application.company} — {application.role}
          </option>
        ))}
      </select>
    </label>
  );
}

function TextField({
  label,
  name,
  type = "text",
  required = false,
  value,
  onChange,
}: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
  value?: string;
  onChange?: (value: string) => void;
}) {
  return (
    <label className="grid gap-1 text-sm">
      <span className="font-medium text-slate-700">{label}</span>
      <input
        name={name}
        type={type}
        required={required}
        {...(value === undefined
          ? {}
          : {
              value,
              onChange: (event: React.ChangeEvent<HTMLInputElement>) =>
                onChange?.(event.target.value),
            })}
        className="rounded-md border border-slate-300 px-3 py-2 text-sm"
      />
    </label>
  );
}

function NotesTextarea({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const textarea = ref.current;
    if (textarea && textarea.value !== value) textarea.value = value;
  }, [value]);

  return (
    <label className="grid gap-1 text-sm">
      <span className="font-medium text-slate-700">Notes</span>
      <textarea
        ref={ref}
        name="notes"
        rows={3}
        onChange={(event) => onChange(event.target.value)}
        className="rounded-md border border-slate-300 px-3 py-2 text-sm"
      />
    </label>
  );
}

function ContactRow({
  contact,
  applications,
}: {
  contact: ContactRow;
  applications: ContactApplicationOption[];
}) {
  const [updateState, updateAction, updatePending] = useActionState(
    updateContactAction,
    emptyState,
  );
  const deleteActionState = (
    _prev: ContactFormState,
    formData: FormData,
  ): Promise<ContactFormState> => deleteContactAction(formData);
  const [deleteState, deleteAction, deletePending] = useActionState(
    deleteActionState,
    emptyState,
  );

  const serverValues = {
    name: contact.name,
    company: contact.company ?? "",
    email: contact.email ?? "",
    notes: contact.notes ?? "",
    applicationId: contact.application_id ?? "",
  };
  const [draft, setDraft] = useState(serverValues);
  const [synced, setSynced] = useState({
    id: contact.id,
    ...serverValues,
  });

  const updateForm = useRef<HTMLFormElement>(null);
  const deleteForm = useRef<HTMLFormElement>(null);
  const deleteButton = useRef<HTMLButtonElement>(null);
  const draftRef = useRef(draft);
  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);
  const [confirming, setConfirming] = useState(false);

  if (
    synced.id !== contact.id ||
    synced.name !== serverValues.name ||
    synced.company !== serverValues.company ||
    synced.email !== serverValues.email ||
    synced.notes !== serverValues.notes ||
    synced.applicationId !== serverValues.applicationId
  ) {
    setSynced({ id: contact.id, ...serverValues });
    setDraft(serverValues);
  }

  const linked = getLinkedContactApplication(contact);
  const pending = updatePending || deletePending;

  const setDraftValue = (key: keyof typeof draft, value: string) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const restoreDraftAfterReset = () => {
    queueMicrotask(() => {
      const form = updateForm.current;
      if (!form) return;

      const values = draftRef.current;
      const setValue = (name: string, value: string) => {
        const element = form.elements.namedItem(name);
        if (
          element instanceof HTMLInputElement ||
          element instanceof HTMLTextAreaElement ||
          element instanceof HTMLSelectElement
        ) {
          element.value = value;
        }
      };

      setValue("name", values.name);
      setValue("company", values.company);
      setValue("email", values.email);
      setValue("notes", values.notes);
      setValue("applicationId", values.applicationId);
    });
  };

  const closeConfirmation = () => {
    setConfirming(false);
    deleteButton.current?.focus();
  };

  const confirmDelete = () => {
    setConfirming(false);
    deleteForm.current?.requestSubmit();
  };

  return (
    <article className="rounded-lg border border-stone-200 bg-white p-4 shadow-sm">
      <h3 className="text-lg font-semibold text-slate-900">{contact.name}</h3>
      {contact.company && (
        <p className="text-sm text-slate-600">{contact.company}</p>
      )}
      {contact.email && (
        <p className="text-sm text-slate-600">{contact.email}</p>
      )}
      {contact.notes && (
        <p className="mt-2 text-sm text-slate-700">{contact.notes}</p>
      )}
      {linked && (
        <p className="mt-2 text-sm text-teal-800">
          Linked application: {linked.company} — {linked.role}
        </p>
      )}

      <form
        ref={updateForm}
        action={updateAction}
        onReset={restoreDraftAfterReset}
        className="mt-4 grid gap-3"
      >
        <input type="hidden" name="id" value={contact.id} readOnly />
        <TextField
          label="Name"
          name="name"
          required
          value={draft.name}
          onChange={(value) => setDraftValue("name", value)}
        />
        <TextField
          label="Company"
          name="company"
          value={draft.company}
          onChange={(value) => setDraftValue("company", value)}
        />
        <TextField
          label="Email"
          name="email"
          type="email"
          value={draft.email}
          onChange={(value) => setDraftValue("email", value)}
        />
        <NotesTextarea
          value={draft.notes}
          onChange={(value) => setDraftValue("notes", value)}
        />
        <ApplicationSelect
          applications={applications}
          value={draft.applicationId}
          onChange={(value) => setDraftValue("applicationId", value)}
        />
        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={pending}
            className="rounded-md border border-transparent bg-accent px-3 py-1.5 text-sm font-medium text-on-accent disabled:opacity-60"
          >
            Save
          </button>
        </div>
      </form>

      <form ref={deleteForm} action={deleteAction} className="mt-3">
        <input type="hidden" name="id" value={contact.id} readOnly />
        <button
          ref={deleteButton}
          type="button"
          disabled={pending}
          onClick={() => setConfirming(true)}
          className="rounded-md border border-rose-300 px-3 py-1.5 text-sm font-medium text-rose-700 disabled:opacity-60"
        >
          Delete
        </button>
      </form>

      <ConfirmDialog
        open={confirming}
        title="Delete contact?"
        description={`Delete ${contact.name}?`}
        onConfirm={confirmDelete}
        onCancel={closeConfirmation}
      />

      {updateState.error && (
        <p role="alert" className="mt-3 text-sm text-rose-600">
          {updateState.error}
        </p>
      )}
      {updateState.message && (
        <p role="status" className="mt-3 text-sm text-teal-700">
          {updateState.message}
        </p>
      )}
      {deleteState.error && (
        <p role="alert" className="mt-3 text-sm text-rose-600">
          {deleteState.error}
        </p>
      )}
      {deleteState.message && (
        <p role="status" className="mt-3 text-sm text-teal-700">
          {deleteState.message}
        </p>
      )}
    </article>
  );
}

export function ContactsWorkspace({
  contacts,
  applications,
  error,
  contactsAvailable = true,
  notice,
  showDirectory = false,
  initialApplicationId = "",
}: ContactsWorkspaceProps) {
  const [search, setSearch] = useState("");
  const emptyDraft = { name: "", company: "", email: "", notes: "", applicationId: "" };
  const [createDraft, setCreateDraft] = useState(() => ({ ...emptyDraft, applicationId: applications.some(row => row.id === initialApplicationId) ? initialApplicationId : "" }));
  const createDraftRef = useRef(createDraft);
  const createForm = useRef<HTMLFormElement>(null);
  useEffect(() => { createDraftRef.current = createDraft; }, [createDraft]);
  const [createState, createAction, createPending] = useActionState(
    async (prev: ContactFormState, data: FormData) => {
      const result = await createContactAction(prev, data);
      if (result.message && !result.error) {
        createDraftRef.current = emptyDraft;
        setCreateDraft(emptyDraft);
      }
      return result;
    },
    emptyState,
  );
  const setCreateValue = (key: keyof typeof createDraft, value: string) => {
    setCreateDraft(current => ({ ...current, [key]: value }));
  };
  // React resets action forms even when the action returns a validation error.
  // Restore only these draft controls after the native reset; do not cancel it.
  const restoreCreateDraft = () => {
    queueMicrotask(() => {
      const form = createForm.current;
      if (!form) return;
      for (const [key, value] of Object.entries(createDraftRef.current)) {
        const control = form.elements.namedItem(key);
        if (control instanceof HTMLInputElement || control instanceof HTMLTextAreaElement || control instanceof HTMLSelectElement) control.value = value;
      }
    });
  };

  if (error) {
    return (
      <section className="rounded-xl border border-rose-300 bg-rose-50 p-6">
        <h1 className="text-2xl font-semibold text-slate-900">Contacts</h1>
        <p role="alert" className="mt-4 text-sm text-rose-900">
          {error}
        </p>
      </section>
    );
  }

  if (contactsAvailable === false || contacts === null) {
    return (
      <section className="rounded-xl border border-amber-300 bg-amber-50 p-6">
        <h1 className="text-2xl font-semibold text-slate-900">Contacts</h1>
        <p role="status" className="mt-4 text-sm text-amber-950">
          {notice ?? CONTACTS_UNAVAILABLE_NOTICE}
        </p>
      </section>
    );
  }

  const list = contacts ?? [];
  const matching = filterContacts(list, search);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
      <section className="rounded-xl border border-stone-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-semibold text-slate-900">Contacts</h1>
        <p className="mt-2 text-sm text-slate-600">
          Private recruiter and contact notes for your job search.
        </p>

        <form ref={createForm} action={createAction} onReset={restoreCreateDraft} className="mt-5 grid gap-3">
          <h2 className="text-lg font-semibold text-slate-900">Add contact</h2>
          {showDirectory && <>
            <ApplicationSelect applications={applications} value={createDraft.applicationId} onChange={value => setCreateValue("applicationId", value)} />
            <Directory key={createDraft.applicationId} contacts={list} busy={createPending}
              company={applications.find(a=>a.id===createDraft.applicationId)?.company??""}
              dirty={!!(createDraft.name || createDraft.company || createDraft.email || createDraft.notes)}
              choose={person=>{
                setCreateDraft({...createDraft,name:person.name,company:person.company,email:person.email??"",
                  notes:"Fictional directory · "+person.role});
                createForm.current?.querySelector<HTMLInputElement>('input[name="name"]')?.focus();
              }}/>
          </>}
          <TextField label="Name" name="name" required value={createDraft.name} onChange={value => setCreateValue("name", value)} />
          <TextField label="Company" name="company" value={createDraft.company} onChange={value => setCreateValue("company", value)} />
          <TextField label="Email" name="email" type="email" value={createDraft.email} onChange={value => setCreateValue("email", value)} />
          <NotesTextarea value={createDraft.notes} onChange={value => setCreateValue("notes", value)} />
          {!showDirectory && <ApplicationSelect applications={applications} value={createDraft.applicationId} onChange={value => setCreateValue("applicationId", value)} />}
          <div>
            <button
              type="submit"
              disabled={createPending}
              className="rounded-md border border-transparent bg-accent px-4 py-2 text-sm font-medium text-on-accent disabled:opacity-60"
            >
              Create contact
            </button>
          </div>
          {createState.error && (
            <p role="alert" className="text-sm text-rose-600">
              {createState.error}
            </p>
          )}
          {createState.message && (
            <p role="status" className="text-sm text-teal-700">
              {createState.message}
            </p>
          )}
        </form>
      </section>

      <section className="space-y-4">
        <div className="rounded-xl border border-stone-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Contact list</h2>
          <label className="mt-3 grid gap-1 text-sm">
            <span className="font-medium text-slate-700">Search contacts</span>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <p role="status" className="mt-2 text-sm text-slate-600">
            {matching.length} of {list.length} contacts
          </p>
        </div>

        {list.length === 0 ? (
          <p className="rounded-xl border border-dashed border-stone-300 bg-white p-6 text-sm text-slate-600">
            No contacts yet.
          </p>
        ) : matching.length === 0 ? (
          <p className="rounded-xl border border-dashed border-stone-300 bg-white p-6 text-sm text-slate-600">
            No contacts match your search.
          </p>
        ) : (
          <div className="space-y-4">
            {matching.map((contact) => (
              <ContactRow
                key={contact.id}
                contact={contact}
                applications={applications}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
