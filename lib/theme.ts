export type ThemeChoice = "system" | "light" | "dark";

const KEY = "theme";
const EVENT = "themechange";

/**
 * Runs in <head> before anything is painted, so a dark page never flashes
 * white. It must stay a plain string without imports.
 */
export const themeScript = `(function(){
var m=matchMedia("(prefers-color-scheme: dark)");
function set(){var t=null;try{t=localStorage.getItem("${KEY}")}catch(e){}
document.documentElement.classList.toggle("dark",t==="dark"||(t!=="light"&&m.matches));
window.dispatchEvent(new Event("${EVENT}"))}
set();m.addEventListener("change",set);window.addEventListener("storage",set);window.__setTheme=set})()`;

declare global {
  interface Window {
    __setTheme?: () => void;
  }
}

export function getThemeChoice(): ThemeChoice {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {}
  return "system";
}

export function setThemeChoice(choice: ThemeChoice) {
  try {
    if (choice === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch {}
  window.__setTheme?.();
}

export const isDark = () => document.documentElement.classList.contains("dark");

export function onThemeChange(callback: () => void) {
  window.addEventListener(EVENT, callback);
  return () => window.removeEventListener(EVENT, callback);
}
