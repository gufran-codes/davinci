import { z } from "zod";
const ms = z.number().finite().nonnegative().max(120000).optional();
export const voiceLatencySchema = z.object({
  type: z.enum(["orchestration", "stt", "turn", "tts", "playback"]),
  durationMs: ms,
  ttfbMs: ms,
  endOfUtteranceDelayMs: ms,
  transcriptionDelayMs: ms,
  audioDurationMs: ms,
  speechToAudioMs: ms,
  textToAudioMs: ms,
  requestId: z.string().max(100).optional(),
  turnId: z.string().max(100).optional(),
  speechId: z.string().max(100).optional(),
  measurement: z
    .enum([
      "provider",
      "browser_audio_level_estimate",
      "browser_synthesis_start",
    ])
    .optional(),
  at: z.number().finite(),
});
export type VoiceLatencyMetric = z.infer<typeof voiceLatencySchema>;

/** Same-device monotonic timing. An audio-level threshold estimates audible
 * onset; it is not acoustic proof, and is never summed with overlapping stages. */
export class PlaybackLatency {
  private lastSpeech?: number;
  private response?: { turnId: string; firstTextAt: number };
  private measured = false;
  private previousResponse?: string;
  userAudio(now: number) {
    if (this.response) this.previousResponse = this.response.turnId;
    this.lastSpeech = now;
    this.response = undefined;
    this.measured = false;
  }
  text(turnId: string, now: number) {
    if (
      this.lastSpeech === undefined ||
      this.previousResponse === turnId ||
      this.measured
    )
      return;
    if (!this.response) this.response = { turnId, firstTextAt: now };
    // A later turn supersedes an unanswered one, but append packets don't reset time.
    else if (this.response.turnId !== turnId)
      this.response = { turnId, firstTextAt: now };
  }
  audio(
    now: number,
    at: number,
    measurement: "browser_audio_level_estimate" | "browser_synthesis_start",
  ): VoiceLatencyMetric | undefined {
    if (this.lastSpeech === undefined || !this.response || this.measured)
      return;
    const speechToAudioMs = now - this.lastSpeech,
      textToAudioMs = now - this.response.firstTextAt;
    if (speechToAudioMs < 0 || speechToAudioMs > 120000 || textToAudioMs < 0)
      return;
    this.measured = true;
    return {
      type: "playback",
      turnId: this.response.turnId,
      speechToAudioMs: Math.round(speechToAudioMs),
      textToAudioMs: Math.round(textToAudioMs),
      measurement,
      at,
    };
  }
  cancel() {
    if (this.response) this.previousResponse = this.response.turnId;
    this.lastSpeech = undefined;
    this.response = undefined;
    this.measured = false;
  }
}

export function latencyRows(metrics: VoiceLatencyMetric[]) {
  const recent = <T extends VoiceLatencyMetric["type"]>(type: T) =>
    metrics.findLast((m) => m.type === type);
  const playback = recent("playback");
  const orchestration = playback?.turnId
    ? metrics.findLast(
        (m) => m.type === "orchestration" && m.turnId === playback.turnId,
      )
    : recent("orchestration");
  const matches = (m: VoiceLatencyMetric) =>
    Boolean(
      (orchestration?.speechId && m.speechId === orchestration.speechId) ||
      (orchestration?.requestId && m.requestId === orchestration.requestId) ||
      (playback?.turnId && m.turnId === playback.turnId),
    );
  const turn = metrics.findLast((m) => m.type === "turn" && matches(m));
  const tts = metrics.find((m) => m.type === "tts" && matches(m));
  return [
    {
      label: "Speech end → audible response (estimate)",
      value: playback?.speechToAudioMs,
    },
    {
      label: "Checked text → audio on this device",
      value: playback?.textToAudioMs,
    },
    { label: "Turn decision wait", value: turn?.endOfUtteranceDelayMs },
    { label: "Final transcript delay", value: turn?.transcriptionDelayMs },
    {
      label: "Tutor request → first checked text",
      value: orchestration?.ttfbMs,
    },
    { label: "TTS request → first audio bytes", value: tts?.ttfbMs },
  ];
}
