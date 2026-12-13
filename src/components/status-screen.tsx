import type { ReactNode } from "react";
import { Brand } from "./ui";

/** Not-found and error states: a calm card with notebook geometry. */
export function StatusScreen({
  code,
  title,
  text,
  children,
}: {
  code?: string;
  title: string;
  text: string;
  children: ReactNode;
}) {
  return (
    <div className="status-page">
      <header className="status-header">
        <Brand small />
      </header>
      <main className="status-main">
        <div className="status-card">
          <svg
            className="status-art"
            viewBox="0 0 200 140"
            fill="none"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <circle cx="100" cy="74" r="52" className="status-faint" />
            <path d="M100 14v120M40 74h120" className="status-faint" />
            <path d="M48 74a52 52 0 0 1 52-52" className="status-arc" />
            <path
              d="M100 22c22-6 44 0 56 14"
              className="status-trail"
              strokeDasharray="0.1 6"
            />
            <circle cx="100" cy="22" r="3" className="status-node" />
            <circle cx="162" cy="40" r="6" className="status-wander" />
            {code && (
              <text x="100" y="84" textAnchor="middle" className="status-code">
                {code}
              </text>
            )}
          </svg>
          <h1>{title}</h1>
          <p>{text}</p>
          <div className="status-actions">{children}</div>
        </div>
      </main>
    </div>
  );
}
