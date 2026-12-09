// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { docxFixture, docxParts, zipFixture } from '../tests/resume-library/fixtures';
import { parseDocx, readBoundedBody } from './resume-library-files';
describe('bounded document parsing', () => {
  it('extracts DOCX as literal text, never HTML', async () => {
    expect(await parseDocx(docxFixture())).toContain('<script>synthetic</script>');
  });
  it('reads normal HTTPS resume hyperlinks as text without following their targets', async () => {
    const document = docxParts['word/document.xml']
      .replace('<w:document ', '<w:document xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ')
      .replace('&lt;script&gt;synthetic&lt;/script&gt;', 'Synthetic profile')
      .replace('</w:p>', '<w:hyperlink r:id="rIdLink"><w:r><w:t>Professional profile</w:t></w:r></w:hyperlink></w:p>');
    const relationships = '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdLink" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" TargetMode="External" Target="https://example.invalid/profile?a=1&amp;b=2"/></Relationships>';
    const text = await parseDocx(docxFixture({ 'word/document.xml': document, 'word/_rels/document.xml.rels': relationships }));
    expect(text).toContain('Synthetic profile');
    expect(text).toContain('Professional profile');
    expect(text).not.toContain('https://');
  });
  it('preserves paragraph text, tabs and line breaks in a text-only preview', async () => {
    const document = docxParts['word/document.xml'].replace('&lt;script&gt;synthetic&lt;/script&gt;', 'Alpha</w:t><w:tab/><w:t>Beta</w:t><w:br/><w:t>Gamma');
    expect(await parseDocx(docxFixture({ 'word/document.xml': document }))).toContain('Alpha\tBeta\nGamma');
  });
  it('rejects entity-encoded macro content types in otherwise normal packages', async () => {
    const types = docxParts['[Content_Types].xml'].replace('</Types>', '<Override PartName="/word/payload.bin" ContentType="application/vnd.ms-office.vbaPro&#106;ect"/></Types>');
    await expect(parseDocx(docxFixture({ '[Content_Types].xml': types, 'word/payload.bin': 'synthetic forbidden macro part' }))).rejects.toThrow('Unable to safely read DOCX');
  });
  it('treats safe contact hyperlinks as inert text and blocks external-resource relationships', async () => {
    const rel = (type: string, target: string) => `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" TargetMode="&#69;xternal" Target="${target}"/></Relationships>`;
    for (const target of ['mailto:synthetic@example.invalid', 'tel:+15550101000']) {
      expect(await parseDocx(docxFixture({ 'word/_rels/document.xml.rels': rel('hyperlink', target) }))).toContain('synthetic');
    }
    for (const [type, target] of [['hyperlink', 'file:///private/synthetic'], ['hyperlink', 'javascript:alert(1)'], ['hyperlink', 'data:text/plain,synthetic'], ['image', 'https://example.invalid/external.png']]) {
      await expect(parseDocx(docxFixture({ 'word/_rels/document.xml.rels': rel(type, target) }))).rejects.toThrow('Unable to safely read DOCX');
    }
  });
  it('rejects external relationships, macros, traversal and expansion bombs', async () => {
    for (const extra of [
      {'word/_rels/document.xml.rels':'<Relationships><Relationship TargetMode="External" Target="file:///etc/passwd"/></Relationships>'},
      {'word/vbaProject.bin':'macro'}, {'../escape':'x'}, {'word/large.xml':'x'.repeat(9*1024*1024)},
      {'word/evil.xml':'<!DOCTYPE x [<!ENTITY y "boom">]><x>&y;</x>'},
    ] as Record<string,string>[]) await expect(parseDocx(docxFixture(extra))).rejects.toThrow('Unable to safely read DOCX');
    await expect(parseDocx(Buffer.from('PKxx'))).rejects.toThrow();
    await expect(parseDocx(docxFixture(), 1)).rejects.toThrow();
  });
  it('rejects oversized extracted text after bounded ZIP preflight',async()=>{
    const document=docxParts['word/document.xml'].replace('&lt;script&gt;synthetic&lt;/script&gt;','x'.repeat(200001));
    await expect(parseDocx(docxFixture({'word/document.xml':document}))).rejects.toThrow('Unable to safely read DOCX');
  });
  it('rejects renamed macro parts identified by their content type',async()=>{
    await expect(parseDocx(docxFixture({'[Content_Types].xml':docxParts['[Content_Types].xml'].replace('</Types>','<Override PartName="/word/payload.bin" ContentType="application/vnd.ms-office.vbaProject"/></Types>'),'word/payload.bin':'synthetic macro'}))).rejects.toThrow('Unable to safely read DOCX');
  });
  it('does not skip bounded decompression checks for nonempty directory entries',async()=>{
    await expect(parseDocx(docxFixture({'word/hidden/':'x'.repeat(1024)}))).rejects.toThrow('Unable to safely read DOCX');
  });
  it('rejects corrupt ZIP checksums before invoking the document parser',async()=>{
    const bytes=docxFixture(); const central=bytes.indexOf(Buffer.from([0x50,0x4b,0x01,0x02]));
    bytes.writeUInt32LE(0,central+16);
    await expect(parseDocx(bytes)).rejects.toThrow('Unable to safely read DOCX');
  });
  it('rejects encrypted, duplicate, excessive-entry and aggregate-expansion archives',async()=>{
    await expect(parseDocx(zipFixture(docxParts,true))).rejects.toThrow();
    await expect(parseDocx(zipFixture([...Object.entries(docxParts),['word/document.xml',docxParts['word/document.xml']]]))).rejects.toThrow();
    await expect(parseDocx(docxFixture(Object.fromEntries(Array.from({length:130},(_,i)=>[`word/part${i}.xml`,'<x/>']))))).rejects.toThrow();
    await expect(parseDocx(docxFixture({'word/a.xml':'x'.repeat(6*1024*1024),'word/b.xml':'x'.repeat(6*1024*1024),'word/c.xml':'x'.repeat(6*1024*1024)}))).rejects.toThrow();
  });
  it('caps actual streamed bytes even without Content-Length', async () => {
    const request = new Request('https://example.test', {method:'POST', body:'12345'});
    await expect(readBoundedBody(request,4)).rejects.toThrow('Upload body');
    expect((await readBoundedBody(new Request('https://example.test',{method:'POST',body:'1234'}),4)).byteLength).toBe(4);
  });
});
