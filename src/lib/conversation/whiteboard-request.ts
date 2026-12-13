/** A per-turn delivery request, not permission to reveal an assessment answer. */
export function whiteboardRequest(
  text: string,
): "requested" | "declined" | undefined {
  const board =
    /\b(?:white\s*board|blackboard|chalkboard|board|canvas|diagram)\b/i;
  if (!board.test(text)) return undefined;
  if (
    /(?:don['’]t|do not|no need to|stop)\s+(?:please\s+)?(?:draw(?:ing)?|writ(?:e|ing)|show(?:ing)?|us(?:e|ing))\b.{0,45}(?:white\s*board|board|canvas|diagram)|\b(?:no|without)\s+(?:a |the |any )?(?:white\s*board|board|canvas|diagram)|(?:board|canvas|diagram).{0,20}(?:not needed|unnecessary)/i.test(
      text,
    )
  )
    return "declined";
  return /\b(?:teach|explain|show|draw|write|use|work|solve|put|walk|demonstrate)\b/i.test(
    text,
  ) ||
    /(?:on|using|with) (?:the |a |your )?(?:white\s*board|board|canvas|diagram)/i.test(
      text,
    )
    ? "requested"
    : undefined;
}
