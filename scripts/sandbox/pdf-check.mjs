// Optional macOS regression check. Equal byte lengths preserve the PDF cross-reference table.
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { resumePdf } from './fixtures.mjs';
const text = resumePdf().toString('ascii');
const cases = {
  ok: text,
  overflow: text.replace('72 720 Td', '02 720 Td'),
  mismatch: text.replace('SQL', 'XML'),
  blank: text.replace('72 720 Td', '72 920 Td'),
};
const input = JSON.stringify(Object.fromEntries(Object.entries(cases)
  .map(([key, value]) => [key, Buffer.from(value, 'ascii').toString('base64')])));
const dir = mkdtempSync(join(tmpdir(), 'careeros-pdf-'));
try {
  const binary = join(dir,'check');
  const build = spawnSync('clang', ['-fobjc-arc','-framework','Foundation','-framework','PDFKit',
    '-framework','CoreGraphics','scripts/sandbox/pdf-check.m','-o',binary], {stdio:'inherit'});
  if (build.status !== 0) throw Error('PDF fixture check needs macOS and Xcode Command Line Tools.');
  process.exitCode = spawnSync(binary, [], {input, stdio:['pipe','inherit','inherit']}).status ?? 1;
} finally { rmSync(dir, {recursive:true,force:true}); }
