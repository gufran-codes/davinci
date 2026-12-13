# Live teaching whiteboard

Updated 20 October 2026 in the existing Teaching Canvas. No new service, API key, database migration, or animation dependency is required.

## Board-led explanations (Solvely reference)

Observed a signed-in Solvely whiteboard lesson on equivalent fractions and asked
a follow-up about why the numerator changes. The visible lesson introduced a
bar, split its pieces, connected both counts to the fraction, and added counting
labels and written reasoning for the follow-up. Its transcript could locate
passages on the board. This is an observation of the product, not knowledge of
its prompts, model, or backend. Da Vinci keeps its own design and React/SVG runtime.

“Teach me on the whiteboard” is now a per-turn delivery request. The tutor plans
a direct explanation, receives an explicit board-led instruction, and uses
checked diagram candidates with short reasoning notes. The same normalization
runs for text and streamed voice: a useful, checked sentence can become a note
when the model omits one. Questions, filler and copied assessment prompts cannot.
Ordinary conversations do not acquire this requirement. No arbitrary HTML,
JavaScript, geometry, or causal arrows are executed from model output.

The authored fallback also teaches on the board. Correct or explicitly unlocked
fraction/algebra solutions have ordered, checked transformation steps. Pending
tasks show givens and conceptual reasoning, not a computed answer. Fraction
subdivision factors come from the checked target, rather than always doubling.
The final fraction stage labels individual colored pieces when space permits.

The visible “Teach me on the whiteboard” control works without typing. Requested
lessons scroll into view and expose explanation-step navigation, replay, and
questions about written steps. Rewinding is visual-only. A follow-up on an old
diagram remains bound to that diagram's task even after a correct answer has
advanced the current question. Attempts and answer-access limits are unchanged.

Focused regression coverage: `tests/whiteboard-lesson.test.ts`, plus the existing
teaching-step, transformation, and dialogue suites. Browser verification used an
isolated database with model/voice credentials deliberately disabled; it does
not establish live-provider latency, speech quality, or audio synchronization.

## Current teaching transformations and questions

The conversation path uses unified teaching steps: one checked sentence and an
optional selection from code-owned board candidates. Text and streamed speech
share the same contract. Candidate availability is not an instruction to draw;
speech-only steps retain the delivered board. Outside an explicit board request,
there is no automatic question copy or first-sentence note. The older action
types below remain supported.

- Equivalent fractions: a fixed whole and colored area, then animated partition
  lines, then the equivalent-count relationship. Only checked proper fractions
  with readable subdivision counts are offered.
- Algebra: separate, answer-checked positive-integer `ax + b = c` examples show
  subtraction on both sides before equal division. Unsupported equations keep
  their existing renderer; they are not forced into this model.
- Science: the teacher can focus an atom's protons, neutrons or electrons as
  that part is discussed. Unknown counts remain unknown; the cloud is schematic.
- English/Social Studies: source quotes receive progressive emphasis; timeline
  events can be inspected without implying that sequence proves causation.

“Ask about” controls include the current turn, exact action, selected part and
visual cursor. The server checks these against persisted board data, rejects
stale/hidden/incompatible selections, and supplies only that visible state to
the tutor. They bypass the semantic interpreter but still use the tutor model;
they do not award credit, spend attempts or advance the task. Spoken references
such as “Why did both counts change?” use the last delivered transformation.
Manual visual inspection does not mark unplayed speech as heard.

“Another example” excludes previously delivered examples for that question.
Selection still uses checked curriculum examples, not arbitrary invented math.
Ordered transformation stages must occupy separate spoken steps. Existing
marks remain while the next change appears; replay starts a fresh visual pass.

## What runs today

The teaching policy still chooses the strategy, assistance and source visuals. Source-backed visuals become typed CanvasActions. The server aligns their word positions against the final, verified spoken response and persists them with the conversation turn. The browser progressively renders those actions below the question; the student's drawing board remains separate and intact.

New actions:

- `writeText`: progressively writes escaped text; note, calculation or question styling.
- `drawDiagramNode`: draws a labeled node belonging to a diagram.
- `connectDiagramNodes`: animates a connection between visible nodes.
- `highlightText`: highlights source phrases in written text.

Existing math actions still render fraction bars, number-line jumps, arrays, counters and geometry. Calculation steps now retain prior lines. Counters animate into groups. Diagram nodes can be selected, then sent as a conceptual question through the normal conversation endpoint; selecting a node itself awards no mastery credit.

Diagrams use existing approved-by-policy visual data. Curriculum-authored relationships can become arrows; ordinary prose is not reinterpreted as a causal graph. Source passages can become evidence and exact-quote highlights, not copied question cards. Unsupported or oversized visuals retain the existing renderer. A useful principle may be written only when selected and checked against that sentence. Independent tasks receive no new explanatory scaffold.

## Timing and controls

- During voice, the canvas follows delivered transcription boundaries. Diagram phrases are aligned to final wording; unmatched actions use bounded approximate positions.
- LiveKit partial segments accumulate within a turn. Old segment IDs, stale turn receipts and updates after cancellation cannot advance a newer/cancelled scene.
- Without voice, visual steps advance every 1.6 seconds. Pause, next and replay work without making a model request or changing assessment state.
- Pausing visuals during speech interrupts tutor speech. Replay is **visual-only**; it does not replay audio. A new tutor turn resets the old playback timer and scene.
- Reduced-motion preferences remove drawing/entrance animations while retaining the step sequence.
- The final speech receipt can bring the board to the last delivered step if individual word boundaries were absent. This is not guaranteed frame-accurate audio synchronization.

## Try it

Start the application with `npm run dev:all` (or web with `npm run dev` and worker with `npm run voice:dev`). Restart an existing voice worker so it publishes the new turn-tagged progress packets.

1. In a fresh Grade 3 Science ecosystem lesson, ask “Can you show me?” on the food-chain task. The source chain becomes connected nodes. Pause, advance, replay, select a node and ask about it.
2. In Grade 4 Math equivalent fractions, ask for a separate visual example. Observe the fixed colored amount as every piece is split. Ask why both counts change, then request another example.
3. In Grade 7 Math two-step equations, ask for a worked example. Check that the same subtraction and division appear on both sides. In an atomic-structure lesson with known counts, ask about a selected particle instead.
4. Interrupt during speech. Later visual steps should stop; a new response should replace the old plan. Try voice-off playback and reduced motion too.

Focused checks:

```sh
node --import tsx --test tests/live-whiteboard.test.ts tests/live-whiteboard-integration.test.ts tests/guided-teaching.test.ts tests/grounded-support.test.ts tests/conversation.test.ts tests/task-grounding.test.ts tests/voice.test.ts tests/teaching-upgrade.test.ts
E2E_BASE_URL=http://localhost:3000 npx playwright test tests/e2e/live-whiteboard.spec.ts tests/e2e/task-grounding.spec.ts tests/e2e/voice-start.spec.ts
npm run typecheck
npm run lint
npm run build -- --webpack
```

The new focused suites are `visual-transformations`, `teaching-step`,
`teaching-step-integration`, `voice-latency`, and `voice-report`; browser coverage
is in `tests/e2e/teaching-transformations.spec.ts` and `teaching-notes.spec.ts`.
Browser tests mock speech providers and prepared turns; server integration
tests separately exercise checked sources, model context, persistence and
interruption handling. Audible Cartesia/Deepgram playback still needs a live
microphone/speaker check. The development timing panel and read-only
`scripts/voice-report.ts` now help identify the stage responsible for a delay.

## Scope

This is a working source-backed animated renderer, not a free-form scientific illustration generator. It can compose the supported primitives during a lesson. Richer diagrams require suitable educational source data; arbitrary generated frontend code is never executed. Jev is not involved in this implementation.
