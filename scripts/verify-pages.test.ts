// @vitest-environment node
import { afterEach, beforeEach, expect, it } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { verifyPages } from './verify-pages.mjs';

let dir: string;
const markup = `<main><h1 aria-label="Current data mode">Fictional demo</h1>
  <a href="/test/">Home</a><a href="/test/tracker/">Tracker</a><a href="/test/quest/">Quest</a>
  <script src="/test/a.js"></script><link rel="stylesheet" href="/test/a.css"></main>`;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'public-demo-'));
  for (const page of ['', 'quest', 'tracker']) {
    mkdirSync(join(dir, page), {recursive:true});
    writeFileSync(join(dir, page, 'index.html'), markup);
  }
  for (const asset of ['a.js','a.css']) writeFileSync(join(dir,asset), '/* test */');
});
afterEach(() => rmSync(dir, { recursive:true, force:true }));

it('accepts scoped public pages and rejects a private route even when unlinked', () => {
  verifyPages(dir,'/test');
  mkdirSync(join(dir, 'workspace'));
  writeFileSync(join(dir,'workspace/index.html'), markup);
  expect(() => verifyPages(dir, '/test')).toThrow(/routes/);
});

it.each(['<a href="/test/login/">Sign in</a>', '<input type="password">',
  '<img src="/test/missing.svg">', '<script src="https://example.test/script.js"></script>'])(
  'rejects unsafe or broken public markup %s', bad => {
    writeFileSync(join(dir,'quest/index.html'), markup + bad);
    expect(() => verifyPages(dir,'/test')).toThrow();
  });

it('compares the exact artifact against three routes and shared resources, with no third-party requests',async()=>{
  const {smokePages}=await import('./smoke-pages.mjs');
  const page=markup.replaceAll('/test/','/CareerOS/');
  for (const route of ['','quest','tracker']) writeFileSync(join(dir,route,'index.html'),page);
  const seen:string[]=[];
  const read=async (url:string,options:RequestInit)=>{
    seen.push(url);
    expect(options).toMatchObject({credentials:'omit',redirect:'error',method:'GET',referrerPolicy:'no-referrer'});
    const type=url.endsWith('.css')?'text/css':url.endsWith('.js')?'application/javascript':'text/html';
    return new Response(type==='text/html'?page:'/* test */',{headers:{'content-type':type}});
  };
  expect(await smokePages(dir,read)).toBe(5);
  expect(seen.sort()).toEqual(['','a.css','a.js','quest/','tracker/'].map(path=>'https://fynn231.github.io/CareerOS/'+path));
  for(const response of [
    new Response(page,{status:404}),
    new Response(page,{headers:{'content-type':'text/plain'}}),
    new Response(page.slice(0,-1),{headers:{'content-type':'text/html'}}),
    new Response(page+'x',{headers:{'content-type':'text/html'}}),
    new Response(page.replace('Home','Else'),{headers:{'content-type':'text/html'}}),
  ]) await expect(smokePages(dir,async()=>response)).rejects.toThrow();
});
