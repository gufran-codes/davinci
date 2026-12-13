import { glyphWidth, penGlyphs } from "./handwriting";
import { linearAfterRemoval, type SketchBlock } from "./sketch";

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
