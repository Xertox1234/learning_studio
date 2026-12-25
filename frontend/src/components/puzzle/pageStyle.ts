// What every shown page starts from: ResultPreview and LinkedPage both use it.

/**
 * Smaller headings than a browser's own, each level still larger than the next,
 * so a result fits its short frame. In :where(), so any rule of the learner's wins,
 * `*` included, as it would over a browser's own styles.
 */
export const PAGE_TYPE = `:where(body){font:16px/1.5 system-ui,sans-serif;margin:16px;color:CanvasText}
:where(h1,h2,h3){margin:.5em 0}:where(h1){font-size:1.625em}:where(h2){font-size:1.3em}:where(h3){font-size:1.1em}`

/** Where the files of public/lesson-pictures are served. */
export const PICTURES_PATH = `${import.meta.env.BASE_URL}lesson-pictures/`
