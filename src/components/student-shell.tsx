"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  House,
  BookOpen,
  Calculator,
  FlaskConical,
  Globe2,
  History,
  Files,
  CalendarDays,
  SlidersHorizontal,
  ArrowUpRight,
  Menu,
  X,
  type LucideIcon,
} from "lucide-react";
import { Brand } from "./ui";
import type { Subject } from "@/lib/types";
import { studentSubjects } from "@/lib/student-space";
import styles from "./studio.module.css";

const icons = {
  Math: Calculator,
  English: BookOpen,
  Science: FlaskConical,
  "Social Studies": Globe2,
};
export function SubjectIcon({
  subject,
  size = 24,
}: {
  subject: Subject;
  size?: number;
}) {
  const Icon = icons[subject];
  return <Icon size={size} strokeWidth={1.6} aria-hidden="true" />;
}

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  subject?: Subject;
};

export function StudentShell({
  child,
  children,
}: {
  child: { id: string; nickname: string; grade: number; subjects?: Subject[] };
  children: ReactNode;
}) {
  const pathname = usePathname(),
    [open, setOpen] = useState(false);
  const root = `/learn/${child.id}`,
    inLesson = pathname === `${root}/session`;
  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);
  const learn: NavItem[] = [
    { href: root, label: "My learning", icon: House },
    ...studentSubjects
      .filter((s) => (child.subjects ?? ["Math"]).includes(s.subject))
      .map((s) => ({
        href: `${root}/subjects/${s.slug}`,
        label: s.subject,
        icon: icons[s.subject],
        subject: s.subject,
      })),
  ];
  const library: NavItem[] = [
    { href: `${root}/schedule`, label: "Study schedule", icon: CalendarDays },
    { href: `${root}/sessions`, label: "Past sessions", icon: History },
    { href: `${root}/uploads`, label: "My materials", icon: Files },
    {
      href: `${root}/settings`,
      label: "Grade & subjects",
      icon: SlidersHorizontal,
    },
  ];
  const current = (href: string) =>
    pathname === href || (href !== root && pathname.startsWith(`${href}/`))
      ? "page"
      : undefined;
  const link = ({ href, label, icon: Icon, subject }: NavItem) => (
    <Link
      key={href}
      href={href}
      onClick={() => setOpen(false)}
      aria-current={current(href)}
      data-subject={subject}
    >
      <span className={styles.navIcon}>
        <Icon size={16} strokeWidth={1.8} aria-hidden="true" />
      </span>
      {label}
    </Link>
  );
  return (
    <div className={`${styles.shell} ${inLesson ? styles.lessonShell : ""}`}>
      <a className="skip-link" href="#student-main">
        Skip to learning
      </a>
      <header className={styles.mobileBar}>
        <Brand small />
        <button
          aria-label={open ? "Close navigation" : "Open navigation"}
          aria-expanded={open}
          aria-controls="student-navigation"
          onClick={() => setOpen(!open)}
        >
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>
      </header>
      <div
        className={`${styles.scrim} ${open ? styles.scrimOpen : ""}`}
        onClick={() => setOpen(false)}
        aria-hidden="true"
      />
      <aside
        id="student-navigation"
        className={`${styles.sidebar} ${open ? styles.sidebarOpen : ""}`}
      >
        <div className={styles.sidebarBrand}>
          <Brand />
        </div>
        <Link
          href={`${root}/settings`}
          onClick={() => setOpen(false)}
          className={styles.profile}
        >
          <span className={styles.profileAvatar}>{child.nickname[0]}</span>
          <span className={styles.profileText}>
            <strong>{child.nickname}</strong>
            <small>Grade {child.grade}</small>
          </span>
        </Link>
        <nav aria-label="Student navigation" className={styles.nav}>
          <p className={styles.navLabel}>Learn</p>
          {learn.map(link)}
          <p className={styles.navLabel}>Your space</p>
          {library.map(link)}
        </nav>
        <div className={styles.sidebarFoot}>
          <p className={styles.motto}>
            A tutor that learns <em>how to teach you.</em>
          </p>
          <Link
            href={`/app/children/${child.id}`}
            className={styles.parentLink}
          >
            Parent space <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </aside>
      <main id="student-main" className={styles.main}>
        {children}
      </main>
    </div>
  );
}
