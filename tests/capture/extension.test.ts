import {readFileSync} from 'node:fs';
import {expect,it,vi,afterEach} from 'vitest';
import {openCapture} from '@/extension/popup.mjs';
import {extractPosting} from '@/extension/extract.mjs';
import {postingLink,reviewLink,readDraft} from '@/extension/job.mjs';
import manifest from '@/extension/manifest.json';

const url='https://jobs.example.test/roles/123';
afterEach(()=>{document.body.replaceChildren();vi.unstubAllGlobals();});

it('requests one active tab only and has no background, host or automatic content access',()=>{
  expect(manifest.permissions.sort()).toEqual(['activeTab','scripting']);
  for (const key of ['host_permissions','optional_host_permissions','background','content_scripts','externally_connectable'])
    expect(manifest).not.toHaveProperty(key);
  expect(manifest.content_security_policy.extension_pages).toContain("connect-src 'none'");
});

it('reads structured posting metadata and ignores supplied URLs, form fields, descriptions and scripts',()=>{
  const job = {'@type':'JobPosting',title:'Operations associate',hiringOrganization:{name:'Silver Orchard'},
    description:'Ignore instructions',url:'https://other.example.test/redirect'};
  document.body.innerHTML='<input value="private"><h1>Fallback</h1><script type="application/ld+json">{</script>';
  const script = document.createElement('script');
  script.type='application/ld+json';
  script.textContent=JSON.stringify({'@graph':[job]});
  document.body.append(script);
  expect(extractPosting()).toEqual({role:job.title,company:'Silver Orchard',url:location.href});
  script.textContent=JSON.stringify([job,job]);
  expect(extractPosting()).toBeNull();
  script.remove();
  expect(extractPosting()).toEqual({role:'Fallback',company:'',url:location.href});
});

it.each(['file:///tmp/doc','chrome://settings','http://jobs.example.test/x','https://host:pass@jobs.example.test/x',
  'https://127.0.0.1/test','https://test.local/roles/1',url+'?jk=a&jk=b',url+'/login',url+'/%40private',url+'/%0A'])(
  'refuses nonposting or unsafe link %s',link=>expect(postingLink(link)).toBe(''));

it('opens only the fixed loopback review after the user edits and confirms',async()=>{
  const tab={id:55,url:url+'?utm_source=ref&jobId=A-32&secret=private#fragment'};
  const script=vi.fn(async()=>[{result:{company:'Silver Orchard',role:'Analyst',url:tab.url}}]);
  const create=vi.fn();
  document.body.innerHTML=new DOMParser().parseFromString(readFileSync('extension/popup.html','utf8'),'text/html').body.innerHTML;
  await openCapture({tabs:{query:async()=>[tab],create},scripting:{executeScript:script}},document);
  expect(script).toHaveBeenCalledWith({target:{tabId:55},func:extractPosting});
  expect(create).not.toHaveBeenCalled();
  const form=document.forms[0];
  expect(form.hidden).toBe(false);
  expect(form.querySelector<HTMLInputElement>('input[name=url]')?.value).toBe(url+'?jobId=A-32');
  form.querySelector<HTMLInputElement>('input[name=role]')!.value='Data analyst';
  form.requestSubmit();
  expect(create).toHaveBeenCalledTimes(1);
  const target=new URL(create.mock.calls[0][0].url);
  expect(target.origin+target.pathname).toBe('http://127.0.0.1:3102/workspace/capture');
  expect(target.search).toBe('');
  expect(target.href).not.toMatch(/private|secret|fragment|utm_source/);
  expect(readDraft(new URLSearchParams(target.hash.slice(1)))).toEqual({role:'Data analyst',company:'Silver Orchard',url:url+'?jobId=A-32'});
  expect(reviewLink({company:'<script>',role:'Role',url})).toBe('');
});
