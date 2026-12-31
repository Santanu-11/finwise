// Shared looks, so forms and panels stay the same on every page.
export const card = "rounded-3xl bg-surface p-6 sm:p-7";
export const heading = "wide text-xl font-semibold text-ink";
export const input =
  "h-12 w-full rounded-xl border border-line-strong bg-field px-3 text-base text-ink transition-[border-color,box-shadow] duration-200 hover:border-ink/60 focus:border-link focus:outline-none focus:ring-4 focus:ring-link/20 disabled:cursor-not-allowed disabled:opacity-60";
export const label = "mb-1.5 block text-base font-medium text-body";
export const textLink = "font-semibold text-link underline decoration-link/30 decoration-2 underline-offset-4 transition-colors hover:decoration-link";

const button =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full px-5 py-2.5 text-base font-semibold transition-[background-color,color,border-color,transform] duration-200 active:scale-95 disabled:cursor-not-allowed disabled:active:scale-100";
export const primary = `${button} bg-action text-on-action hover:bg-action-hover disabled:bg-action-off`;
export const secondary = `${button} border-2 border-ink/20 text-ink hover:border-ink/60 disabled:border-line disabled:text-muted`;
export const accent = `${button} bg-sun text-[#05303a] hover:bg-[#ffd166] disabled:bg-action-off disabled:text-white`;
