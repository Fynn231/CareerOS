import { describe, expect, it } from 'vitest';
import { isUuid, validateLabels, validateFileIdentity, MAX_FILE_BYTES, validDocument } from './resume-library';

describe('private resume inputs', () => {
  it('requires literal identifiers and friendly bounded labels', () => {
    expect(isUuid('11111111-1111-4111-8111-111111111111')).toBe(true);
    for (const suffix of ['\n', ' ', '\r']) expect(isUuid('11111111-1111-4111-8111-111111111111' + suffix)).toBe(false);
    expect(validateLabels('Engineering resume', 'October v2')).toBe(true);
    for (const name of ['', '  ', 'x\n', 'x'.repeat(121)]) expect(validateLabels(name, 'v1')).toBe(false);
  });
  it('rejects malformed metadata without throwing or accepting arbitrary object paths',()=>{
    const owner='11111111-1111-4111-8111-111111111111',id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const row={id,owner_id:owner,friendly_name:'Synthetic',version_label:'v1',original_filename:'synthetic.pdf',mime_type:'application/pdf',size_bytes:100,sha256:'a'.repeat(64),object_path:`${owner}/${id}.pdf`,created_at:'2026-10-22',skill_tags:[]};
    expect(validDocument(row,owner)).toBe(true);
    for(const invalid of [{friendly_name:null},{version_label:undefined},{object_path:'other/file.pdf'},{owner_id:id},{original_filename:'x.pdf\n'},{sha256:'a'.repeat(64)+'\n'}]) expect(validDocument({...row,...invalid},owner)).toBe(false);
  });
  it('derives MIME from extension and signature, never browser claims alone', () => {
    expect(validateFileIdentity('resume.PDF', '', Buffer.from('%PDF-1.7\n%%EOF'), 15).mime).toBe('application/pdf');
    for (const name of ['../resume.pdf', 'C:\\resume.pdf', 'resume.pdf\n', 'resume.html']) expect(() => validateFileIdentity(name, '', Buffer.from('%PDF-1.7'), 8)).toThrow();
    expect(() => validateFileIdentity('resume.pdf', 'text/html', Buffer.from('%PDF-1.7'), 8)).toThrow();
    expect(() => validateFileIdentity('resume.pdf', 'application/pdf', Buffer.from('<html>'), 6)).toThrow();
    expect(() => validateFileIdentity('resume.pdf', '', Buffer.from('%PDF-1.7'), MAX_FILE_BYTES + 1)).toThrow();
  });
});
