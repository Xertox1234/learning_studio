// The card's own words, drafts the owner will revise.
export const CHAPTER_WORD = 'Chapter'
export const SKILLS_HEADING = 'You will learn'

export interface ChapterIntroProps {
  number: number
  title: string
  /** Plain text, as stored; may be empty. */
  description: string
  skills: { slug: string; name: string }[]
}

/**
 * What a chapter covers, shown before its first lesson. The page's <h1> is the
 * lesson's title, so the chapter's is an <h2>.
 */
export default function ChapterIntro({ number, title, description, skills }: ChapterIntroProps) {
  return (
    <div className="flex flex-col gap-3.5">
      <p className="font-medium text-accent">{`${CHAPTER_WORD} ${number}`}</p>
      <h2 className="text-[32px] leading-10 font-bold tracking-[-0.02em] break-words text-balance text-strong">{title}</h2>
      {description.trim() && <p className="break-words whitespace-pre-line">{description}</p>}
      {skills.length > 0 && (
        <>
          <h3 className="mt-1.5 text-lg font-semibold text-strong">{SKILLS_HEADING}</h3>
          {/* The role is not redundant: Safari drops a list's meaning when it has no markers. */}
          <ul role="list" className="flex flex-col gap-2">
            {skills.map((skill) => (
              <li key={skill.slug} className="flex items-center gap-2.5 text-strong">
                <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-accent" />
                <span className="min-w-0 break-words">{skill.name}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
