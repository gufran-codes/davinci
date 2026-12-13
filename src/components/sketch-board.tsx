"use client";
import { useMemo, type CSSProperties } from "react";
import type { CanvasAction } from "@/lib/teaching/whiteboard";
import { layoutSketch, ringPath } from "@/lib/teaching/sketch-layout";
import styles from "./sketch-board.module.css";

type Draw = Extract<CanvasAction, { type: "drawSketch" }>;
type Mark = Extract<CanvasAction, { type: "markSketch" }>;

/**
 * Paints tutor sketches as pen strokes. Each block is drawn when its sentence
 * starts (the playback clock hides it until then), strokes follow the pen
 * order computed by the layout, and marks circle a part of an earlier block.
 */
export function SketchBoard({
  actions,
  onInspect,
}: {
  actions: CanvasAction[];
  onInspect?: (id: string, part: undefined, question: string) => void;
}) {
  const sketches = actions.filter((a): a is Draw => a.type === "drawSketch");
  const marks = actions.filter((a): a is Mark => a.type === "markSketch");
  if (!sketches.length) return null;
  // Blocks spoken in the same sentence draw one after another, not at once.
  const starts = new Map<string, number>();
  const clock = new Map<number, number>();
  for (const s of sketches) {
    const at = clock.get(s.atWord) ?? 0;
    starts.set(s.id, at);
    clock.set(s.atWord, at + layoutSketch(s.block).duration + 200);
  }
  return (
    <div className={styles.board} data-sketch-board>
      {sketches.map((s) => (
        <SketchBlockView
          key={s.id}
          action={s}
          start={starts.get(s.id)!}
          marks={marks.filter((m) => m.targetId === s.id)}
          onInspect={onInspect}
        />
      ))}
    </div>
  );
}

function SketchBlockView({
  action,
  start,
  marks,
  onInspect,
}: {
  action: Draw;
  start: number;
  marks: Mark[];
  onInspect?: (id: string, part: undefined, question: string) => void;
}) {
  const layout = useMemo(() => layoutSketch(action.block), [action.block]);
  return (
    <figure className={styles.block} data-sketch={action.block.kind}>
      <svg
        role="img"
        aria-label={layout.label}
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        className={styles.canvas}
      >
        {layout.primitives.map((p, i) => {
          const timing = {
            "--d": `${start + p.delay}ms`,
            "--t": `${p.kind === "stroke" ? p.duration : 260}ms`,
          } as CSSProperties;
          if (p.kind === "stroke")
            return (
              <path
                key={i}
                d={p.d}
                transform={p.transform}
                pathLength={1}
                className={`${styles.stroke} ${styles[p.tone]} ${p.dashed ? styles.dashed : ""}`}
                style={p.width ? { ...timing, strokeWidth: p.width } : timing}
              />
            );
          if (p.kind === "fill")
            return (
              <path
                key={i}
                d={p.d}
                className={`${styles.fill} ${styles[`${p.tone}Fill`]}`}
                style={timing}
              />
            );
          return (
            <text
              key={i}
              x={p.x}
              y={p.y}
              fontSize={p.size}
              className={`${styles.symbol} ${styles[p.tone]}`}
              style={timing}
            >
              {p.text}
            </text>
          );
        })}
        {marks.map((m) => {
          const box = layout.items[m.item];
          return box ? (
            <path
              key={m.id}
              d={ringPath(box)}
              pathLength={1}
              className={`${styles.stroke} ${styles.mark} ${styles.ring}`}
              style={{ "--d": "0ms", "--t": "520ms" } as CSSProperties}
            />
          ) : null;
        })}
      </svg>
      {onInspect && (
        <button
          className={styles.ask}
          onClick={() =>
            onInspect(
              action.id,
              undefined,
              "Can you explain this drawing on the whiteboard?",
            )
          }
        >
          Ask about this drawing
        </button>
      )}
    </figure>
  );
}
