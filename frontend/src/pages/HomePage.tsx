import { lazy, Suspense, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Bookmark,
  BookOpen,
  Lightbulb,
  MessageCircle,
  Play,
  Puzzle,
  Sparkles,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { TutorAvatar } from "../components/tutor";
import { api } from "../utils/api";
import "./home/landing.css";

// The real lesson editor (CodeMirror and the robot come with it), loaded after the page.
const HeroLesson = lazy(() => import("./home/HeroLesson"));

/** One blog post as `/wagtail/homepage/` returns it. */
interface HomePost {
  id: number;
  title: string;
  slug: string;
  intro?: string;
  date?: string;
  reading_time?: number;
}

interface Language {
  mark: string;
  name: string;
  text: string;
  code: string;
}

const LANGUAGES: Language[] = [
  {
    mark: "Py",
    name: "Python",
    text: "Clear to read and a good first language. Lists, loops, functions, then real programs.",
    code: 'groceries = ["milk", "eggs"]\nfor item in groceries:\n    print(item)',
  },
  {
    mark: "JS",
    name: "JavaScript",
    text: "The language every web page runs. Make things respond to clicks, keys and data.",
    code: 'button.addEventListener("click", () => {\n  save(form)\n})',
  },
  {
    mark: "TS",
    name: "TypeScript",
    text: "JavaScript with types, so mistakes show up while you write and not after you ship.",
    code: "function area(w: number, h: number) {\n  return w * h\n}",
  },
  {
    mark: "SQL",
    name: "SQL",
    text: "Ask a database questions and get exact answers: filter, join, group and count.",
    code: "SELECT name FROM users\nWHERE active = true\nORDER BY name;",
  },
  {
    mark: "</>",
    name: "HTML",
    text: "The structure of every page: headings, links, forms and the parts that hold them.",
    code: '<a href="/courses">\n  Browse courses\n</a>',
  },
];

/** "2026-12-04" as a local calendar date (new Date(string) would read it as UTC and can show the day before). */
const formatDate = (value?: string) => {
  const [y, m, d] = (value ?? "").slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return "";
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
};

/** Blurred light behind a group of glass panes. */
function Pools() {
  return (
    <>
      <span className="lp-pool lp-pool--a" aria-hidden="true" />
      <span className="lp-pool lp-pool--b" aria-hidden="true" />
      <span className="lp-pool lp-pool--c" aria-hidden="true" />
    </>
  );
}

const STEPS = [
  {
    icon: BookOpen,
    title: "Read one short card",
    text: "One idea at a time, with an example you can see working.",
  },
  {
    icon: Puzzle,
    title: "Build the answer",
    text: "Drop the missing pieces into the code, or type them yourself.",
  },
  {
    icon: Play,
    title: "Run it for real",
    text: "Your code runs in a safe sandbox and you see what it prints.",
  },
  {
    icon: Bookmark,
    title: "Pick up where you stopped",
    text: "Your place is saved, so a lesson fits into ten spare minutes.",
  },
];

const TUTOR_POINTS = [
  {
    icon: MessageCircle,
    title: "Ask in your own words",
    text: "It answers about the code in front of you, in plain language.",
  },
  {
    icon: Lightbulb,
    title: "Hints before answers",
    text: "Each hint gives a little more, so you still get to solve it.",
  },
  {
    icon: Sparkles,
    title: "Practice for real work",
    text: "Working with a tutor here is how working with AI tools feels later.",
  },
];

export default function HomePage() {
  const { user } = useAuth();
  const [posts, setPosts] = useState<HomePost[]>([]);

  // The words on this page live here, not in the CMS. Only blog posts are read
  // from it, and the page is complete without them.
  useEffect(() => {
    let alive = true;
    api
      .get("/wagtail/homepage/")
      .then((response: { data?: { recent_posts?: HomePost[] } }) => {
        if (alive) setPosts(response.data?.recent_posts?.slice(0, 3) ?? []);
      })
      .catch(() => {
        // No posts to show; the section is left out.
      });
    return () => {
      alive = false;
    };
  }, []);

  const start = user
    ? { to: "/dashboard", label: "Go to your dashboard" }
    : { to: "/register", label: "Start learning free" };

  return (
    <div className="landing" data-theme="midnight">
      <section className="lp-hero" aria-labelledby="lp-title">
        <div className="lp-light" data-shot="flute" aria-hidden="true" />
        <div className="lp-hero__cloth" aria-hidden="true" />
        <div className="lp-wrap">
          <div className="lp-stage lp-glass lp-hero__grid">
            <div>
              <h1 id="lp-title">Learn to code by writing real code.</h1>
              <p className="lp-hero__sub">
                Short lessons in{" "}
                <strong>Python, JavaScript, TypeScript, SQL and HTML</strong>.
                You build each answer yourself, run it for real, and an AI tutor
                helps when you get stuck.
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
            </div>
            <div data-shot="hero-art">
              <Suspense
                fallback={
                  <div
                    className="lp-demo lp-demo--loading"
                    aria-hidden="true"
                  />
                }
              >
                <HeroLesson />
              </Suspense>
            </div>
          </div>
        </div>
      </section>

      <section
        className="lp-section lp-languages"
        aria-labelledby="lp-languages-title"
        data-shot="languages"
      >
        <Pools />
        <div className="lp-wrap">
          <div className="lp-head">
            <h2 id="lp-languages-title">
              Five languages. One way to learn them.
            </h2>
            <p>
              Start with one and add the next when you are ready. Every course
              uses the same short cards and the same tools, so what you learn
              about learning carries over.
            </p>
          </div>
          <div className="lp-cards">
            {LANGUAGES.map((l) => (
              <article className="lp-card lp-glass" key={l.name}>
                <div className="lp-card__top">
                  <span className="lp-tile" aria-hidden="true">
                    {l.mark}
                  </span>
                  <h3>{l.name}</h3>
                </div>
                <p>{l.text}</p>
                <code className="lp-card__code">{l.code}</code>
              </article>
            ))}
            <article className="lp-card lp-glass">
              <div className="lp-card__top">
                <span className="lp-tile" aria-hidden="true">
                  <Sparkles />
                </span>
                <h3>AI-assisted coding</h3>
              </div>
              <p>
                Work with an AI the way professionals do: ask well, read what it
                writes, test it and fix it.
              </p>
              <code className="lp-card__code">
                {
                  "# Ask for a draft.\n# Read every line.\n# Then prove it works."
                }
              </code>
            </article>
          </div>
        </div>
      </section>

      <section className="lp-section lp-steps" aria-labelledby="lp-steps-title">
        <div className="lp-wrap lp-steps__grid">
          <div className="lp-head">
            <h2 id="lp-steps-title">Every lesson works the same way.</h2>
            <p>
              No long videos and no walls of text. A lesson is a handful of
              cards, and each one asks you to do something small with real code.
            </p>
            <div className="lp-actions">
              <Link to="/courses" className="lp-btn lp-btn--quiet">
                See the courses
                <ArrowRight aria-hidden="true" />
              </Link>
            </div>
          </div>
          <div className="lp-steps__stage" data-shot="steps">
            <Pools />
            <ol className="lp-rows">
              {STEPS.map(({ icon: Icon, title, text }) => (
                <li className="lp-row lp-glass" key={title}>
                  <span className="lp-tile" aria-hidden="true">
                    <Icon />
                  </span>
                  <div>
                    <h3>{title}</h3>
                    <p>{text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <section className="lp-section lp-tutor" aria-labelledby="lp-tutor-title">
        <Pools />
        <div className="lp-wrap">
          <div className="lp-head">
            <h2 id="lp-tutor-title">
              A tutor that reads your code, not just your question.
            </h2>
            <p>
              Every lesson has an AI tutor beside it. It knows which card you
              are on, so you never have to explain where you are.
            </p>
          </div>
          <div className="lp-tutor__stage" data-shot="tutor">
            <div className="lp-tutor__robot">
              <TutorAvatar expression="happy" label="The tutor robot" />
            </div>
            <div className="lp-chat lp-glass">
              <div className="lp-chat__head">
                <div>
                  Tutor
                  <span>On the card &ldquo;Indexing a list&rdquo;</span>
                </div>
              </div>
              <p className="lp-msg lp-msg--you">
                Why does groceries[3] give an error? There are three items.
              </p>
              <p className="lp-msg lp-msg--bot">
                Counting starts at 0, so the three items sit at 0, 1 and 2.
                There is nothing at 3, and Python says so with an{" "}
                <code>IndexError</code>.
              </p>
              <p className="lp-msg lp-msg--bot">
                Try <code>groceries[2]</code>, or <code>groceries[-1]</code> to
                count from the end.
              </p>
            </div>
            <ul className="lp-points">
              {TUTOR_POINTS.map(({ icon: Icon, title, text }) => (
                <li key={title}>
                  <Icon aria-hidden="true" />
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
            <ul className="lp-posts">
              {posts.map((post) => (
                <li className="lp-post lp-glass" key={post.id}>
                  <h3>
                    <Link to={`/blog/${post.slug}`}>{post.title}</Link>
                  </h3>
                  <p>{post.intro}</p>
                  <div className="lp-post__meta">
                    {[
                      formatDate(post.date),
                      post.reading_time ? `${post.reading_time} min read` : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                  <ArrowRight aria-hidden="true" />
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <section
        className="lp-cta"
        aria-labelledby="lp-cta-title"
        data-shot="cta"
      >
        <div className="lp-cloth" aria-hidden="true" />
        <div className="lp-cta__shade" aria-hidden="true" />
        <div className="lp-wrap lp-cta__inner">
          <ul
            className="lp-marks"
            aria-label="Python, JavaScript, TypeScript, SQL and HTML"
          >
            {LANGUAGES.map((l) => (
              <li className="lp-tile" key={l.name} aria-hidden="true">
                {l.mark}
              </li>
            ))}
          </ul>
          <h2 id="lp-cta-title">Write your first line today.</h2>
          <p>
            Pick a language, open the first card, and run something you built in
            the next few minutes.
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
        </div>
      </section>
    </div>
  );
}
