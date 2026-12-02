"use client";

import { ExternalLink, Mic, Square } from "lucide-react";
import { useState } from "react";
import type { AskResponse } from "@/app/api/ask/route";
import { DRUGS } from "@/lib/domain/drugs";
import type { Patient } from "@/lib/domain/types";
import type { KairoStore } from "@/lib/store";
import { useSpeech } from "@/lib/use-speech";
import { cn } from "@/lib/utils";

/**
 * Dudas del paciente respondidas solo con el prospecto oficial (AEMPS), con citas.
 * Por defecto pregunta por su propio tratamiento, que ya conocemos: el paciente no tiene que elegir.
 */
const OTHER = "__otro__";
/** Prefijo con el que se guarda la pregunta junto a su respuesta, para mostrarla luego como un chat. */
export const ASKED = "Preguntaste: ";

export function AskCard({
  patient,
  store,
  onReport,
}: {
  patient: Patient;
  store: KairoStore;
  onReport: (text: string) => void;
}) {
  const mine = [patient.drugId, ...(patient.coDrugIds ?? [])].filter((id) => DRUGS[id]);
  const [target, setTarget] = useState<string>(mine[0] ?? OTHER);
  const [medicine, setMedicine] = useState("");
  const [question, setQuestion] = useState("");
  const [asked, setAsked] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AskResponse | null>(null);
  const speech = useSpeech();
  const [voiceBase, setVoiceBase] = useState("");
  // Lo dictado se añade a lo ya escrito.
  const draft = speech.listening ? [voiceBase, speech.transcript].filter(Boolean).join(" ") : question;
  const isOther = target === OTHER;
  const ready = draft.trim() && (!isOther || medicine.trim().length >= 2);
  const label = (id: string) => `${DRUGS[id].brand} (${DRUGS[id].name.toLowerCase()})`;

  function toggleMic() {
    if (speech.listening) {
      speech.stop();
      setQuestion(draft);
      return;
    }
    setVoiceBase(question);
    speech.start();
  }

  async function ask() {
    if (speech.listening) speech.stop();
    const q = draft.trim();
    if (!q) return;
    setLoading(true);
    setResult(null);
    setAsked(q);
    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: q,
          ...(isOther ? { medicine: medicine.trim() } : { drugId: target }),
          patientDrugIds: mine,
        }),
      });
      const data = (await res.json()) as AskResponse;
      setResult(data);
      setQuestion("");
      // Se guarda solo en las conversaciones del paciente: enfermería no la ve (el panel oculta "sistema").
      // Si le preocupa, el paciente puede contárselo a enfermería desde la respuesta.
      const about = isOther ? medicine.trim() : DRUGS[target]?.name;
      await store.addMessage({
        patientId: patient.id,
        sender: "sistema",
        body: [`${ASKED}${q}${about ? ` (sobre ${about})` : ""}`, data.answer, data.source && `Fuente: ${data.source.title}`]
          .filter(Boolean)
          .join("\n\n"),
      });
    } finally {
      setLoading(false);
    }
  }

  if (result) {
    return (
      <section aria-live="polite" className="flex flex-1 flex-col gap-4">
        <p className="text-muted">Has preguntado: {asked}</p>
        <p className="text-xl leading-snug whitespace-pre-line">{result.answer}</p>
        <div className={cn("flex flex-col gap-2 rounded-2xl p-4", result.shouldReport ? "bg-ambar-tint" : "bg-paper")}>
          <p className="leading-snug">
            {result.shouldReport
              ? "Si esto te está pasando, cuéntaselo al equipo de enfermería."
              : "Esta respuesta no le llega al equipo de enfermería. Si te preocupa, cuéntaselo."}
          </p>
          <button
            onClick={() => onReport(asked)}
            className={cn(
              "min-h-14 rounded-full text-lg font-bold",
              result.shouldReport ? "bg-brand text-white" : "border-2 border-brand bg-surface text-brand",
            )}
          >
            Contárselo a enfermería
          </button>
        </div>
        {result.source && (
          <a
            href={result.source.url}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-2 font-bold text-brand underline underline-offset-4"
          >
            Lo dice el prospecto oficial <ExternalLink className="size-4" aria-hidden />
          </a>
        )}
        {result.citations.length > 0 && (
          <details className="rounded-xl bg-paper p-4">
            <summary className="cursor-pointer font-bold">Ver el texto del prospecto</summary>
            <ul className="mt-2 space-y-2">
              {result.citations.map((c) => (
                <li key={c.text} className="leading-snug">
                  «{c.text.length > 220 ? `${c.text.slice(0, 220)}…` : c.text}»
                </li>
              ))}
            </ul>
          </details>
        )}
        <button
          onClick={() => setResult(null)}
          className="mt-auto min-h-14 rounded-full border-2 border-line text-lg font-bold"
        >
          Hacer otra pregunta
        </button>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-4">
      <label htmlFor="duda" className="font-display text-2xl font-bold">
        ¿Qué quieres saber?
      </label>

      {isOther ? (
        <input
          aria-label="Nombre del medicamento"
          value={medicine}
          onChange={(e) => setMedicine(e.target.value)}
          placeholder="Nombre de la caja, por ejemplo: Fortasec"
          className="min-h-14 rounded-xl border-2 border-line px-4 text-lg focus:border-brand focus:outline-none"
        />
      ) : mine.length > 1 ? (
        <div role="radiogroup" aria-label="Medicamento" className="flex flex-wrap gap-2">
          {mine.map((id) => (
            <button
              key={id}
              role="radio"
              aria-checked={target === id}
              onClick={() => setTarget(id)}
              className={cn(
                "min-h-12 rounded-full border-2 px-4 font-bold",
                target === id ? "border-brand bg-brand-tint" : "border-line",
              )}
            >
              {label(id)}
            </button>
          ))}
        </div>
      ) : (
        <p className="leading-snug">Sobre tu medicación: {label(target)}.</p>
      )}

      <div className="flex items-end gap-2">
        <textarea
          id="duda"
          rows={4}
          value={draft}
          readOnly={speech.listening}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Escríbela o pulsa el micrófono y pregúntalo hablando."
          className="flex-1 rounded-2xl border-2 border-line p-4 text-lg leading-snug focus:border-brand focus:outline-none"
        />
        <button
          onClick={toggleMic}
          disabled={!speech.supported || loading}
          aria-label={speech.listening ? "Dejar de escuchar" : "Preguntar hablando"}
          aria-pressed={speech.listening}
          className={cn(
            "relative flex size-14 shrink-0 items-center justify-center rounded-full text-white disabled:opacity-40",
            speech.listening ? "bg-rojo" : "bg-brand",
          )}
        >
          {speech.listening && (
            <span aria-hidden className="absolute inset-0 animate-ping rounded-full bg-rojo/40 motion-reduce:animate-none" />
          )}
          {speech.listening ? <Square className="relative size-5 fill-current" aria-hidden /> : <Mic className="size-6" aria-hidden />}
        </button>
      </div>
      {speech.listening && (
        <p className="flex items-center gap-2 font-bold text-rojo">
          <span aria-hidden className="size-2.5 animate-pulse rounded-full bg-rojo" /> Te escuchamos…
        </p>
      )}
      {speech.error && <p className="text-rojo">{speech.error}</p>}
      <button
        onClick={ask}
        disabled={!ready || loading}
        className="min-h-14 rounded-full bg-brand text-lg font-bold text-white disabled:opacity-40"
      >
        {loading ? "Buscando en el prospecto…" : "Preguntar"}
      </button>
      <button
        onClick={() => setTarget(isOther ? (mine[0] ?? OTHER) : OTHER)}
        className="min-h-12 self-start font-bold text-brand underline underline-offset-4"
      >
        {isOther ? "Es sobre mi medicación" : "Es sobre otro medicamento"}
      </button>
    </section>
  );
}
