import { extractPosting } from './extract.mjs';
import { jobText, postingLink, reviewLink } from './job.mjs';

export async function openCapture(api, doc) {
  const form = doc.querySelector('form');
  const status = doc.querySelector('[role=status]');
  const button = form.querySelector('button');
  const field = key => form.elements.namedItem(key);
  try {
    const [tab] = await api.tabs.query({active:true,currentWindow:true});
    if (!postingLink(tab?.url)) throw Error();
    const [frame] = await api.scripting.executeScript({target:{tabId:tab.id},func:extractPosting});
    const data = frame?.result;
    if (!data || data.url !== tab.url) throw Error();
    field('company').value = jobText(data.company);
    field('role').value = jobText(data.role);
    field('url').value = postingLink(tab.url);
    status.textContent = 'Check the details. Tracking parameters and fragments are removed. Saving is a separate step.';
  } catch {
    status.textContent = 'Open one public HTTPS job posting, then click the extension again.';
    return;
  }
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.disabled) return;
    const url = reviewLink(Object.fromEntries(new FormData(form)));
    if (!url) {
      status.textContent = 'Check both names and use a clean HTTPS posting link without tracking or private details.';
      return;
    }
    button.disabled = true;
    try {
      await api.tabs.create({url});
      status.textContent = 'Review opened. Nothing saved yet.';
    } catch {
      status.textContent = 'Could not open CareerOS. Check your local sandbox and try again.';
      button.disabled = false;
    }
  });
  form.hidden = false;
}
if (globalThis.chrome?.scripting) void openCapture(chrome, document);
