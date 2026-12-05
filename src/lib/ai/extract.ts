import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { DRUGS } from "../domain/drugs";
import { Output, SYSTEM, toResult, userMessage } from "./extract-prompt";
import { redactIdentifiers } from "./redact";
import type { Measurements, SymptomEntry } from "../domain/types";

export const AI_MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";

export async function extractWithAI(
  text: string,
  drugId?: string,
): Promise<{ symptoms: SymptomEntry[]; measurements: Measurements }> {
  const client = new Anthropic();
  const drug = drugId ? DRUGS[drugId] : undefined;
  const message = await client.messages.parse(
    {
      model: AI_MODEL,
      max_tokens: 1024,
      system: SYSTEM,
      messages: [
        {
          role: "user",
          content: userMessage(redactIdentifiers(text), drug?.name),
        },
      ],
      output_config: { format: zodOutputFormat(Output) },
    },
    { timeout: 15_000, maxRetries: 1 },
  );
  const out = message.parsed_output;
  if (!out) throw new Error("La IA no ha devuelto una respuesta válida");

  return toResult(out);
}
