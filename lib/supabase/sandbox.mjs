// Match raw strings. URL normalization would silently accept aliases,
// userinfo, trailing delimiters and paths such as /private/..
export const sandboxOrigin = 'http://127.0.0.1:55421';
export const appOrigin = 'http://127.0.0.1:3102';
export const sandboxEnabled = () => process.env.NEXT_PUBLIC_CAREEROS_SANDBOX !== undefined;

export function permitsBackend(mode, url) {
  return mode === undefined || (mode === '1' && url === sandboxOrigin);
}

export async function sandboxFetch(input, init) {
  const target = new URL(input instanceof Request ? input.url : String(input));
  if (target.origin !== sandboxOrigin || target.username || target.password || target.protocol !== 'http:') {
    throw new Error('Sandbox request refused.');
  }
  return fetch(input, { ...init, redirect: 'error' });
}

export function transportOptions() {
  return sandboxEnabled() ? { global: { fetch: sandboxFetch } } : {};
}
