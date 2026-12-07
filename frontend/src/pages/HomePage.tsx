import { useEffect, useId, useState } from 'react'
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, BookOpen, Check, MessageCircle, Play, Puzzle, Sparkles, StepForward } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import portraitUrl from '@/assets/tutor/robot-portrait.webp'
import { TutorAvatar } from '../components/tutor'
import { api } from '../utils/api'
import './home/landing.css'

/** One blog post as `/wagtail/homepage/` returns it. */
interface HomePost {
  id: number
  title: string
  slug: string
  intro?: string
  date?: string
  reading_time?: number
}

/** A token of highlighted code: [text] or [text, role]. */
type Tok = [string] | [string, 'k' | 's' | 'f' | 'n' | 'c']
/** A gap in the demo that a piece has been dropped into. */
const GAP = Symbol('gap')
type DemoLine = (Tok | typeof GAP)[]

interface Demo {
  id: string
  name: string
  file: string
  task: string
  lines: DemoLine[]
  answer: string
  pieces: string[]
  output: string
}

// Each demo is a real, runnable snippet with one gap, shown already solved:
// the same kind of puzzle a lesson card asks the learner to build.
const DEMOS: Demo[] = [
  {
    id: 'python',
    name: 'Python',
    file: 'groceries.py',
    task: 'Print the last item on the list.',
    lines: [
      [['groceries = ['], ['"milk"', 's'], [', '], ['"eggs"', 's'], [', '], ['"rice"', 's'], [']']],
      [['last = groceries['], GAP, [']']],
      [['print', 'f'], ['(last)']],
    ],
    answer: '-1',
    pieces: ['-1', '0', 'len', '3'],
    output: 'rice',
  },
  {
    id: 'javascript',
    name: 'JavaScript',
    file: 'cart.js',
    task: 'Add up every price in the cart.',
    lines: [
      [['const', 'k'], [' prices = ['], ['4', 'n'], [', '], ['12', 'n'], [', '], ['9', 'n'], ['];']],
      [['const', 'k'], [' total = prices.'], GAP, ['((sum, p) => sum + p, '], ['0', 'n'], [');']],
      [['console.'], ['log', 'f'], ['(total);']],
    ],
    answer: 'reduce',
    pieces: ['reduce', 'map', 'filter', 'push'],
    output: '25',
  },
  {
    id: 'typescript',
    name: 'TypeScript',
    file: 'greet.ts',
    task: 'Say what type the function gives back.',
    lines: [
      [['function', 'k'], [' '], ['greet', 'f'], ['(name: '], ['string', 'k'], ['): '], GAP, [' {']],
      [['  '], ['return', 'k'], [' '], ['`Hello, ${name}!`', 's'], [';']],
      [['}']],
      [['console.'], ['log', 'f'], ['('], ['greet', 'f'], ['('], ['"Ada"', 's'], ['));']],
    ],
    answer: 'string',
    pieces: ['string', 'number', 'void', 'boolean'],
    output: 'Hello, Ada!',
  },
  {
    id: 'sql',
    name: 'SQL',
    file: 'lessons.sql',
    task: 'List the lessons that are finished.',
    lines: [
      [['SELECT', 'k'], [' title']],
      [['FROM', 'k'], [' lessons']],
      [['WHERE', 'k'], [' done '], GAP, [' '], ['true', 'n'], [';']],
    ],
    answer: '=',
    pieces: ['=', '<', 'LIKE', 'IN'],
    output: '2 rows: Lists, Loops',
  },
  {
    id: 'html',
    name: 'HTML',
    file: 'form.html',
    task: 'Make the button send the form.',
    lines: [
      [['<'], ['form', 'k'], ['>']],
      [['  <'], ['input', 'k'], [' name='], ['"email"', 's'], ['>']],
      [['  <'], ['button', 'k'], [' type='], GAP, ['>Save</'], ['button', 'k'], ['>']],
      [['</'], ['form', 'k'], ['>']],
    ],
    answer: '"submit"',
    pieces: ['"submit"', '"reset"', '"button"', '"text"'],
    output: 'A form with a Save button',
  },
]

interface Language {
  mark: string
  name: string
  text: string
  code: string
}

const LANGUAGES: Language[] = [
  {
    mark: 'Py',
    name: 'Python',
    text: 'Clear to read and a good first language. Lists, loops, functions, then real programs.',
    code: 'for item in groceries:\n    print(item)',
  },
  {
    mark: 'JS',
    name: 'JavaScript',
    text: 'The language every web page runs. Make things respond to clicks, keys and data.',
    code: 'button.addEventListener("click", save)',
  },
  {
    mark: 'TS',
    name: 'TypeScript',
    text: 'JavaScript with types, so mistakes show up while you write and not after you ship.',
    code: 'function area(w: number, h: number) {\n  return w * h\n}',
  },
  {
    mark: 'SQL',
    name: 'SQL',
    text: 'Ask a database questions and get exact answers: filter, join, group and count.',
    code: 'SELECT name FROM users\nWHERE active = true;',
  },
  {
    mark: '</>',
    name: 'HTML',
    text: 'The structure of every page: headings, links, forms and the parts that hold them.',
    code: '<a href="/courses">\n  Browse courses\n</a>',
  },
]

function Mark({ children }: { children: ReactNode }) {
  return (
    <span className="lp-mark" aria-hidden="true">
      {children}
    </span>
  )
}

/** A small round picture of the tutor robot's head, for chat headers and notes. */
function BotFace() {
  return (
    <span className="lp-bot" aria-hidden="true">
      <img src={portraitUrl} alt="" loading="lazy" decoding="async" />
    </span>
  )
}

function DemoPane() {
  const [active, setActive] = useState(0)
  const baseId = useId()
  const demo = DEMOS[active]

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    event.preventDefault()
    const next = (active + step + DEMOS.length) % DEMOS.length
    setActive(next)
    document.getElementById(`${baseId}-tab-${next}`)?.focus()
  }

  return (
    <div className="lp-demo lp-glass">
      <div className="lp-demo__tabs" role="tablist" aria-label="Example lesson in each language" onKeyDown={onKeyDown}>
        {DEMOS.map((d, i) => (
          <button
            key={d.id}
            type="button"
            role="tab"
            id={`${baseId}-tab-${i}`}
            aria-selected={i === active}
            aria-controls={`${baseId}-panel`}
            tabIndex={i === active ? 0 : -1}
            className="lp-demo__tab"
            onClick={() => setActive(i)}
          >
            {d.name}
          </button>
        ))}
      </div>
      <div className="lp-demo__body" role="tabpanel" id={`${baseId}-panel`} aria-labelledby={`${baseId}-tab-${active}`}>
        <p className="lp-demo__task">{demo.task}</p>
        <div className="lp-code">
          <div className="lp-code__bar">
            <span>{demo.file}</span>
            <span>{demo.name}</span>
          </div>
          <pre>
            {demo.lines.map((line, n) => (
              <span className="lp-code__line" key={n}>
                <span className="lp-code__n">{n + 1}</span>
                <span>
                  {line.map((tok, t) =>
                    tok === GAP ? (
                      <span className="lp-slot" key={t}>
                        {demo.answer}
                        <Check strokeWidth={3} aria-label="correct" />
                      </span>
                    ) : (
                      <span key={t} className={tok[1] ? `lp-${tok[1]}` : undefined}>
                        {tok[0]}
                      </span>
                    ),
                  )}
                </span>
              </span>
            ))}
          </pre>
        </div>
        <div className="lp-bank" aria-label="Pieces">
          {demo.pieces.map((piece) => (
            <span className="lp-piece" key={piece} data-used={piece === demo.answer}>
              {piece}
            </span>
          ))}
        </div>
        <div className="lp-readout">
          <span className="lp-readout__label">Output</span>
          <span className="lp-readout__out">{demo.output}</span>
          <span className="lp-readout__ok">
            <Check strokeWidth={3} aria-hidden="true" />
            Correct
          </span>
        </div>
      </div>
    </div>
  )
}

// Enough ribs to cover the widest hero; the rest are clipped.
const RIBS = Array.from({ length: 48 }, (_, i) => i)

/** "2026-12-04" as a local calendar date (new Date(string) would read it as UTC and can show the day before). */
const formatDate = (value?: string) => {
  const [y, m, d] = (value ?? '').slice(0, 10).split('-').map(Number)
  if (!y || !m || !d) return ''
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
}

export default function HomePage() {
  const { user } = useAuth()
  const [posts, setPosts] = useState<HomePost[]>([])

  // The words on this page live here, not in the CMS. Only blog posts are read
  // from it, and the page is complete without them.
  useEffect(() => {
    let alive = true
    api
      .get('/wagtail/homepage/')
      .then((response: { data?: { recent_posts?: HomePost[] } }) => {
        if (alive) setPosts(response.data?.recent_posts?.slice(0, 3) ?? [])
      })
      .catch(() => {
        // No posts to show; the section is left out.
      })
    return () => {
      alive = false
    }
  }, [])

  const start = user
    ? { to: '/dashboard', label: 'Go to your dashboard' }
    : { to: '/register', label: 'Start learning free' }

  return (
    <div className="landing" data-theme="midnight">
      {/* The fold filter for the cloth in the closing section. */}
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
        <filter id="lp-fold" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.0018 0.0062" numOctaves="2" seed="7" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="150" xChannelSelector="R" yChannelSelector="G" result="warp" />
          <feDiffuseLighting in="noise" surfaceScale="42" diffuseConstant="1.3" result="light" className="lp-fold-light">
            <feDistantLight azimuth="232" elevation="22" />
          </feDiffuseLighting>
          <feComposite in="warp" in2="light" operator="arithmetic" k1="1.7" k2="0" k3="0" k4="0" />
        </filter>
      </svg>

      <section className="lp-hero" aria-labelledby="lp-title">
        <div className="lp-flute" data-shot="flute" aria-hidden="true">
          {RIBS.map((i) => (
            <span className="lp-rib" key={i} style={{ '--i': i } as CSSProperties}>
              <span className="lp-rib__light" />
            </span>
          ))}
        </div>
        <div className="lp-wrap lp-hero__grid">
          <div>
            <h1 id="lp-title">Learn to code by writing real code.</h1>
            <p className="lp-hero__sub">
              Short lessons in <strong>Python, JavaScript, TypeScript, SQL and HTML</strong>. You build each answer
              yourself, run it for real, and an AI tutor helps when you get stuck.
            </p>
            <div className="lp-hero__actions">
              <Link to={start.to} className="lp-btn lp-btn--go">
                {start.label}
                <ArrowRight aria-hidden="true" />
              </Link>
              <Link to="/courses" className="lp-btn lp-btn--quiet">
                Browse courses
              </Link>
            </div>
            <ul className="lp-langs" aria-label="Languages you can learn">
              {LANGUAGES.map((l) => (
                <li key={l.name}>
                  <Mark>{l.mark}</Mark>
                  {l.name}
                </li>
              ))}
            </ul>
          </div>
          <div className="lp-hero__art" data-shot="hero-art">
            <DemoPane />
            <div className="lp-note lp-glass">
              <BotFace />
              <p>
                <span className="lp-note__who">Tutor</span>
                Nice. A negative index counts from the end, so -1 is always the last item.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="lp-section lp-languages" aria-labelledby="lp-languages-title" data-shot="languages">
        {(['a', 'b', 'c'] as const).map((k) => (
          <svg key={k} className={`lp-hex lp-hex--${k}`} viewBox="0 0 200 174" aria-hidden="true" focusable="false">
            <path d="M54 4h92a8 8 0 0 1 7 4l44 75a8 8 0 0 1 0 8l-44 75a8 8 0 0 1-7 4H54a8 8 0 0 1-7-4L3 91a8 8 0 0 1 0-8L47 8a8 8 0 0 1 7-4Z" />
          </svg>
        ))}
        <div className="lp-wrap">
          <div className="lp-head">
            <h2 id="lp-languages-title">Five languages. One way to learn them.</h2>
            <p>
              Start with one and add the next when you are ready. Every course uses the same short cards and the same
              tools, so what you learn about learning carries over.
            </p>
          </div>
          <div className="lp-cards">
            {LANGUAGES.map((l) => (
              <article className="lp-card lp-glass" key={l.name}>
                <span className="lp-tile" aria-hidden="true">
                  {l.mark}
                </span>
                <h3>{l.name}</h3>
                <p>{l.text}</p>
                <code className="lp-card__code">{l.code}</code>
              </article>
            ))}
            <article className="lp-card lp-glass">
              <span className="lp-tile" aria-hidden="true">
                <Sparkles />
              </span>
              <h3>AI-assisted coding</h3>
              <p>Work with an AI the way professionals do: ask well, read what it writes, test it and fix it.</p>
              <code className="lp-card__code">{'# Ask for a draft.\n# Then prove it works.'}</code>
            </article>
          </div>
        </div>
      </section>

      <section className="lp-section lp-steps" aria-labelledby="lp-steps-title">
        <div className="lp-wrap lp-steps__grid">
          <div className="lp-head">
            <h2 id="lp-steps-title">Every lesson works the same way.</h2>
            <p>
              No long videos and no walls of text. A lesson is a handful of cards, and each one asks you to do
              something small with real code.
            </p>
            <div className="lp-hero__actions">
              <Link to="/courses" className="lp-btn lp-btn--quiet">
                See the courses
                <ArrowRight aria-hidden="true" />
              </Link>
            </div>
          </div>
          <div style={{ position: 'relative' }} data-shot="steps">
            <div className="lp-ink" aria-hidden="true" />
            <ol className="lp-rows">
              <li className="lp-row lp-glass">
                <span className="lp-tile" aria-hidden="true">
                  <BookOpen />
                </span>
                <div>
                  <h3>Read one short card</h3>
                  <p>One idea at a time, with an example you can see working.</p>
                </div>
              </li>
              <li className="lp-row lp-glass">
                <span className="lp-tile" aria-hidden="true">
                  <Puzzle />
                </span>
                <div>
                  <h3>Build the answer</h3>
                  <p>Drop the missing pieces into the code, or type them yourself.</p>
                </div>
              </li>
              <li className="lp-row lp-glass">
                <span className="lp-tile" aria-hidden="true">
                  <Play />
                </span>
                <div>
                  <h3>Run it for real</h3>
                  <p>Your code runs in a safe sandbox and you see what it prints.</p>
                </div>
              </li>
              <li className="lp-row lp-glass">
                <span className="lp-tile" aria-hidden="true">
                  <StepForward />
                </span>
                <div>
                  <h3>Pick up where you stopped</h3>
                  <p>Your place is saved, so a lesson fits into ten spare minutes.</p>
                </div>
              </li>
            </ol>
          </div>
        </div>
      </section>

      <section className="lp-section lp-tutor" aria-labelledby="lp-tutor-title">
        <div className="lp-wrap">
          <div className="lp-head">
            <h2 id="lp-tutor-title">A tutor that reads your code, not just your question.</h2>
            <p>Every lesson has an AI tutor beside it. It knows the card you are on and what you have tried.</p>
          </div>
          <div className="lp-tutor__stage" data-shot="tutor">
            <div className="lp-tutor__robot">
              <TutorAvatar expression="happy" label="The tutor robot" />
            </div>
            <div className="lp-tutor__pane lp-glass">
            <div className="lp-chat">
              <div className="lp-chat__head">
                <BotFace />
                <div>
                  Tutor
                  <span>On the card &ldquo;Indexing a list&rdquo;</span>
                </div>
              </div>
              <p className="lp-msg lp-msg--you">Why does groceries[3] give an error? There are three items.</p>
              <p className="lp-msg lp-msg--bot">
                Counting starts at 0, so the three items sit at 0, 1 and 2. There is nothing at 3, and Python says so
                with an <code>IndexError</code>.
              </p>
              <p className="lp-msg lp-msg--bot">
                Try <code>groceries[2]</code>, or <code>groceries[-1]</code> to count from the end.
              </p>
            </div>
            <div className="lp-points">
              <div className="lp-point lp-glass">
                <span className="lp-tile" aria-hidden="true">
                  <MessageCircle />
                </span>
                <div>
                  <h3>Ask in your own words</h3>
                  <p>It answers about the code in front of you, in plain language.</p>
                </div>
              </div>
              <div className="lp-point lp-glass">
                <span className="lp-tile" aria-hidden="true">
                  <Puzzle />
                </span>
                <div>
                  <h3>Hints before answers</h3>
                  <p>Each hint gives a little more, so you still get to solve it.</p>
                </div>
              </div>
              <div className="lp-point lp-glass">
                <span className="lp-tile" aria-hidden="true">
                  <Sparkles />
                </span>
                <div>
                  <h3>Good practice for the real thing</h3>
                  <p>Working with a tutor here is how working with AI tools feels later.</p>
                </div>
              </div>
            </div>
            </div>
          </div>
        </div>
      </section>

      {posts.length > 0 && (
        <section className="lp-section lp-blog" aria-labelledby="lp-blog-title">
          <div className="lp-wrap">
            <div className="lp-blog__top">
              <div className="lp-head">
                <h2 id="lp-blog-title">From the blog</h2>
              </div>
              <Link to="/blog" className="lp-link">
                All posts
                <ArrowRight aria-hidden="true" />
              </Link>
            </div>
            <div className="lp-posts">
              {posts.map((post) => (
                <article className="lp-post lp-glass" key={post.id}>
                  <h3>
                    <Link to={`/blog/${post.slug}`}>{post.title}</Link>
                  </h3>
                  {post.intro && <p>{post.intro}</p>}
                  <div className="lp-post__meta">
                    {[formatDate(post.date), post.reading_time ? `${post.reading_time} min read` : '']
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="lp-cta" aria-labelledby="lp-cta-title" data-shot="cta">
        <div className="lp-cloth" aria-hidden="true">
          <div className="lp-cloth__weave" />
          <div className="lp-cloth__fade" />
        </div>
        <div className="lp-wrap lp-cta__inner">
          <h2 id="lp-cta-title">Write your first line today.</h2>
          <p>Pick a language, open the first card, and run something you built in the next few minutes.</p>
          <div className="lp-hero__actions">
            <Link to={start.to} className="lp-btn lp-btn--go">
              {start.label}
              <ArrowRight aria-hidden="true" />
            </Link>
            <Link to="/courses" className="lp-btn lp-btn--quiet">
              Browse courses
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}
