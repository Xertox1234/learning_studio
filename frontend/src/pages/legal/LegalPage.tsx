import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { LEGAL, type LegalDoc } from './content'

/** The privacy policy or the terms of service. The text lives in ./content.ts. */
export default function LegalPage({ doc }: { doc: LegalDoc }) {
  const { title, version, intro, sections } = LEGAL[doc]
  const other: LegalDoc = doc === 'privacy' ? 'terms' : 'privacy'

  useEffect(() => {
    const previous = document.title
    document.title = `${title} | Learning Studio`
    return () => {
      document.title = previous
    }
  }, [title])

  return (
    <div className="container-custom py-12">
      <article className="mx-auto max-w-3xl text-default">
        <h1 className="text-4xl font-medium tracking-tight text-head">{title}</h1>
        <p className="mt-4 rounded-lg border border-edge px-4 py-3 text-sm text-strong">
          Draft. This text has not had a legal review yet.
        </p>
        <p className="mt-6 text-lg leading-relaxed">{intro}</p>
        {sections.map(({ heading, body }) => (
          <section key={heading} className="mt-10">
            <h2 className="text-2xl font-semibold text-head">{heading}</h2>
            {body.map((block, i) =>
              typeof block === 'string' ? (
                <p key={i} className="mt-4 leading-relaxed">
                  {block}
                </p>
              ) : (
                <ul key={i} className="mt-4 list-disc space-y-2 pl-6 leading-relaxed">
                  {block.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              ),
            )}
          </section>
        ))}
        <p className="mt-12 text-sm text-muted">Version {version}</p>
        <p className="mt-2 text-sm">
          <Link to={`/${other}`} className="text-accent underline">
            {LEGAL[other].title}
          </Link>
        </p>
      </article>
    </div>
  )
}
