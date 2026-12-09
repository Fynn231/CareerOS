import { describe, expect, it, vi } from "vitest";
import {
  RESUME_REFERENCES_LOAD_ERROR,
  RESUME_REFERENCES_UNAVAILABLE_NOTICE,
  loadWorkspaceResumeReferences,
} from "./resume-references-query";

type QueryResult = { data?: unknown; error?: unknown };

function clientWith(results: QueryResult[]) {
  const order = vi.fn();
  results.forEach((result) => order.mockResolvedValueOnce(result));
  const select = vi.fn((columns: string) => {
    void columns;
    return { order };
  });
  const from = vi.fn((table: string) => {
    void table;
    return { select };
  });
  return { from, select, order };
}

const reference = {
  id: "reference-1",
  application_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  version_key: "Release-2026.v1:Final",
  source_sha256: "aB".repeat(32),
  rationale: "Reviewed packaging",
  created_at: "2026-10-21T00:00:00.000Z",
  applications: { company: "Aurora", role: "Designer" },
};

describe("resume references workspace query with capability fallback", () => {
  it("selects metadata fields plus the linked application company and role", async () => {
    const client = clientWith([{ data: [reference] }]);
    const result = await loadWorkspaceResumeReferences(client);

    expect(result).toEqual({
      references: [reference],
      error: null,
      available: true,
    });
    expect(client.from).toHaveBeenCalledWith("resume_references");
    expect(client.select).toHaveBeenCalledTimes(1);
    const selection = String(client.select.mock.calls[0][0]);
    for (const column of [
      "id",
      "application_id",
      "version_key",
      "source_sha256",
      "rationale",
      "created_at",
    ]) {
      expect(selection).toContain(column);
    }
    expect(selection).toContain("applications(company, role)");
    expect(client.order).toHaveBeenCalledWith("created_at", {
      ascending: false,
    });
  });

  it("normalizes array-shaped linked applications and malformed relations", async () => {
    const client = clientWith([
      {
        data: [
          {
            ...reference,
            applications: [{ company: "Aurora", role: "Designer" }],
          },
          {
            ...reference,
            id: "reference-2",
            applications: [{ company: 42, role: null }],
          },
          {
            ...reference,
            id: "reference-3",
            applications: null,
          },
        ],
      },
    ]);
    const result = await loadWorkspaceResumeReferences(client);

    expect(result.references?.[0].applications).toEqual({
      company: "Aurora",
      role: "Designer",
    });
    expect(result.references?.[1].applications).toBeNull();
    expect(result.references?.[2].applications).toBeNull();
  });

  it("reports the feature as unavailable rather than silently empty when the exact table is missing", async () => {
    for (const error of [
      {
        code: "42P01",
        message: 'relation "public.resume_references" does not exist',
      },
      {
        code: "PGRST205",
        message:
          "Could not find the table 'public.resume_references' in the schema cache",
      },
    ]) {
      const result = await loadWorkspaceResumeReferences(
        clientWith([{ error }]),
      );
      expect(result).toEqual({
        references: null,
        error: null,
        available: false,
        notice: RESUME_REFERENCES_UNAVAILABLE_NOTICE,
      });
    }
  });

  it("keeps unrelated provider failures as a fixed load error", async () => {
    const result = await loadWorkspaceResumeReferences(
      clientWith([
        {
          error: {
            code: "42501",
            message: "permission denied for resume_references",
          },
        },
      ]),
    );

    expect(result).toMatchObject({
      references: null,
      error: RESUME_REFERENCES_LOAD_ERROR,
      available: false,
    });
    expect(JSON.stringify(result)).not.toContain(
      "permission denied for resume_references",
    );
  });

  it("never turns null data or thrown failures into an empty success", async () => {
    const nullData = await loadWorkspaceResumeReferences(
      clientWith([{ data: null }]),
    );
    expect(nullData).toMatchObject({
      references: null,
      error: RESUME_REFERENCES_LOAD_ERROR,
      available: false,
    });

    const client = clientWith([]);
    client.order.mockRejectedValueOnce(new Error("private provider details"));
    const thrown = await loadWorkspaceResumeReferences(client);
    expect(thrown).toMatchObject({
      references: null,
      error: RESUME_REFERENCES_LOAD_ERROR,
      available: false,
    });
    expect(JSON.stringify(thrown)).not.toContain("private provider details");
  });

  it("treats an empty array as a real empty owner history", async () => {
    const result = await loadWorkspaceResumeReferences(
      clientWith([{ data: [] }]),
    );

    expect(result).toEqual({
      references: [],
      error: null,
      available: true,
    });
  });
});
