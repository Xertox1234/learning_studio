interface Props {
  /** The author's expected output. Absent or empty: no strip. */
  text?: string
}

/**
 * What the code should print, as the lesson author wrote it. Lessons never run
 * code, so this is plain text, rendered as a React child and never as HTML.
 */
export default function OutputStrip({ text }: Props) {
  if (!text) return null
  return (
    <div className="pz-out">
      <span className="pz-out-h">
        <span className="pz-out-long">It should print</span>
        <span className="pz-out-short" aria-hidden>
          Expected
        </span>
      </span>
      <pre>{text}</pre>
    </div>
  )
}
