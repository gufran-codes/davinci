"use client";
import type { CanvasAction } from "@/lib/teaching/whiteboard";
import type { InspectVisual } from "@/lib/teaching/visual-reference";
import styles from "./teaching-transformations.module.css";

export function TeachingTransformations({
  actions,
  onInspect,
}: {
  actions: CanvasAction[];
  onInspect?: InspectVisual;
}) {
  const frames = actions.filter(
    (a) =>
      a.type === "showFractionPartition" || a.type === "showBalanceEquation",
  );
  return (
    <>
      {[...new Set(frames.map((a) => a.sceneId))].map((id) => {
        const a = frames.findLast((a) => a.sceneId === id)!;
        if (a.type === "showFractionPartition") {
          const split = a.stage !== "whole",
            n = a.numerator,
            d = a.denominator,
            factor = a.factor;
          return (
            <figure
              key={id}
              className={styles.scene}
              data-transformation="fraction"
              data-stage={a.stage}
            >
              <figcaption>Same whole. Smaller pieces.</figcaption>
              <p className={styles.context}>The colored amount stays fixed.</p>
              <svg
                viewBox="0 0 420 150"
                role="img"
                aria-label={
                  split
                    ? `${n}/${d} partitioned into ${n * factor}/${d * factor}; unchanged colored area`
                    : `${n} of ${d} equal parts colored`
                }
              >
                <rect
                  x="10"
                  y="20"
                  width="400"
                  height="84"
                  rx="2"
                  fill="#f1f0e8"
                />
                <rect
                  data-colored-region
                  x="10"
                  y="20"
                  width={(400 * n) / d}
                  height="84"
                  fill="#83a47c"
                />
                {Array.from({ length: d - 1 }, (_, i) => (
                  <path
                    key={`original-${i}`}
                    d={`M${10 + (400 * (i + 1)) / d},20 v84`}
                    className={styles.originalLine}
                  />
                ))}
                {split &&
                  Array.from({ length: d * factor - 1 }, (_, i) =>
                    i % factor === factor - 1 ? null : (
                      <path
                        key={`split-${i}`}
                        data-partition-line
                        pathLength="1"
                        d={`M${10 + (400 * (i + 1)) / (d * factor)},20 v84`}
                        className={styles.partitionLine}
                        style={{ animationDelay: `${(i % factor) * 80}ms` }}
                      />
                    ),
                  )}
                {a.stage === "count" &&
                  d * factor <= 16 &&
                  Array.from({ length: n * factor }, (_, i) => (
                    <text
                      key={`count-${i}`}
                      data-piece-count
                      x={10 + (400 * (i + 0.5)) / (d * factor)}
                      y="70"
                      textAnchor="middle"
                    >
                      {i + 1}
                    </text>
                  ))}
                <rect
                  x="10"
                  y="20"
                  width="400"
                  height="84"
                  rx="2"
                  fill="none"
                  stroke="#315744"
                  strokeWidth="2"
                />
                <text x="210" y="139" textAnchor="middle">
                  {split
                    ? `${n * factor} colored pieces out of ${d * factor}`
                    : `${n} colored ${n === 1 ? "piece" : "pieces"} out of ${d}`}
                </text>
              </svg>
              {a.stage === "count" && (
                <p key="count" className={styles.relationship}>
                  {n}/{d} = {n * factor}/{d * factor}
                  <span>Both counts × {factor} · no area added or removed</span>
                </p>
              )}
              <div className={styles.controls}>
                <button
                  onClick={() =>
                    onInspect?.(
                      a.id,
                      "whole",
                      "Why does the colored amount stay the same?",
                    )
                  }
                >
                  Ask about the colored amount
                </button>
                {split && (
                  <button
                    onClick={() =>
                      onInspect?.(a.id, "pieces", "Why did both counts change?")
                    }
                  >
                    Why did both counts change?
                  </button>
                )}
                <button
                  onClick={() =>
                    onInspect?.(
                      a.id,
                      "whole",
                      "Show me a separate worked example of this.",
                    )
                  }
                >
                  Another example
                </button>
              </div>
            </figure>
          );
        }
        const { coefficient: c, constant: b, total: t } = a;
        return (
          <figure
            key={id}
            className={styles.scene}
            data-transformation="equation"
            data-stage={a.stage}
          >
            <figcaption>Keep both sides equal</figcaption>
            <div
              className={styles.balance}
              role="img"
              aria-label="Both sides of the equation stay balanced"
            >
              <svg viewBox="0 0 420 45" aria-hidden>
                <path
                  d="M40 15 H380 M210 15 V40 M185 40 H235"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                />
              </svg>
            </div>
            <div className={styles.equation}>
              {c}x + {b} = {t}
            </div>
            {a.stage !== "given" && (
              <div key="subtract" className={styles.operation}>
                <div className={styles.bothSides}>
                  <span>− {b}</span>
                  <span>− {b}</span>
                </div>
                <p>Subtract {b} from both sides.</p>
                <div className={styles.equation}>
                  {c}x = {t - b}
                </div>
              </div>
            )}
            {a.stage === "divide" && (
              <div key="divide" className={styles.operation}>
                <div className={styles.bothSides}>
                  <span>÷ {c}</span>
                  <span>÷ {c}</span>
                </div>
                <p>Divide both sides into {c} equal groups.</p>
                <div className={styles.equation}>x = {(t - b) / c}</div>
              </div>
            )}
            <div className={styles.controls}>
              <button
                onClick={() =>
                  onInspect?.(
                    a.id,
                    "both_sides",
                    a.stage === "given"
                      ? "What does equal mean in this equation?"
                      : "Why did we do this to both sides?",
                  )
                }
              >
                Ask about this step
              </button>
              <button
                onClick={() =>
                  onInspect?.(
                    a.id,
                    "both_sides",
                    "Show me a separate worked example of this.",
                  )
                }
              >
                Another example
              </button>
            </div>
          </figure>
        );
      })}
    </>
  );
}
