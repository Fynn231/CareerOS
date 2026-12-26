// Run manually against the exact approved Pages artifact after deployment.
// The offline build and test scripts never invoke the live transport.
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {verifyPages} from './verify-pages.mjs';

const root='https://fynn231.github.io/CareerOS/';
export async function smokePages(directory,request) {
  const files=verifyPages(directory);
  for (const file of files) {
    const url=new URL(file.replace(/(^|\/)index\.html$/,'$1'),root);
    if (!url.href.startsWith(root) || url.hash || url.search) throw Error('Invalid asset');
    const expected=readFileSync(join(directory,file));
    const response=await request(url.href,{
      method:'GET',credentials:'omit',redirect:'error',cache:'no-store',
      referrerPolicy:'no-referrer',signal:AbortSignal.timeout(15000),
    });
    if (response.status!==200 || response.redirected || !response.body) throw Error('Resource unavailable');
    const type=response.headers.get('content-type')?.split(';')[0].toLowerCase();
    if ((file.endsWith('.html') && type!=='text/html') ||
        (file.endsWith('.css') && type!=='text/css') ||
        (file.endsWith('.js') && !['application/javascript','text/javascript'].includes(type))) throw Error('Unexpected media type');
    let offset=0;
    for await (const chunk of response.body) {
      if (!expected.subarray(offset,offset+chunk.byteLength).equals(chunk)) throw Error('Artifact mismatch');
      offset+=chunk.byteLength;
    }
    if (offset!==expected.length) throw Error('Truncated resource');
  }
  return files.length;
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  if (process.argv.length!==3 || process.argv[2]!=='--compare-approved-artifact') {
    console.error('Use only after owner-approved deployment with the exact artifact in out/.');
    process.exitCode=1;
  } else {
    try {
      const count=await smokePages('out',fetch);
      console.log('Checked three public routes and their direct resources. Matching files:',count);
    } catch {
      console.error('Demo comparison failed. Check the approved artifact, served files and rollout state.');
      process.exitCode=1;
    }
  }
}
