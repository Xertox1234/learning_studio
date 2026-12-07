let webglProbe: boolean | undefined

/** Asked once per page: every probe opens a graphics context, and browsers cap those. */
export function hasWebGL(): boolean {
  if (webglProbe === undefined) {
    try {
      webglProbe = document.createElement('canvas').getContext('webgl2') !== null
    } catch {
      webglProbe = false
    }
  }
  return webglProbe
}

/** For tests: forget the cached answer. */
export function resetWebGLProbe(): void {
  webglProbe = undefined
}
