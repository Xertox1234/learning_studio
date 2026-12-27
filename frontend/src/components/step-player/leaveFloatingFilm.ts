/** iPhone's own full screen, which a video enters by itself. */
type PhoneFilm = HTMLVideoElement & { webkitDisplayingFullscreen?: boolean; webkitExitFullscreen?: () => void }

/** Brings a film back into the page from full screen or its small floating window. */
export function leaveFloatingFilm(film: PhoneFilm): void {
  if (document.fullscreenElement === film) void document.exitFullscreen().catch(() => {})
  if (film.webkitDisplayingFullscreen) film.webkitExitFullscreen?.()
  if (document.pictureInPictureElement === film) void document.exitPictureInPicture().catch(() => {})
}
