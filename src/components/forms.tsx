"use client";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Calculator,
  Check,
  FlaskConical,
  Globe2,
  LoaderCircle,
  LogOut,
  Plus,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import parentForms from "./parent-settings.module.css";
const subjectIcons = {
  Math: Calculator,
  English: BookOpen,
  Science: FlaskConical,
  "Social Studies": Globe2,
};
export async function api<T = Record<string, unknown>>(
  url: string,
  data?: unknown,
  method = "POST",
): Promise<T> {
  const response = await fetch(url, {
    method,
    headers:
      data instanceof FormData ? {} : { "Content-Type": "application/json" },
    body:
      data instanceof FormData
        ? data
        : data === undefined
          ? undefined
          : JSON.stringify(data),
  });
  const result = await response.json();
  if (!response.ok) {
    if (response.status === 401 && url !== "/api/auth/login")
      window.location.replace(new URL("/login", window.location.origin).href);
    throw new Error(result.error ?? "Something went wrong. Try again.");
  }
  return result as T;
}
export function AuthForm({ signup, demo }: { signup: boolean; demo: boolean }) {
  const router = useRouter(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const data = Object.fromEntries(new FormData(e.currentTarget));
    try {
      await api(`/api/auth/${signup ? "signup" : "login"}`, data);
      router.push("/app");
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function openDemo() {
    setBusy(true);
    try {
      await api("/api/auth/demo", {});
      router.push("/app");
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <>
      <form onSubmit={submit} className="form-stack">
        {signup && (
          <label>
            Your first name
            <input
              name="name"
              autoComplete="given-name"
              maxLength={40}
              required
              placeholder="Alex"
            />
          </label>
        )}
        <label>
          Email address
          <input
            type="email"
            name="email"
            autoComplete="email"
            required
            placeholder="you@example.com"
          />
        </label>
        <label>
          Password
          <input
            type="password"
            name="password"
            autoComplete={signup ? "new-password" : "current-password"}
            minLength={10}
            maxLength={128}
            required
            placeholder={signup ? "At least 10 characters" : "Your password"}
          />
        </label>
        {signup && (
          <label className="check-label">
            <input type="checkbox" required />
            I’m a parent or guardian, and agree to the{" "}
            <Link href="/terms">Terms</Link> and{" "}
            <Link href="/privacy">Privacy notice</Link>.
          </label>
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <button className="button" disabled={busy}>
          {busy ? (
            <LoaderCircle className="spin" size={18} />
          ) : (
            <>
              {signup ? "Create your account" : "Welcome back"}
              <ArrowRight size={18} />
            </>
          )}
        </button>
      </form>
      <p className="auth-switch">
        {signup ? "Already part of Da Vinci?" : "New to Da Vinci?"}{" "}
        <Link href={signup ? "/login" : "/signup"}>
          {signup ? "Sign in" : "Create an account"}
        </Link>
      </p>
      {demo && (
        <button
          className="button secondary full"
          disabled={busy}
          onClick={openDemo}
        >
          Explore with a demo family <ArrowRight size={17} />
        </button>
      )}
    </>
  );
}
export function SignOut() {
  const router = useRouter();
  const [error, setError] = useState("");
  return (
    <>
      <button
        className="nav-signout"
        onClick={async () => {
          try {
            await api("/api/auth/logout", {});
            router.push("/login");
            router.refresh();
          } catch (e) {
            setError((e as Error).message);
          }
        }}
      >
        <LogOut size={16} aria-hidden="true" />
        Sign out
      </button>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </>
  );
}
export function ChildForm() {
  const router = useRouter(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [grade, setGrade] = useState(4);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const f = new FormData(e.currentTarget);
    try {
      const { child } = await api<{ child: { id: string } }>("/api/children", {
        nickname: f.get("nickname"),
        age: Number(f.get("age")),
        grade: Number(f.get("grade")),
        goal: f.get("goal"),
        subjects: f.getAll("subjects"),
      });
      router.push(`/learn/${child.id}`);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <form className={`form-stack ${parentForms.onboard}`} onSubmit={submit}>
      <label className={parentForms.stackField}>
        What should we call your child?
        <input
          name="nickname"
          required
          maxLength={24}
          placeholder="A nickname is perfect"
          autoComplete="off"
        />
      </label>
      <div className={parentForms.pair}>
        <label className={parentForms.stackField}>
          Age
          <select name="age" defaultValue="9">
            {Array.from({ length: 11 }, (_, i) => i + 6).map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label className={parentForms.stackField}>
          <span>
            <span className={parentForms.step}>1</span> Choose their grade
          </span>
          <select
            name="grade"
            value={grade}
            onChange={(event) => setGrade(Number(event.target.value))}
          >
            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                Grade {n}
              </option>
            ))}
          </select>
        </label>
      </div>
      {grade > 5 && (
        <p className={parentForms.formNote}>
          Grade {grade} includes US standards-referenced practice in all four
          subjects. This growing lesson collection is pending educator review.
        </p>
      )}
      <fieldset className={parentForms.chips}>
        <legend>
          <span className={parentForms.step}>2</span> Choose Grade {grade}{" "}
          subjects
        </legend>
        <p className={parentForms.formNote}>
          Da Vinci will stay within this grade for new learning and can revisit
          earlier foundations when needed.
        </p>
        <div className={parentForms.chipGrid}>
          {(["Math", "English", "Science", "Social Studies"] as const).map(
            (subject) => {
              const Icon = subjectIcons[subject];
              return (
                <label
                  className={parentForms.chip}
                  key={subject}
                  data-subject={subject}
                >
                  <input
                    type="checkbox"
                    name="subjects"
                    value={subject}
                    defaultChecked={subject === "Math"}
                  />
                  <span className={parentForms.rowTile}>
                    <Icon size={15} strokeWidth={1.7} aria-hidden="true" />
                  </span>
                  {subject}
                  <Check
                    size={15}
                    className={parentForms.chipCheck}
                    aria-hidden="true"
                  />
                </label>
              );
            },
          )}
        </div>
      </fieldset>
      <label className={parentForms.stackField}>
        What would you most like help with?
        <select name="goal">
          {[
            "Fill learning gaps",
            "Improve confidence",
            "Stay on grade level",
            "Get ahead",
            "Help with schoolwork",
            "Reduce homework frustration",
          ].map((goal) => (
            <option key={goal}>{goal}</option>
          ))}
        </select>
      </label>
      <p className={parentForms.privacyNote}>
        <ShieldCheck size={15} aria-hidden="true" />
        No child email, full name, or date of birth needed.
      </p>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <button disabled={busy} className="button large-button">
        {busy ? (
          "Creating a little space to learn…"
        ) : (
          <>
            Create child profile
            <Plus size={18} />
          </>
        )}
      </button>
    </form>
  );
}
export function DeleteAccount() {
  const [confirm, setConfirm] = useState(false),
    [error, setError] = useState("");
  return (
    <div className={parentForms.deleteAccount}>
      {confirm ? (
        <div className={parentForms.confirm}>
          <p>
            This permanently removes your account, child profiles, photos, and
            learning history.
          </p>
          <div className={parentForms.confirmActions}>
            <button
              className="button danger"
              onClick={async () => {
                try {
                  await api("/api/account", undefined, "DELETE");
                  window.location.replace(
                    new URL("/", window.location.origin).href,
                  );
                } catch (e) {
                  setError((e as Error).message);
                }
              }}
            >
              Permanently delete my account
            </button>
            <button
              className="button secondary"
              onClick={() => setConfirm(false)}
            >
              Keep account
            </button>
          </div>
        </div>
      ) : (
        <button
          className="text-button danger-text"
          onClick={() => setConfirm(true)}
        >
          <Trash2 size={15} aria-hidden="true" />
          Delete account and all family data
        </button>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </div>
  );
}
