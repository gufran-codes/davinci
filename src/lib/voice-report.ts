import { z } from "zod";
import {
  latencyRows,
  voiceLatencySchema,
  type VoiceLatencyMetric,
} from "./voice-latency";

const usageSchema = z.object({
  requestId: z.string().max(100),
  role: z.string().max(80),
  model: z.string().max(100).optional(),
  status: z.string().max(80),
  durationMs: z.number().finite().nonnegative(),
  inputTokens: z.number().nonnegative().nullable().optional(),
  outputTokens: z.number().nonnegative().nullable().optional(),
  reasoningTokens: z.number().nonnegative().nullable().optional(),
  estimatedUsd: z.number().finite().nonnegative().nullable().optional(),
});

/** Join by identity, never by proximity in time. Whitelist metadata only; no
 * prompts, transcripts, credentials or learner profiles enter this report. */
export function voiceReport(events: { type: string; metadata: unknown }[]) {
  const metrics: VoiceLatencyMetric[] = [];
  const usage: z.infer<typeof usageSchema>[] = [];
  const order = new Set<string>();
  for (const event of events) {
    if (event.type === "voice_latency") {
      const parsed = voiceLatencySchema.safeParse(event.metadata);
      if (parsed.success) {
        metrics.push(parsed.data);
        if (parsed.data.requestId) order.add(parsed.data.requestId);
      }
    } else if (event.type === "model_usage") {
      const parsed = usageSchema.safeParse(event.metadata);
      if (parsed.success) {
        usage.push(parsed.data);
        order.add(parsed.data.requestId);
      }
    }
  }
  return [...order].slice(-20).map((requestId) => {
    const direct = metrics.filter((m) => m.requestId === requestId);
    const turnIds = new Set(
      direct.flatMap((m) => (m.turnId ? [m.turnId] : [])),
    );
    const speechIds = new Set(
      direct.flatMap((m) => (m.speechId ? [m.speechId] : [])),
    );
    const matched = metrics.filter((m) =>
      m.requestId
        ? m.requestId === requestId
        : Boolean(
            (m.turnId && turnIds.has(m.turnId)) ||
            (m.speechId && speechIds.has(m.speechId)),
          ),
    );
    const modelCalls = usage.filter((u) => u.requestId === requestId);
    return {
      requestId,
      turnIds: [...turnIds],
      timings: latencyRows(matched).map((r) => ({
        ...r,
        value: r.value ?? null,
      })),
      modelCalls,
      // A deterministic turn with no usage records is not proof of zero billable usage.
      estimatedModelUsd:
        modelCalls.length && modelCalls.every((u) => u.estimatedUsd != null)
          ? modelCalls.reduce((sum, u) => sum + u.estimatedUsd!, 0)
          : null,
    };
  });
}
