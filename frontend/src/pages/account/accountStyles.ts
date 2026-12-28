const pill =
  'inline-flex min-h-11 items-center justify-center rounded-full border px-5 text-[15px] font-semibold transition-colors ' +
  'focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-focus aria-busy:cursor-wait aria-busy:opacity-70 aria-disabled:opacity-50 '

// DESIGN.md, Buttons: a wash with a ring edge; and rose text and outline, never a rose fill.
export const secondaryClass = `${pill} border-edge-strong bg-wash text-strong hover:bg-wash-strong`
export const dangerClass = `${pill} border-danger text-danger hover:bg-wash`

export const linkClass = 'font-semibold text-accent underline underline-offset-4'
