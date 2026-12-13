import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Brand, BrandMark } from "./ui";
import { AuthForm } from "./forms";

const steps = [
  ["Create your parent account", "Just an email and a password."],
  [
    "Add your child",
    "A nickname, grade, and subjects. Children don’t need an email.",
  ],
  [
    "Find their starting point",
    "A few friendly questions show where to begin.",
  ],
];

export function AuthPage({ signup }: { signup: boolean }) {
  return (
    <div className="auth-layout">
      <aside className="auth-story" aria-label="About Da Vinci">
        <AuthGeometry />
        <div className="auth-story-top">
          <Brand />
        </div>
        <div className="auth-story-body">
          <p className="auth-kicker">
            {signup ? "A good place to begin" : "Their own way to understand"}
          </p>
          <p className="auth-display">
            Every mind has a little <em>magic.</em>
          </p>
          <p className="auth-lede">
            A thoughtful place to find it. One small discovery at a time.
          </p>
          {signup ? (
            <ol className="auth-steps">
              {steps.map(([title, text], i) => (
                <li key={title}>
                  <span aria-hidden="true">{i + 1}</span>
                  <div>
                    <strong>{title}</strong>
                    {text}
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <figure className="auth-glimpse">
              <div className="auth-glimpse-head">
                <span className="auth-glimpse-mark" aria-hidden="true">
                  <BrandMark size={14} />
                </span>
                Da Vinci
                <span className="auth-glimpse-tag">From a lesson</span>
              </div>
              <blockquote>
                “You already know how to split a whole in half. What happens if
                we split each half again?”
              </blockquote>
              <svg
                className="auth-glimpse-art"
                viewBox="0 0 220 64"
                fill="none"
                aria-hidden="true"
              >
                <g transform="translate(40 32)">
                  <path d="M0 0V-26A26 26 0 0 1 0 26Z" fill="currentColor" />
                  <circle r="26" stroke="currentColor" strokeWidth="1.6" />
                  <path d="M0-26V26" stroke="currentColor" strokeWidth="1.6" />
                </g>
                <path
                  d="M84 32h46m-8-7 8 7-8 7"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity="0.6"
                />
                <g transform="translate(176 32)">
                  <path
                    d="M0 0V-26A26 26 0 0 1 0 26Z"
                    fill="currentColor"
                    opacity="0.85"
                  />
                  <circle r="26" stroke="currentColor" strokeWidth="1.6" />
                  <path
                    d="M0-26V26M-26 0H26"
                    stroke="currentColor"
                    strokeWidth="1.6"
                  />
                </g>
              </svg>
            </figure>
          )}
        </div>
        <div className="auth-story-foot">
          <span>A tutor that learns how to teach your child.</span>
          <span className="auth-story-links">
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
          </span>
        </div>
      </aside>

      <main className="auth-main">
        <Link className="auth-back" href="/">
          <ArrowLeft size={15} aria-hidden="true" />
          Home
        </Link>
        <div className={`auth-card${signup ? " auth-card-signup" : ""}`}>
          <span className="auth-card-mark" aria-hidden="true">
            <BrandMark size={20} />
          </span>
          <p className="eyebrow">
            {signup ? "Create your space" : "Hello again"}
          </p>
          <h1>
            {signup ? (
              <>
                A little learning.
                <br />A lot of possibility.
              </>
            ) : (
              "Welcome back."
            )}
          </h1>
          <p className="auth-intro">
            {signup
              ? "Create your parent account. We’ll take it one step at a time."
              : "Your family’s learning is right where you left it."}
          </p>
          <AuthForm
            signup={signup}
            demo={process.env.NODE_ENV === "development"}
          />
        </div>
        <p className="auth-fineprint">
          For parents and guardians. Children learn inside a space you set up.
        </p>
      </main>
    </div>
  );
}

function AuthGeometry() {
  return (
    <svg
      className="auth-geometry"
      viewBox="0 0 600 900"
      fill="none"
      stroke="currentColor"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <circle cx="470" cy="250" r="300" opacity="0.1" />
      <circle cx="470" cy="250" r="220" opacity="0.14" />
      <circle cx="470" cy="250" r="140" opacity="0.1" />
      <path d="M470 -60v620M150 250h640" opacity="0.08" />
      <path
        d="M250 250a220 220 0 0 1 375.6-155.6"
        strokeWidth="2"
        opacity="0.45"
        strokeLinecap="round"
      />
      <circle cx="625" cy="94" r="5" fill="currentColor" opacity="0.6" />
      <ellipse
        cx="120"
        cy="760"
        rx="220"
        ry="80"
        opacity="0.1"
        transform="rotate(-24 120 760)"
      />
      <ellipse
        cx="120"
        cy="760"
        rx="220"
        ry="80"
        opacity="0.08"
        transform="rotate(36 120 760)"
      />
    </svg>
  );
}
