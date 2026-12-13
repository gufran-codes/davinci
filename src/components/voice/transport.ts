import type { ConversationPresentation } from "@/lib/teaching/types";
import type { VoiceLatencyMetric } from "@/lib/voice-latency";
export type { VoiceLatencyMetric } from "@/lib/voice-latency";
export type VoiceStatus =
  | "idle"
  | "connecting"
  | "listening"
  | "speaking"
  | "thinking"
  | "paused"
  | "unavailable";
export interface SpeechReceipt {
  turnId: string;
  spokenText: string;
  interrupted: boolean;
}
export interface VoiceCallbacks {
  onTranscript(text: string): void;
  onInterim(text: string): void;
  onStatus(status: VoiceStatus): void;
  onBoundary(words: number): void;
  onReceipt(receipt: SpeechReceipt): void;
  onError(message: string): void;
  onInterrupt(): void;
  onMetric(metric: VoiceLatencyMetric): void;
  onAudioLevel?(level: number): void;
  onPlaybackBlocked?(blocked: boolean): void;
}
export interface VoiceTransport {
  connect(): Promise<void>;
  speak(presentation: ConversationPresentation): void;
  interrupt(): void;
  disconnect(): void;
  enableAudio?(): Promise<void>;
}
export const childTurnTiming = {
  silenceMs: 2100,
  thinkingMs: 3600,
  minInterruptionMs: 180,
  reminderMs: 45000,
};
export function looksLikeThinking(text: string) {
  return /(?:\b(?:um|umm|uh|well|maybe|think|it's|is|and)|\.\.\.)[ .?!]*$/i.test(
    text.trim(),
  );
}
