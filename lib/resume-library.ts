// Shared, browser-safe contracts. No document bytes or Node dependencies here.
import { validSkillTags } from './skill-tags';
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_BODY_BYTES = 6 * 1024 * 1024;
export const RESUME_BUCKET = 'careeros-resumes';
export const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export const isUuid = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value) && value.length === 36;
const label = (value: string) => value.trim().length > 0 && value.length <= 120 && !/[\x00-\x1f\x7f]/.test(value);
export const validateLabels = (name: string, version: string) => label(name) && label(version);
export function validateFileIdentity(name: string, browserMime: string, prefix: Uint8Array, size: number) {
  if (!name || name.length > 200 || /[\x00-\x1f\x7f/\\]/.test(name) || size < 1 || size > MAX_FILE_BYTES) throw new Error('Invalid file. Choose a PDF or DOCX up to 5 MiB.');
  const ext = name.toLowerCase().endsWith('.pdf') ? 'pdf' : name.toLowerCase().endsWith('.docx') ? 'docx' : null;
  const mime = ext === 'pdf' ? 'application/pdf' : DOCX_MIME;
  const signature = ext === 'pdf' ? [37,80,68,70,45] : [80,75,3,4];
  if (!ext || !signature.every((byte, i) => prefix[i] === byte) || (browserMime !== '' && browserMime !== 'application/octet-stream' && browserMime !== mime)) throw new Error('File extension, content and type must agree.');
  return { ext, mime } as { ext: 'pdf' | 'docx'; mime: string };
}
export type ResumeDocument = {
  id: string; owner_id: string; friendly_name: string; version_label: string; original_filename: string;
  mime_type: string; size_bytes: number; sha256: string; object_path: string; created_at: string;
  /** Owner-entered skill tags used to suggest a version. Never changes the file itself. */
  skill_tags: string[];
};
export type PrepareApplication = { id: string; company: string; role: string; posting_url: string | null; stage: string; description: string | null };
export const MAX_DESCRIPTION_CHARS = 20000;
export type ResumeSelection = { application_id: string; resume_document_id: string };
export type LibraryResult = { documents: ResumeDocument[] | null; available: boolean; error: string | null };
export const LIBRARY_UNAVAILABLE = 'Private Resume Library is unavailable. The database and private Storage migration must be applied, or the service retried. No changes can be made.';
export function validDocument(value: unknown, owner: string): value is ResumeDocument {
  if (!value || typeof value !== 'object') return false;
  const row = value as ResumeDocument;
  const ext = row.mime_type === 'application/pdf' ? 'pdf' : row.mime_type === DOCX_MIME ? 'docx' : null;
  return isUuid(row.id) && row.owner_id === owner && isUuid(owner) && !!ext && row.object_path === `${owner}/${row.id}.${ext}` && typeof row.friendly_name === 'string' && typeof row.version_label === 'string' && validateLabels(row.friendly_name, row.version_label) && typeof row.original_filename === 'string' && row.original_filename.length > 0 && row.original_filename.length <= 200 && !/[\x00-\x1f\x7f/\\]/.test(row.original_filename) && row.original_filename.toLowerCase().endsWith(`.${ext}`) && Number.isInteger(row.size_bytes) && row.size_bytes > 0 && row.size_bytes <= MAX_FILE_BYTES && typeof row.sha256 === 'string' && /^[a-f0-9]{64}$/.test(row.sha256) && row.sha256.length === 64 && typeof row.created_at === 'string' && validSkillTags(row.skill_tags);
}
