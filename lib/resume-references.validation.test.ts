import { expect, it } from "vitest";
import {
  isValidResumeReferenceUuid,
  normalizeResumeReferenceInput,
  validateResumeReferenceInput,
} from "./resume-references";

const applicationId = "11111111-1111-4111-8111-111111111111";

it.each(["\n", "\r", "\u2028", "\u2029"])(
  "rejects final line terminator %j in every literal identifier",
  (ending) => {
    expect(isValidResumeReferenceUuid(applicationId + ending)).toBe(false);
    expect(validateResumeReferenceInput({ applicationId, versionKey: "v1" + ending }).versionKey).toBeTruthy();
    expect(validateResumeReferenceInput({ applicationId, versionKey: "v1", sourceSha256: "a".repeat(64) + ending }).sourceSha256).toBeTruthy();
    expect(validateResumeReferenceInput({ applicationId: applicationId + ending, versionKey: "v1" }).applicationId).toBeTruthy();
  },
);

it.each([` ${applicationId}`, `${applicationId} `])(
  "rejects padded application UUID %j before any lookup, without repairing it",
  (value) => {
    expect(normalizeResumeReferenceInput({ applicationId: value, versionKey: "v1" }).applicationId).toBe(value);
    expect(validateResumeReferenceInput({ applicationId: value, versionKey: "v1" }).applicationId).toBeTruthy();
  },
);
