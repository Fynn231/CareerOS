import { expect, it } from 'vitest';
import { getSource, validJobId, parseJob, canonicalPostingUrl, filterJobs } from '@/lib/job-discovery';

it('uses literal configured sources and literal provider-specific identifiers', () => {
  expect(getSource('greenhouse:cloudflare')?.company).toBe('Cloudflare');
  for (const key of ['https://evil.test', '__proto__', 'greenhouse:cloudflare\n', ' greenhouse:figma']) expect(getSource(key)).toBeNull();
  expect(validJobId('greenhouse:figma', '5426468004')).toBe(true);
  expect(validJobId('lever:spotify', 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee')).toBe(true);
  for (const id of ['1\n', ' 1', '../1', '01', '1?x', '1/2', '9007199254740992']) expect(validJobId('greenhouse:figma', id)).toBe(false);
  expect(validJobId('lever:spotify', '123')).toBe(false);
});

it('extracts bounded plain fields and a validated official posting without inventing posting age', () => {
  expect(parseJob('greenhouse:figma', {id:5426468004,title:'Engineer',location:{name:'New York'},absolute_url:'https://boards.greenhouse.io/figma/jobs/5426468004?gh_jid=5426468004',updated_at:'2026-10-21T12:00:00Z'})).toEqual({source:'greenhouse:figma',id:'5426468004',company:'Figma',title:'Engineer',location:'New York',url:'https://boards.greenhouse.io/figma/jobs/5426468004',updatedAt:'2026-10-21T12:00:00Z',publishedAt:null});
});
const gh = (extra = {}) => ({ id: 123, title: 'Support Engineer', location: {name:'Remote, US'}, absolute_url:'https://boards.greenhouse.io/figma/jobs/123', ...extra });
it('rejects untrusted URLs rather than repairing them into a trusted link', () => {
 for(const url of ['http://boards.greenhouse.io/figma/jobs/123','https://boards.greenhouse.io.evil.test/figma/jobs/123','https://boards.greenhouse.io@evil.test/figma/jobs/123','https://boards.greenhouse.io/cloudflare/jobs/123','https://boards.greenhouse.io/figma/jobs/456','https://boards.greenhouse.io/figma/jobs/123/../456','https://boards.greenhouse.io/figma/jobs/123\n','https://boards.greenhouse.io:444/figma/jobs/123','https://boards.greenhouse.io/figma/jobs/%31%32%33','https://boards.greenhouse.io/figma/jobs/123?url=https://evil.test']) {
  expect(parseJob('greenhouse:figma',gh({absolute_url:url})),url).toBeNull();
 }
 expect(canonicalPostingUrl('greenhouse:figma','123','https://job-boards.greenhouse.io/figma/jobs/123?gh_jid=123')).toBe('https://boards.greenhouse.io/figma/jobs/123');
});
it('parses Lever plain metadata and refuses missing, malformed or excluded roles', () => {
 const id='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
 expect(parseJob('lever:spotify',{id,text:'Product Designer',categories:{location:'London'},hostedUrl:`https://jobs.lever.co/spotify/${id}`,description:'<script>alert(1)</script>'})).toEqual({source:'lever:spotify',id,company:'Spotify',title:'Product Designer',location:'London',url:`https://jobs.lever.co/spotify/${id}`,updatedAt:null,publishedAt:null});
 for(const value of [null,{},gh({title:''}),gh({title:'x'.repeat(121)}),gh({absolute_url:null}),gh({title:'Account Executive'}),gh({title:'Sales Engineer'}),gh({title:'Delivery Driver'}),gh({title:'Commission-based Recruiter'}),gh({title:'Business Development Representative'})]) expect(parseJob('greenhouse:figma',value)).toBeNull();
 const job=parseJob('greenhouse:figma',gh({title:'<img src=x onerror=alert(1)> Analyst'}))!;
 expect(job.title).toBe('<img src=x onerror=alert(1)> Analyst');
 expect(filterJobs([job], 'analyst', 'remote')).toEqual([job]);
 expect(filterJobs([job], 'finance', '')).toEqual([]);
 expect(parseJob('greenhouse:figma',gh({first_published:'2026-10-01T12:00:00Z'}))?.publishedAt).toBe('2026-10-01T12:00:00Z');
});
