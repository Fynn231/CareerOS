// Imported by both the unpacked extension and the private review route.
// Keep a posting path and recognized job IDs only. Never forward query strings verbatim.
export function postingLink(value) {
  if (typeof value !== 'string' || value.length > 4096 || !/^https:\/\//i.test(value) ||
      /[\s\\\p{Cc}\p{Cf}]/u.test(value)) return '';
  try {
    const url = new URL(value);
    if (url.username || url.password || url.port || !url.hostname.includes('.') ||
        /(^|\.)(localhost|local|internal)\.?$|^[\d.]+$/i.test(url.hostname)) return '';
    const path = decodeURIComponent(url.pathname);
    if (/[\\@\p{Cc}\p{Cf}]/u.test(path) ||
        /\/(?:sign-?in|login|auth|oauth|callback|reset|token|session|inbox|account|apply|application)(?:\/|$)/i.test(path)) return '';
    const clean = new URL(url.origin + url.pathname);
    for (const key of ['gh_jid','jobId','job_id','jk','currentJobId','requisitionId']) {
      const ids = url.searchParams.getAll(key);
      if (ids.length > 1 || (ids.length && !/^[\w-]{1,80}$/.test(ids[0]))) return '';
      if (ids.length) clean.searchParams.set(key,ids[0]);
    }
    if (clean.pathname === '/' && !clean.search) return '';
    return clean.href.length <= 2048 ? clean.href : '';
  } catch { return ''; }
}

export function jobText(value) {
  if (typeof value !== 'string' || /[\p{Cc}\p{Cf}<>]/u.test(value)) return '';
  const text = value.trim();
  return text.length <= 120 ? text : '';
}

export function readDraft(params) {
  const one = key => params.getAll(key).length === 1 ? params.get(key) : '';
  return {company:jobText(one('company')), role:jobText(one('role')), url:postingLink(one('url'))};
}

export function reviewLink(draft) {
  const company = jobText(draft.company), role = jobText(draft.role), url = postingLink(draft.url);
  if (!company || !role || !url || url !== draft.url) return '';
  return 'http://127.0.0.1:3102/workspace/capture#' + new URLSearchParams({company, role, url});
}
