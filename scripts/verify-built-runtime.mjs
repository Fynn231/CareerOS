// Offline acceptance for the real Webpack output, not a server/browser/auth test.
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
const require=createRequire(import.meta.url);
const root=process.cwd();
async function filesUnder(directory) {
 const entries=await readdir(directory,{withFileTypes:true});
 return (await Promise.all(entries.map(entry=>entry.isDirectory()?filesUnder(path.join(directory,entry.name)):path.join(directory,entry.name)))).flat();
}
const cssFiles=(await filesUnder(path.join(root,'.next/static/css'))).filter(file=>file.endsWith('.css'));
const css=(await Promise.all(cssFiles.map(file=>readFile(file,'utf8')))).join('\n');
for(const utility of ['.bg-stone-100','.text-slate-900','.grid']) assert.ok(css.includes(utility),`Missing compiled Tailwind utility: ${utility}`);
assert.ok(!/@theme\s+inline|@tailwind\s+utilities/.test(css),'Uncompiled Tailwind directives in output');
console.log('PASS: production CSS contains actual Tailwind utilities and no unresolved theme directives.');
// Load the route's external-module registrations without issuing any request.
require(path.join(root,'.next/server/app/api/resume-library/route.js'));
const runtime=require(path.join(root,'.next/server/webpack-runtime.js'));
const parserIds=new Set();
for(const file of await filesUnder(path.join(root,'.next/server/chunks'))) {
 if(!file.endsWith('.js'))continue;
 const chunk=require(file);
 if(!chunk.modules)continue;
 runtime.C(chunk);
 for(const [id,fn] of Object.entries(chunk.modules)) if(String(fn).includes('Unable to safely read DOCX')&&String(fn).includes('resourceLimits'))parserIds.add(id);
}
assert.equal(parserIds.size,1,'Expected one real bundled DOCX parser module');
const exports=runtime([...parserIds][0]);
const parser=Object.values(exports).find(value=>typeof value==='function'&&String(value).includes('resourceLimits'));
assert.ok(parser,'Bundled parser export was not found');
const {docxFixture}=await import(pathToFileURL(path.join(root,'tests/resume-library/fixtures.ts')));
assert.ok((await parser(docxFixture())).includes('<script>synthetic</script>'),'Bundled worker did not extract literal synthetic text');
await assert.rejects(()=>parser(Buffer.from('PKxx')));
console.log('PASS: actual production DOCX worker extracts a synthetic document and rejects an invalid archive.');
console.log('No HTTP server, account, document upload or hosted service was used.');
