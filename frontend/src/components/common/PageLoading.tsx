/** The spinner shown while a page's code, or who is signed in, is on its way. */
export default function PageLoading() {
  return (
    <div className="min-h-dvh flex items-center justify-center bg-canvas" role="status" aria-label="Loading">
      <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-accent"></div>
    </div>
  )
}
