"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { Child, Subject } from "@/lib/types";
import { api } from "./forms";
import { SubjectIcon } from "./student-shell";
import styles from "./parent-settings.module.css";
export function ChildPreferences({ child }: { child: Child }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    const data = new FormData(event.currentTarget);
    try {
      await api(
        `/api/children/${child.id}`,
        { grade: Number(data.get("grade")), subjects: data.getAll("subjects") },
        "PATCH",
      );
      setMessage(
        "Learning settings saved. Past progress is kept; your next lesson uses these choices.",
      );
      router.refresh();
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className={styles.formCard}
      onSubmit={save}
      aria-label={`${child.nickname} learning settings`}
    >
      <div className={styles.formHead}>
        <h3>Learning settings for {child.nickname}</h3>
      </div>
      <label className={styles.field}>
        <span>Current grade</span>
        <select name="grade" defaultValue={child.grade}>
          {Array.from({ length: 10 }, (_, i) => i + 1).map((g) => (
            <option key={g} value={g}>
              Grade {g}
            </option>
          ))}
        </select>
      </label>
      <fieldset className={styles.toggles}>
        <legend>Enabled subjects</legend>
        {(["Math", "English", "Science", "Social Studies"] as Subject[]).map(
          (subject) => (
            <label
              className={styles.toggleRow}
              key={subject}
              data-subject={subject}
            >
              <span className={styles.rowTile}>
                <SubjectIcon subject={subject} size={15} />
              </span>
              <span className={styles.toggleText}>
                {subject === "English" ? "English Language Arts" : subject}
              </span>
              <input
                type="checkbox"
                className={styles.switch}
                name="subjects"
                value={subject}
                defaultChecked={child.subjects?.includes(subject)}
              />
            </label>
          ),
        )}
      </fieldset>
      <p className={styles.formNote}>
        Grades 6–10 include draft US standards-based practice, with further
        coverage and educator review still in progress. Existing lessons can be
        finished. Earlier learning and prerequisite review are preserved.
      </p>
      {error && (
        <p role="alert" className={`error ${styles.formMessage}`}>
          {error}
        </p>
      )}
      {message && (
        <p role="status" className={styles.formStatus}>
          {message}
        </p>
      )}
      <div className={styles.formFoot}>
        <button className="button" disabled={busy}>
          {busy ? "Saving…" : "Save grade and subjects"}
        </button>
      </div>
    </form>
  );
}
