import { sanitizeRich } from '../../utils/sanitize'
import { isCharacter } from '../tutor/characters'
import { PORTRAITS } from '../tutor/portraits'

/** One screen of a course's `welcome`: at most one extra, between the two texts. */
export interface WelcomeScreenData {
  title: string
  text?: string[]
  more_text?: string[]
  /** Tutor characters' ids. */
  pictures?: string[]
  /** Plain text beside the page it becomes; `after` is HTML. */
  example?: { before: string; after: string; label: string }
  /** Show the course's own chapters. */
  chapters?: boolean
  points?: { title: string; text: string }[]
  people?: { name: string; picture: string; line: string }[]
}

const cardClass = 'rounded-2xl border border-edge bg-panel-raised'

function Paragraphs({ lines = [] }: { lines?: string[] }) {
  return lines.map((line, index) => (
    <p key={index} className="break-words">
      {line}
    </p>
  ))
}

/** The pictures stand in a row on one band, each cropped to its share of it. */
function Pictures({ ids }: { ids: string[] }) {
  const known = ids.filter(isCharacter)
  if (known.length === 0) return null
  return (
    <div className="grid not-last:mb-6 auto-cols-[minmax(0,10rem)] grid-flow-col items-end justify-center overflow-hidden rounded-[20px] bg-info-wash pt-4">
      {known.map((id, index) => (
        <img key={index} src={PORTRAITS[id]} alt="" className="-ml-[25%] h-auto w-[150%] max-w-none" />
      ))}
    </div>
  )
}

/** To a screen reader this is one picture, described by its label. */
function Example({ before, after, label }: NonNullable<WelcomeScreenData['example']>) {
  return (
    <div role="img" aria-label={label} className="not-last:mb-6">
      {/* Only a picture of a page: nothing in it can be focused, pressed or selected. */}
      <div inert className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] gap-3">
        <p className={`p-3 font-mono text-xs leading-[19px] wrap-anywhere sm:p-3.5 ${cardClass}`}>{before}</p>
        <div className={`p-3 sm:p-3.5 ${cardClass}`}>
          <div
            className="lesson-text text-[13px] leading-[19px] [&_:is(h1,h2,h3,h4,b,strong)]:text-strong"
            dangerouslySetInnerHTML={{ __html: sanitizeRich(after) }}
          />
        </div>
      </div>
    </div>
  )
}

function Chapters({ chapters }: { chapters: { title: string }[] }) {
  if (chapters.length === 0) return null
  return (
    // The role is not redundant: Safari drops a list's meaning when it has no markers.
    <ol role="list">
      {chapters.map(({ title }, index) => (
        <li key={index} className="flex items-center gap-3 border-b border-edge py-1.5 text-base text-strong">
          {/* The list already gives a screen reader the number. */}
          <span
            aria-hidden="true"
            className="flex size-[26px] flex-none items-center justify-center rounded-full bg-info-wash text-sm font-semibold text-accent"
          >
            {index + 1}
          </span>
          <span className="min-w-0 break-words">{title}</span>
        </li>
      ))}
    </ol>
  )
}

function Points({ points }: { points: NonNullable<WelcomeScreenData['points']> }) {
  return points.map(({ title, text }, index) => (
    <div key={index} className={`space-y-1 px-[18px] py-4 break-words ${cardClass}`}>
      <h2 className="text-lg leading-[26px] font-semibold text-strong">{title}</h2>
      <p>{text}</p>
    </div>
  ))
}

function People({ people }: { people: NonNullable<WelcomeScreenData['people']> }) {
  return (
    <ul role="list" className="grid grid-cols-2 gap-2.5">
      {people.map(({ name, picture, line }, index) => (
        <li key={index} className={`flex flex-col items-center px-3 pt-2.5 pb-3 text-center ${cardClass}`}>
          {isCharacter(picture) && <img src={PORTRAITS[picture]} alt="" className="h-[104px] w-auto" />}
          <p className="max-w-full font-heading font-bold break-words text-strong">{name}</p>
          <p className="max-w-full text-[15px] leading-5 break-words">{line}</p>
        </li>
      ))}
    </ul>
  )
}

/** What a welcome screen holds under its title, which the page draws. */
export default function WelcomeScreen({
  screen,
  chapters,
}: {
  screen: WelcomeScreenData
  chapters: { title: string }[]
}) {
  return (
    <div className="space-y-3.5">
      <Paragraphs lines={screen.text} />
      {screen.pictures && <Pictures ids={screen.pictures} />}
      {screen.example && <Example {...screen.example} />}
      {screen.chapters && <Chapters chapters={chapters} />}
      {screen.points && <Points points={screen.points} />}
      {screen.people && <People people={screen.people} />}
      <Paragraphs lines={screen.more_text} />
    </div>
  )
}
