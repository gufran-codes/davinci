import Link from "next/link";
import {
  ArrowRight,
  ArrowDown,
  BookOpen,
  Check,
  Ban,
  Download,
  EyeOff,
  GraduationCap,
  HeartHandshake,
  Keyboard,
  Mic,
  PencilLine,
  Shapes,
  Sparkles,
  UserRound,
} from "lucide-react";
import type { Subject } from "@/lib/types";
import { Brand, BrandMark, ButtonLink } from "@/components/ui";
import { SubjectArt } from "@/components/subject-art";
import { ScrollReveal } from "@/components/scroll-reveal";
import styles from "./welcome.module.css";

const subjects: { subject: Subject; title: string; text: string }[] = [
  {
    subject: "Math",
    title: "Math",
    text: "Patterns, number sense, and fractions, with the reasoning behind every step.",
  },
  {
    subject: "English",
    title: "English Language Arts",
    text: "Read closely, find the right words, and talk about what a text really says.",
  },
  {
    subject: "Science",
    title: "Science",
    text: "Ask why, explore how, and connect everyday things to the ideas behind them.",
  },
  {
    subject: "Social Studies",
    title: "Social Studies",
    text: "Discover people, places, and ideas, and how communities shape each other.",
  },
];

const faqs = [
  [
    "How does Da Vinci personalize a lesson?",
    "It uses skill evidence, prerequisite knowledge, misconceptions, and past teaching outcomes to choose a strategy. The explanation can change; what counts as a correct answer does not.",
  ],
  [
    "Can my child type instead of speaking?",
    "Yes. Lessons support voice, typed replies, answer choices, and the shared whiteboard.",
  ],
  [
    "Which grades are available?",
    "Profiles support Grades 1–10. Current teaching content covers Grades 1–5 and is still being reviewed. Grades 6–10 will become available as curriculum is imported and reviewed.",
  ],
  [
    "Can we bring schoolwork?",
    "You can upload a photo or PDF up to 5 MB. Da Vinci can identify a related available skill to practice before your child returns to the original problem.",
  ],
];

export default function Home() {
  return (
    <div className={styles.landing}>
      <ScrollReveal />
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Brand />
          <nav aria-label="Main navigation" className={styles.nav}>
            <Link href="#how-it-works">How it works</Link>
            <Link href="#for-parents">For parents</Link>
            <Link href="/login">Sign in</Link>
          </nav>
          <span className={styles.headerCta}>
            <ButtonLink href="/signup">
              Meet Da Vinci <ArrowRight size={16} aria-hidden="true" />
            </ButtonLink>
          </span>
        </div>
      </header>

      <main id="main">
        {/* ─── Hero ─────────────────────────────────────────────── */}
        <section className={styles.hero} aria-labelledby="hero-title">
          <HeroGeometry />
          <p className={styles.heroEyebrow}>
            <span className={styles.heroDot} aria-hidden="true" />A personal
            tutor for curious minds
          </p>
          <h1 id="hero-title">
            A tutor that learns how to teach <em>your child.</em>
          </h1>
          <p className={styles.heroLede}>
            Talk it through. See it differently. Find that “I get it.” Learning
            that starts with who they are, and grows with them.
          </p>
          <div className={styles.heroActions}>
            <Link className="button large-button" href="/signup">
              Find their starting point{" "}
              <ArrowRight size={18} aria-hidden="true" />
            </Link>
            <Link className={styles.quietAction} href="#lesson">
              See a lesson <ArrowDown size={16} aria-hidden="true" />
            </Link>
          </div>
          <ul className={styles.subjectRow} aria-label="Subjects">
            {subjects.map(({ subject }) => (
              <li key={subject} data-subject={subject}>
                <i aria-hidden="true" />
                {subject}
              </li>
            ))}
          </ul>
        </section>

        {/* ─── Product moment: the lesson desk ──────────────────── */}
        <section
          id="lesson"
          className={styles.moment}
          aria-label="Inside a lesson"
        >
          <LessonDesk />
        </section>

        {/* ─── How it adapts ───────────────────────────────────── */}
        <section
          id="how-it-works"
          className={styles.section}
          aria-labelledby="adapt-title"
        >
          <div className={styles.sectionIntro} data-reveal>
            <p className={styles.kicker}>Understanding is personal</p>
            <h2 id="adapt-title">
              There’s more than one way to make an idea <em>click.</em>
            </h2>
            <p>
              Da Vinci remembers what helps, notices what needs work, and
              adjusts the next step. The goal stays the same. The way there
              adapts to your child.
            </p>
          </div>
          <AdaptBento />
        </section>

        {/* ─── Voice + whiteboard ──────────────────────────────── */}
        <section className={styles.studio} aria-labelledby="voice-title">
          <div className={styles.studioInner}>
            <div className={styles.studioCopy} data-reveal>
              <p className={styles.kickerLight}>Voice and whiteboard</p>
              <h2 id="voice-title">
                Talk it through. <em>See it drawn.</em>
              </h2>
              <p>
                Lessons are a real conversation, with a whiteboard you share. Da
                Vinci explains out loud and sketches as it goes. Your child can
                answer, ask, or draw their own idea.
              </p>
              <ul className={styles.studioList}>
                <li>
                  <span>
                    <Mic size={18} aria-hidden="true" />
                  </span>
                  <div>
                    <strong>A real back-and-forth.</strong>
                    Ask a question, think out loud, or interrupt for another
                    explanation.
                  </div>
                </li>
                <li>
                  <span>
                    <PencilLine size={18} aria-hidden="true" />
                  </span>
                  <div>
                    <strong>A shared space to think.</strong>
                    Pictures, number lines, and worked steps appear as the idea
                    unfolds.
                  </div>
                </li>
                <li>
                  <span>
                    <Keyboard size={18} aria-hidden="true" />
                  </span>
                  <div>
                    <strong>Quiet when it needs to be.</strong>
                    Typed replies and answer choices work just as well as voice.
                  </div>
                </li>
              </ul>
            </div>
            <VoiceBoard />
          </div>
        </section>

        {/* ─── For parents ─────────────────────────────────────── */}
        <section
          id="for-parents"
          className={`${styles.section} ${styles.parents}`}
          aria-labelledby="parents-title"
        >
          <div className={styles.parentsCopy} data-reveal>
            <p className={styles.kicker}>For the people cheering them on</p>
            <h2 id="parents-title">
              See the learning. <em>Understand the progress.</em>
            </h2>
            <p>
              Look beyond a score. See what your child can do independently,
              where they still need support, and why Da Vinci chose a different
              approach.
            </p>
            <ul className={styles.parentPoints}>
              {[
                {
                  icon: BookOpen,
                  title: "Every session leaves a story.",
                  text: "Review what clicked, what was tricky, and what comes next.",
                },
                {
                  icon: GraduationCap,
                  title: "Their grade. Their starting point.",
                  text: "Choose a grade and subjects. Earlier foundations stay within reach when they’re needed.",
                },
                {
                  icon: HeartHandshake,
                  title: "Support that gradually steps back.",
                  text: "A correct answer with help is different from understanding it independently. Da Vinci tracks both.",
                },
              ].map(({ icon: Icon, title, text }) => (
                <li key={title}>
                  <Icon size={20} strokeWidth={1.6} aria-hidden="true" />
                  <div>
                    <h3>{title}</h3>
                    <p>{text}</p>
                  </div>
                </li>
              ))}
            </ul>
            <ButtonLink href="/signup">
              Create your family’s space{" "}
              <ArrowRight size={17} aria-hidden="true" />
            </ButtonLink>
          </div>
          <ParentView />
        </section>

        {/* ─── Subjects ────────────────────────────────────────── */}
        <section
          id="subjects"
          className={styles.section}
          aria-labelledby="subjects-title"
        >
          <div className={styles.sectionIntro} data-reveal>
            <p className={styles.kicker}>Four subjects</p>
            <h2 id="subjects-title">
              One curious mind. <em>Many ways in.</em>
            </h2>
            <p>
              Each subject has its own color and character, so it’s always clear
              where you are.
            </p>
          </div>
          <div className={styles.subjectGrid}>
            {subjects.map(({ subject, title, text }, i) => (
              <article
                key={subject}
                className={styles.subjectCard}
                data-subject={subject}
                data-reveal
                style={{ "--delay": `${i * 70}ms` } as React.CSSProperties}
              >
                <SubjectArt subject={subject} className={styles.subjectArt} />
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
          <p className={styles.footnote}>
            Profiles support Grades 1–10. Teaching content currently covers
            Grades 1–5 and is still being reviewed.
          </p>
        </section>

        {/* ─── Trust & privacy ─────────────────────────────────── */}
        <section
          className={`${styles.section} ${styles.trust}`}
          aria-labelledby="trust-title"
        >
          <div className={styles.trustCard} data-reveal>
            <div className={styles.trustIntro}>
              <p className={styles.kicker}>Calm by design</p>
              <h2 id="trust-title">
                A quiet place to learn. <em>Private by default.</em>
              </h2>
              <p>
                Da Vinci is an early-stage product for parent-supervised use. We
                keep it focused on learning, and we explain plainly what is
                stored and where it goes.
              </p>
              <Link className="text-link" href="/privacy">
                Read the privacy notice <ArrowRight size={15} />
              </Link>
            </div>
            <ul className={styles.trustList}>
              {[
                {
                  icon: Ban,
                  title: "No ads or advertising trackers",
                  text: "Learning records help choose lessons and show progress to you.",
                },
                {
                  icon: EyeOff,
                  title: "No child social features",
                  text: "Nothing to share publicly, and no messaging with other children.",
                },
                {
                  icon: UserRound,
                  title: "Children don’t need an email",
                  text: "A parent sets up each profile and supervises access.",
                },
                {
                  icon: Download,
                  title: "Export or delete, any time",
                  text: "Download learning records or remove your account from Settings.",
                },
              ].map(({ icon: Icon, title, text }) => (
                <li key={title}>
                  <span>
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ─── FAQ ─────────────────────────────────────────────── */}
        <section
          id="faq"
          className={`${styles.section} ${styles.faq}`}
          aria-labelledby="faq-title"
        >
          <div data-reveal>
            <p className={styles.kicker}>A few things to know</p>
            <h2 id="faq-title">Curious?</h2>
            <p className={styles.faqNote}>
              Still wondering about something? The{" "}
              <Link href="/terms">terms</Link> and{" "}
              <Link href="/privacy">privacy notice</Link> are written to be
              read.
            </p>
          </div>
          <div className={styles.faqList} data-reveal>
            {faqs.map(([question, answer]) => (
              <details key={question}>
                <summary>
                  {question}
                  <span className={styles.faqIcon} aria-hidden="true" />
                </summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>

        {/* ─── Closing ─────────────────────────────────────────── */}
        <section className={styles.closing} aria-labelledby="closing-title">
          <div className={styles.closingCard} data-reveal>
            <ClosingGeometry />
            <span className={styles.closingMark} aria-hidden="true">
              <BrandMark size={22} />
            </span>
            <h2 id="closing-title">
              A little curiosity. <em>A new way forward.</em>
            </h2>
            <p>
              Create a parent account, add your child, and a few friendly
              questions find where to begin.
            </p>
            <ButtonLink href="/signup">
              Meet your Da Vinci <ArrowRight size={18} aria-hidden="true" />
            </ButtonLink>
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <div className={styles.footerBrand}>
            <Brand small />
            <p>A tutor that learns how to teach each child.</p>
          </div>
          <nav aria-label="Footer" className={styles.footerNav}>
            <div>
              <h2>Explore</h2>
              <Link href="#lesson">Inside a lesson</Link>
              <Link href="#subjects">Subjects</Link>
              <Link href="#faq">Questions</Link>
            </div>
            <div>
              <h2>Legal</h2>
              <Link href="/privacy">Privacy</Link>
              <Link href="/terms">Terms</Link>
            </div>
          </nav>
        </div>
        <p className={styles.footerNote}>
          An early-stage product for parent-supervised evaluation. Grades 1–5
          teaching content is still being reviewed.
        </p>
      </footer>
    </div>
  );
}

/* ─── Illustrations ──────────────────────────────────────────────── */

/** Notebook construction lines behind the hero: compass arcs and a grid. */
function HeroGeometry() {
  return (
    <svg
      className={styles.heroGeometry}
      viewBox="0 0 1200 760"
      fill="none"
      aria-hidden="true"
      preserveAspectRatio="xMidYMin slice"
    >
      <g stroke="currentColor" strokeWidth="1">
        <circle cx="600" cy="520" r="470" opacity="0.07" />
        <circle cx="600" cy="520" r="380" opacity="0.09" />
        <circle cx="600" cy="520" r="290" opacity="0.06" />
        <path d="M60 520h1080M600 20v740" opacity="0.06" />
        <path
          d="M268 188 932 852M932 188 268 852"
          opacity="0.05"
          strokeDasharray="2 6"
        />
        <circle cx="130" cy="520" r="3" fill="currentColor" opacity="0.2" />
        <circle cx="1070" cy="520" r="3" fill="currentColor" opacity="0.2" />
        <circle cx="600" cy="50" r="3" fill="currentColor" opacity="0.2" />
      </g>
      <path
        className={styles.heroArc}
        pathLength="1"
        d="M130 520a470 470 0 0 1 470-470"
        stroke="var(--brand-500)"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.5"
      />
      <circle
        className={styles.heroArcDot}
        cx="600"
        cy="50"
        r="5"
        fill="var(--accent)"
      />
    </svg>
  );
}

function ClosingGeometry() {
  return (
    <svg
      className={styles.closingGeometry}
      viewBox="0 0 600 600"
      fill="none"
      stroke="currentColor"
      aria-hidden="true"
    >
      <circle cx="300" cy="300" r="280" opacity="0.14" />
      <circle cx="300" cy="300" r="200" opacity="0.18" />
      <circle cx="300" cy="300" r="120" opacity="0.12" />
      <path d="M100 300a200 200 0 0 1 341-141" strokeWidth="2" opacity="0.32" />
    </svg>
  );
}

/** A composed, static mock of the lesson desk: conversation + whiteboard. */
function LessonDesk() {
  return (
    <div className={styles.deskStage} data-reveal>
      <figure
        className={styles.desk}
        data-subject="Math"
        aria-label="Illustrative example of a Da Vinci lesson on equivalent fractions"
      >
        <div className={styles.deskBar}>
          <span className={styles.deskSubject}>
            <span className={styles.deskSubjectIcon}>
              <Shapes size={14} aria-hidden="true" />
            </span>
            Math · Equivalent fractions
          </span>
          <span className={styles.deskSteps} aria-hidden="true">
            <i data-done />
            <i data-done />
            <i data-current />
            <i />
          </span>
          <span className={styles.deskBadge}>Illustrative example</span>
        </div>

        <div className={styles.deskBody}>
          <div className={styles.deskTalk}>
            <p className={styles.deskKicker}>Let’s think together</p>
            <p className={styles.deskQuestion}>
              Is <b>2⁄4</b> the same amount as <b>1⁄2</b>?
            </p>

            <div className={styles.tutorLine}>
              <span className={styles.tutorAvatar} aria-hidden="true">
                <BrandMark size={16} />
              </span>
              <div>
                <span className={styles.lineMeta}>
                  Da Vinci
                  <span className={styles.wave} aria-hidden="true">
                    <i />
                    <i />
                    <i />
                    <i />
                    <i />
                  </span>
                </span>
                <p>
                  You already know how to split a whole in half. What happens if
                  we split each half again?
                </p>
              </div>
            </div>

            <div className={styles.childLine}>
              <p>It’s four pieces now… but two of them cover the same space!</p>
              <span className={styles.lineMeta}>
                <Mic size={12} aria-hidden="true" /> Said out loud
              </span>
            </div>

            <div className={styles.deskControls} aria-hidden="true">
              <span className={styles.micButton}>
                <Mic size={20} />
              </span>
              <span className={styles.deskChip}>Type instead</span>
              <span className={styles.deskChip}>Show me another way</span>
            </div>
          </div>

          <div className={styles.deskBoard}>
            <div className={styles.boardHead}>
              <span>Whiteboard</span>
              <span className={styles.boardTools} aria-hidden="true">
                <PencilLine size={14} />
                <i />
                <i />
                <i />
              </span>
            </div>
            <FractionBoard />
          </div>
        </div>
      </figure>

      <aside className={`${styles.note} ${styles.noteLeft}`} aria-hidden="true">
        <span className={styles.noteIcon}>
          <Sparkles size={14} />
        </span>
        <span>
          <small>Noticed last time</small>
          Pictures helped before numbers
        </span>
      </aside>
      <aside
        className={`${styles.note} ${styles.noteRight}`}
        aria-hidden="true"
      >
        <span className={styles.noteIcon} data-tone="next">
          <ArrowRight size={14} />
        </span>
        <span>
          <small>Next step</small>
          Try 3⁄6 on their own
        </span>
      </aside>
    </div>
  );
}

function FractionBoard() {
  return (
    <svg
      className={styles.boardArt}
      viewBox="0 0 440 320"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {/* one half */}
      <g transform="translate(112 132)">
        <path
          d="M0 0V-78A78 78 0 0 1 0 78Z"
          fill="var(--hue)"
          fillOpacity="0.16"
        />
        <circle
          className={styles.draw}
          r="78"
          stroke="var(--ink)"
          strokeWidth="2"
          pathLength="1"
        />
        <path
          className={styles.draw}
          d="M0 -78V78"
          stroke="var(--ink)"
          strokeWidth="2"
          pathLength="1"
        />
      </g>
      {/* two quarters */}
      <g transform="translate(328 132)">
        <path
          d="M0 0V-78A78 78 0 0 1 78 0Z"
          fill="var(--hue)"
          fillOpacity="0.16"
        />
        <path
          d="M0 0H78A78 78 0 0 1 0 78Z"
          fill="var(--hue)"
          fillOpacity="0.26"
        />
        <circle
          className={styles.draw}
          r="78"
          stroke="var(--ink)"
          strokeWidth="2"
          pathLength="1"
        />
        <path
          className={`${styles.draw} ${styles.drawLate}`}
          d="M0 -78V78M-78 0H78"
          stroke="var(--hue)"
          strokeWidth="2.2"
          pathLength="1"
        />
      </g>
      {/* labels */}
      <g
        fill="var(--ink)"
        fontFamily="var(--font-display)"
        fontSize="30"
        textAnchor="middle"
      >
        <text x="112" y="262">
          1⁄2
        </text>
        <text x="328" y="262" fill="var(--hue-deep)">
          2⁄4
        </text>
      </g>
      {/* sanguine annotation */}
      <path
        className={`${styles.draw} ${styles.drawLast}`}
        d="M150 52C190 22 250 22 290 52"
        stroke="var(--accent)"
        strokeWidth="2.2"
        pathLength="1"
      />
      <path
        className={`${styles.draw} ${styles.drawLast}`}
        d="M276 37l14 15-18 3"
        stroke="var(--accent)"
        strokeWidth="2.2"
        pathLength="1"
      />
      <text
        x="220"
        y="16"
        textAnchor="middle"
        fill="var(--accent)"
        fontFamily="var(--font-display)"
        fontStyle="italic"
        fontSize="17"
        className={styles.fadeLast}
      >
        same amount
      </text>
    </svg>
  );
}

function AdaptBento() {
  return (
    <div className={styles.bento}>
      <article className={styles.tile} data-reveal>
        <div className={styles.tileText}>
          <h3>It notices how they think.</h3>
          <p>
            Strengths, misconceptions, and the help that worked become teaching
            notes for next time.
          </p>
        </div>
        <ul className={styles.notesMock} aria-label="Example teaching notes">
          <li data-tone="strong">
            <b>Strength</b>
            Splits shapes into equal parts
          </li>
          <li data-tone="tricky">
            <b>Tricky</b>
            Thinks a bigger bottom number means a bigger piece
          </li>
          <li data-tone="helped">
            <b>Helped</b>A picture before the numbers
          </li>
        </ul>
      </article>

      <article
        className={styles.tile}
        data-reveal
        style={{ "--delay": "80ms" } as React.CSSProperties}
      >
        <div className={styles.tileText}>
          <h3>It tries another way.</h3>
          <p>
            If an explanation doesn’t land, the next one changes: a drawing, a
            story, a number line.
          </p>
        </div>
        <div className={styles.waysMock} aria-hidden="true">
          <span>
            <i>1</i>Explain in words
          </span>
          <span data-active>
            <i>2</i>Draw a picture
          </span>
          <span>
            <i>3</i>Walk the number line
          </span>
        </div>
      </article>

      <article className={styles.tile} data-reveal>
        <div className={styles.tileText}>
          <h3>Help that steps back.</h3>
          <p>
            Support fades as confidence grows, until they can do it on their
            own.
          </p>
        </div>
        <ol className={styles.ladderMock} aria-label="Levels of support">
          <li>
            <span>Worked example</span>
          </li>
          <li>
            <span>A hint</span>
          </li>
          <li>
            <span>A nudge</span>
          </li>
          <li data-active>
            <span>On their own</span>
          </li>
        </ol>
      </article>

      <article
        className={styles.tile}
        data-reveal
        style={{ "--delay": "80ms" } as React.CSSProperties}
      >
        <div className={styles.tileText}>
          <h3>Foundations within reach.</h3>
          <p>
            When a new idea rests on an older one, Da Vinci revisits it first,
            then returns to grade level.
          </p>
        </div>
        <div className={styles.pathMock} aria-hidden="true">
          <div className={styles.pathNode} data-step="back">
            <small>Foundation</small>
            <span>Halves &amp; quarters</span>
            <em>
              <Check size={12} /> Revisited
            </em>
          </div>
          <svg viewBox="0 0 64 40" fill="none" className={styles.pathArrow}>
            <path
              d="M4 30C20 30 22 10 52 10m-8-7 8 7-8 7"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <div className={styles.pathNode} data-step="now">
            <small>Today</small>
            <span>Equivalent fractions</span>
          </div>
        </div>
      </article>
    </div>
  );
}

function VoiceBoard() {
  return (
    <div
      className={styles.voiceBoard}
      data-reveal
      style={{ "--delay": "120ms" } as React.CSSProperties}
      aria-hidden="true"
    >
      <div className={styles.voiceBoardCanvas}>
        <svg viewBox="0 0 420 170" fill="none" strokeLinecap="round">
          <path
            className={styles.draw}
            d="M30 112h360"
            stroke="currentColor"
            strokeWidth="2"
            pathLength="1"
          />
          {[30, 120, 210, 300, 390].map((x) => (
            <path
              key={x}
              d={`M${x} 102v20`}
              stroke="currentColor"
              strokeWidth="2"
              opacity={x === 30 || x === 390 ? 1 : 0.6}
            />
          ))}
          <path
            className={`${styles.draw} ${styles.drawLate}`}
            d="M30 100C52 62 98 62 120 100"
            stroke="var(--brand-300)"
            strokeWidth="2.4"
            pathLength="1"
          />
          <path
            className={`${styles.draw} ${styles.drawLast}`}
            d="M120 100C142 62 188 62 210 100"
            stroke="var(--brand-300)"
            strokeWidth="2.4"
            pathLength="1"
          />
          <circle cx="210" cy="112" r="6" fill="var(--accent)" />
          <g
            fill="currentColor"
            fontFamily="var(--font-display)"
            fontSize="18"
            textAnchor="middle"
          >
            <text x="30" y="150">
              0
            </text>
            <text x="120" y="150" opacity="0.7">
              ¼
            </text>
            <text x="210" y="150">
              ½
            </text>
            <text x="300" y="150" opacity="0.7">
              ¾
            </text>
            <text x="390" y="150">
              1
            </text>
          </g>
          <text
            x="120"
            y="52"
            textAnchor="middle"
            fill="var(--brand-300)"
            fontFamily="var(--font-display)"
            fontStyle="italic"
            fontSize="16"
            className={styles.fadeLast}
          >
            two hops
          </text>
        </svg>
      </div>
      <div className={styles.voiceLines}>
        <div className={styles.voiceLine}>
          <span className={styles.voiceOrb}>
            <BrandMark size={15} />
          </span>
          <p>
            Each hop is one quarter. How many hops does it take to reach one
            half?
          </p>
        </div>
        <div className={`${styles.voiceLine} ${styles.voiceLineChild}`}>
          <p>Two hops! So two quarters is a half.</p>
          <span className={styles.listening}>
            <i />
            <i />
            <i />
            <i />
          </span>
        </div>
      </div>
    </div>
  );
}

function ParentView() {
  const rows = [
    { name: "Unit fractions", level: "Secure", value: 92, tone: "secure" },
    {
      name: "Equivalent fractions",
      level: "Growing independence",
      value: 64,
      tone: "growing",
    },
    {
      name: "Comparing fractions",
      level: "With support",
      value: 36,
      tone: "support",
    },
  ];
  return (
    <div
      className={styles.parentStack}
      data-reveal
      style={{ "--delay": "100ms" } as React.CSSProperties}
    >
      <div
        className={styles.parentMock}
        data-subject="Math"
        aria-label="Illustrative example of the parent view"
        role="img"
      >
        <div className={styles.parentMockHead}>
          <div>
            <span className={styles.subjectTag}>Math · Grade 4</span>
            <strong>What’s working</strong>
          </div>
          <span className={styles.deskBadge}>Illustrative</span>
        </div>
        <ul className={styles.skillRows}>
          {rows.map((row) => (
            <li key={row.name} data-tone={row.tone}>
              <span className={styles.skillName}>{row.name}</span>
              <span className={styles.skillLevel}>{row.level}</span>
              <span
                className={styles.skillMeter}
                style={{ "--value": `${row.value}%` } as React.CSSProperties}
              />
            </li>
          ))}
        </ul>
        <div className={styles.evidence}>
          <p className={styles.evidenceLabel}>
            <Sparkles size={13} aria-hidden="true" /> Why the approach changed
          </p>
          <p>
            Number-first explanations weren’t landing. A picture came first, and
            the next two answers were independent.
          </p>
          <span className={styles.evidenceMeta}>
            Based on 3 sessions of practice evidence
          </span>
        </div>
      </div>
    </div>
  );
}
