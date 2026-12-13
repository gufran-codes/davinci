import {
  teachingStepSchema,
  type TeachingStep,
} from "../teaching/teaching-step";

/** Partial SDK JSON may contain auto-completed values. Accept only closed objects
 * followed by a delimiter, with identity already received and checked. */
export function closedTeachingSteps(
  snapshot: string,
  identity: { questionId: string; strategyId: string },
) {
  if (snapshot.length > 32000) throw Error("Teaching envelope too large");
  const header = snapshot.match(
    /^\s*\{\s*"questionId"\s*:\s*("(?:[^"\\]|\\.)*")\s*,\s*"strategyId"\s*:\s*("(?:[^"\\]|\\.)*")\s*,(?:\s*"move"\s*:\s*"[a-z_]+"\s*,)?\s*"steps"\s*:\s*\[/,
  );
  if (!header) return [];
  if (
    JSON.parse(header[1]) !== identity.questionId ||
    JSON.parse(header[2]) !== identity.strategyId
  )
    throw Error("Teaching task identity changed");
  const steps: TeachingStep[] = [];
  let start = header[0].length;
  while (start < snapshot.length) {
    while (/\s/.test(snapshot[start] ?? "") && start < snapshot.length) start++;
    if (snapshot[start] !== "{") break;
    let depth = 0,
      string = false,
      escaped = false,
      end = -1;
    for (let i = start; i < snapshot.length; i++) {
      const c = snapshot[i];
      if (string) {
        if (escaped) escaped = false;
        else if (c === "\\") escaped = true;
        else if (c === '"') string = false;
      } else if (c === '"') string = true;
      else if (c === "{" || c === "[") depth++;
      else if (c === "}" || c === "]") {
        if (--depth === 0) {
          end = i + 1;
          break;
        }
      }
    }
    if (end < 0) break;
    let delimiter = end;
    while (delimiter < snapshot.length && /\s/.test(snapshot[delimiter]))
      delimiter++;
    if (!/[,\]]/.test(snapshot[delimiter] ?? "")) break;
    if (steps.length >= 16) throw Error("Too many teaching steps");
    steps.push(
      teachingStepSchema.parse(JSON.parse(snapshot.slice(start, end))),
    );
    if (snapshot[delimiter] === "]") break;
    start = delimiter + 1;
  }
  return steps;
}

/** The move a streamed reply declared before its first step, if any. */
export function streamedMove(snapshot: string) {
  return snapshot.match(
    /^\s*\{\s*"questionId"\s*:\s*"(?:[^"\\]|\\.)*"\s*,\s*"strategyId"\s*:\s*"(?:[^"\\]|\\.)*"\s*,\s*"move"\s*:\s*"([a-z_]+)"/,
  )?.[1];
}
