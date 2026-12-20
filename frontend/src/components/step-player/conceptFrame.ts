// The address a concept card frames. Kept apart from ConceptStep so the component file
// exports only components (fast refresh).

/** Only the server's own frame route is framed: anything else in `src` is ignored. */
const FRAME_SRC = /^\/concept-frame\/[-a-zA-Z0-9_]+\/(\?v=\d+)?$/

/** The frame address with the lesson's start state and the app's theme in the hash; null if `src` is not ours. */
export function conceptFrameSrc(src: string | undefined, isDark: boolean): string | null {
  if (!src || !FRAME_SRC.test(src)) return null
  return `${src}#mode=studio&step=0&theme=${isDark ? 'dark' : 'light'}`
}
