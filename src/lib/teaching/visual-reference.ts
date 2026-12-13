import { z } from "zod";
import { layoutSketch } from "./sketch-layout";
import type { CanvasAction } from "./whiteboard";

export const boardFocusSchema = z.object({
  turnId: z.string().uuid(),
  actionId: z.string().min(1).max(80),
  atWord: z.number().int().min(0).max(10000),
  part: z
    .enum([
      "whole",
      "pieces",
      "protons",
      "neutrons",
      "electrons",
      "both_sides",
      "evidence",
      "event",
    ])
    .optional(),
});
export type BoardFocus = z.infer<typeof boardFocusSchema>;
export type BoardPart = BoardFocus["part"];
export type InspectVisual = (
  actionId: string,
  part?: BoardPart,
  question?: string,
) => void;
export interface VisualFocus {
  reference: BoardFocus;
  questionId: string;
  description: string;
  source: CanvasAction;
}

export function supportsVisualPart(a: CanvasAction, part?: BoardPart) {
  if (!part) return true;
  switch (a.type) {
    case "showFractionPartition":
      return part === "whole" || part === "pieces";
    case "showBalanceEquation":
      return part === "both_sides";
    case "showAtomModel":
    case "focusAtomParticle":
      return ["protons", "neutrons", "electrons"].includes(part);
    case "showEvidenceCard":
    case "highlightEvidence":
      return part === "evidence";
    case "drawTimelineEvent":
      return part === "event";
    default:
      return false;
  }
}

/** Describe only the selected, visible state. Later solution steps never enter
 * the context via a client-provided label or the hidden portion of a scene. */
export function describeVisual(
  a: CanvasAction,
  part?: BoardPart,
  actions: CanvasAction[] = [],
): string | undefined {
  switch (a.type) {
    case "showFractionPartition": {
      const n = a.numerator,
        d = a.denominator,
        f = a.factor;
      return a.stage === "whole"
        ? `${n}/${d} of this whole is colored. The denominator counts all equal pieces; the numerator counts the colored ones. Drawing extra dividing lines won't add or remove any colored area.`
        : `${n}/${d} becomes ${n * f}/${d * f} because every piece is split into ${f} smaller pieces, including each colored piece. Both counts multiply by ${f}, but no area is added or removed: it is the same amount.`;
    }
    case "showBalanceEquation": {
      const before = `${a.coefficient}x + ${a.constant} = ${a.total}`;
      return a.stage === "given"
        ? `In ${before}, the equals sign says that the two sides represent the same amount. Whatever value x has must make that true.`
        : a.stage === "subtract"
          ? `We subtract ${a.constant} from both sides of ${before} to remove the added ${a.constant} without changing the balance. That leaves ${a.coefficient}x = ${a.total - a.constant}. Subtracting from only one side would make the amounts unequal.`
          : `The ${a.coefficient} in ${a.coefficient}x means ${a.coefficient} equal groups. Dividing both sides of ${a.coefficient}x = ${a.total - a.constant} by ${a.coefficient} gives the amount in one group: x = ${(a.total - a.constant) / a.coefficient}. Both sides remain equal.`;
    }
    case "showAtomModel": {
      const particle =
        part === "neutrons" || part === "electrons" ? part : "protons";
      const roles = {
        protons:
          "have a positive charge and sit in the nucleus; their count defines the atomic number",
        neutrons: "have no electric charge and sit in the nucleus",
        electrons:
          "have a negative charge and occupy the region outside the nucleus; this cloud is not a literal orbit",
      };
      return `${particle[0].toUpperCase()}${particle.slice(1)} ${roles[particle]}. ${a[particle] == null ? `Their count is not given in this example, so we can't fill it in without more information.` : `This example gives ${a[particle]} ${particle}.`} The drawing does not establish whether the atom is neutral.`;
    }
    case "focusAtomParticle": {
      const source = actions.find(
        (s) => s.id === a.targetId && s.type === "showAtomModel",
      );
      return source && describeVisual(source, part ?? a.particle);
    }
    case "showEvidenceCard":
      return `Source evidence: ${a.text}`;
    case "highlightEvidence": {
      const source = actions.find(
        (s) => s.id === a.targetId && s.type === "showEvidenceCard",
      );
      return source?.type === "showEvidenceCard" &&
        source.text.includes(a.quote)
        ? `Highlighted exact quote: “${a.quote}”. Source: ${source.text}`
        : undefined;
    }
    case "drawTimelineEvent":
      return `Timeline event: ${a.date} — ${a.label}. Events are in source order; spacing does not represent time, and sequence alone does not prove causation.`;
    case "drawDiagramNode":
      return `Diagram ${a.title}, selected node: ${a.label}.`;
    case "showEquation":
      return `Displayed equation: ${a.equation}.`;
    case "animateEquationStep":
      return `Displayed calculation changed from ${a.from} to ${a.to}.`;
    case "writeText":
      return `Board note: ${a.text}`;
    case "drawSketch":
      return `Tutor sketch. ${layoutSketch(a.block).label}.`;
    case "markSketch": {
      const source = actions.find(
        (s) => s.id === a.targetId && s.type === "drawSketch",
      );
      return source && describeVisual(source, part, actions);
    }
    default:
      return undefined;
  }
}
