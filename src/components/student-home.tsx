import Link from "next/link";
import { ArrowRight, Clock, Upload, CalendarDays, History } from "lucide-react";
import type { Child, Learner, LearningSession, Subject } from "@/lib/types";
import { availableLesson, planLesson } from "@/lib/learning";
import { gradeSkills } from "@/lib/curriculum-catalog";
import { conceptById } from "@/lib/curriculum";
import { parentSkillLevel, parentObservations } from "@/lib/parent-learning";
import { studentSubjects } from "@/lib/student-space";
import type { StudyScheduleEntry } from "@/lib/study-schedule";
import { SubjectIcon } from "./student-shell";
import { SubjectArt } from "./subject-art";
import { BrandMark } from "./ui";
import { StartLesson } from "./child-experience";
import { SkillBrowser } from "./skill-browser";
import { LocalDate } from "./study-schedule";
import styles from "./studio.module.css";

export function StudentHome({
  child,
  learner,
  sessions,
  schedule,
  now,
}: {
  child: Child;
  learner: Learner;
  sessions: LearningSession[];
  schedule: StudyScheduleEntry[];
  now: number;
}) {
  const active = sessions.find((s) => !s.completedAt),
    plan = active?.plan ?? availableLesson(child, learner),
    skill = plan && conceptById[plan.targetConcept];
  const completed = sessions.filter((s) => s.completedAt),
    upcoming = schedule.filter((s) => Date.parse(s.startsAt) > now).slice(0, 2);
  const observations = parentObservations(child, learner);
  const observation =
    observations.find(
      (item) =>
        skill &&
        (item.id.includes(skill.id) || item.id.endsWith(`:${skill.domain}`)),
    ) ?? observations[0];
  const subjects = studentSubjects.filter((s) =>
    (child.subjects ?? ["Math"]).includes(s.subject),
  );
  return (
    <div className={styles.page}>
      <header className={styles.welcome}>
        <p className={styles.overline}>
          Grade {child.grade} · Your learning space
        </p>
        <h1>Welcome back, {child.nickname}.</h1>
        <p>What would you like to discover today?</p>
      </header>

      {skill && plan ? (
        <section
          className={styles.heroCard}
          data-subject={skill.subject}
          aria-labelledby="up-next-title"
        >
          <div className={styles.heroBody}>
            <span className={styles.heroTag}>
              {active ? "Continue your session" : "Chosen for you"}
            </span>
            <h2 id="up-next-title">
              {!child.diagnosticComplete && !active
                ? "Let’s find your starting point."
                : `Explore ${skill.name.toLowerCase()}`}
            </h2>
            <p>
              {active
                ? "Your lesson is saved, just where you left it."
                : !child.diagnosticComplete
                  ? "A few questions will help Da Vinci get to know how you think."
                  : plan.reason}
            </p>
            <div className={styles.heroActions}>
              <StartLesson
                childId={child.id}
                diagnostic={!child.diagnosticComplete}
                resume={!!active}
              />
              <span className={styles.duration}>
                <Clock size={14} aria-hidden="true" />
                About {plan.estimatedMinutes} min · {skill.subject} · Your pace
              </span>
            </div>
          </div>
          <SubjectArt subject={skill.subject} className={styles.heroArt} />
        </section>
      ) : (
        <section className={styles.panel}>
          <h2>Grade {child.grade} lessons are coming</h2>
          <p>
            Your progress is saved. Choose another grade in your learning
            settings to explore available content.
          </p>
          <Link className="text-link" href={`/learn/${child.id}/settings`}>
            Grade & subjects <ArrowRight size={16} />
          </Link>
        </section>
      )}

      <div className={styles.homeGrid}>
        <div className={styles.homeMain}>
          <section
            className={styles.curriculum}
            aria-labelledby="curriculum-title"
          >
            <div className={styles.sectionHeading}>
              <div>
                <h2 id="curriculum-title">Grade {child.grade} curriculum</h2>
                <p className={styles.quiet}>
                  Choose a subject. We’ll find the right next step together.
                </p>
              </div>
              <Link href={`/learn/${child.id}/settings`}>
                Change grade & subjects <ArrowRight size={14} />
              </Link>
            </div>
            <div className={styles.subjectGrid}>
              {subjects.map(({ subject, slug, description }) => {
                const skills = gradeSkills(child.grade, subject),
                  practiced = skills.filter(
                    (s) => learner.states[s.id]?.evidence.length,
                  ).length;
                const next = skills.length
                  ? planLesson(child, learner, new Date(), subject)
                  : null;
                const progress = skills.length
                  ? Math.round((practiced / skills.length) * 100)
                  : 0;
                return (
                  <Link
                    className={styles.subjectCard}
                    href={`/learn/${child.id}/subjects/${slug}`}
                    key={subject}
                    data-subject={subject}
                  >
                    <SubjectArt
                      subject={subject}
                      className={styles.subjectCardArt}
                    />
                    <span className={styles.subjectIcon}>
                      <SubjectIcon subject={subject} size={18} />
                    </span>
                    <span className={styles.tag}>{subject}</span>
                    <h3>
                      {next
                        ? conceptById[next.targetConcept].name
                        : description}
                    </h3>
                    <span className={styles.subjectMeta}>
                      {skills.length ? (
                        <>
                          <span
                            className={styles.meter}
                            role="presentation"
                            style={
                              {
                                "--value": `${progress}%`,
                              } as React.CSSProperties
                            }
                          />
                          <span>
                            {practiced} of {skills.length} available skills
                            explored
                          </span>
                        </>
                      ) : (
                        "Curriculum coming soon"
                      )}
                    </span>
                    <span className={styles.cardLink}>
                      {skills.length ? "Explore subject" : "See availability"}
                      <ArrowRight size={15} />
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>

          <section className={styles.recent} aria-labelledby="recent-title">
            <div className={styles.sectionHeading}>
              <h2 id="recent-title">Pick up a thought</h2>
              <Link href={`/learn/${child.id}/sessions`}>
                All sessions <ArrowRight size={14} />
              </Link>
            </div>
            {completed.length ? (
              <div className={styles.list}>
                {completed.slice(0, 3).map((session) => {
                  const subject =
                    conceptById[session.plan.targetConcept]?.subject ?? "Math";
                  return (
                    <Link
                      className={styles.sessionRow}
                      key={session.id}
                      href={`/learn/${child.id}/sessions/${session.id}`}
                      data-subject={subject}
                    >
                      <span className={styles.subjectIcon}>
                        <SubjectIcon subject={subject} size={18} />
                      </span>
                      <div>
                        <h3>
                          {session.summary?.workedOn ??
                            conceptById[session.plan.targetConcept]?.name}
                        </h3>
                        <p>
                          {session.summary?.next ??
                            "Revisit your learning and saved work."}
                        </p>
                      </div>
                      <ArrowRight size={16} className={styles.rowArrow} />
                    </Link>
                  );
                })}
              </div>
            ) : (
              <div className={styles.emptyInline}>
                <History size={18} aria-hidden="true" />
                Your completed lessons and saved work will live here.
              </div>
            )}
          </section>
        </div>

        <aside className={styles.homeAside} aria-label="For you">
          <section className={styles.personalNote}>
            <div className={styles.noteHeader}>
              <span className={styles.noteMark}>
                <BrandMark size={16} />
              </span>
              <p className={styles.overline}>Your Da Vinci</p>
            </div>
            <h2>Learning how you learn.</h2>
            <blockquote>
              {active?.decision?.reason ??
                observation?.text ??
                plan?.reason ??
                "We’ll build your learning path as you explore."}
            </blockquote>
            <p className={styles.quiet}>
              The goal stays the same. The examples, pace, and support adapt to
              you.
            </p>
            <Link
              href={`/app/children/${child.id}/insights`}
              className="text-link"
            >
              See how Da Vinci adapts <ArrowRight size={15} />
            </Link>
          </section>

          <section className={styles.panel}>
            <div className={styles.panelHeading}>
              <span className={styles.panelIcon}>
                <CalendarDays size={17} aria-hidden="true" />
              </span>
              <h3>Your next study time</h3>
            </div>
            {upcoming.length ? (
              <ul className={styles.upcoming}>
                {upcoming.map((item) => (
                  <li key={item.id} data-subject={item.subject}>
                    <strong>{item.subject}</strong>
                    <LocalDate value={item.startsAt} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className={styles.quiet}>A little time, just for learning.</p>
            )}
            <Link className="text-link" href={`/learn/${child.id}/schedule`}>
              Plan a study time <ArrowRight size={15} />
            </Link>
          </section>

          <Link
            className={styles.materialCta}
            href={`/learn/${child.id}/homework`}
          >
            <span className={styles.panelIcon}>
              <Upload size={17} aria-hidden="true" />
            </span>
            <h3>Bring your own question.</h3>
            <p>
              Upload a schoolwork photo or PDF to find a related skill to
              practice.
            </p>
            <span className="text-link">
              Explore your schoolwork <ArrowRight size={15} />
            </span>
          </Link>
        </aside>
      </div>
    </div>
  );
}

export function StudentSubject({
  child,
  learner,
  subject,
  active,
}: {
  child: Child;
  learner: Learner;
  subject: Subject;
  active?: LearningSession;
}) {
  const skills = gradeSkills(child.grade, subject),
    plan = skills.length
      ? planLesson(child, learner, new Date(), subject)
      : null;
  return (
    <div className={styles.page}>
      <div className={styles.welcome}>
        <p className={styles.overline}>
          Grade {child.grade} · Your learning path
        </p>
        <h1>{subject === "English" ? "English Language Arts" : subject}</h1>
        <p>A new idea starts with what you already know.</p>
      </div>
      {plan && (
        <section className={styles.heroCard} data-subject={subject}>
          <div className={styles.heroBody}>
            <span className={styles.heroTag}>Your next step</span>
            <h2>{conceptById[plan.targetConcept].name}</h2>
            <p>{plan.reason}</p>
            <StartLesson
              childId={child.id}
              subject={subject}
              resume={!!active}
              label={
                active ? "Continue saved lesson" : `Start ${subject} session`
              }
            />
          </div>
          <SubjectArt subject={subject} className={styles.heroArt} />
        </section>
      )}
      <SkillBrowser
        childId={child.id}
        subject={subject}
        resume={!!active}
        skills={skills.map((skill) => ({
          id: skill.id,
          name: skill.name,
          description: skill.description,
          domain: skill.domain,
          level: parentSkillLevel(learner.states[skill.id]),
        }))}
      />
    </div>
  );
}
