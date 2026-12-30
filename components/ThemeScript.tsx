/**
 * Runs before first paint so the saved (or system) colour theme is in place with no flash.
 * Choice is stored in localStorage under `careeros-theme` ("light" or "dark"); absence means "follow the system".
 */
export const THEME_KEY = 'careeros-theme';

const script = `(function(){try{var t=localStorage.getItem('${THEME_KEY}');if(t!=='light'&&t!=='dark'){t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';}document.documentElement.dataset.theme=t;}catch(e){}})();`;

export function ThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: script }} />;
}
