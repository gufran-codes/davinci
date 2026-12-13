import report from "./parent-progress.module.css";
import {
  Disclosure,
  LearningPicture,
  ParentSkillExplorer,
  PracticePicture,
  SubjectProgress,
  TeachingNotes,
  TutorNote,
  WorthAnotherLook,
} from "./parent-learning";
import { ChildPreferences } from "./child-preferences";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  Clock,
  Lightbulb,
  MoveUpRight,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import {
  Child,
  Insight,
  Learner,
  LearningSession,
  Subject,
  strategyNames,
} from "@/lib/types";
import { concepts, conceptById } from "@/lib/curriculum";
import {
  deriveInsight,
  masteryLabel,
  availableLesson,
  strengthsFor,
  weaknessesFor,
} from "@/lib/learning";
import { ButtonLink, Empty, TextLink } from "./ui";
import { SubjectIcon } from "./student-shell";
import { SubjectArt } from "./subject-art";

const WEEK = 7 * 24 * 60 * 60 * 1000;

/** The parent-space page title: overline, display headline, quiet lede. */
export function ParentHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <header className={report.pageHeader}>
      <div>
        <p className={report.overline}>{eyebrow}</p>
        <h1>{title}</h1>
        {description && <p className={report.lede}>{description}</p>}
      </div>
      {action && <div className={report.headerAction}>{action}</div>}
    </header>
  );
}

export function InsightCard({
  insight,
  child,
  full = false,
}: {
  insight: Insight;
  child: Child;
  full?: boolean;
}) {
  return (
    <section className={report.teachingNote}>
      <div className={report.noteHeader}>
        <span className={report.noteMark}>
          <Lightbulb size={15} aria-hidden="true" />
        </span>
        <span className={report.eyebrow}>SOMETHING DA VINCI HAS LEARNED</span>
        <span className={report.confidence}>{insight.confidence}</span>
      </div>
      <h2>{insight.title}</h2>
      <p className={report.leadText}>{insight.observation}</p>
      <div className={report.nextThought}>
        <span>
          <MoveUpRight size={14} aria-hidden="true" /> How Da Vinci is adapting
        </span>
        <p>{insight.adaptation}</p>
      </div>
      <div className={report.noteFoot}>
        <span>
          {insight.attempts
            ? `Based on ${insight.attempts} practice responses`
            : "Insights grow with every session"}
        </span>
        {!full && (
          <Link
            className="text-link"
            href={`/app/children/${child.id}/insights`}
          >
            Explore this insight
            <ArrowUpRight size={16} />
          </Link>
        )}
      </div>
    </section>
  );
}

export function Dashboard({
  child,
  learner,
  sessions,
  now,
}: {
  child: Child;
  learner: Learner;
  sessions: LearningSession[];
  now: number;
}) {
  const plan = availableLesson(child, learner);
  const active = sessions.find((s) => !s.completedAt);
  const last = sessions.find((s) => s.completedAt);
  const completedThisWeek = sessions.filter(
    (s) => s.completedAt && now - Date.parse(s.completedAt) <= WEEK,
  ).length;
  const nextConcept = active
    ? conceptById[active.plan.targetConcept]
    : plan
      ? conceptById[plan.targetConcept]
      : undefined;
  const nextSubject = nextConcept?.subject;
  return (
    <div className={report.report}>
      <ParentHeader
        eyebrow="YOUR CHILD’S LEARNING"
        title={`${child.nickname}’s learning`}
        description={
          <>
            Grade {child.grade} <span aria-hidden="true">·</span> A closer look
            at what’s becoming clear.
          </>
        }
        action={
          <Link
            className={report.profileLink}
            href={`/app/children/${child.id}/learning`}
          >
            <span aria-hidden="true">{child.nickname.slice(0, 1)}</span>
            Learning map <ArrowUpRight size={15} />
          </Link>
        }
      />
      <div className={report.leadGrid}>
        <TutorNote child={child} learner={learner} />
        <section
          className={report.lessonHero}
          data-subject={nextSubject ?? "none"}
          aria-labelledby="next-lesson-title"
        >
          {nextSubject && (
            <SubjectArt subject={nextSubject} className={report.lessonArt} />
          )}
          <span className={report.heroTag}>
            {active ? "CONTINUE THE CONVERSATION" : "THE NEXT LESSON"}
          </span>
          <h2 id="next-lesson-title">
            {active
              ? conceptById[active.plan.targetConcept]?.name
              : plan
                ? conceptById[plan.targetConcept].name
                : `Grade ${child.grade} lessons are coming`}
          </h2>
          <p>
            {active
              ? "Pick up from their saved place."
              : plan
                ? plan.reason
                : "Their progress is saved while we prepare more lessons."}
          </p>
          {(active || plan) && nextSubject && (
            <span className={report.heroMeta}>
              <Clock size={13} aria-hidden="true" />
              {nextSubject}
              {plan && !active ? ` · About ${plan.estimatedMinutes} min` : ""}
            </span>
          )}
          <ButtonLink href={`/learn/${child.id}`}>
            Open student space <ArrowRight size={17} />
          </ButtonLink>
        </section>
      </div>
      <LearningPicture
        child={child}
        learner={learner}
        completedThisWeek={completedThisWeek}
      />
      <SubjectProgress child={child} learner={learner} />
      <div className={report.detailGrid}>
        <PracticePicture learner={learner} />
        <WorthAnotherLook child={child} learner={learner} />
      </div>
      <TeachingNotes child={child} learner={learner} />
      <div className={report.closingGrid}>
        {last && (
          <section className={`${report.card} ${report.lastLesson}`}>
            <span className={report.eyebrow}>LAST LESSON</span>
            <h2>{last.summary?.workedOn ?? "A saved learning session"}</h2>
            <p>{last.summary?.improved}</p>
            <TextLink href={`/app/children/${child.id}/sessions/${last.id}`}>
              Read the lesson summary
            </TextLink>
          </section>
        )}
        <details className={report.settings}>
          <summary>
            <span className={report.settingsIcon}>
              <SlidersHorizontal size={16} aria-hidden="true" />
            </span>
            <span>Grade {child.grade} · Manage grade and subjects</span>
            <ChevronRight
              size={17}
              className={report.chevron}
              aria-hidden="true"
            />
          </summary>
          <div className={report.settingsBody}>
            <ChildPreferences key={child.id} child={child} />
          </div>
        </details>
      </div>
    </div>
  );
}

export function DomainRows({ learner }: { learner: Learner }) {
  const subjects: Subject[] = ["Math", "English", "Science", "Social Studies"];
  return (
    <div className={report.list}>
      {subjects.map((subject) => {
        const states = concepts
          .filter((c) => c.subject === subject)
          .map((c) => learner.states[c.id])
          .filter(Boolean);
        const avg = states.length
          ? states.reduce((sum, s) => sum + s.masteryScore, 0) / states.length
          : 0;
        const label = !states.length
          ? "Not started"
          : states.every((s) => masteryLabel(s) === "Secure")
            ? "Secure"
            : avg >= 0.4
              ? "Developing"
              : "Emerging";
        return (
          <div
            className={report.subjectRow}
            key={subject}
            data-subject={subject}
          >
            <span className={report.subjectIcon}>
              <SubjectIcon subject={subject} size={18} />
            </span>
            <div className={report.subjectName}>
              <h3>{subject}</h3>
              <div
                className={report.subjectTrack}
                style={
                  {
                    "--practiced": "0%",
                    "--secure": `${avg * 100}%`,
                  } as CSSProperties
                }
              >
                <i />
                <b />
              </div>
            </div>
            <span className={`status ${label.toLowerCase().replace(" ", "-")}`}>
              {label}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function LearningJourney({
  child,
  learner,
}: {
  child: Child;
  learner: Learner;
}) {
  return (
    <div className={report.report}>
      <ParentHeader
        eyebrow="UNDERSTANDING, ONE IDEA AT A TIME"
        title={`${child.nickname}’s learning journey`}
        description="A map of what’s taking shape, and the foundations underneath."
      />
      <div className={report.journeyIntro}>
        <p className={report.estimate}>
          <Sparkles size={16} aria-hidden="true" />
          These are Da Vinci’s current estimates, based on practice. They are
          not grades or a formal assessment.
        </p>
        <ul className={report.levelKey} aria-label="Skill levels">
          {["Not started", "Starting", "Developing", "Secure", "Strong"].map(
            (level) => (
              <li key={level}>
                <i
                  className={`level-mark ${level.toLowerCase().replace(" ", "-")}`}
                  aria-hidden="true"
                />
                {level}
              </li>
            ),
          )}
        </ul>
      </div>
      <ParentSkillExplorer child={child} learner={learner} />
    </div>
  );
}

export function KnowledgeSnapshot({
  child,
  learner,
}: {
  child: Child;
  learner: Learner;
}) {
  const strengths = strengthsFor(learner).slice(0, 3),
    developing = Object.values(learner.states)
      .filter((s) => masteryLabel(s) === "Developing")
      .sort((a, b) => b.masteryScore - a.masteryScore)
      .slice(0, 3),
    needs = weaknessesFor(learner).slice(0, 3);
  if (!strengths.length && !developing.length && !needs.length) return null;
  const group = (title: string, status: string, ids: string[]) =>
    ids.length > 0 && (
      <div className={report.knowledgeGroup}>
        <h3>{title}</h3>
        {ids.map((id) => (
          <p key={id}>
            <span className={`status ${status}`}>
              {conceptById[id]?.name ?? id}
            </span>{" "}
            {conceptById[id]?.subject ?? ""}
          </p>
        ))}
      </div>
    );
  return (
    <section className={report.card}>
      <div className={report.sectionHeader}>
        <h2>What {child.nickname} knows</h2>
        <Sparkles size={20} aria-hidden="true" />
      </div>
      {group(
        "Strengths Da Vinci can build on",
        "secure",
        strengths.map((s) => s.skillId),
      )}
      {group(
        "Developing right now",
        "developing",
        developing.map((s) => s.conceptId),
      )}
      {group(
        "Needs a little more support",
        "starting",
        needs.map((w) => w.skillId),
      )}
    </section>
  );
}

export function Insights({
  child,
  learner,
}: {
  child: Child;
  learner: Learner;
}) {
  const insight = deriveInsight(child, learner);
  const strengths = strengthsFor(learner).slice(0, 4);
  const strategies = [...learner.strategies].sort((a, b) =>
    b.lastUsedAt.localeCompare(a.lastUsedAt),
  );
  const patterns = learner.misconceptions.filter(
    (m) => m.confidence > 0.3 && !m.resolvedAt,
  );
  return (
    <div className={report.report}>
      <ParentHeader
        eyebrow="HOW DA VINCI ADAPTS"
        title={`Learning to teach ${child.nickname}.`}
        description="What we’ve noticed, the evidence behind it, and what we’ll try next."
      />
      <div className={report.leadGrid}>
        <article className={report.teachingNote}>
          <div className={report.noteHeader}>
            <span className={report.noteMark}>
              <Lightbulb size={15} aria-hidden="true" />
            </span>
            <span className={report.eyebrow}>
              {insight.confidence} · CURRENT OBSERVATION
            </span>
          </div>
          <h2>{insight.title}</h2>
          <p className={report.leadText}>{insight.observation}</p>
          <div className={report.nextThought}>
            <span>How the next lesson changes</span>
            <p>{insight.adaptation}</p>
          </div>
          <p className={report.noteSource}>
            {insight.attempts
              ? `Based on ${insight.attempts} practice responses.`
              : "More practice will help us form a useful observation."}
          </p>
        </article>
        <aside className={report.strengths}>
          <span className={report.eyebrow}>STRENGTHS TO BUILD ON</span>
          {strengths.length ? (
            <ul>
              {strengths.map((strength) => {
                const concept = conceptById[strength.skillId];
                return (
                  <li key={strength.skillId} data-subject={concept?.subject}>
                    {concept && (
                      <span className={report.subjectIcon}>
                        <SubjectIcon subject={concept.subject} size={16} />
                      </span>
                    )}
                    <div>
                      <small>{concept?.subject}</small>
                      <h3>{concept?.name ?? strength.skillId}</h3>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className={report.quiet}>
              Independent practice will show which foundations we can build on.
            </p>
          )}
          <Link
            className="text-link"
            href={`/app/children/${child.id}/learning`}
          >
            See the learning map <ArrowUpRight size={16} />
          </Link>
        </aside>
      </div>
      <section className={report.section}>
        <div className={report.sectionHeader}>
          <div>
            <span className={report.eyebrow}>01 / TEACHING APPROACHES</span>
            <h2>What seems to help</h2>
          </div>
          <p>Recent outcomes, specific to the subject and skill.</p>
        </div>
        {strategies.length ? (
          <div className={report.list}>
            {strategies.map((e) => {
              const rate = e.attempts ? e.successfulOutcomes / e.attempts : 0;
              return (
                <article
                  className={report.approach}
                  key={`${e.strategyId}-${e.subject ?? ""}-${e.conceptDomain}`}
                  data-subject={e.subject ?? "none"}
                >
                  <div>
                    <span className={report.tag}>
                      {e.subject ? `${e.subject} · ` : ""}
                      {e.conceptDomain}
                    </span>
                    <h3>{strategyNames[e.strategyId]}</h3>
                    <p>
                      {e.attempts < 3
                        ? "Still gathering evidence."
                        : rate >= 0.65
                          ? "Recent responses suggest this is worth trying again."
                          : "Results are mixed. Other approaches are worth exploring."}
                    </p>
                    <Disclosure label="Why we think this">
                      <p>
                        {e.successfulOutcomes} successful outcomes across{" "}
                        {e.attempts} responses.{" "}
                        {e.confidence < 0.5
                          ? "Early evidence"
                          : "Growing evidence"}
                        ; success with help still needs an independent check.
                      </p>
                    </Disclosure>
                  </div>
                  <div className={report.outcomeCount}>
                    <strong>
                      {e.successfulOutcomes}
                      <span> / {e.attempts}</span>
                    </strong>
                    <span
                      className={report.outcomeMeter}
                      style={{ "--value": `${rate * 100}%` } as CSSProperties}
                      aria-hidden="true"
                    />
                    <small>successful responses</small>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <p className={report.emptyInline}>
            Teaching observations will appear after a few learning sessions.
          </p>
        )}
      </section>
      {patterns.length > 0 && (
        <section className={report.section}>
          <div className={report.sectionHeader}>
            <div>
              <span className={report.eyebrow}>02 / IDEAS WE’RE CHECKING</span>
              <h2>A closer look before drawing conclusions.</h2>
            </div>
          </div>
          <div className={report.list}>
            {patterns.map((m) => (
              <article className={report.noteRow} key={m.id}>
                <p className={report.patternName}>
                  {m.id.replaceAll("_", " ")}
                </p>
                <span>
                  {m.confirmed ? "Repeated pattern" : "Possible pattern"} ·{" "}
                  {m.checks} checks. Fresh examples help distinguish a
                  misconception from a one-off mistake.
                </span>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export function SessionHistory({
  child,
  sessions,
  detail,
}: {
  child: Child;
  sessions: LearningSession[];
  detail?: string;
}) {
  const completed = sessions.filter((s) => s.completedAt),
    s = detail ? completed.find((s) => s.id === detail) : undefined;
  const subjectOf = (session: LearningSession): Subject =>
    conceptById[session.plan.targetConcept]?.subject ?? "Math";
  return (
    <div className={report.report}>
      <ParentHeader
        eyebrow="SMALL STEPS, REMEMBERED"
        title={
          s
            ? "A little closer to understanding."
            : `${child.nickname}’s sessions`
        }
        description={
          s
            ? new Date(s.completedAt!).toLocaleDateString("en", {
                dateStyle: "long",
              })
            : "What clicked, what needs time, and what comes next."
        }
      />
      {s?.summary ? (
        <article className={report.summary} data-subject={subjectOf(s)}>
          <dl>
            {Object.entries({
              "Today’s focus": s.summary.workedOn,
              "What improved": s.summary.improved,
              "Still developing": s.summary.developing,
              "Da Vinci noticed": s.summary.noticed,
              "What happens next": s.summary.next,
              "For you": s.summary.parentAction,
            }).map(([title, text]) => (
              <div
                key={title}
                className={title === "For you" ? report.forYou : undefined}
              >
                <dt className={report.eyebrow}>{title}</dt>
                <dd>{text}</dd>
              </div>
            ))}
            {s.teaching?.attempts?.length ? (
              <div>
                <dt className={report.eyebrow}>HOW TEACHING CHANGED</dt>
                <dd>
                  <ol className={report.attempts}>
                    {s.teaching.attempts.map((attempt, i) => (
                      <li key={i}>
                        {strategyNames[attempt.strategyId]} · {attempt.outcome}{" "}
                        ·
                        {attempt.assistanceLevel ? "with help" : "without help"}
                      </li>
                    ))}
                  </ol>
                  <p className={report.quiet}>
                    Hints used: {s.teaching.hintHistory?.length ?? 0}. Answers
                    shown: {s.teaching.revealedQuestions?.length ?? 0}. Fresh
                    independent checks passed:{" "}
                    {
                      s.teaching.assistanceLedger.filter(
                        (e) => e.independentlyVerified,
                      ).length
                    }
                    .
                  </p>
                </dd>
              </div>
            ) : null}
          </dl>
          <div className={report.summaryFoot}>
            <TextLink href={`/app/children/${child.id}/sessions`}>
              Back to all sessions
            </TextLink>
          </div>
        </article>
      ) : completed.length ? (
        <div className={report.list}>
          {completed.map((s) => (
            <Link
              className={report.sessionRow}
              key={s.id}
              href={`/app/children/${child.id}/sessions/${s.id}`}
              data-subject={subjectOf(s)}
            >
              <span className={report.subjectIcon}>
                <SubjectIcon subject={subjectOf(s)} size={18} />
              </span>
              <div>
                <h3>
                  {s.summary?.workedOn ??
                    conceptById[s.plan.targetConcept].name}
                </h3>
                <p>
                  {new Date(s.completedAt!).toLocaleDateString("en", {
                    month: "short",
                    day: "numeric",
                  })}{" "}
                  ·{" "}
                  {s.kind === "diagnostic"
                    ? "Initial check-in"
                    : "Personalized lesson"}
                </p>
              </div>
              <span className="status secure">Complete</span>
              <ArrowUpRight size={17} className={report.rowArrow} />
            </Link>
          ))}
        </div>
      ) : (
        <section className={report.card}>
          <Empty title="Da Vinci hasn’t learned much here yet.">
            After a few sessions, you’ll see what {child.nickname} knows and
            which approaches seem to help.
          </Empty>
        </section>
      )}
    </div>
  );
}
