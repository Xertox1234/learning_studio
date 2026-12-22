// Shared by the subscribe and subscribe-done pages and the Dashboard.

// The app's primary action (DESIGN.md, Buttons): a go pill with a light rim and the button glow.
export const primaryClass =
  'inline-flex min-h-11 items-center justify-center rounded-full bg-go px-6 text-[15px] font-semibold text-on-go ' +
  'shadow-[inset_0_0_0_1.5px_var(--t-go-rim),0_6px_18px_-8px_var(--t-go)] transition-colors ' +
  'hover:bg-go-hover active:bg-go-press focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-focus ' +
  'disabled:cursor-wait disabled:opacity-70 ' +
  // Forced colours drop the fill and the rim.
  'forced-colors:border forced-colors:border-[color:ButtonText]'

// A panel in the page flow: rim and ring only (DESIGN.md, the Lit-From-Within Rule).
export const panelClass = 'rounded-2xl border border-edge bg-panel p-5 shadow-[inset_0_1px_0_var(--t-rim)] sm:p-6'

export const titleClass = 'text-[26px] leading-8 font-medium tracking-tight text-head sm:text-4xl sm:leading-tight'
