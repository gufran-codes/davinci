import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Brand } from "./ui";

export interface LegalSection {
  id: string;
  title: string;
  body: ReactNode;
  callout?: boolean;
}

/** Shared frame for the privacy notice and terms: calm, readable, navigable. */
export function LegalPage({
  eyebrow,
  title,
  lead,
  sections,
  other,
}: {
  eyebrow: string;
  title: string;
  lead: ReactNode;
  sections: LegalSection[];
  other: { href: string; label: string };
}) {
  return (
    <div className="legal-page">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="legal-header">
        <Brand small />
        <Link className="legal-back" href="/">
          <ArrowLeft size={15} aria-hidden="true" />
          Back to home
        </Link>
      </header>
      <main className="legal" id="main">
        <div className="legal-hero">
          <p className="eyebrow">{eyebrow}</p>
          <h1>{title}</h1>
          <div className="legal-lead">{lead}</div>
        </div>
        <div className="legal-grid">
          <nav className="legal-toc" aria-label="On this page">
            <p>On this page</p>
            <ol>
              {sections.map((section) => (
                <li key={section.id}>
                  <a href={`#${section.id}`}>{section.title}</a>
                </li>
              ))}
            </ol>
          </nav>
          <article className="legal-body">
            {sections.map((section) => (
              <section
                key={section.id}
                id={section.id}
                aria-labelledby={`${section.id}-title`}
                className={section.callout ? "legal-callout" : undefined}
              >
                <h2 id={`${section.id}-title`}>{section.title}</h2>
                {section.body}
              </section>
            ))}
          </article>
        </div>
      </main>
      <footer className="legal-footer">
        <span>A tutor that learns how to teach each child.</span>
        <Link href={other.href}>{other.label}</Link>
      </footer>
    </div>
  );
}
