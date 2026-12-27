import { useEffect, useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { panelClass, primaryClass } from '../../pages/subscribeStyles'
import { api } from '../../utils/api'
import { practiceCopy as copy } from './practiceCopy'
import { PRACTICE_URL, practiceHref, type PracticeSet } from './practiceSet'

/** The Dashboard's offer of a practice set. Nothing due, or no answer, shows nothing. */
export default function PracticeCard() {
  const titleId = useId()
  const [set, setSet] = useState<PracticeSet | null>(null)

  useEffect(() => {
    let current = true
    api
      .get(PRACTICE_URL)
      .then((response: { data: PracticeSet }) => {
        if (current) setSet(response.data)
      })
      .catch((err: unknown) => console.error('Error fetching practice:', err))
    return () => {
      current = false
    }
  }, [])

  if (!set?.course || set.cards.length === 0) return null

  return (
    <section aria-labelledby={titleId} className={`mt-5 ${panelClass}`}>
      <h2 id={titleId} className="text-xl font-semibold text-head">
        {copy.title}
      </h2>
      <p className="mt-1 text-muted">
        {set.course.title}
        <span aria-hidden="true"> · </span>
        <span className="sr-only">. </span>
        {copy.length(set.cards.length)}
      </p>
      {set.skills.length > 0 && (
        <ul role="list" aria-label={copy.covers} className="mt-3 flex flex-wrap gap-2">
          {set.skills.map(({ slug, name }) => (
            <li key={slug} className="rounded-full border border-chip-edge bg-wash px-3 py-1 text-sm">
              {name}
            </li>
          ))}
        </ul>
      )}
      <Link to={practiceHref(set.course.slug)} className={`mt-4 ${primaryClass}`}>
        {copy.start}
      </Link>
    </section>
  )
}
