import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import robotPortrait from '@/assets/tutor/robot-portrait.webp'
import '../components/tutor/tutor-avatar.css'
import { api } from '../utils/api'
import trophyCup from '../assets/landing/trophy-cup.webp'
import trophyMedal from '../assets/landing/trophy-medal.webp'
// Frosted-glass icons drawn as one set (generated images).
import iconBook from '../assets/landing/icons/book.webp'
import iconBookmark from '../assets/landing/icons/bookmark.webp'
import iconBulb from '../assets/landing/icons/bulb.webp'
import iconChat from '../assets/landing/icons/chat.webp'
import iconFlame from '../assets/landing/icons/flame.webp'
import iconPhone from '../assets/landing/icons/phone.webp'
import iconPlay from '../assets/landing/icons/play.webp'
import iconPuzzle from '../assets/landing/icons/puzzle.webp'
import iconSparkle from '../assets/landing/icons/sparkle.webp'
import HeroFilm from './home/HeroFilm'
import './home/landing.css'

// The real lesson editor (CodeMirror and the robot come with it), loaded after the page.
const HeroLesson = lazy(() => import('./home/HeroLesson'))

/**
 * The demo is an extra. If its code fails to load (a deploy swapped the files, the
 * network dropped), the page shows without it instead of the app's error screen.
 */
class Optional extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? null : this.props.children
  }
}

/** One blog post as `/wagtail/homepage/` returns it. */
interface HomePost {
  id: number
  title: string
  slug: string
  intro?: string
  date?: string
  reading_time?: number
}

interface Language {
  mark: string
  name: string
  text: string
  code: string
}

/** Just enough colouring for the three-line samples on the cards: strings, notes, keywords and calls. */
const TOKEN =
  /("[^"\n]*")|(#.*$)|\b(for|in|function|return|number|true|SELECT|FROM|WHERE|ORDER BY)\b|([A-Za-z_]+)(?=\()/gm
const KINDS = ['str', 'note', 'kw', 'fn']

function tint(code: string) {
  const out: ReactNode[] = []
  let last = 0
  for (const m of code.matchAll(TOKEN)) {
    const at = m.index ?? 0
    if (at > last) out.push(code.slice(last, at))
    const kind = KINDS[m.slice(1).findIndex((g) => g !== undefined)]
    out.push(
      <span className={`lp-tok--${kind}`} key={at}>
        {m[0]}
      </span>,
    )
    last = at + m[0].length
  }
  out.push(code.slice(last))
  return out
}

const LANGUAGES: Language[] = [
  {
    mark: 'Py',
    name: 'Python',
    text: 'Clear to read and a good first language. Lists, loops, functions, then real programs.',
    code: 'groceries = ["milk", "eggs"]\nfor item in groceries:\n    print(item)',
  },
  {
    mark: 'JS',
    name: 'JavaScript',
    text: 'The language every web page runs. Make things respond to clicks, keys and data.',
    code: 'button.onclick = () => {\n  save(form)\n}',
  },
  {
    mark: 'TS',
    name: 'TypeScript',
    text: 'JavaScript with types, so mistakes show up while you write and not after you ship.',
    code: 'function double(n: number) {\n  return n * 2\n}',
  },
  {
    mark: 'SQL',
    name: 'SQL',
    text: 'Ask a database questions and get exact answers: filter, join, group and count.',
    code: 'SELECT name FROM users\nWHERE active = true\nORDER BY name;',
  },
  {
    mark: '</>',
    name: 'HTML',
    text: 'The structure of every page: headings, links, forms and the parts that hold them.',
    code: '<a href="/courses">\n  Browse courses\n</a>',
  },
]

// Example courses for the landing page (the real list is on /courses). All for beginners.
const COURSES = [
  { mark: 'Py', title: 'Python from zero', text: 'Variables, lists, loops and functions, ending with a small program of your own.' },
  { mark: '</>', title: 'Your first web page', text: 'Headings, links, images and forms in HTML, built one tag at a time.' },
  { mark: 'JS', title: 'JavaScript for beginners', text: 'Make a page react: buttons, input, and changing what is on the screen.' },
  { mark: 'SQL', title: 'Asking questions with SQL', text: 'Find, filter and count rows in a small shop database.' },
  { mark: 'TS', title: 'TypeScript, step by step', text: 'Add types to the JavaScript you know and catch mistakes early.' },
  { mark: 'AI', title: 'Coding with an AI assistant', text: 'Ask for a draft, read every line, and test it before you trust it.' },
]

// Three ways to practise beyond the lesson cards.
const PRACTICE = [
  {
    icon: iconPuzzle,
    title: 'Exercises',
    text: 'Short challenges on one skill at a time. Fill the gaps, fix the bug or write it yourself, and get checked at once.',
    link: { to: '/exercises', label: 'Open exercises' },
  },
  {
    icon: iconPlay,
    title: 'Playground',
    text: 'An open editor with nothing to solve. Write anything, run it, and see what it prints.',
    link: { to: '/playground', label: 'Open the playground' },
  },
  {
    icon: iconPhone,
    title: 'Mobile app',
    text: 'Practise on the go. The mobile app is there for the bus, the queue and the sofa.',
    link: null,
  },
]

// The forum's starter boards, as a new install has them.
const BOARDS = [
  { title: 'General Discussion', text: 'Introduce yourself and talk about learning to code.' },
  { title: 'Python Help', text: 'Stuck on an exercise or an error message? Ask here.' },
  { title: 'Show Your Work', text: 'Share what you have built and get feedback.' },
]

/** "2026-12-04" as a local calendar date (new Date(string) would read it as UTC and can show the day before). */
const formatDate = (value?: string) => {
  const [y, m, d] = (value ?? '').slice(0, 10).split('-').map(Number)
  if (!y || !m || !d) return ''
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}

const STEPS = [
  {
    icon: iconBook,
    title: 'Read one short card',
    text: 'One idea at a time, with a working example.',
    bit: (
      <>
        <code>groceries[0]</code>
        <span>→</span>
        <code>&quot;milk&quot;</code>
      </>
    ),
  },
  {
    icon: iconPuzzle,
    title: 'Build the answer',
    text: 'Drop in the missing pieces, or type them yourself.',
    bit: (
      <>
        <code>3</code>
        <code className="is-picked">-1</code>
        <code>0</code>
      </>
    ),
  },
  {
    icon: iconPlay,
    title: 'Run it for real',
    text: 'It runs in a safe sandbox and you see what it prints.',
    bit: (
      <>
        <span>Output</span>
        <code className="is-picked">rice</code>
      </>
    ),
  },
  {
    icon: iconBookmark,
    title: 'Pick up where you left off',
    text: 'Your place is saved, so you can stop at any card.',
    bit: (
      <>
        <span>Card</span>
        <code className="is-picked">4 of 6</code>
      </>
    ),
  },
]

// A sample learner, to show what the adaptive system keeps track of. Not real figures.
const SKILLS = [
  { name: 'Variables', level: 92 },
  { name: 'Loops', level: 74 },
  { name: 'Conditions', level: 63 },
  { name: 'Functions', level: 48 },
  { name: 'Lists', level: 31 },
]

const UP_NEXT = [
  { tag: 'Next up', title: 'Loops: counting with range', note: 'New, and you are ready for it' },
  { tag: 'Review', title: 'Functions: return values', note: 'Not practised for a while' },
  { tag: 'Later', title: 'Lists: slicing', note: 'After two more loop cards' },
]

const TUTOR_POINTS = [
  {
    icon: iconChat,
    title: 'Ask in your own words',
    text: 'It answers about the code in front of you, in plain language.',
  },
  {
    icon: iconBulb,
    title: 'Hints before answers',
    text: 'Each hint gives a little more, so you still get to solve it.',
  },
  {
    icon: iconSparkle,
    title: 'A habit you will use at work',
    text: 'Asking clear questions about your own code is the same skill you need with AI tools on the job.',
  },
]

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
    : { to: '/register', label: 'Start learning' }

  return (
    <div className="landing" data-theme="midnight">
      <div className="lp-mesh" aria-hidden="true" />
      <section className="lp-hero" aria-labelledby="lp-title" data-shot="flute">
        <div className="lp-hero__cloth" aria-hidden="true" />
        <div className="lp-wrap">
          <div className="lp-hero__stage">
            <HeroFilm />
            {/* Always on the page. On a wide screen the styles keep it out of sight until the clip has ended. */}
            <div className="lp-hero__card lp-glass">
              <h1 id="lp-title">Pick the tutor that teaches the way you learn.</h1>
              <p className="lp-hero__sub">
                Alto, Orb, Shard and Joe are ready when you are. Choose the one you want beside you, then write real
                code from your first lesson.
              </p>
              <div className="lp-actions">
                <Link to={start.to} className="lp-btn lp-btn--go">
                  {start.label}
                  <ArrowRight aria-hidden="true" />
                </Link>
                <Link to="/courses" className="lp-btn lp-btn--quiet">
                  Browse courses
                </Link>
              </div>
              {!user && <p className="lp-terms">Your first three days are free. After that, keep learning with a subscription. <span className="lp-nowrap">Sign up today.</span></p>}
            </div>
          </div>
        </div>
      </section>

      <section className="lp-section lp-try" aria-labelledby="lp-try-title">
        <div className="lp-wrap">
          <div className="lp-stage lp-glass lp-hero__grid">
            <div>
              <h2 id="lp-try-title">Learn by doing!</h2>
              <p className="lp-hero__sub">
                Never written a line of code? Start here. Short lessons in Python, JavaScript, TypeScript, SQL and HTML
                have you writing real code from your first lesson. Run it, see what it does, and when you get stuck,
                the tutor beside every lesson helps you through.
              </p>
            </div>
            <div className="lp-hero__art lp-pool" data-shot="hero-art">
              <Optional>
                <Suspense fallback={<div className="lp-demo lp-demo--loading" aria-hidden="true" />}>
                  <HeroLesson />
                </Suspense>
              </Optional>
              <p className="lp-hero__try">Try it here: pick a piece, then press Check.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="lp-section lp-languages" aria-labelledby="lp-languages-title" data-shot="languages">
        <div className="lp-wrap">
          <div className="lp-head">
            <h2 id="lp-languages-title">
              Multiple languages,
              <br />
              multiple ways to learn.
            </h2>
            <p>
              Start with one language and add the next when you are ready. Learn with short lesson cards, practice
              exercises, an open playground and a tutor on every lesson.
            </p>
            <p className="lp-head__start">New to coding? Start with Python.</p>
          </div>
          <div className="lp-lit lp-cards-lit">
          {/* On a phone this is a row to swipe; the label and tab stop let a keyboard reach it. */}
          <div className="lp-cards" role="region" aria-label="Languages you can learn" tabIndex={0}>
            {LANGUAGES.map((l) => (
              <article className="lp-card lp-glass" key={l.name}>
                <div className="lp-card__top">
                  <span className="lp-tile" aria-hidden="true" data-long={l.mark.length > 2 ? '' : undefined}>
                    {l.mark}
                  </span>
                  <h3>{l.name}</h3>
                  {l.name === 'Python' && <span className="lp-card__first">Start here</span>}
                </div>
                <p>{l.text}</p>
                <code className="lp-card__code">{tint(l.code)}</code>
              </article>
            ))}
            <article className="lp-card lp-glass">
              <div className="lp-card__top">
                <span className="lp-tile" aria-hidden="true">
                  AI
                </span>
                <h3>AI-assisted coding</h3>
              </div>
              <p>Not a language, a skill. Work with an AI the way professionals do: ask, read, test and fix.</p>
              <code className="lp-card__code">
                {tint('# Ask: total of prices\ntotal = sum(prices)\nassert total == 12')}
              </code>
            </article>
          </div>
          <p className="lp-cards__swipe" aria-hidden="true">
            Swipe for more
            <ArrowRight />
          </p>
          </div>
        </div>
      </section>

      <section className="lp-section lp-courses" aria-labelledby="lp-courses-title" data-shot="courses">
        <div className="lp-wrap">
          <div className="lp-blog__top">
            <div className="lp-head">
              <h2 id="lp-courses-title">Courses for beginners</h2>
              <p>Every course starts from nothing and assumes you have never written a line of code.</p>
            </div>
            <Link to="/courses" className="lp-link">
              See the courses
              <ArrowRight aria-hidden="true" />
            </Link>
          </div>
          <div className="lp-posts-wrap lp-lit">
            <ul className="lp-posts lp-glass">
              {COURSES.map((course) => (
                <li className="lp-post lp-post--course" key={course.title}>
                  <h3>
                    <span className="lp-tile" aria-hidden="true" data-long={course.mark.length > 2 ? '' : undefined}>
                      {course.mark}
                    </span>
                    {course.title}
                  </h3>
                  <p>{course.text}</p>
                </li>
              ))}
            </ul>
          </div>
          <p className="lp-adapt__note">Example courses.</p>
        </div>
      </section>

      <section className="lp-section lp-steps" aria-labelledby="lp-steps-title">
        <div className="lp-wrap lp-steps__grid lp-lit">
          <div className="lp-head">
            <h2 id="lp-steps-title">Every lesson works the same way.</h2>
            <p>
              No long videos and no walls of text. A lesson is a handful of cards, and each one asks you to do something
              small with real code.
            </p>
            <div className="lp-actions">
              <Link to={start.to} className="lp-btn lp-btn--go">
                {start.label}
                <ArrowRight aria-hidden="true" />
              </Link>
            </div>
          </div>
          <div className="lp-steps__stage" data-shot="steps">
            <ol className="lp-rows">
              {STEPS.map(({ icon, title, text, bit }) => (
                <li className="lp-row lp-glass" key={title}>
                  <img className="lp-icon" src={icon} alt="" width="60" height="60" />
                  <div>
                    <h3>{title}</h3>
                    <p>{text}</p>
                  </div>
                  {/* A small piece of the lesson itself, for show. */}
                  <div className="lp-row__bit" aria-hidden="true">
                    {bit}
                  </div>
                </li>
              ))}
            </ol>
          </div>
          <div className="lp-actions lp-steps__after">
            <Link to={start.to} className="lp-btn lp-btn--go">
              {start.label}
              <ArrowRight aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      <section className="lp-section lp-practice" aria-labelledby="lp-practice-title" data-shot="practice">
        <div className="lp-wrap">
          <div className="lp-head">
            <h2 id="lp-practice-title">Practise your way.</h2>
            <p>Lessons teach the idea. These are the places to use it until it sticks.</p>
          </div>
          <div className="lp-practice__grid lp-lit">
            {PRACTICE.map(({ icon, title, text, link }, i) => (
              <article className="lp-pane lp-glass" key={title}>
                <div className="lp-pane__top">
                  <img className="lp-icon" src={icon} alt="" width="44" height="44" />
                  <h3>{title}</h3>
                </div>
                <p>{text}</p>
                {/* A sample exercise, for show: the real ones are on /exercises. */}
                {i === 0 && (
                  <div className="lp-pane__sample" aria-hidden="true">
                    <pre className="lp-chat__code">
                      <code>
                        {tint('prices = [4, 3, 5]\ntotal = ')}
                        <mark>sum</mark>
                        {tint('(prices)\nprint(total)')}
                      </code>
                    </pre>
                    <div className="lp-pieces">
                      <code>len</code>
                      <code className="is-picked">sum</code>
                      <code>max</code>
                    </div>
                  </div>
                )}
                {link && (
                  <Link to={link.to} className="lp-link">
                    {link.label}
                    <ArrowRight aria-hidden="true" />
                  </Link>
                )}
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="lp-section lp-adapt" aria-labelledby="lp-adapt-title">
        <div className="lp-wrap">
          <div className="lp-head">
            <h2 id="lp-adapt-title">It learns how you learn.</h2>
            <p>
              AI-powered adaptive learning means the lessons change with your answers. Deep knowledge tracing keeps
              track of what you know, and gamified microlearning keeps each step short.
            </p>
          </div>
          <div className="lp-adapt__grid lp-lit" data-shot="adapt">
            <article className="lp-pane lp-glass">
              <h3>Deep knowledge tracing</h3>
              <p>Every answer updates what the course knows about you, skill by skill.</p>
              <ul className="lp-meters" aria-label="Example: mastery by skill">
                {SKILLS.map((skill) => (
                  <li key={skill.name}>
                    <span>{skill.name}</span>
                    <span className="lp-meter" aria-hidden="true">
                      <span style={{ width: `${skill.level}%` }} />
                    </span>
                    <span className="lp-meter__value">{skill.level}%</span>
                  </li>
                ))}
              </ul>
            </article>
            <article className="lp-pane lp-glass">
              <h3>The right card next</h3>
              <p>The next card is the one you are ready for: not too easy, not out of reach.</p>
              <ul className="lp-queue" aria-label="Example: what comes next">
                {UP_NEXT.map((card) => (
                  <li key={card.title}>
                    <span className="lp-queue__tag">{card.tag}</span>
                    <strong>{card.title}</strong>
                    <span>{card.note}</span>
                  </li>
                ))}
              </ul>
            </article>
            <article className="lp-pane lp-glass">
              <h3>Small wins that add up</h3>
              <p>Points for every card, a streak for showing up, trophies for finishing.</p>
              <div className="lp-wins" role="group" aria-label="Example: points, streak and trophies">
                <div className="lp-wins__stats">
                  <div>
                    <strong>120</strong>
                    <span>points this week</span>
                  </div>
                  <div>
                    <strong>
                      <img src={iconFlame} alt="" width="28" height="28" />7
                    </strong>
                    <span>day streak</span>
                  </div>
                </div>
                <ul className="lp-trophies">
                  <li>
                    <img src={trophyCup} alt="" width="132" height="132" />
                    <span>First course finished</span>
                  </li>
                  <li>
                    <img src={trophyMedal} alt="" width="132" height="132" />
                    <span>Seven days in a row</span>
                  </li>
                </ul>
              </div>
            </article>
          </div>
          <p className="lp-adapt__note">Sample progress for an example learner.</p>
        </div>
      </section>

      <section className="lp-section lp-tutor" aria-labelledby="lp-tutor-title">
        <div className="lp-wrap">
          <div className="lp-head">
            <h2 id="lp-tutor-title">A tutor that reads your code, not just your question.</h2>
            <p>
              Every lesson has a tutor beside it. It knows which card you are on, so you never have to explain where
              you are. During your trial and with a subscription it is an AI you can ask anything. On free
              courses, and after the trial without a subscription, it gives you the card&apos;s hints, one at a time.
            </p>
          </div>
          <div className="lp-tutor__stage lp-lit" data-shot="tutor">
            <div className="lp-tutor__robot">
              {/* A picture of the robot, not the live one (owner's ruling): nothing here moves. */}
              <div className="tutor-avatar">
                <img className="tutor-avatar__portrait" src={robotPortrait} alt="The tutor robot" />
              </div>
            </div>
            <div className="lp-chat lp-glass">
              <div className="lp-chat__head">
                <div>
                  Tutor
                  <span>On the card &ldquo;Indexing a list&rdquo;</span>
                </div>
              </div>
              <pre className="lp-chat__code" role="group" aria-label="The code on the card">
                <code>
                  {tint('groceries = ["milk", "eggs", "rice"]\nlast = ')}
                  <mark>groceries[3]</mark>
                  {tint('\nprint(last)')}
                </code>
              </pre>
              <p className="lp-msg lp-msg--you">
                <span className="sr-only">You: </span>
                Why does <code>groceries[3]</code> give an error? There are three items.
              </p>
              <p className="lp-msg lp-msg--bot">
                <span className="sr-only">Tutor: </span>
                Counting starts at 0, so the three items sit at 0, 1 and 2. There is nothing at 3, and Python says so
                with an <code>IndexError</code>.
              </p>
              <p className="lp-msg lp-msg--bot">
                <span className="sr-only">Tutor: </span>
                Try <code>groceries[2]</code> or <code>groceries[-1]</code> to count from the end.
              </p>
              {/* The composer, for show: the real one is in the lesson. */}
              <div className="lp-chat__ask" aria-hidden="true">
                <span>Ask about this card</span>
                <ArrowRight />
              </div>
            </div>
            <ul className="lp-points lp-glass">
              {TUTOR_POINTS.map(({ icon, title, text }) => (
                <li key={title}>
                  <img className="lp-icon" src={icon} alt="" width="56" height="56" />
                  <div>
                    <h3>{title}</h3>
                    <p>{text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="lp-section lp-community" aria-labelledby="lp-community-title" data-shot="community">
        <div className="lp-wrap lp-steps__grid lp-lit">
          <div className="lp-head">
            <h2 id="lp-community-title">Learn with friends, not on your own.</h2>
            <p>
              The forum is where learners meet. Bring a friend, ask when you are stuck, and get the support you need
              from people working through the same cards.
            </p>
            <div className="lp-actions">
              <Link to="/forum" className="lp-btn lp-btn--quiet">
                Visit the forum
                <ArrowRight aria-hidden="true" />
              </Link>
            </div>
          </div>
          <ul className="lp-rows">
            {BOARDS.map(({ title, text }) => (
              <li className="lp-row lp-glass" key={title}>
                <img className="lp-icon" src={iconChat} alt="" width="60" height="60" />
                <div>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              </li>
            ))}
          </ul>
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
            <div className="lp-posts-wrap lp-lit">
              <ul className="lp-posts lp-glass">
                {posts.map((post) => (
                  <li className="lp-post" key={post.id}>
                    <h3>
                      <Link to={`/blog/${post.slug}`}>{post.title}</Link>
                    </h3>
                    <p>{post.intro}</p>
                    <div className="lp-post__meta">
                      {[formatDate(post.date), post.reading_time ? `${post.reading_time} min read` : '']
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                    <ArrowRight aria-hidden="true" />
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      <section className="lp-cta" aria-labelledby="lp-cta-title" data-shot="cta">
        <div className="lp-wrap lp-cta__inner lp-lit">
          <h2 id="lp-cta-title">Write your first line today.</h2>
          <p>Pick a language, open the first card, and run something you built in the next few minutes.</p>
          <div className="lp-actions">
            <Link to={start.to} className="lp-btn lp-btn--go">
              {start.label}
              <ArrowRight aria-hidden="true" />
            </Link>
            <Link to="/courses" className="lp-btn lp-btn--quiet">
              Browse courses
            </Link>
          </div>
          {!user && <p className="lp-terms">Your first three days are free. After that, keep learning with a subscription. <span className="lp-nowrap">Sign up today.</span></p>}
        </div>
      </section>
    </div>
  )
}
