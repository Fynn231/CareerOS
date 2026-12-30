"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import {
  filterResumeReferences,
  getLinkedResumeReferenceApplication,
  type ResumeReferenceRow,
} from "@/lib/resume-references";
import { type ContactApplicationOption } from "@/lib/contacts-query";
import { RESUME_REFERENCES_UNAVAILABLE_NOTICE } from "@/lib/resume-references-query";
import {
  createResumeReferenceAction,
  deleteResumeReferenceAction,
  type ResumeReferenceFormState,
} from "./actions";

const emptyState: ResumeReferenceFormState = {};
const emptyDraft = {
  applicationId: "",
  versionKey: "",
  sourceSha256: "",
  rationale: "",
};
type Draft = typeof emptyDraft;

type ResumeReferencesWorkspaceProps = {
  references: ResumeReferenceRow[] | null;
  applications: ContactApplicationOption[];
  error?: string | null;
  referencesAvailable?: boolean;
  notice?: string;
  applicationOptionsError?: string | null;
};

function ApplicationSelect({
  applications,
  value,
  onChange,
}: {
  applications: ContactApplicationOption[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="grid gap-1 text-sm">
      <span className="font-medium text-slate-700">Application</span>
      <select
        name="applicationId"
        required
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
      >
        <option value="" disabled>
          Select an application
        </option>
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
  value,
  onChange,
  placeholder,
  required = false,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
}) {
  return (
    <label className="grid gap-1 text-sm">
      <span className="font-medium text-slate-700">{label}</span>
      <input
        name={name}
        type="text"
        required={required}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="rounded-md border border-slate-300 px-3 py-2 text-sm"
      />
    </label>
  );
}

function RationaleTextarea({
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
      <span className="font-medium text-slate-700">Rationale (optional)</span>
      <textarea
        ref={ref}
        name="rationale"
        rows={3}
        onChange={(event) => onChange(event.target.value)}
        className="rounded-md border border-slate-300 px-3 py-2 text-sm"
      />
    </label>
  );
}

function formatRecordedAt(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return `${new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(date)} UTC`;
}

function ReferenceRow({
  reference,
  canMutate,
}: {
  reference: ResumeReferenceRow;
  canMutate: boolean;
}) {
  const deleteActionState = (
    _prev: ResumeReferenceFormState,
    formData: FormData,
  ): Promise<ResumeReferenceFormState> =>
    deleteResumeReferenceAction(formData);
  const [deleteState, deleteAction, deletePending] = useActionState(
    deleteActionState,
    emptyState,
  );
  const deleteForm = useRef<HTMLFormElement>(null);
  const deleteButton = useRef<HTMLButtonElement>(null);
  const [confirming, setConfirming] = useState(false);

  const linked = getLinkedResumeReferenceApplication(reference);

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
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-lg font-semibold text-slate-900">
          {reference.version_key}
        </h3>
        <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs font-medium text-slate-700">
          Manually recorded
        </span>
      </div>

      {linked && (
        <p className="mt-1 text-sm text-teal-800">
          {linked.company} — {linked.role}
        </p>
      )}

      <dl className="mt-3 grid gap-1 text-sm">
        <div>
          <dt className="inline font-medium text-slate-700">Source SHA-256: </dt>
          <dd className="inline text-slate-700">
            {reference.source_sha256 ? (
              <code className="break-all">{reference.source_sha256}</code>
            ) : (
              "No SHA-256 recorded"
            )}
          </dd>
        </div>
        {reference.rationale && (
          <div>
            <dt className="inline font-medium text-slate-700">Rationale: </dt>
            <dd className="inline whitespace-pre-wrap text-slate-700">
              {reference.rationale}
            </dd>
          </div>
        )}
        <div>
          <dt className="inline font-medium text-slate-700">Recorded: </dt>
          <dd className="inline text-slate-600">
            <time dateTime={reference.created_at}>
              {formatRecordedAt(reference.created_at)}
            </time>
          </dd>
        </div>
      </dl>

      {canMutate && (
        <form ref={deleteForm} action={deleteAction} className="mt-3">
          <input type="hidden" name="id" value={reference.id} readOnly />
          <button
            ref={deleteButton}
            type="button"
            disabled={deletePending}
            onClick={() => setConfirming(true)}
            className="rounded-md border border-rose-300 px-3 py-1.5 text-sm font-medium text-rose-700 disabled:opacity-60"
          >
            Delete
          </button>
        </form>
      )}

      <ConfirmDialog
        open={confirming}
        title="Delete resume reference?"
        description={`Delete ${reference.version_key}? This removes the manually recorded metadata only; it does not delete a document or application.`}
        onConfirm={confirmDelete}
        onCancel={closeConfirmation}
      />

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

export function ResumeReferencesWorkspace({
  references,
  applications,
  error,
  referencesAvailable = true,
  notice,
  applicationOptionsError,
}: ResumeReferencesWorkspaceProps) {
  const [search, setSearch] = useState("");
  const [createDraft, setCreateDraft] = useState<Draft>(emptyDraft);
  const createDraftRef = useRef(createDraft);
  const createForm = useRef<HTMLFormElement>(null);

  useEffect(() => {
    createDraftRef.current = createDraft;
  }, [createDraft]);

  const [createState, createAction, createPending] = useActionState(
    async (prev: ResumeReferenceFormState, data: FormData) => {
      const result = await createResumeReferenceAction(prev, data);
      if (result.message && !result.error) {
        createDraftRef.current = emptyDraft;
        setCreateDraft(emptyDraft);
      }
      return result;
    },
    emptyState,
  );

  const setCreateValue = (key: keyof Draft, value: string) => {
    setCreateDraft((current) => ({ ...current, [key]: value }));
  };

  // React resets action forms even when validation fails. Restore only the
  // captured draft controls after that native reset; do not cancel the reset.
  const restoreCreateDraft = () => {
    queueMicrotask(() => {
      const form = createForm.current;
      if (!form) return;
      for (const [key, value] of Object.entries(createDraftRef.current)) {
        const control = form.elements.namedItem(key);
        if (
          control instanceof HTMLInputElement ||
          control instanceof HTMLTextAreaElement ||
          control instanceof HTMLSelectElement
        ) {
          control.value = value;
        }
      }
    });
  };

  if (error) {
    return (
      <section className="rounded-xl border border-rose-300 bg-rose-50 p-6">
        <h1 className="text-2xl font-semibold text-slate-900">
          Resume references
        </h1>
        <p role="alert" className="mt-4 text-sm text-rose-900">
          {error}
        </p>
      </section>
    );
  }

  if (referencesAvailable === false || references === null) {
    return (
      <section className="rounded-xl border border-amber-300 bg-amber-50 p-6">
        <h1 className="text-2xl font-semibold text-slate-900">
          Resume references
        </h1>
        <p role="status" className="mt-4 text-sm text-amber-950">
          {notice ?? RESUME_REFERENCES_UNAVAILABLE_NOTICE}
        </p>
      </section>
    );
  }

  const list = references ?? [];
  const matching = filterResumeReferences(list, search);
  const canMutate = !applicationOptionsError;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
      <section className="rounded-xl border border-stone-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-semibold text-slate-900">
          Resume references
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          A private, append-and-delete history of manual resume metadata for
          your own applications.
        </p>
        <p className="mt-2 text-sm text-slate-600">
          Source and SHA-256 values are manually recorded. No document uploads
          or application submission occurs, and this history is not verified
          source approval or proof that a file exists.
        </p>

        {applicationOptionsError && (
          <p role="alert" className="mt-4 text-sm text-amber-900">
            Application links are unavailable right now. Reload to retry before
            adding or deleting resume references.
          </p>
        )}

        {canMutate && (
          <form
            ref={createForm}
            action={createAction}
            onReset={restoreCreateDraft}
            className="mt-5 grid gap-3"
          >
            <h2 className="text-lg font-semibold text-slate-900">
              Save resume reference
            </h2>
            <ApplicationSelect
              applications={applications}
              value={createDraft.applicationId}
              onChange={(value) => setCreateValue("applicationId", value)}
            />
            <TextField
              label="Version key"
              name="versionKey"
              required
              placeholder="e.g. Release-2026.v1:Final"
              value={createDraft.versionKey}
              onChange={(value) => setCreateValue("versionKey", value)}
            />
            <TextField
              label="Source SHA-256 (optional)"
              name="sourceSha256"
              placeholder="64 hexadecimal characters, recorded by you"
              value={createDraft.sourceSha256}
              onChange={(value) => setCreateValue("sourceSha256", value)}
            />
            <RationaleTextarea
              value={createDraft.rationale}
              onChange={(value) => setCreateValue("rationale", value)}
            />
            <div>
              <button
                type="submit"
                disabled={createPending}
                className="rounded-md border border-transparent bg-accent px-4 py-2 text-sm font-medium text-on-accent disabled:opacity-60"
              >
                Save reference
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
        )}
      </section>

      <section className="space-y-4">
        <div className="rounded-xl border border-stone-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">
            Saved resume references
          </h2>
          <label className="mt-3 grid gap-1 text-sm">
            <span className="font-medium text-slate-700">
              Search resume references
            </span>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <p role="status" className="mt-2 text-sm text-slate-600">
            {matching.length} of {list.length} references
          </p>
        </div>

        {list.length === 0 ? (
          <p className="rounded-xl border border-dashed border-stone-300 bg-white p-6 text-sm text-slate-600">
            No resume references yet.
          </p>
        ) : matching.length === 0 ? (
          <p className="rounded-xl border border-dashed border-stone-300 bg-white p-6 text-sm text-slate-600">
            No resume references match your search.
          </p>
        ) : (
          <div className="space-y-4">
            {matching.map((reference) => (
              <ReferenceRow
                key={reference.id}
                reference={reference}
                canMutate={canMutate}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
