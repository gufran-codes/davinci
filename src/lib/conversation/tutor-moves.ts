/** Teaching moves the tutor model may choose among, when code allows them.
 * Kept dependency-free so schemas can use it at module load. */
export const tutorMoves = [
  "hint",
  "direct_explanation",
  "worked_example",
  "analogy_repair",
  "check_understanding",
  "practice",
] as const;
export type TutorMove = (typeof tutorMoves)[number];
