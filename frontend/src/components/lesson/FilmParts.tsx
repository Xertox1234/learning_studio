import { Play } from 'lucide-react'

/** The button over a film that waits for a press. */
export function PlayFilmButton({ onPlay }: { onPlay: () => void }) {
  return (
    <button
      type="button"
      onClick={onPlay}
      className="absolute top-1/2 left-1/2 flex min-h-11 -translate-x-1/2 -translate-y-1/2 items-center gap-2 rounded-full bg-go px-6 py-3 font-medium text-on-go shadow-lg transition-colors hover:bg-go-hover active:bg-go-press focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-focus"
    >
      <Play className="h-5 w-5" aria-hidden="true" />
      Play the video
    </button>
  )
}

/** What a film says, to read. */
export function FilmTranscript({ paragraphs, open = false }: { paragraphs: string[]; open?: boolean }) {
  const said = paragraphs.filter((paragraph) => paragraph.trim() !== '')
  if (said.length === 0) return null
  return (
    <details open={open || undefined}>
      <summary className="w-fit cursor-pointer font-semibold text-muted focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-focus">
        Read the transcript
      </summary>
      <div className="mt-3 max-w-[70ch] space-y-3 text-default">
        {said.map((paragraph, i) => (
          <p key={i}>{paragraph}</p>
        ))}
      </div>
    </details>
  )
}
