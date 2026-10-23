import { describe, expect, it } from "vitest";
import {
  RESUME_REFERENCE_INVALID_INPUT,
  RESUME_REFERENCE_LIMITS,
  isMissingResumeReferencesTableError,
  normalizeResumeReferenceInput,
  validateResumeReferenceInput,
} from "./resume-references";

const APPLICATION_ID = "11111111-1111-4111-8111-111111111111";
const LOWER_HASH = "a".repeat(64);
const UPPER_HASH = "A".repeat(64);
const MIXED_HASH = "aB".repeat(32);

describe("resume reference metadata helpers", () => {
  it("defines honest limits and a fixed malformed-input message", () => {
    expect(RESUME_REFERENCE_LIMITS).toEqual({
      versionKey: 120,
      sourceSha256: 64,
      rationale: 2000,
    });
    expect(RESUME_REFERENCE_INVALID_INPUT).toBe(
      "Invalid resume reference details.",
    );
  });

  it("requires an application UUID and a strict version key identifier", () => {
    expect(
      validateResumeReferenceInput({
        applicationId: APPLICATION_ID,
        versionKey: "v1",
      }),
    ).toEqual({});

    for (const applicationId of ["", "   ", "not-a-uuid", `${APPLICATION_ID}x`]) {
      const errors = validateResumeReferenceInput({
        applicationId,
        versionKey: "v1",
      });
      expect(errors.applicationId, applicationId).toBeTruthy();
    }

    for (const versionKey of [
      "",
      "   ",
      " v1",
      "v1 ",
      ".hidden",
      "-leading",
      ":leading",
      "_leading",
      "bad key",
      "bad/key",
      "bad\\key",
      "https://example.com/resume",
      "resume?version=1",
      "resume#fragment",
      "a".repeat(121),
    ]) {
      const errors = validateResumeReferenceInput({
        applicationId: APPLICATION_ID,
        versionKey,
      });
      expect(errors.versionKey, versionKey).toBeTruthy();
    }

    for (const versionKey of [
      "v1",
      "Release-2026.v1:Final",
      "release:2026-10.21_v1",
      "a".repeat(120),
    ]) {
      const errors = validateResumeReferenceInput({
        applicationId: APPLICATION_ID,
        versionKey,
      });
      expect(errors.versionKey, versionKey).toBeUndefined();
    }
  });

  it("does not repair malformed version keys by trimming them", () => {
    const values = normalizeResumeReferenceInput({
      applicationId: APPLICATION_ID,
      versionKey: " v1 ",
    });

    expect(values.versionKey).toBe(" v1 ");
    expect(
      validateResumeReferenceInput({
        applicationId: APPLICATION_ID,
        versionKey: " v1 ",
      }).versionKey,
    ).toBeTruthy();
  });

  it("keeps optional hashes blank-to-null and preserves accepted hex case", () => {
    expect(
      normalizeResumeReferenceInput({
        applicationId: APPLICATION_ID,
        versionKey: "v1",
      }).sourceSha256,
    ).toBeNull();
    expect(
      normalizeResumeReferenceInput({
        applicationId: APPLICATION_ID,
        versionKey: "v1",
        sourceSha256: "   ",
      }).sourceSha256,
    ).toBeNull();
    expect(
      normalizeResumeReferenceInput({
        applicationId: APPLICATION_ID,
        versionKey: "v1",
        sourceSha256: MIXED_HASH,
      }).sourceSha256,
    ).toBe(MIXED_HASH);

    for (const sourceSha256 of [LOWER_HASH, UPPER_HASH, MIXED_HASH, "", "  "]) {
      expect(
        validateResumeReferenceInput({
          applicationId: APPLICATION_ID,
          versionKey: "v1",
          sourceSha256,
        }).sourceSha256,
        sourceSha256,
      ).toBeUndefined();
    }

    for (const sourceSha256 of [
      "a".repeat(63),
      "a".repeat(65),
      "g".repeat(64),
      ` ${LOWER_HASH} `,
      `${LOWER_HASH}0`,
    ]) {
      expect(
        validateResumeReferenceInput({
          applicationId: APPLICATION_ID,
          versionKey: "v1",
          sourceSha256,
        }).sourceSha256,
        sourceSha256,
      ).toBeTruthy();
    }
  });

  it("trims only ordinary rationale whitespace and enforces the limit", () => {
    expect(
      normalizeResumeReferenceInput({
        applicationId: APPLICATION_ID,
        versionKey: "v1",
      }).rationale,
    ).toBe("");
    expect(
      normalizeResumeReferenceInput({
        applicationId: APPLICATION_ID,
        versionKey: "v1",
        rationale: "  Reviewed packaging  ",
      }).rationale,
    ).toBe("Reviewed packaging");
    expect(
      normalizeResumeReferenceInput({
        applicationId: APPLICATION_ID,
        versionKey: "v1",
        rationale: "  line 1\nline 2  ",
      }).rationale,
    ).toBe("line 1\nline 2");

    expect(
      validateResumeReferenceInput({
        applicationId: APPLICATION_ID,
        versionKey: "v1",
        rationale: "r".repeat(2000),
      }),
    ).toEqual({});
    expect(
      validateResumeReferenceInput({
        applicationId: APPLICATION_ID,
        versionKey: "v1",
        rationale: "r".repeat(2001),
      }).rationale,
    ).toBeTruthy();
  });

  it("normalizes the complete input without changing accepted literal values", () => {
    const values = normalizeResumeReferenceInput({
      applicationId: APPLICATION_ID,
      versionKey: "Release-2026.v1:Final",
      sourceSha256: MIXED_HASH,
      rationale: "  Reviewed packaging  ",
    });

    expect(values).toEqual({
      applicationId: APPLICATION_ID,
      versionKey: "Release-2026.v1:Final",
      sourceSha256: MIXED_HASH,
      rationale: "Reviewed packaging",
    });
    expect(Object.keys(values).sort()).toEqual([
      "applicationId",
      "rationale",
      "sourceSha256",
      "versionKey",
    ]);
  });

  it("reports each invalid field together without echoing input values", () => {
    const errors = validateResumeReferenceInput({
      applicationId: "not-a-uuid",
      versionKey: "bad key",
      sourceSha256: "not-a-hash",
      rationale: "r".repeat(2001),
    });

    expect(Object.keys(errors).sort()).toEqual([
      "applicationId",
      "rationale",
      "sourceSha256",
      "versionKey",
    ]);
    const serialized = JSON.stringify(errors);
    expect(serialized).not.toContain("not-a-uuid");
    expect(serialized).not.toContain("not-a-hash");
  });

  it("recognizes only errors for the exact missing resume_references table", () => {
    expect(
      isMissingResumeReferencesTableError({
        code: "42P01",
        message: 'relation "public.resume_references" does not exist',
      }),
    ).toBe(true);
    expect(
      isMissingResumeReferencesTableError({
        code: "42P01",
        message: 'relation "resume_references" does not exist',
      }),
    ).toBe(true);
    expect(
      isMissingResumeReferencesTableError({
        code: "PGRST205",
        message:
          "Could not find the table 'public.resume_references' in the schema cache",
      }),
    ).toBe(true);

    for (const error of [
      { code: "42703", message: 'column "version_key" does not exist' },
      {
        code: "PGRST205",
        message: "Could not find the table 'public.applications' in the schema cache",
      },
      {
        code: "42P01",
        message: 'relation "public.resume_reference" does not exist',
      },
      {
        code: "42P01",
        message: 'relation "public.resume_references_archive" does not exist',
      },
      {
        code: "42P01",
        message: 'relation "public.contacts" does not exist',
      },
      { code: "42P01" },
      { code: "PGRST205" },
      {
        code: "XX000",
        message: "resume references unavailable for an unrelated reason",
      },
      null,
      "resume references missing",
    ]) {
      expect(
        isMissingResumeReferencesTableError(error),
        JSON.stringify(error),
      ).toBe(false);
    }
  });
});
