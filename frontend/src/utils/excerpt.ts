/**
 * A short plain-text preview of an HTML description.
 *
 * Tags are removed and the text is cut at `max` characters. The ellipsis is
 * added only when something was cut, so a short description keeps its own
 * ending. The result is plain text: render it as text, never as HTML.
 */
export function excerpt(html: string | null | undefined, max = 150): string {
  const text = (html ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (text.length <= max) return text
  return `${text.slice(0, max).trimEnd()}…`
}
