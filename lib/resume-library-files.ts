import { Worker } from 'node:worker_threads';
import { createRequire } from 'node:module';
import * as nodeModule from 'node:module';
import { join } from 'node:path';
import { MAX_BODY_BYTES } from './resume-library';

export async function readBoundedBody(request: Request, cap = MAX_BODY_BYTES): Promise<Uint8Array> {
  const length = request.headers.get('content-length');
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > cap)) throw new Error('Upload body exceeds the allowed limit.');
  if (!request.body) throw new Error('Upload body is required.');
  const reader = request.body.getReader(); const chunks: Uint8Array[] = []; let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read(); if (done) break;
      size += value.byteLength;
      if (size > cap) { await reader.cancel(); throw new Error('Upload body exceeds the allowed limit.'); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return bytes;
}

// Plain Word body-text preview only. No HTML conversion, filesystem paths,
// external resource loading or hyperlink activation. Work is time/memory bounded.
const workerSource = String.raw`
const {parentPort, workerData} = require('node:worker_threads');
const yauzl = require(workerData.yauzl);
const {DOMParser} = require(workerData.xmldom);
const {crc32} = require('node:zlib');
const bytes = Buffer.from(workerData.bytes);
const relationshipNS='http://schemas.openxmlformats.org/package/2006/relationships';
const wordNamespaces=new Set(['http://schemas.openxmlformats.org/wordprocessingml/2006/main','http://purl.oclc.org/ooxml/wordprocessingml/main']);
const hyperlinkTypes=new Set(['http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink','http://purl.oclc.org/ooxml/officeDocument/relationships/hyperlink']);
function parseXml(xml) {
  if(xml.includes('\u0000') || /<!DOCTYPE|<!ENTITY|encoding\s*=\s*["'](?!utf-8["'])/i.test(xml)) throw Error('unsupported XML');
  return new DOMParser({onError(){throw Error('invalid XML');}}).parseFromString(xml,'application/xml');
}
function validateRelationships(document) {
  const root=document.documentElement;
  if(root.localName!=='Relationships'||root.namespaceURI!==relationshipNS) throw Error('invalid relationships');
  for(let node=root.firstChild;node;node=node.nextSibling) {
    if(node.nodeType!==1) continue;
    if(node.localName!=='Relationship'||node.namespaceURI!==relationshipNS) throw Error('invalid relationship');
    const mode=node.getAttribute('TargetMode');
    if(mode&&mode!=='Internal'&&mode!=='External') throw Error('invalid target mode');
    if(mode!=='External') continue;
    const target=node.getAttribute('Target');
    if(!hyperlinkTypes.has(node.getAttribute('Type'))||!target||/[\s\\\u0000-\u001f\u007f]/.test(target)) throw Error('external resource blocked');
    const url=new URL(target);
    if(!['http:','https:','mailto:','tel:'].includes(url.protocol)||url.username||url.password) throw Error('unsafe link blocked');
    if(['http:','https:'].includes(url.protocol)&&!url.hostname) throw Error('invalid web link');
    // The target is never fetched or included as a rendered link.
  }
}
function bodyText(document) {
  const root=document.documentElement;
  if(root.localName!=='document'||!wordNamespaces.has(root.namespaceURI)) throw Error('invalid Word document');
  const bodies=root.getElementsByTagNameNS(root.namespaceURI,'body');
  if(bodies.length!==1) throw Error('missing Word body');
  const parts=[];let characters=0;
  function append(text){characters+=text.length;if(characters>200000)throw Error('text too large');parts.push(text);}
  function visit(node,depth){
    if(depth>256)throw Error('document nesting too deep');
    if(node.nodeType!==1)return;
    const word=wordNamespaces.has(node.namespaceURI),name=node.localName;
    if(word&&['del','moveFrom','instrText','delText'].includes(name))return;
    if(word&&name==='t'){append(node.textContent||'');return;}
    if(word&&name==='tab'){append('\t');return;}
    if(word&&['br','cr'].includes(name)){append('\n');return;}
    for(let child=node.firstChild;child;child=child.nextSibling)visit(child,depth+1);
    if(word&&name==='p')append('\n\n');
  }
  visit(bodies[0],0);return parts.join('');
}
async function preflight() {
  return await new Promise((resolve,reject) => {
    yauzl.fromBuffer(bytes,{lazyEntries:true,validateEntrySizes:true,strictFileNames:true},(err,zip)=>{
      if(err)return reject(err);
      const seen=new Set();let total=0,count=0,document=null,types=false,failed=false;
      const fail=()=>{if(failed)return;failed=true;zip.close();reject(Error('invalid archive'));};
      zip.on('error',fail);
      zip.on('end',()=>{if(failed)return;try{if(!document||!types)return fail();resolve(bodyText(document));}catch{fail();}});
      zip.on('entry',entry=>{
        if(failed)return;
        const name=entry.fileName;
        if(++count>128||seen.has(name.toLowerCase())||name.startsWith('/')||name.includes('\\')||name.split('/').some(x=>x==='..'||x==='.')||/[\x00-\x1f\x7f:]/.test(name)||entry.generalPurposeBitFlag&1||![0,8].includes(entry.compressionMethod)||entry.uncompressedSize>8*1024*1024||/vba|macro|activex|embeddings/i.test(name))return fail();
        seen.add(name.toLowerCase());
        if(name.endsWith('/')){if(entry.uncompressedSize!==0)return fail();zip.readEntry();return;}
        zip.openReadStream(entry,(error,stream)=>{
          if(error)return fail();
          const chunks=[];let actual=0,crc=0;
          stream.on('error',fail);
          stream.on('data',chunk=>{actual+=chunk.length;total+=chunk.length;crc=crc32(chunk,crc);if(actual>8*1024*1024||total>16*1024*1024){stream.destroy();fail();return;}if(/\.xml$|\.rels$/i.test(name))chunks.push(chunk);});
          stream.on('end',()=>{
            if(failed)return;
            try{
              if(actual!==entry.uncompressedSize||crc!==entry.crc32)return fail();
              if(/\.xml$|\.rels$/i.test(name)){
                const xml=Buffer.concat(chunks).toString('utf8'),parsed=parseXml(xml);
                if(/\.rels$/i.test(name))validateRelationships(parsed);
                if(name==='word/document.xml')document=parsed;
                if(name==='[Content_Types].xml'){
                  const root=parsed.documentElement,typeNS='http://schemas.openxmlformats.org/package/2006/content-types';
                  if(root.localName!=='Types'||root.namespaceURI!==typeNS)return fail();
                  let normalMain=false;
                  for(let node=root.firstChild;node;node=node.nextSibling){
                    if(node.nodeType!==1)continue;
                    if(node.namespaceURI!==typeNS||!['Default','Override'].includes(node.localName))return fail();
                    const contentType=node.getAttribute('ContentType')||'';
                    if(/macroEnabled|vbaProject|activeX/i.test(contentType))return fail();
                    if(node.localName==='Override'&&node.getAttribute('PartName')==='/word/document.xml'&&contentType==='application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml')normalMain=true;
                  }
                  if(!normalMain)return fail();
                  types=true;
                }
              }
              zip.readEntry();
            }catch{fail();}
          });
        });
      });
      zip.readEntry();
    });
  });
}
(async()=>{try{const text=await preflight();parentPort.postMessage({text});}catch{parentPort.postMessage({error:true});}})();
`;
export async function parseDocx(bytes: Uint8Array, timeoutMs = 5000): Promise<string> {
  const require = createRequire(import.meta.url);
  // Bundlers may replace static require.resolve calls with numeric module IDs.
  // Construct a separate native resolver at runtime; workers need actual files.
  // Reflect.apply prevents Webpack from substituting its empty context resolver.
  // Next must be started from the application root (also true of standalone).
  const runtimeRequire = Reflect.apply(Reflect.get(nodeModule, 'createRequire'), undefined, [join(process.cwd(), 'package.json')]);
  // Preserve static dependency references for Next's output tracing. Turbopack
  // rewrites them to module IDs; a Node worker needs real filesystem paths.
  const workerPath = (name: string, reference: string | number): string =>
    typeof reference === 'string' ? reference : runtimeRequire.resolve(name);
  return new Promise((resolve, reject) => {
    const worker = new Worker(workerSource, { eval: true, workerData: { bytes, xmldom: workerPath('@xmldom/xmldom', require.resolve('@xmldom/xmldom')), yauzl: workerPath('yauzl', require.resolve('yauzl')) }, resourceLimits: { maxOldGenerationSizeMb: 96, maxYoungGenerationSizeMb: 16, stackSizeMb: 4 } });
    let settled = false;
    const fail = () => { if (settled) return; settled = true; clearTimeout(timer); void worker.terminate(); reject(new Error('Unable to safely read DOCX. Choose a smaller, unencrypted document without macros or external resources.')); };
    const timer = setTimeout(fail, timeoutMs);
    worker.once('message', result => {
      if (result.error || typeof result.text !== 'string') return fail();
      if (settled) return; settled = true;
      clearTimeout(timer); void worker.terminate(); resolve(result.text);
    });
    worker.once('error', fail);
    worker.once('exit', code => { if (code !== 0) fail(); });
  });
}
