"use client";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import {
  BookOpen,
  House,
  Lightbulb,
  History,
  Users,
  Settings,
  ArrowUpRight,
  ChevronsUpDown,
  Menu,
  X,
  type LucideIcon,
} from "lucide-react";
import { ReactNode, useEffect, useState } from "react";
import { Brand } from "./ui";
import { SignOut, api } from "./forms";
import { Child } from "@/lib/types";
import styles from "./parent-shell.module.css";

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  active: boolean;
};

export function ParentShell({
  children,
  profiles,
  selected,
  name,
}: {
  children: ReactNode;
  profiles: Child[];
  selected?: Child;
  name: string;
}) {
  const path = usePathname(),
    router = useRouter(),
    [open, setOpen] = useState(false),
    root = selected ? `/app/children/${selected.id}` : "/app";
  const within = (href: string) => path === href || path.startsWith(`${href}/`);
  const learning: NavItem[] = [
    {
      href: "/app",
      label: "Overview",
      icon: House,
      active: path === "/app" || path === root,
    },
    {
      href: `${root}/learning`,
      label: "Learning journey",
      icon: BookOpen,
      active: within(`${root}/learning`),
    },
    {
      href: `${root}/insights`,
      label: "How Da Vinci adapts",
      icon: Lightbulb,
      active: within(`${root}/insights`),
    },
    {
      href: `${root}/sessions`,
      label: "Session history",
      icon: History,
      active: within(`${root}/sessions`),
    },
  ];
  const family: NavItem[] = [
    {
      href: "/app/children",
      label: "Child profiles",
      icon: Users,
      active: path === "/app/children",
    },
    {
      href: "/app/settings",
      label: "Settings",
      icon: Settings,
      active: path === "/app/settings",
    },
  ];
  useEffect(() => {
    void api("/api/analytics", {
      type: path.endsWith("/insights")
        ? "parent_insight_viewed"
        : "parent_dashboard_viewed",
    }).catch(() => {});
  }, [path]);
  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);
  const link = ({ href, label, icon: Icon, active }: NavItem) => (
    <Link
      key={label}
      href={href}
      onClick={() => setOpen(false)}
      aria-current={active ? "page" : undefined}
    >
      <span className={styles.navIcon}>
        <Icon size={16} strokeWidth={1.8} aria-hidden="true" />
      </span>
      {label}
    </Link>
  );
  return (
    <div className={styles.shell}>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className={styles.mobileBar}>
        <Brand small />
        <button
          aria-label={open ? "Close navigation" : "Open navigation"}
          aria-expanded={open}
          aria-controls="parent-navigation"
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
        id="parent-navigation"
        className={`${styles.sidebar} ${open ? styles.sidebarOpen : ""}`}
      >
        <div className={styles.sidebarBrand}>
          <Brand />
        </div>
        <p className={styles.spaceLabel}>YOUR FAMILY’S SPACE</p>
        {selected && (
          <label className={styles.switcher}>
            <span className={styles.switcherAvatar} aria-hidden="true">
              {selected.nickname[0]}
            </span>
            <span className={styles.switcherText} aria-hidden="true">
              <strong>{selected.nickname}</strong>
              <small>Grade {selected.grade}</small>
            </span>
            <ChevronsUpDown
              size={15}
              className={styles.switcherChevron}
              aria-hidden="true"
            />
            <span className="sr-only">Select child</span>
            <select
              value={selected.id}
              onChange={(e) => {
                setOpen(false);
                router.push(`/app/children/${e.target.value}`);
              }}
            >
              {profiles.map((c) => (
                <option value={c.id} key={c.id}>
                  {c.nickname}
                </option>
              ))}
            </select>
          </label>
        )}
        <nav aria-label="Parent navigation" className={styles.nav}>
          <p className={styles.navLabel}>Learning</p>
          {learning.map(link)}
          <p className={styles.navLabel}>Family</p>
          {family.map(link)}
        </nav>
        <div className={styles.sidebarFoot}>
          <p className={styles.motto}>
            Small steps. <em>Lasting understanding.</em>
          </p>
          <div className={styles.account}>
            <span className={styles.accountAvatar} aria-hidden="true">
              {name[0]}
            </span>
            <span className={styles.accountText}>
              <strong>{name}</strong>
              <small>Parent account</small>
            </span>
          </div>
          <SignOut />
        </div>
      </aside>
      <div className={styles.window}>
        <header className={styles.topbar}>
          <span className={styles.mode}>
            <span className={styles.modeDot} aria-hidden="true" />
            Parent space
          </span>
          <span className={styles.tagline}>A little progress, every day.</span>
          {selected && (
            <Link className={styles.childLink} href={`/learn/${selected.id}`}>
              Go to {selected.nickname}’s space
              <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          )}
        </header>
        <main id="main" className={styles.main}>
          {children}
        </main>
        <footer className={styles.footer}>
          <span>Made for the way they learn.</span>
          <div>
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
          </div>
        </footer>
      </div>
    </div>
  );
}
