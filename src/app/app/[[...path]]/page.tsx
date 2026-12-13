import { ChildPreferences } from "@/components/child-preferences";
import { LearningControlsForm } from "@/components/learning-controls";
import { controlsFor } from "@/server/learning-controls";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Plus, ArrowRight, Shield, Download, Sparkles } from "lucide-react";
import { pageUser } from "@/server/auth";
import {
  childrenFor,
  ownedChild,
  learnerFor,
  sessionsFor,
  now,
} from "@/server/repository";
import { ParentShell } from "@/components/parent-shell";
import {
  Dashboard,
  Insights,
  LearningJourney,
  ParentHeader,
  SessionHistory,
} from "@/components/parent-content";
import { ChildForm, DeleteAccount } from "@/components/forms";
import { ButtonLink } from "@/components/ui";
import { SubjectIcon } from "@/components/student-shell";
import { SubjectArt } from "@/components/subject-art";
import type { Subject } from "@/lib/types";
import report from "@/components/parent-progress.module.css";
import settings from "@/components/parent-settings.module.css";
export const dynamic = "force-dynamic";
const artSubjects: Subject[] = ["Math", "English", "Science", "Social Studies"];
export default async function ParentPage({
  params,
}: {
  params: Promise<{ path?: string[] }>;
}) {
  const user = await pageUser(),
    path = (await params).path ?? [],
    children = childrenFor(user.id);
  let child = children[0];
  if (path[0] === "children" && path[1] && path[1] !== "new") {
    try {
      child = ownedChild(user.id, path[1]);
    } catch {
      notFound();
    }
  }
  let content;
  if (path[0] === "settings")
    content = (
      <div className={settings.page}>
        <ParentHeader
          eyebrow="YOUR FAMILY, YOUR CHOICE"
          title="A little housekeeping."
          description="Your account and the information you choose to share."
        />
        <section className={settings.group} aria-labelledby="account-title">
          <h2 id="account-title" className={settings.groupTitle}>
            Your account
          </h2>
          <dl className={settings.inset}>
            <div className={settings.row}>
              <dt>Name</dt>
              <dd>{user.name}</dd>
            </div>
            <div className={settings.row}>
              <dt>Email</dt>
              <dd>{user.email}</dd>
            </div>
            <div className={settings.row}>
              <dt>Learning</dt>
              <dd>
                Grades 1–10 profiles · Math, English, Science, Social Studies.
                Grades 6–10 teaching content is being prepared.
              </dd>
            </div>
          </dl>
        </section>
        {children.map((c) => (
          <section
            key={c.id}
            className={settings.group}
            aria-labelledby={`child-${c.id}`}
          >
            <h2 id={`child-${c.id}`} className={settings.childTitle}>
              <span className={settings.childAvatar} aria-hidden="true">
                {c.nickname[0]}
              </span>
              {c.nickname} · Grade {c.grade}
            </h2>
            <div className={settings.childForms}>
              <ChildPreferences child={c} />
              <LearningControlsForm
                childId={c.id}
                initial={controlsFor(c.id)}
              />
            </div>
          </section>
        ))}
        <section className={settings.group} aria-labelledby="family-data">
          <h2 id="family-data" className={settings.groupTitle}>
            Your family’s information
          </h2>
          <div className={settings.inset}>
            <div className={settings.privacy}>
              <span className={settings.rowIcon}>
                <Shield size={17} aria-hidden="true" />
              </span>
              <p>
                Learning records stay with your account. Homework photos are
                private. You can export your learning history or remove all your
                data below.
              </p>
            </div>
            <div className={settings.actionRow}>
              <a
                className="button secondary"
                href="/api/account/export"
                download
              >
                <Download size={16} />
                Export learning history
              </a>
            </div>
            <div className={settings.actionRow}>
              <DeleteAccount />
            </div>
          </div>
        </section>
      </div>
    );
  else if (path[0] === "children" && path.length === 1)
    content = (
      <div className={report.report}>
        <ParentHeader
          eyebrow="EVERY CHILD, THEIR OWN PATH"
          title="Your little learners."
          description="Different starting points. A thoughtful approach for each."
          action={
            <ButtonLink href="/app/children/new">
              <Plus size={17} />
              Add a child
            </ButtonLink>
          }
        />
        <div className={report.profileGrid}>
          {children.map((c) => (
            <Link
              key={c.id}
              href={`/app/children/${c.id}`}
              className={report.profileCard}
            >
              <span className={report.profileAvatar} aria-hidden="true">
                {c.nickname[0]}
              </span>
              <h2>{c.nickname}</h2>
              <p>
                Age {c.age} · Grade {c.grade}
              </p>
              <span className={report.goal}>{c.goal}</span>
              <span className={report.profileSubjects} aria-hidden="true">
                {(c.subjects ?? ["Math"]).map((subject) => (
                  <span
                    key={subject}
                    data-subject={subject}
                    className={report.miniIcon}
                  >
                    <SubjectIcon subject={subject} size={14} />
                  </span>
                ))}
              </span>
              <span className="text-link">
                See their learning
                <ArrowRight size={16} />
              </span>
            </Link>
          ))}
        </div>
        {!children.length && (
          <section className={`${report.card} ${report.formCard}`}>
            <ChildForm />
          </section>
        )}
      </div>
    );
  else if (path[1] === "new" || !child)
    content = (
      <div className={report.report}>
        <ParentHeader
          eyebrow="A PERSONAL PLACE TO BEGIN"
          title="Meet your little learner."
          description="A few details help us find the right starting point."
        />
        <div className={report.onboarding}>
          <section className={`${report.card} ${report.formCard}`}>
            <ChildForm />
          </section>
          <div className={report.onboardingArt} aria-hidden="true">
            {artSubjects.map((subject) => (
              <span key={subject} data-subject={subject}>
                <SubjectArt subject={subject} />
              </span>
            ))}
            <Sparkles size={18} className={report.onboardingSpark} />
          </div>
        </div>
      </div>
    );
  else {
    const learner = learnerFor(child.id),
      sessions = sessionsFor(child.id),
      tab = path[2];
    if (!path.length || path.length === 2)
      content = (
        <Dashboard
          child={child}
          learner={learner}
          sessions={sessions}
          now={Date.parse(now())}
        />
      );
    else if (tab === "learning")
      content = <LearningJourney child={child} learner={learner} />;
    else if (tab === "insights")
      content = <Insights child={child} learner={learner} />;
    else if (tab === "sessions")
      content = (
        <SessionHistory child={child} sessions={sessions} detail={path[3]} />
      );
    else redirect("/app");
  }
  return (
    <ParentShell profiles={children} selected={child} name={user.name}>
      {user.email.endsWith("@primer.local") && (
        <p className={report.demoBanner}>
          <Sparkles size={14} aria-hidden="true" />
          <span>
            <strong>Demo family</strong> · Starting learning records are
            illustrative. New sessions record your actual interactions.
          </span>
        </p>
      )}
      {content}
    </ParentShell>
  );
}
