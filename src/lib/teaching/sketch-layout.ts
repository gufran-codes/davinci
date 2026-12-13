import { glyphWidth, penGlyphs } from "./handwriting";
import { linearAfterRemoval, phraseRange, type SketchBlock } from "./sketch";

/**
 * Deterministic layout for tutor sketches. Turns a checked SketchBlock into
 * drawing primitives with a pen order (delay/duration), so the renderer only
 * paints. No model-supplied coordinate ever reaches the page.
 */
export type Tone = "ink" | "accent" | "muted" | "fill" | "mark";
export type Primitive =
  | {
      kind: "stroke";
      d: string;
      tone: Tone;
      delay: number;
      duration: number;
      transform?: string;
      /** Stroke width in the stroke's own coordinates. */
      width?: number;
      dashed?: boolean;
    }
  | { kind: "fill"; d: string; tone: Tone; delay: number }
  | {
      kind: "text";
      text: string;
      x: number;
      y: number;
      size: number;
      tone: Tone;
      delay: number;
    };
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface SketchLayout {
  width: number;
  height: number;
  primitives: Primitive[];
  /** Markable items in the order a `mark` block's `item` counts them. */
  items: Box[];
  /** Plain-language description for screen readers. */
  label: string;
  duration: number;
}

const W = 600;
const GLYPH_MS = 70;

/** Pen glyphs for maths symbols, in the same 20 × 36 box as the letters. */
const symbolGlyphs: Record<string, string> = {
  "+": "M4 19 L16 19 M10 13 L10 25",
  "-": "M4 19 L16 19",
  "−": "M4 19 L16 19",
  "–": "M4 19 L16 19",
  "=": "M4 16 L16 16 M4 22 L16 22",
  "×": "M5 14 L15 24 M15 14 L5 24",
  "*": "M5 14 L15 24 M15 14 L5 24",
  "÷": "M4 19 L16 19 M10 13 L10 13.6 M10 24.4 L10 25",
  "/": "M15 4 L5 28",
  "(": "M13 3 Q4 15 13 29",
  ")": "M7 3 Q16 15 7 29",
  "<": "M16 12 L4 19 L16 26",
  ">": "M4 12 L16 19 L4 26",
  "≤": "M16 10 L4 16 L16 22 M4 26 L16 26",
  "≥": "M4 10 L16 16 L4 22 M4 26 L16 26",
  "≠": "M4 16 L16 16 M4 22 L16 22 M14 11 L6 27",
  ".": "M9 25 L10 26",
  ",": "M10 24 L8 29",
  ":": "M10 14 L10 15 M10 24 L10 25",
  "?": "M5 9 Q8 2 14 5 Q18 10 10 15 L10 19 M10 25 L10 26",
  "!": "M10 4 L10 19 M10 25 L10 26",
  "'": "M10 4 L9 9",
  "’": "M10 4 L9 9",
  "²": "M2 6 Q6 0 9 4 Q10 7 2 12 L10 12",
  "³": "M2 3 Q9 1 8 5 L5 7 Q11 8 8 11 Q5 13 2 11",
  "%": "M15 4 L5 28 M5 6 L6 9 M14 23 L15 26",
};
const glyphs: Record<string, string> = { ...penGlyphs, ...symbolGlyphs };
function advance(c: string) {
  if (c === " ") return 12;
  if (".,:'’!".includes(c)) return 10;
  if ("()²³".includes(c)) return 14;
  if (c in symbolGlyphs) return 18;
  return glyphWidth(c);
}
export const textUnits = (text: string) =>
  [...text].reduce((n, c) => n + advance(c), 0);
export const textWidth = (text: string, size: number) =>
  (textUnits(text) * size) / 36;
/** Largest size ≤ max at which text fits the width (never below min). */
const fit = (text: string, width: number, max: number, min = 12) =>
  Math.max(min, Math.min(max, (width * 36) / Math.max(1, textUnits(text))));

class Pen {
  t = 0;
  primitives: Primitive[] = [];
  stroke(d: string, tone: Tone = "ink", duration = 320, dashed = false) {
    this.primitives.push({
      kind: "stroke",
      d,
      tone,
      delay: this.t,
      duration,
      dashed,
    });
    this.t += duration * 0.85;
  }
  fill(d: string, tone: Tone = "fill") {
    this.primitives.push({ kind: "fill", d, tone, delay: this.t });
    this.t += 220;
  }
  pause(ms: number) {
    this.t += ms;
  }
  /** Handwrite text with its top-left at (x, y). Returns the box it used. */
  write(
    text: string,
    x: number,
    y: number,
    size: number,
    tone: Tone = "ink",
  ): Box {
    const k = size / 36;
    let cx = x;
    for (const c of text) {
      const d = glyphs[c];
      if (d)
        this.primitives.push({
          kind: "stroke",
          d,
          tone,
          delay: this.t,
          duration: GLYPH_MS * 1.2,
          transform: `translate(${r(cx)} ${r(y)}) scale(${r(k, 3)}) skewX(-6)`,
          width: r(Math.min(2.3, 1.1 + size / 40) / k, 2),
        });
      else if (c.trim())
        this.primitives.push({
          kind: "text",
          text: c,
          x: cx,
          y: y + 26 * k,
          size: size * 0.8,
          tone,
          delay: this.t,
        });
      if (c.trim()) this.t += GLYPH_MS;
      cx += advance(c) * k;
    }
    return { x, y: y + 2 * k, w: cx - x, h: 28 * k };
  }
}
const r = (n: number, digits = 1) => Number(n.toFixed(digits));
const fmt = (n: number) =>
  Number.isInteger(n)
    ? String(n).replace("-", "−")
    : String(r(n, 2)).replace("-", "−");
const pad = (b: Box, p = 8): Box => ({
  x: b.x - p,
  y: b.y - p,
  w: b.w + 2 * p,
  h: b.h + 2 * p,
});
const rect = (x: number, y: number, w: number, h: number) =>
  `M${r(x)} ${r(y)} L${r(x + w)} ${r(y)} L${r(x + w)} ${r(y + h)} L${r(x)} ${r(y + h)} Z`;
const arrowHead = (x: number, y: number, angle: number, size = 9) => {
  const a1 = angle + Math.PI * 0.82,
    a2 = angle - Math.PI * 0.82;
  return `M${r(x + size * Math.cos(a1))} ${r(y + size * Math.sin(a1))} L${r(x)} ${r(y)} L${r(x + size * Math.cos(a2))} ${r(y + size * Math.sin(a2))}`;
};

/** Greedy word wrap at one size. */
function wrapAt(text: string, width: number, size: number) {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && textWidth(next, size) > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}
/** The largest size ≤ max at which text wraps into maxLines within width. */
function wrap(
  text: string,
  width: number,
  max: number,
  maxLines = 2,
  min = 12,
) {
  for (let size = max; size >= min; size--) {
    const lines = wrapAt(text, width, size);
    if (
      lines.length <= maxLines &&
      lines.every((l) => textWidth(l, size) <= width)
    )
      return { lines, size };
  }
  return { lines: wrapAt(text, width, min), size: min };
}
const blockHeight = (w: { lines: string[]; size: number }) =>
  w.lines.length * (w.size + 6);
/** Write wrapped lines centred on cx from top. Returns their box. */
function writeCentred(
  pen: Pen,
  w: { lines: string[]; size: number },
  cx: number,
  top: number,
  tone: Tone = "ink",
): Box {
  let y = top,
    left = cx,
    right = cx;
  for (const line of w.lines) {
    const lw = Math.min(textWidth(line, w.size), W - 8);
    const x = Math.max(4, cx - lw / 2);
    pen.write(line, x, y, w.size, tone);
    left = Math.min(left, x);
    right = Math.max(right, x + lw);
    y += w.size + 6;
  }
  return { x: left, y: top, w: right - left, h: y - top };
}
const inside = (b: Box, x: number, y: number, margin = 0) =>
  x >= b.x - margin &&
  x <= b.x + b.w + margin &&
  y >= b.y - margin &&
  y <= b.y + b.h + margin;
/** An arrow from a to b, shortened so it starts and ends outside both boxes. */
function connect(
  pen: Pen,
  from: Box,
  to: Box,
  tone: Tone = "ink",
  head = true,
) {
  const a = { x: from.x + from.w / 2, y: from.y + from.h / 2 };
  const b = { x: to.x + to.w / 2, y: to.y + to.h / 2 };
  const at = (t: number) => ({
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
  });
  let t0 = 0,
    t1 = 1;
  while (t0 < 1 && inside(from, at(t0).x, at(t0).y, 6)) t0 += 0.01;
  while (t1 > t0 && inside(to, at(t1).x, at(t1).y, 8)) t1 -= 0.01;
  const p = at(t0),
    q = at(t1);
  const angle = Math.atan2(q.y - p.y, q.x - p.x);
  pen.stroke(
    `M${r(p.x)} ${r(p.y)} L${r(q.x)} ${r(q.y)}${head ? " " + arrowHead(q.x, q.y, angle) : ""}`,
    tone,
    260,
  );
  return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
}

/** A loose hand-drawn ring around a box, for marks. */
export function ringPath(b: Box) {
  const cx = b.x + b.w / 2,
    cy = b.y + b.h / 2,
    rx = b.w / 2 + 6,
    ry = b.h / 2 + 5;
  return `M${r(cx + rx)} ${r(cy - 2)} C${r(cx + rx)} ${r(cy - ry * 1.3)} ${r(cx - rx * 1.05)} ${r(cy - ry * 1.25)} ${r(cx - rx)} ${r(cy)} C${r(cx - rx * 0.95)} ${r(cy + ry * 1.3)} ${r(cx + rx * 1.1)} ${r(cy + ry * 1.2)} ${r(cx + rx + 4)} ${r(cy - ry * 0.6)}`;
}

export function layoutSketch(block: SketchBlock): SketchLayout {
  const pen = new Pen();
  const items: Box[] = [];
  let height = 0;
  let label = "";
  switch (block.kind) {
    case "equations": {
      let y = 14;
      if (block.title) {
        pen.write(block.title, 24, y, fit(block.title, W - 48, 20), "muted");
        y += 34;
      }
      const widest = block.lines.reduce(
        (m, l) => Math.max(m, textUnits(l.math)),
        1,
      );
      const size = Math.min(32, (360 * 36) / widest);
      const mathWidth = (widest * size) / 36;
      const noteX = 24 + mathWidth + 28;
      for (const line of block.lines) {
        const box = pen.write(line.math, 24, y, size);
        let rowHeight = size + 14;
        if (line.note) {
          pen.pause(120);
          const inline = fit(line.note, W - noteX - 12, 20);
          if (textWidth(line.note, 15) <= W - noteX - 12)
            pen.write(
              line.note,
              noteX,
              y + (size - inline) * 0.55,
              inline,
              "accent",
            );
          else {
            const s = fit(line.note, W - 60, 18);
            pen.write(line.note, 44, y + size + 4, s, "accent");
            rowHeight += s + 8;
          }
        }
        items.push(pad(box, 6));
        y += rowHeight;
        pen.pause(160);
      }
      height = y + 6;
      label = `Worked lines: ${block.lines.map((l) => `${l.math}${l.note ? ` (${l.note})` : ""}`).join("; ")}`;
      break;
    }
    case "balance": {
      const beam = 176;
      pen.stroke(
        `M300 ${beam} L276 ${beam + 44} L324 ${beam + 44} Z M252 ${beam + 44} L348 ${beam + 44}`,
        "ink",
        360,
      );
      pen.stroke(`M70 ${beam} L530 ${beam}`, "ink", 380);
      for (const x of [150, 450]) {
        pen.stroke(
          `M${x} ${beam - 2} L${x} ${beam - 10} M${x - 82} ${beam - 14} Q${x} ${beam + 4} ${x + 82} ${beam - 14}`,
          "ink",
          300,
        );
      }
      const sides = [block.left, block.right];
      for (const [i, side] of sides.entries()) {
        const size = fit(side, 170, 32);
        const x = (i ? 450 : 150) - textWidth(side, size) / 2;
        items.push(pad(pen.write(side, x, beam - 30 - size, size), 6));
      }
      height = beam + 60;
      label = `Balance: ${block.left} on the left equals ${block.right} on the right`;
      if (block.removeBoth) {
        pen.pause(260);
        const take = `− ${block.removeBoth.replace(/^[-−]\s*/, "")}`;
        for (const x of [150, 450]) {
          const w = textWidth(take, 24);
          pen.write(take, x - w / 2, 22, 24, "accent");
          pen.stroke(
            `M${x + w / 2 + 8} 36 Q${x + w / 2 + 34} 52 ${x + 30} 82${arrowHead(x + 30, 82, Math.PI * 0.6, 8).replace("M", " M")}`,
            "accent",
            260,
          );
        }
        const left = linearAfterRemoval(block.left, block.removeBoth);
        const right = linearAfterRemoval(block.right, block.removeBoth);
        if (left && right) {
          pen.pause(240);
          const result = `${left} = ${right}`;
          const size = fit(result, 360, 30);
          pen.write(result, 300 - textWidth(result, size) / 2, beam + 66, size);
          height = beam + 74 + size;
          label += `. Take away ${block.removeBoth} from both sides: ${result}`;
        }
      }
      break;
    }
    case "fractionBars": {
      const x = 40,
        w = 400,
        h = 38;
      let y = 18;
      const values: number[] = [];
      for (const bar of block.bars) {
        const part = w / bar.denominator;
        pen.stroke(rect(x, y, w, h), "ink", 360);
        if (bar.numerator) pen.fill(rect(x, y, part * bar.numerator, h));
        const lines = Array.from(
          { length: bar.denominator - 1 },
          (_, i) =>
            `M${r(x + part * (i + 1))} ${y} L${r(x + part * (i + 1))} ${y + h}`,
        ).join(" ");
        if (lines)
          pen.stroke(lines, "ink", Math.min(520, 60 * bar.denominator));
        const name = `${bar.numerator}/${bar.denominator}`;
        pen.write(name, x + w + 22, y + 2, 32);
        items.push({ x: x - 6, y: y - 6, w: w + 12, h: h + 12 });
        values.push(bar.numerator / bar.denominator);
        y += h;
        if (bar.label) {
          const s = fit(bar.label, w, 18);
          pen.write(bar.label, x, y + 6, s, "muted");
          y += s + 8;
        }
        y += 24;
        pen.pause(140);
      }
      if (block.equal && block.bars.length > 1) {
        const at = x + w * values[0];
        pen.stroke(`M${r(at)} 8 L${r(at)} ${y - 14}`, "accent", 420, true);
      }
      height = y;
      label = `Fraction bars of equal size: ${block.bars.map((b) => `${b.numerator} of ${b.denominator} equal parts${b.label ? ` (${b.label})` : ""}`).join("; ")}${block.equal ? ". The shaded amounts line up exactly." : ""}`;
      break;
    }
    case "numberLine": {
      const left = 44,
        right = W - 44,
        axis = 120;
      const span = block.max - block.min;
      const X = (v: number) => left + ((v - block.min) / span) * (right - left);
      pen.stroke(
        `M${left - 18} ${axis} L${right + 18} ${axis}${arrowHead(right + 18, axis, 0).replace("M", " M")}${arrowHead(left - 18, axis, Math.PI).replace("M", " M")}`,
        "ink",
        420,
      );
      const count = Math.round(span / block.step);
      const every = count > 12 ? 2 : 1;
      const ticks: string[] = [];
      for (let i = 0; i <= count; i++)
        ticks.push(
          `M${r(X(block.min + i * block.step))} ${axis - 8} L${r(X(block.min + i * block.step))} ${axis + 8}`,
        );
      pen.stroke(ticks.join(" "), "ink", 360);
      for (let i = 0; i <= count; i += every) {
        const v = block.min + i * block.step;
        const s = fmt(v);
        pen.write(s, X(v) - textWidth(s, 18) / 2, axis + 14, 18, "muted");
      }
      for (const p of block.points) {
        const cx = X(p.value);
        pen.fill(
          `M${r(cx - 6)} ${axis} a6 6 0 1 0 12 0 a6 6 0 1 0 -12 0`,
          "accent",
        );
        let box: Box = { x: cx - 10, y: axis - 10, w: 20, h: 20 };
        if (p.label) {
          const s = fit(p.label, 140, 18);
          const b = pen.write(
            p.label,
            cx - textWidth(p.label, s) / 2,
            axis + 42,
            s,
            "accent",
          );
          box = {
            x: Math.min(box.x, b.x),
            y: box.y,
            w: Math.max(box.w, b.w),
            h: b.y + b.h - box.y,
          };
        }
        items.push(pad(box, 4));
      }
      for (const j of block.jumps) {
        const a = X(j.from),
          b = X(j.to);
        const lift = Math.max(34, Math.min(86, Math.abs(b - a) * 0.4));
        const top = axis - 4 - lift;
        const angle =
          Math.atan2(lift, (b - a) / 2) * (b >= a ? 1 : -1) +
          (b >= a ? 0 : Math.PI);
        pen.stroke(
          `M${r(a)} ${axis - 4} Q${r((a + b) / 2)} ${r(top - lift * 0.3)} ${r(b)} ${axis - 4}${arrowHead(b, axis - 4, angle).replace("M", " M")}`,
          "accent",
          520,
        );
        let box: Box = {
          x: Math.min(a, b),
          y: top - 6,
          w: Math.abs(b - a),
          h: axis - top,
        };
        if (j.label) {
          const s = fit(j.label, Math.max(60, Math.abs(b - a)), 20);
          const lb = pen.write(
            j.label,
            (a + b) / 2 - textWidth(j.label, s) / 2,
            top - s - 2,
            s,
            "accent",
          );
          box = {
            x: Math.min(box.x, lb.x),
            y: lb.y,
            w: Math.max(box.w, lb.w),
            h: box.y + box.h - lb.y,
          };
        }
        items.push(pad(box, 4));
      }
      height = axis + (block.points.some((p) => p.label) ? 76 : 48);
      label = `Number line from ${block.min} to ${block.max}${block.points.length ? `, points at ${block.points.map((p) => p.value).join(", ")}` : ""}${block.jumps.length ? `, jumps ${block.jumps.map((j) => `from ${j.from} to ${j.to}${j.label ? ` (${j.label})` : ""}`).join(", ")}` : ""}`;
      break;
    }
    case "groups": {
      const perRow = Math.min(5, block.groups),
        cell = Math.min(112, (W - 40) / perRow),
        radius = cell / 2 - 10;
      const rows = Math.ceil(block.groups / perRow);
      const startX = W / 2 - (perRow * cell) / 2;
      for (let g = 0; g < block.groups; g++) {
        const cx = startX + (g % perRow) * cell + cell / 2,
          cy = 20 + Math.floor(g / perRow) * cell + cell / 2;
        pen.stroke(
          `M${r(cx + radius)} ${r(cy)} a${r(radius)} ${r(radius)} 0 1 0 ${r(-2 * radius)} 0 a${r(radius)} ${r(radius)} 0 1 0 ${r(2 * radius)} 0`,
          "ink",
          300,
        );
        const cols = Math.ceil(Math.sqrt(block.each)) || 1,
          gap = Math.min(15, (radius * 1.3) / cols);
        const dots: string[] = [];
        for (let i = 0; i < block.each; i++) {
          const dx = ((i % cols) - (cols - 1) / 2) * gap,
            dy =
              (Math.floor(i / cols) - (Math.ceil(block.each / cols) - 1) / 2) *
              gap;
          dots.push(
            `M${r(cx + dx - 4.5)} ${r(cy + dy)} a4.5 4.5 0 1 0 9 0 a4.5 4.5 0 1 0 -9 0`,
          );
        }
        if (dots.length) pen.fill(dots.join(" "), "accent");
        items.push({
          x: cx - radius - 4,
          y: cy - radius - 4,
          w: 2 * radius + 8,
          h: 2 * radius + 8,
        });
      }
      height = 20 + rows * cell;
      if (block.label) {
        const s = fit(block.label, W - 60, 26);
        pen.write(
          block.label,
          W / 2 - textWidth(block.label, s) / 2,
          height + 4,
          s,
        );
        height += s + 16;
      }
      label = `${block.groups} groups of ${block.each}${block.label ? `: ${block.label}` : ""}`;
      break;
    }
    case "table": {
      const cols = block.headers.length,
        x = 30,
        col = (W - 60) / cols,
        row = 46,
        top = 12;
      const n = block.rows.length + 1;
      pen.stroke(rect(x, top, col * cols, row * n), "ink", 420);
      const grid = [
        ...Array.from(
          { length: cols - 1 },
          (_, i) =>
            `M${r(x + col * (i + 1))} ${top} L${r(x + col * (i + 1))} ${top + row * n}`,
        ),
        ...Array.from(
          { length: n - 1 },
          (_, i) =>
            `M${x} ${top + row * (i + 1)} L${x + col * cols} ${top + row * (i + 1)}`,
        ),
      ].join(" ");
      pen.stroke(grid, "ink", 420);
      const cells = (texts: string[], y: number, tone: Tone, max: number) =>
        texts.forEach((t, i) => {
          const s = fit(t, col - 20, max);
          pen.write(
            t,
            x + col * i + col / 2 - textWidth(t, s) / 2,
            y + (row - s) / 2 - 2,
            s,
            tone,
          );
        });
      cells(block.headers, top, "muted", 20);
      block.rows.forEach((cellsInRow, i) => {
        pen.pause(160);
        cells(cellsInRow, top + row * (i + 1), "ink", 24);
        items.push({
          x: x - 2,
          y: top + row * (i + 1) + 2,
          w: col * cols + 4,
          h: row - 4,
        });
      });
      height = top + row * n + 14;
      label = `Table with columns ${block.headers.join(", ")}: ${block.rows.map((r) => r.join(", ")).join("; ")}`;
      break;
    }
    case "rightTriangle": {
      const A = [140, 230],
        B = [140, 50],
        C = [440, 230];
      pen.stroke(
        `M${B[0]} ${B[1]} L${A[0]} ${A[1]} L${C[0]} ${C[1]} Z`,
        "ink",
        620,
      );
      pen.stroke(
        `M${A[0]} ${A[1] - 22} L${A[0] + 22} ${A[1] - 22} L${A[0] + 22} ${A[1]}`,
        "muted",
        220,
      );
      const sa = fit(block.a, 110, 28),
        sb = fit(block.b, 260, 28),
        sc = fit(block.c, 200, 28);
      items.push(
        pad(
          pen.write(
            block.a,
            A[0] - 18 - textWidth(block.a, sa),
            140 - sa / 2,
            sa,
          ),
          6,
        ),
      );
      items.push(
        pad(
          pen.write(block.b, 290 - textWidth(block.b, sb) / 2, A[1] + 10, sb),
          6,
        ),
      );
      items.push(pad(pen.write(block.c, 300, 128 - sc, sc), 6));
      height = A[1] + 22 + sb;
      label = `Right triangle with legs ${block.a} and ${block.b} and hypotenuse ${block.c}`;
      break;
    }
    case "rectangle": {
      const x = 150,
        y = 24,
        w = 330,
        h = 170;
      pen.stroke(rect(x, y, w, h), "ink", 560);
      const sw = fit(block.width, w, 28),
        sh = fit(block.height, x - 24, 28);
      items.push(
        pad(
          pen.write(
            block.width,
            x + w / 2 - textWidth(block.width, sw) / 2,
            y + h + 10,
            sw,
          ),
          6,
        ),
      );
      items.push(
        pad(
          pen.write(
            block.height,
            x - 14 - textWidth(block.height, sh),
            y + h / 2 - sh / 2,
            sh,
          ),
          6,
        ),
      );
      if (block.inside) {
        const si = fit(block.inside, w - 30, 26);
        pen.write(
          block.inside,
          x + w / 2 - textWidth(block.inside, si) / 2,
          y + h / 2 - si / 2,
          si,
          "accent",
        );
      }
      height = y + h + 22 + sw;
      label = `Rectangle ${block.width} wide and ${block.height} tall${block.inside ? `, marked ${block.inside}` : ""}`;
      break;
    }
    case "note": {
      const words = block.text.split(/\s+/);
      const size = 26;
      let line = "",
        y = 10;
      const lines: string[] = [];
      for (const word of words) {
        const next = line ? `${line} ${word}` : word;
        if (textWidth(next, size) > W - 40 && line) {
          lines.push(line);
          line = word;
        } else line = next;
      }
      if (line) lines.push(line);
      for (const l of lines) {
        pen.write(l, 20, y, fit(l, W - 40, size));
        y += size + 14;
      }
      height = y + 4;
      label = block.text;
      break;
    }
    case "flow": {
      const n = block.steps.length;
      if (block.cycle) {
        const bw = n <= 4 ? 150 : 124;
        const texts = block.steps.map((st) => wrap(st.text, bw - 16, 17, 3));
        const bh = Math.max(...texts.map(blockHeight)) + 14;
        const rx = n <= 4 ? 185 : 200,
          ry = n <= 4 ? 112 : 136,
          cx = W / 2,
          cy = ry + bh / 2 + 12;
        const angle = (i: number) => -Math.PI / 2 + (2 * Math.PI * i) / n;
        const boxes = block.steps.map((_, i) => ({
          x: cx + rx * Math.cos(angle(i)) - bw / 2,
          y: cy + ry * Math.sin(angle(i)) - bh / 2,
          w: bw,
          h: bh,
        }));
        boxes.forEach((b, i) => {
          pen.stroke(rect(b.x, b.y, b.w, b.h), "ink", 260);
          writeCentred(pen, texts[i], b.x + bw / 2, b.y + 8);
          items.push(pad(b, 4));
          // Arrow along the loop to the next step, clear of both boxes.
          const next = boxes[(i + 1) % n];
          const pts: { x: number; y: number }[] = [];
          for (let k = 0; k <= 80; k++) {
            const t = angle(i) + ((2 * Math.PI) / n) * (k / 80);
            const pt = { x: cx + rx * Math.cos(t), y: cy + ry * Math.sin(t) };
            if (!inside(b, pt.x, pt.y, 8) && !inside(next, pt.x, pt.y, 10))
              pts.push(pt);
          }
          if (pts.length >= 2) {
            const end = pts[pts.length - 1],
              before = pts[pts.length - 2];
            pen.stroke(
              `M${pts.map((pt) => `${r(pt.x)} ${r(pt.y)}`).join(" L")} ${arrowHead(end.x, end.y, Math.atan2(end.y - before.y, end.x - before.x))}`,
              "ink",
              300,
            );
            const arrow = block.steps[i].arrow;
            if (arrow) {
              // Beside the middle of this arrow, on the inside of the loop.
              const m = pts[Math.floor(pts.length / 2)];
              const dx = cx - m.x,
                dy = cy - m.y,
                len = Math.hypot(dx, dy) || 1;
              const lw = wrap(arrow, n <= 4 ? 110 : 92, 15, 2, 11);
              const lx = m.x + (dx / len) * (n <= 4 ? 44 : 50),
                ly = m.y + (dy / len) * (n <= 4 ? 30 : 36);
              writeCentred(pen, lw, lx, ly - blockHeight(lw) / 2, "accent");
            }
          }
          pen.pause(120);
        });
        height = cy + ry + bh / 2 + 14;
        label = `Cycle: ${block.steps.map((st) => st.text + (st.arrow ? ` (${st.arrow})` : "")).join(" → ")} → back to ${block.steps[0].text}`;
      } else if (n <= 3) {
        const bw = n === 2 ? 200 : 140;
        const gap = (W - 40 - n * bw) / (n - 1);
        const texts = block.steps.map((st) => wrap(st.text, bw - 16, 19, 3));
        const bh = Math.max(...texts.map(blockHeight)) + 14;
        const top = 34;
        const boxes = block.steps.map((_, i) => ({
          x: 20 + i * (bw + gap),
          y: top,
          w: bw,
          h: bh,
        }));
        boxes.forEach((b, i) => {
          pen.stroke(rect(b.x, b.y, b.w, b.h), "ink", 260);
          writeCentred(pen, texts[i], b.x + bw / 2, b.y + 8);
          items.push(pad(b, 4));
          if (i < n - 1) {
            pen.pause(100);
            connect(pen, b, boxes[i + 1]);
            const arrow = block.steps[i].arrow;
            if (arrow) {
              const lw = wrap(arrow, gap + 34, 15, 2, 10);
              writeCentred(
                pen,
                lw,
                b.x + bw + gap / 2,
                top - 4 - blockHeight(lw) + (lw.lines.length > 1 ? 0 : 6),
                "accent",
              );
            }
          }
          pen.pause(120);
        });
        height = top + bh + 16;
        label = `Sequence: ${block.steps.map((st) => st.text + (st.arrow ? ` (${st.arrow})` : "")).join(" → ")}`;
      } else {
        const bw = 300,
          x = (W - bw) / 2;
        let y = 10;
        let prev: Box | undefined;
        block.steps.forEach((st, i) => {
          const t = wrap(st.text, bw - 20, 20, 2);
          const b = { x, y, w: bw, h: blockHeight(t) + 12 };
          if (prev) {
            connect(pen, prev, b);
            const arrow = block.steps[i - 1].arrow;
            if (arrow) {
              const lw = wrap(arrow, 150, 15, 2, 11);
              pen.write(
                lw.lines.join(" "),
                W / 2 + 14,
                prev.y + prev.h + 8,
                Math.min(lw.size, fit(lw.lines.join(" "), 150, 15, 10)),
                "accent",
              );
            }
          }
          pen.stroke(rect(b.x, b.y, b.w, b.h), "ink", 260);
          writeCentred(pen, t, W / 2, b.y + 6);
          items.push(pad(b, 4));
          prev = b;
          y += b.h + 38;
          pen.pause(120);
        });
        height = y - 38 + 14;
        label = `Steps: ${block.steps.map((st) => st.text + (st.arrow ? ` (${st.arrow})` : "")).join(" → ")}`;
      }
      break;
    }
    case "timeline": {
      const n = block.events.length,
        line = 64,
        col = (W - 60) / n;
      pen.stroke(
        `M24 ${line} L${W - 22} ${line} ${arrowHead(W - 22, line, 0)}`,
        "ink",
        420,
      );
      let bottom = line;
      block.events.forEach((e, i) => {
        const x = 30 + col * (i + 0.5);
        pen.stroke(`M${r(x)} ${line - 9} L${r(x)} ${line + 9}`, "ink", 120);
        const when = wrap(e.when, col - 8, 22, 1, 12);
        const top = writeCentred(
          pen,
          when,
          x,
          line - 14 - blockHeight(when),
          "accent",
        );
        const text = wrap(e.text, col - 10, 17, 3, 11);
        const body = writeCentred(pen, text, x, line + 16);
        bottom = Math.max(bottom, body.y + body.h);
        items.push(
          pad(
            {
              x: Math.min(top.x, body.x),
              y: top.y,
              w: Math.max(top.w, body.w),
              h: body.y + body.h - top.y,
            },
            4,
          ),
        );
        pen.pause(160);
      });
      height = bottom + 12;
      label = `Timeline: ${block.events.map((e) => `${e.when}, ${e.text}`).join("; ")}`;
      break;
    }
    case "wordParts": {
      const word = fit(block.word, W - 80, 40);
      writeCentred(pen, { lines: [block.word], size: word }, W / 2, 10);
      pen.pause(200);
      const top = 24 + word;
      let size = 30;
      const widths = () =>
        block.parts.map((pt) => textWidth(pt.text, size) + 28);
      const plus = () => textWidth("+", size) + 20;
      const total = () =>
        widths().reduce((a, b) => a + b, 0) + plus() * (block.parts.length - 1);
      while (total() > W - 40 && size > 14) size--;
      let x = (W - total()) / 2;
      let bottom = top + size + 18;
      block.parts.forEach((pt, i) => {
        const w = widths()[i];
        const b = { x, y: top, w, h: size + 18 };
        pen.stroke(rect(b.x, b.y, b.w, b.h), "ink", 240);
        pen.write(pt.text, x + 14, top + 8, size);
        items.push(pad(b, 4));
        if (pt.meaning) {
          const m = wrap(pt.meaning, Math.max(w, 120), 17, 2, 11);
          const mb = writeCentred(pen, m, x + w / 2, top + size + 28, "accent");
          bottom = Math.max(bottom, mb.y + mb.h);
        }
        x += w;
        if (i < block.parts.length - 1) {
          pen.write("+", x + 10, top + 8, size, "muted");
          x += plus();
        }
        pen.pause(160);
      });
      height = bottom + 12;
      label = `${block.word} = ${block.parts.map((pt) => pt.text + (pt.meaning ? ` (${pt.meaning})` : "")).join(" + ")}`;
      break;
    }
    case "sentence": {
      const tokens = block.text.split(/\s+/).filter(Boolean);
      const size = Math.max(
        18,
        Math.min(28, fit(block.text, (W - 40) * 3, 28)),
      );
      // Lay words into lines, remembering each token's position.
      const at: { line: number; x: number; w: number }[] = [];
      const lines: string[][] = [[]];
      let cx = 20;
      for (const tok of tokens) {
        const w = textWidth(tok, size);
        if (cx > 20 && cx + w > W - 20) {
          lines.push([]);
          cx = 20;
        }
        at.push({ line: lines.length - 1, x: cx, w });
        lines[lines.length - 1].push(tok);
        cx += w + textWidth(" ", size);
      }
      const ranges = block.highlights.map((h) =>
        phraseRange(block.text, h.words),
      );
      // Each line leaves room below for its underline labels.
      const labelRows = lines.map(() => 0);
      const placed: { line: number; row: number; x0: number; x1: number }[] =
        [];
      const labelPos = ranges.map((range, i) => {
        const h = block.highlights[i];
        if (!range || !h.label) return null;
        const first = at[range[0]];
        const lastOnLine = range[1] - 1;
        let end = range[0];
        while (end + 1 <= lastOnLine && at[end + 1].line === first.line) end++;
        const mid = (first.x + at[end].x + at[end].w) / 2;
        const ls = fit(h.label, 160, 15, 11);
        const lw = textWidth(h.label, ls);
        const x0 = Math.max(4, Math.min(W - 4 - lw, mid - lw / 2));
        let row = 0;
        while (
          placed.some(
            (p) =>
              p.line === first.line &&
              p.row === row &&
              x0 < p.x1 + 8 &&
              p.x0 < x0 + lw + 8,
          )
        )
          row++;
        placed.push({ line: first.line, row, x0, x1: x0 + lw });
        labelRows[first.line] = Math.max(labelRows[first.line], row + 1);
        return { line: first.line, row, x: x0, size: ls };
      });
      const lineTop: number[] = [];
      let y = 12;
      lines.forEach((_, i) => {
        lineTop.push(y);
        y += size + 14 + labelRows[i] * 20 + 8;
      });
      lines.forEach((words, i) =>
        pen.write(words.join(" "), 20, lineTop[i], size),
      );
      pen.pause(240);
      ranges.forEach((range, i) => {
        if (!range) return;
        const segments = new Map<number, { x0: number; x1: number }>();
        for (let t = range[0]; t < range[1]; t++) {
          const p = at[t];
          const seg = segments.get(p.line) ?? { x0: p.x, x1: p.x + p.w };
          seg.x0 = Math.min(seg.x0, p.x);
          seg.x1 = Math.max(seg.x1, p.x + p.w);
          segments.set(p.line, seg);
        }
        let box: Box | undefined;
        for (const [line, seg] of segments) {
          const uy = lineTop[line] + size + 4;
          pen.stroke(
            `M${r(seg.x0)} ${r(uy)} Q${r((seg.x0 + seg.x1) / 2)} ${r(uy + 3)} ${r(seg.x1)} ${r(uy - 1)}`,
            "mark",
            240,
          );
          box ??= {
            x: seg.x0,
            y: lineTop[line],
            w: seg.x1 - seg.x0,
            h: size + 6,
          };
        }
        const lp = labelPos[i];
        if (lp)
          pen.write(
            block.highlights[i].label!,
            lp.x,
            lineTop[lp.line] + size + 10 + lp.row * 20,
            lp.size,
            "accent",
          );
        items.push(pad(box!, 4));
        pen.pause(160);
      });
      height = y + 2;
      label = `Sentence: ${block.text}. Underlined: ${block.highlights.map((h) => h.words + (h.label ? ` (${h.label})` : "")).join("; ")}`;
      break;
    }
    case "compare": {
      const radius = 138,
        cy = 44 + radius,
        lx = 222,
        rxc = 378;
      const circle = (cx: number) =>
        `M${cx - radius} ${cy} A${radius} ${radius} 0 1 0 ${cx + radius} ${cy} A${radius} ${radius} 0 1 0 ${cx - radius} ${cy}`;
      pen.stroke(circle(lx), "ink", 420);
      pen.stroke(circle(rxc), "ink", 420);
      writeCentred(pen, wrap(block.left, 200, 21, 1), 170, 8, "muted");
      writeCentred(pen, wrap(block.right, 200, 21, 1), 430, 8, "muted");
      const column = (texts: string[], cx: number, width: number) => {
        const rowH = 28;
        let y = cy - (texts.length * rowH) / 2 + 4;
        for (const t of texts) {
          const w = wrap(t, width, 17, 1, 11);
          items.push(pad(writeCentred(pen, w, cx, y), 4));
          y += rowH;
          pen.pause(100);
        }
      };
      column(block.leftOnly, 150, 128);
      column(block.both, 300, 96);
      column(block.rightOnly, 450, 128);
      height = cy + radius + 12;
      label = `Comparing ${block.left} and ${block.right}. Only ${block.left}: ${block.leftOnly.join(", ") || "none"}. Both: ${block.both.join(", ") || "none"}. Only ${block.right}: ${block.rightOnly.join(", ") || "none"}.`;
      break;
    }
    case "web": {
      const n = block.branches.length;
      const bw = n <= 4 ? 150 : 128;
      const texts = block.branches.map((b) => wrap(b, bw - 16, 17, 3));
      const bh = Math.max(...texts.map(blockHeight)) + 14;
      const rx = 205,
        ry = n <= 2 ? 0 : 118,
        cx = W / 2;
      const centre = wrap(block.center, 160, 21, 2);
      const ch = blockHeight(centre) + 18;
      const cy = Math.max(ry + bh / 2 + 12, ch / 2 + 12);
      const cbox = { x: cx - 96, y: cy - ch / 2, w: 192, h: ch };
      pen.stroke(
        `M${cx - 96} ${cy} A96 ${r(ch / 2 + 4)} 0 1 0 ${cx + 96} ${cy} A96 ${r(ch / 2 + 4)} 0 1 0 ${cx - 96} ${cy}`,
        "ink",
        360,
      );
      writeCentred(pen, centre, cx, cy - blockHeight(centre) / 2);
      pen.pause(200);
      const start = n === 2 ? Math.PI : -Math.PI / 2;
      let bottom = cy + ch / 2;
      block.branches.forEach((_, i) => {
        const a = start + (2 * Math.PI * i) / n;
        const b = {
          x: cx + rx * Math.cos(a) - bw / 2,
          y: cy + (n === 2 ? 0 : ry) * Math.sin(a) - bh / 2,
          w: bw,
          h: bh,
        };
        connect(pen, cbox, b, "muted", false);
        pen.stroke(rect(b.x, b.y, b.w, b.h), "ink", 240);
        writeCentred(pen, texts[i], b.x + bw / 2, b.y + 8);
        items.push(pad(b, 4));
        bottom = Math.max(bottom, b.y + b.h);
        pen.pause(120);
      });
      height = bottom + 14;
      label = `${block.center}: ${block.branches.join("; ")}`;
      break;
    }
    case "compass": {
      const cx = W / 2,
        cy = 140,
        arm = 92;
      if (block.intermediate) {
        const d = arm * 0.62 * Math.SQRT1_2;
        pen.stroke(
          `M${r(cx - d)} ${r(cy - d)} L${r(cx + d)} ${r(cy + d)} M${r(cx + d)} ${r(cy - d)} L${r(cx - d)} ${r(cy + d)}`,
          "muted",
          280,
        );
      }
      pen.stroke(
        `M${cx} ${cy + arm} L${cx} ${cy - arm} ${arrowHead(cx, cy - arm, -Math.PI / 2, 14)} M${cx - arm} ${cy} L${cx + arm} ${cy}`,
        "ink",
        420,
      );
      const letter = (
        t: string,
        x: number,
        y: number,
        size: number,
        tone: Tone,
      ) =>
        items.push(
          pad(
            pen.write(
              t,
              x - textWidth(t, size) / 2,
              y - size / 2 - 2,
              size,
              tone,
            ),
            5,
          ),
        );
      letter("N", cx, cy - arm - 24, 30, "accent");
      letter("E", cx + arm + 22, cy, 28, "ink");
      letter("S", cx, cy + arm + 24, 28, "ink");
      letter("W", cx - arm - 24, cy, 28, "ink");
      if (block.intermediate) {
        const d = arm * 0.62 * Math.SQRT1_2 + 22;
        letter("NE", cx + d, cy - d, 18, "muted");
        letter("SE", cx + d, cy + d, 18, "muted");
        letter("SW", cx - d, cy + d, 18, "muted");
        letter("NW", cx - d, cy - d, 18, "muted");
      }
      height = cy + arm + 50;
      label = `Compass rose: north at the top, east right, south bottom, west left${block.intermediate ? ", with northeast, southeast, southwest and northwest between them" : ""}`;
      break;
    }
    case "mark":
      break;
  }
  return {
    width: W,
    height: Math.ceil(height),
    primitives: pen.primitives,
    items,
    label,
    duration: Math.ceil(pen.t),
  };
}
