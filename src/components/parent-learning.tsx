import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { conceptById } from "@/lib/curriculum";
import {
  parentSkillLevel,
  parentSkills,
  parentObservations,
  progressDays,
} from "@/lib/parent-learning";
import type { Child, Learner, Subject } from "@/lib/types";
import styles from "./parent-progress.module.css";
import { ArrowUpRight, ArrowRight, ChevronRight } from "lucide-react";
import { SubjectIcon } from "./student-shell";
import { BrandMark } from "./ui";

const levelClass = (level: string) => level.toLowerCase().replaceAll(" ", "-");
const subjectName = (subject: string) =>
  subject === "English" ? "English Language Arts" : subject;
const isSecure = (level: string) => ["Secure", "Strong"].includes(level);

/** Everything the overview derives from a learner, computed once per piece. */
function evidenceFor(child: Child, learner: Learner) {
  const skills = parentSkills(child, learner),
    days = progressDays(learner),
    observations = parentObservations(child, learner);
  const practiced = skills.filter(
    (skill) => learner.states[skill.id]?.evidence.length,
  );
  const secure = practiced.filter((skill) =>
    isSecure(parentSkillLevel(learner.states[skill.id])),
  );
  return { skills, days, observations, practiced, secure };
}

/** A disclosure row in the style of a native "show details" control. */
export function Disclosure({
  label,
  items,
  children,
  tone,
}: {
  label: string;
  items?: string[];
  children?: ReactNode;
  tone?: "light";
}) {
  return (
    <details
      className={`${styles.source} ${tone === "light" ? styles.sourceLight : ""}`}
    >
      <summary>
        <ChevronRight size={14} aria-hidden="true" />
        {label}
      </summary>
      {items ? (
        <ul>
          {items.map((e, i) => (
            <li key={i}>{e}</li>
          ))}
        </ul>
      ) : (
        <div>{children}</div>
      )}
    </details>
  );
}

export function TutorNote({
  child,
  learner,
}: {
  child: Child;
  learner: Learner;
}) {
  const lead = parentObservations(child, learner)[0];
  return (
    <article className={styles.teachingNote} aria-labelledby="tutor-note">
      <div className={styles.noteHeader}>
        <span className={styles.noteMark}>
          <BrandMark size={16} />
        </span>
        <span className={styles.eyebrow}>A NOTE FROM YOUR TUTOR</span>
      </div>
      <h2 id="tutor-note">
        {lead
          ? lead.id.startsWith("fade:")
            ? "More thinking on their own."
            : "A way of teaching that’s working."
          : `Getting to know how ${child.nickname} learns.`}
      </h2>
      <p className={styles.leadText}>
        {lead?.text ??
          "The first few lessons help us see which ideas feel familiar, where support helps, and what to try next."}
      </p>
      {lead && (
        <div className={styles.nextThought}>
          <span>What this means for the next lesson</span>
          <p>{lead.implication}</p>
        </div>
      )}
      {lead && (
        <Disclosure label="See the learning evidence" items={lead.evidence} />
      )}
    </article>
  );
}

export function LearningPicture({
  child,
  learner,
  completedThisWeek,
}: {
  child: Child;
  learner: Learner;
  completedThisWeek: number;
}) {
  const { skills, practiced, secure } = evidenceFor(child, learner);
  return (
    <section className={styles.picture} aria-labelledby="learning-picture">
      <div className={styles.pictureHead}>
        <span className={styles.eyebrow} id="learning-picture">
          THE LEARNING PICTURE
        </span>
        <Link
          className={styles.pill}
          href={`/app/children/${child.id}/learning`}
        >
          Explore subjects and skills <ArrowUpRight size={14} />
        </Link>
      </div>
      <dl className={styles.stats}>
        <div className={styles.statLead}>
          <dt>
            <span className={styles.statLabel}>skills secure or strong</span>
            <span className={styles.statNote}>
              Of {practiced.length} skills practiced so far. We look for
              repeated success without help.
            </span>
          </dt>
          <dd>{secure.length}</dd>
        </div>
        <div>
          <dt>Still developing</dt>
          <dd>{practiced.length - secure.length}</dd>
        </div>
        <div>
          <dt>Not yet explored</dt>
          <dd>{skills.length - practiced.length}</dd>
        </div>
        <div>
          <dt>Completed this week</dt>
          <dd>
            {completedThisWeek}
            <small>{completedThisWeek === 1 ? "session" : "sessions"}</small>
          </dd>
        </div>
      </dl>
    </section>
  );
}

export function SubjectProgress({
  child,
  learner,
}: {
  child: Child;
  learner: Learner;
}) {
  const { skills } = evidenceFor(child, learner);
  const subjects = [...new Set(skills.map((skill) => skill.subject))];
  return (
    <section
      className={styles.section}
      aria-labelledby="subject-progress-title"
    >
      <div className={styles.sectionHeader}>
        <div>
          <span className={styles.eyebrow}>01 / SUBJECTS</span>
          <h2 id="subject-progress-title">Understanding, subject by subject</h2>
        </div>
        <p>Grade {child.grade} skills and earlier foundations practiced.</p>
      </div>
      <div className={styles.list}>
        {subjects.map((subject) => {
          const selected = skills.filter((c) => c.subject === subject);
          const touched = selected.filter(
            (c) => learner.states[c.id]?.evidence.length,
          );
          const mastered = touched.filter((c) =>
            isSecure(parentSkillLevel(learner.states[c.id])),
          );
          const latest = [...touched].sort((a, b) =>
            (learner.states[b.id].lastPracticedAt ?? "").localeCompare(
              learner.states[a.id].lastPracticedAt ?? "",
            ),
          )[0];
          const pct = (n: number) =>
            `${selected.length ? (n / selected.length) * 100 : 0}%`;
          return (
            <Link
              className={styles.subjectRow}
              key={subject}
              data-subject={subject}
              href={`/app/children/${child.id}/learning#${subject.toLowerCase().replaceAll(" ", "-")}`}
            >
              <span className={styles.subjectIcon}>
                <SubjectIcon subject={subject} size={18} />
              </span>
              <div className={styles.subjectName}>
                <h3>{subjectName(subject)}</h3>
                <p>
                  {latest
                    ? `Last practiced: ${latest.name}`
                    : "Ready for a first lesson"}
                </p>
              </div>
              <div className={styles.subjectProgress}>
                <span>
                  {mastered.length} secure{" "}
                  <span>· {touched.length} practiced</span>
                </span>
                <div
                  className={styles.subjectTrack}
                  style={
                    {
                      "--practiced": pct(touched.length),
                      "--secure": pct(mastered.length),
                    } as CSSProperties
                  }
                >
                  <i />
                  <b />
                </div>
                <small>{selected.length} skills in this learning map</small>
              </div>
              <ArrowUpRight size={17} className={styles.rowArrow} />
            </Link>
          );
        })}
      </div>
    </section>
  );
}

export function PracticePicture({ learner }: { learner: Learner }) {
  const days = progressDays(learner);
  const totals = days.reduce(
    (acc, day) => ({
      independent: acc.independent + day.independent,
      assisted: acc.assisted + day.assisted,
      needsPractice: acc.needsPractice + day.needsPractice,
    }),
    { independent: 0, assisted: 0, needsPractice: 0 },
  );
  const max = Math.max(
    1,
    ...days.map((d) => d.independent + d.assisted + d.needsPractice),
  );
  return (
    <section className={`${styles.card} ${styles.independence}`}>
      <span className={styles.eyebrow}>02 / PRACTICE</span>
      <h2>Growing independence</h2>
      <p className={styles.sectionIntro}>
        How much help was needed in the last seven days with recorded practice.
      </p>
      {days.length ? (
        <>
          <div
            className={styles.chart}
            role="img"
            aria-label={days
              .map(
                (d) =>
                  `${d.day}: ${d.independent} correct without help, ${d.assisted} correct with help, ${d.needsPractice} incorrect`,
              )
              .join("; ")}
          >
            {days.map((d) => {
              const total = d.independent + d.assisted + d.needsPractice;
              return (
                <div className={styles.chartDay} key={d.day}>
                  <span>{total}</span>
                  <div className={styles.chartColumn}>
                    <div
                      className={styles.chartStack}
                      style={{ height: `${(total / max) * 100}%` }}
                    >
                      {(
                        ["needsPractice", "assisted", "independent"] as const
                      ).map((kind) => (
                        <i
                          key={kind}
                          className={styles[kind]}
                          style={{
                            height: `${total ? (d[kind] / total) * 100 : 0}%`,
                          }}
                        />
                      ))}
                    </div>
                  </div>
                  <small>
                    {new Date(`${d.day}T12:00:00Z`).toLocaleDateString("en", {
                      month: "short",
                      day: "numeric",
                      timeZone: "UTC",
                    })}
                  </small>
                </div>
              );
            })}
          </div>
          <div className={styles.legend}>
            <span>
              <i className={styles.independent} />
              Without help <b>{totals.independent}</b>
            </span>
            <span>
              <i className={styles.assisted} />
              With help <b>{totals.assisted}</b>
            </span>
            <span>
              <i className={styles.needsPractice} />
              Still practicing <b>{totals.needsPractice}</b>
            </span>
          </div>
          <Disclosure
            label="View recorded counts"
            items={days.map(
              (d) =>
                `${d.day}: ${d.independent} without help, ${d.assisted} with help, ${d.needsPractice} still practicing.`,
            )}
          />
        </>
      ) : (
        <div className={styles.emptyChart}>
          <span>No practice recorded yet</span>
          <p>The first lesson will start this picture.</p>
        </div>
      )}
    </section>
  );
}

export function WorthAnotherLook({
  child,
  learner,
}: {
  child: Child;
  learner: Learner;
}) {
  const { practiced } = evidenceFor(child, learner);
  const needs = practiced
    .filter((skill) =>
      learner.states[skill.id].evidence.slice(-3).some((e) => !e.correct),
    )
    .slice(0, 3);
  return (
    <section className={`${styles.card} ${styles.practiceNext}`}>
      <span className={styles.eyebrow}>03 / LOOKING AHEAD</span>
      <h2>Worth another look</h2>
      <p className={styles.sectionIntro}>
        Small areas to revisit, based on recent responses.
      </p>
      {needs.length ? (
        <ul>
          {needs.map((c) => (
            <li key={c.id} data-subject={c.subject}>
              <span className={styles.tag}>{c.subject}</span>
              <h3>{c.name}</h3>
              <p>A recent response suggests more practice would help.</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.allClear}>
          No recent difficulty recorded. Future lessons will keep checking
          understanding.
        </p>
      )}
      <Link className="text-link" href={`/learn/${child.id}`}>
        Open learning space <ArrowRight size={16} />
      </Link>
    </section>
  );
}

export function TeachingNotes({
  child,
  learner,
}: {
  child: Child;
  learner: Learner;
}) {
  const observations = parentObservations(child, learner);
  if (observations.length <= 1) return null;
  return (
    <section className={styles.section}>
      <div className={styles.sectionHeader}>
        <div>
          <span className={styles.eyebrow}>TEACHING NOTES</span>
          <h2>How teaching is adapting</h2>
        </div>
      </div>
      <div className={styles.list}>
        {observations.slice(1).map((o) => (
          <article className={styles.noteRow} key={o.id}>
            <p>{o.text}</p>
            <span>{o.implication}</span>
            <Disclosure label="Why we say this" items={o.evidence} />
          </article>
        ))}
      </div>
    </section>
  );
}

/** Small row of level marks (one per skill) used in disclosure summaries. */
function LevelMarks({ levels }: { levels: string[] }) {
  return (
    <span className={styles.levelMarks} aria-hidden="true">
      {levels.map((level, i) => (
        <i key={i} className={`level-mark ${levelClass(level)}`} />
      ))}
    </span>
  );
}

export function ParentSkillExplorer({
  child,
  learner,
}: {
  child: Child;
  learner: Learner;
}) {
  const skills = parentSkills(child, learner);
  return (
    <div className="skill-explorer">
      {(["Math", "English", "Science", "Social Studies"] as Subject[]).map(
        (subject) => {
          const selected = skills.filter((c) => c.subject === subject);
          if (!selected.length) return null;
          const levels = selected.map((c) =>
            parentSkillLevel(learner.states[c.id]),
          );
          const secureCount = levels.filter(isSecure).length;
          return (
            <details
              className="skill-subject"
              key={subject}
              id={subject.toLowerCase().replaceAll(" ", "-")}
              data-subject={subject}
              open={subject === "Math"}
            >
              <summary>
                <span className="skill-subject-icon">
                  <SubjectIcon subject={subject} size={20} />
                </span>
                <span className="skill-subject-name">
                  {subjectName(subject)} · {selected.length} skills
                </span>
                <span className="skill-subject-meta">
                  {secureCount} secure or strong
                </span>
                <ChevronRight
                  size={18}
                  className="skill-chevron"
                  aria-hidden="true"
                />
              </summary>
              <div className="skill-domains">
                {[...new Set(selected.map((c) => c.domain))].map((domain) => {
                  const inDomain = selected.filter((c) => c.domain === domain);
                  return (
                    <details className="skill-domain" key={domain}>
                      <summary>
                        <ChevronRight
                          size={15}
                          className="skill-chevron"
                          aria-hidden="true"
                        />
                        {domain}
                        <LevelMarks
                          levels={inDomain.map((c) =>
                            parentSkillLevel(learner.states[c.id]),
                          )}
                        />
                      </summary>
                      <div className="parent-skills">
                        {inDomain.map((c) => {
                          const state = learner.states[c.id],
                            level = parentSkillLevel(state),
                            recent = state?.evidence.slice(-3) ?? [];
                          return (
                            <details className="parent-skill" key={c.id}>
                              <summary>
                                <span>{c.name}</span>
                                <span className={`status ${levelClass(level)}`}>
                                  {level}
                                </span>
                              </summary>
                              <div className="parent-skill-body">
                                <p>{c.description}</p>
                                <dl>
                                  <dt>Last practiced</dt>
                                  <dd>
                                    {state?.lastPracticedAt
                                      ? new Date(
                                          state.lastPracticedAt,
                                        ).toLocaleDateString("en", {
                                          dateStyle: "medium",
                                        })
                                      : "Not yet"}
                                  </dd>
                                  <dt>Recent practice</dt>
                                  <dd>
                                    {recent.length
                                      ? `${recent.filter((e) => e.correct && e.assistance === 0).length} of the last ${recent.length} responses correct without help`
                                      : "No response evidence yet"}
                                  </dd>
                                  <dt>Help needed</dt>
                                  <dd>
                                    {recent.some((e) => e.assistance > 0)
                                      ? "Some recent responses used support"
                                      : recent.length
                                        ? "No help recorded on recent responses"
                                        : "We will check together"}
                                  </dd>
                                  <dt>Likely next step</dt>
                                  <dd>
                                    {level === "Strong" || level === "Secure"
                                      ? "Try a new context and revisit later"
                                      : recent.some((e) => !e.correct)
                                        ? "Check the difficult step and its foundations"
                                        : "Try a fresh example with less help"}
                                  </dd>
                                </dl>
                                {c.prerequisites.length > 0 && (
                                  <p className="parent-skill-foundations">
                                    Builds on{" "}
                                    {c.prerequisites
                                      .map((id) => conceptById[id]?.name)
                                      .join(", ")}
                                    .
                                  </p>
                                )}
                              </div>
                            </details>
                          );
                        })}
                      </div>
                    </details>
                  );
                })}
              </div>
            </details>
          );
        },
      )}
    </div>
  );
}
