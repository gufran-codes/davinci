"use client";
import { useState } from "react";
import { api } from "./forms";
import type { LearningControls } from "../server/learning-controls";
import styles from "./parent-settings.module.css";
export function LearningControlsForm({
  childId,
  initial,
}: {
  childId: string;
  initial: LearningControls;
}) {
  const [value, setValue] = useState(initial),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <section className={styles.formCard}>
      <div className={styles.formHead}>
        <h2>Learning controls</h2>
        <p>
          When answer reveal is delayed, Da Vinci first uses hints, alternate
          explanations, and prerequisite support to help your child solve
          independently.
        </p>
      </div>
      <form
        className={styles.formBody}
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await api(`/api/children/${childId}/controls`, value);
            setMessage("Learning controls saved.");
          } catch (e) {
            setMessage((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label className={styles.field}>
          <span>Correct answer access</span>
          <select
            value={value.policy}
            onChange={(e) =>
              setValue({
                ...value,
                policy: e.target.value as LearningControls["policy"],
              })
            }
          >
            <option value="immediate">Allow anytime</option>
            <option value="after_attempts">Allow after attempts</option>
            <option value="disabled">Never reveal answers</option>
          </select>
        </label>
        {value.policy === "after_attempts" && (
          <label className={styles.field}>
            <span>Attempts before showing the answer</span>
            <select
              value={value.minimumAttempts}
              onChange={(e) =>
                setValue({ ...value, minimumAttempts: Number(e.target.value) })
              }
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? "attempt" : "attempts"}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className={styles.formFoot}>
          <p role="status" className={styles.formStatus}>
            {message}
          </p>
          <button className="button" disabled={busy}>
            Save learning controls
          </button>
        </div>
      </form>
    </section>
  );
}
