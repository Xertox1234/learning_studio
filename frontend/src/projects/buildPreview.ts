import { PREVIEW_RUNTIME } from './previewRuntime'
import type { ProjectFile } from './types'

type SourceFile = Pick<ProjectFile, 'name' | 'content'>

// `./Style.css` and `style.css` name the same file.
function normalise(ref: string): string {
  return ref.trim().replace(/^(\.\/)+/, '').toLowerCase()
}

function isHtml(name: string): boolean {
  return /\.html$/i.test(name)
}

// Inside an inline script or style the parser ends the element at the first
// matching end tag, so break it up; JS and CSS read `<\/script` as `</script`.
// `<!--` followed by `<script` also hides the end tag (the parser's "double
// escaped" state), so `<!--` becomes `\x3C!--`, which JS reads the same.
function escapeScript(content: string): string {
  return content.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '\\x3C!--')
}

function escapeStyle(content: string): string {
  return content.replace(/<\/style/gi, '<\\/style')
}

// `<` as < keeps `</script` and `<!--` out of the inline data script.
function escapeJson(json: string): string {
  return json.replace(/</g, '\\u003c')
}

export function buildPreview(
  files: SourceFile[],
  entry: string = 'index.html',
): { html: string } | { missing: string } {
  const byName = new Map<string, SourceFile>()
  for (const file of files) byName.set(normalise(file.name), file)

  const entryFile = byName.get(normalise(entry))
  if (!entryFile) return { missing: entry }

  const lookup = (ref: string | null): SourceFile | undefined =>
    ref === null ? undefined : byName.get(normalise(ref))

  const doc = new DOMParser().parseFromString(entryFile.content, 'text/html')

  for (const link of Array.from(doc.querySelectorAll('link[href]'))) {
    const rel = (link.getAttribute('rel') ?? '').toLowerCase().split(/\s+/)
    const file = rel.includes('stylesheet') ? lookup(link.getAttribute('href')) : undefined
    if (!file) continue
    const style = doc.createElement('style')
    style.textContent = escapeStyle(file.content)
    const media = link.getAttribute('media')
    if (media !== null) style.setAttribute('media', media)
    link.replaceWith(style)
  }

  // Inlined, a defer script would run at once; run it after the page is parsed.
  const deferred: Element[] = []
  for (const script of Array.from(doc.querySelectorAll('script[src]'))) {
    const file = lookup(script.getAttribute('src'))
    if (!file) continue
    script.removeAttribute('src')
    script.textContent = escapeScript(`${file.content}\n//# sourceURL=${file.name}`)
    if (
      script.hasAttribute('defer') &&
      !script.hasAttribute('async') &&
      (script.getAttribute('type') ?? '').toLowerCase() !== 'module'
    ) {
      script.removeAttribute('defer')
      deferred.push(script)
    }
  }

  for (const attr of ['src', 'href']) {
    for (const el of Array.from(doc.querySelectorAll(`[${attr}]`))) {
      if (el.localName === 'script') continue
      if (el.localName === 'link' && /\bstylesheet\b/i.test(el.getAttribute('rel') ?? '')) continue
      const ref = el.getAttribute(attr)
      const file = lookup(ref)
      if (!file || !/\.svg$/i.test(file.name)) continue
      el.setAttribute(attr, `data:image/svg+xml,${encodeURIComponent(file.content)}`)
    }
  }

  for (const script of deferred) doc.body.append(script)

  // What fetch() may be asked for: every project file that is not a page.
  const data: Record<string, string> = {}
  for (const file of files) if (!isHtml(file.name)) data[file.name] = file.content
  const dataScript = doc.createElement('script')
  dataScript.textContent = `window.__PROJECT_FILES__=${escapeJson(JSON.stringify(data))};`

  const runtime = doc.createElement('script')
  runtime.textContent = PREVIEW_RUNTIME
  doc.head.prepend(dataScript)
  doc.head.prepend(runtime)

  return { html: '<!doctype html>' + doc.documentElement.outerHTML }
}
