# Tutor brevity and first latency improvements

October 13, 2026.

`responsePlan.speechBudget` is the shared response-length contract for the
speaker, model-output validation, repair instruction, and authored fallback.
Limits are ceilings, not targets:

| Turn                                         | Default explanation allowance  |
| -------------------------------------------- | ------------------------------ |
| Standalone definition                        | 35 words                       |
| Hint or ordinary feedback                    | 35 words                       |
| Conceptual explanation or worked example     | 70 words; 50 in grades 1–3     |
| Explicit detailed explanation                | 180 words; 120 in grades 1–3   |
| Explicit brief explanation                   | At most 35 words               |
| Ordinary social conversation                 | 30 words                       |
| Exact greetings / thanks / connection checks | Short authored acknowledgement |

A required curriculum question receives its own allowance and stays verbatim.
A long visible task does not enlarge an unrelated definition's allowance.
Exact repeats retain the prior wording. Authorized answer reveals and session
completion/review keep their existing delivery policy.

Length requests distinguish negated detail requests from requests for detail.
“Keep your answers short” and “from now on” persist a session preference;
requests for an individual answer temporarily override that preference. This
is deliberately bounded phrase recognition, not a general language parser.
Displayed answer selections cannot change the persisted preference.

Generated speech is validated before delivery. An overlong response receives
one repair attempt with the same budget, then uses the bounded authored draft.
Authored fallback prose is shortened only at sentence boundaries; it never
cuts numeric expressions or the required question. If no sentence fits, a
short clarification replaces the unusable prose. Full lesson and checked
example content remains in the teaching context and existing board sources.

## Calls avoided

- Exact greetings, thanks and connection checks bypass both model stages.
- Plain pause/resume commands use the existing deterministic response.
- Standalone definitions with explicit terms bypass interpretation and still
  use the tutor model, teaching context, and output validation.
- Compound utterances, backward references, answer reasoning and ambiguity
  retain semantic interpretation. “Thanks, but why…?” is not an acknowledgement.
- The existing correct-answer advancement shortcut remains in place.

Delivery receipts and telemetry now have independent ordered queues. The next
turn waits only for receipts, including interrupted speech. Telemetry has a
32-item backlog limit and a three-second request deadline. Receipt requests
have a five-second deadline; failed receipts are reported and are never
represented as delivered speech. Model-turn requests keep their existing
deadline. This does not introduce speculative grading or progressive audio.

## Verification

Regression coverage checks negation, age/depth budgets, persistent preferences,
long task prompts, exact repeat behavior, repair/fallback bounds, model-call
counts, compound turns, delivery receipts, and a blocked telemetry request.
Tests use synthetic records in temporary databases and injected model adapters.

```sh
node --import tsx --test tests/*.test.ts
npm run typecheck
```

These checks establish routing and response bounds, not live provider latency.
Restart the voice worker to load `agents/primer.ts` and `agents/persistence.ts`.
Turn-detector tuning remains separate from the work below.

## Conversation continuity and unified teaching steps — October 19, 2026

The conversation speaker now uses the same structured teaching steps for typed
and streamed voice responses. Each step contains one complete spoken sentence
(the exact required question is an exception) and an optional board command.
Code waits for a fully closed JSON object, validates task identity, cumulative
speech bounds and drawing references, and then persists speech and actions
together. No extra planner model call is added. Once a prefix has been emitted,
it cannot be rewritten or replayed by a repair; an interruption stops delivery.

The board defaults to no new drawing. The model can select checked, code-owned
visual candidates or write a short verbatim principle from the current sentence.
It cannot generate executable drawing code or invent numerical parameters.
Candidate availability does not imply that a visual is useful. A schema-valid
selection is not proof of pedagogical usefulness; the selection prompt, source
checks and classroom evaluation are still necessary. There is no automatic
question copy or first-sentence note. New actions start with their spoken step;
the previous delivered board is retained without reanimating until then.

Continuity includes the student's checked answer, stated understanding and doubt,
plus the last delivered explanations, failed mechanisms and the active gap's
earlier explanation even after a tangent. Speaker context excludes the current
authored draft from delivered history. Voice delivery receipts are authoritative:
generating a new chunk must never mark it as heard just because the previous
receipt had caught up. These are bounded behavioral improvements, not a claim
that the model can diagnose every misunderstanding or replace educator review.

Focused checks cover interrupted tails, stale writers, board dependencies,
optional visuals, retained notes, progressive playback, reduced motion and
compound-answer continuity. Synthetic live checks used both a speech-only reply
and a reply selecting a fraction visual, without fallback. After tightening the
sentence-step contract, a final live probe returned four steps: first checked
text at 5.284 seconds and full response at 7.723 seconds. This single sample is
not a latency benchmark and excludes speech recognition, TTS and audio playback.
The board uses the existing SVG/handwriting renderer; a broader generative
animation library is not part of this change.

## Visual questions and full voice timing — October 19 follow-up

Validated board questions now bypass interpretation and go directly to the
tutor with the selected visible state. This is a narrow fast path, not a
shortcut for ordinary answer reasoning. Requests for another example exclude
already-delivered examples; attempts and the assessment question stay intact.
New fraction, balance-equation, particle and source-emphasis primitives use the
same teaching-step stream, without extra model requests or animation services.

Worker metrics now carry request/turn/speech-handle IDs. End-of-utterance wait,
final-transcript delay, orchestration first checked text, and TTS first audio
bytes are separate. Streaming STT audio duration is no longer mislabeled as
recognition latency. The browser samples local/remote audio levels to estimate
speech-end → audible-response time; speech synthesis fallback records its
start event instead. Interruption/disconnection cancels pending measurements.
These are device-level estimates, not acoustic recordings or frame-accurate
speech marks, and overlapping stages must not be summed.

The development UI shows correlated timings and missing measurements honestly.
Device measurements are saved through an authenticated session endpoint;
telemetry is bounded and never blocks lesson delivery. `scripts/voice-report.ts`
opens the configured database read-only and joins the latest 20 requests with
model usage, including individual interpreter/tutor/repair calls. It emits no
student text and makes no provider requests. Unknown costs remain null; voice
service cost is not included. Model and pause-detection settings are unchanged.

The focused automated checks use temporary databases and injected responses.
Six Chrome checks cover transformations, references, progressive playback,
replay, mobile layout and reduced motion. Actual end-to-end voice latency has
not been measured in this follow-up; restart both processes and use a live
microphone session to collect that evidence.
