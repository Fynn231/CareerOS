// Chrome serializes this function into the top frame's isolated world.
// No form values, page body, page-supplied destinations or résumé content.
export function extractPosting() {
  const text = v => typeof v === 'string' && v.length <= 240 ? v.trim().replace(/\s+/g,' ') : '';
  const jobs = [];
  for (const script of Array.from(document.querySelectorAll('script[type="application/ld+json"]')).slice(0,10)) {
    const source = script.textContent;
    if (!source || source.length > 100000) continue;
    try {
      const parsed = JSON.parse(source);
      const nodes = Array.isArray(parsed) ? parsed : [parsed];
      for (const node of nodes) {
        const graph = Array.isArray(node?.['@graph']) ? node['@graph'] : [];
        for (const item of [node, ...graph]) {
          const type = item?.['@type'];
          if (type === 'JobPosting' || (Array.isArray(type) && type.includes('JobPosting'))) jobs.push(item);
          if (jobs.length > 1) return null;
        }
      }
    } catch { /* Unusable metadata. Allow manual edits. */ }
  }
  const job = jobs[0];
  const company = text(job?.hiringOrganization?.name) || text(document.querySelector('[itemprop="hiringOrganization"] [itemprop="name"]')?.textContent);
  const role = text(job?.title) || text(document.querySelector('h1')?.textContent);
  return {company, role, url:location.href};
}
