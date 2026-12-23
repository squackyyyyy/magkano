export type ThemePref = "light" | "dark" | "system";

const META = { light: "#f8f8f8", dark: "#111111" } as const;

/** Inline, pre-paint script: applies the saved theme and follows the OS when set to "system". */
export const themeBootstrap = `(function(){var M=${JSON.stringify(META)};function a(){var p;try{p=localStorage.getItem('theme')}catch(e){}p=p||'system';var d=p==='dark'||(p==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);var t=d?'dark':'light';document.documentElement.dataset.theme=t;var m=document.querySelector('meta[name="theme-color"]');if(m)m.content=M[t];}a();window.__applyTheme=a;matchMedia('(prefers-color-scheme: dark)').addEventListener('change',a);})();`;

/** Re-applies the theme from localStorage (the caller has already saved the new preference). */
export function applyTheme() {
  (window as unknown as { __applyTheme?: () => void }).__applyTheme?.();
}
