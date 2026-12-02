"use client";

import {
  ArrowLeft,
  CalendarClock,
  CalendarDays,
  Check,
  Frown,
  ChevronRight,
  Keyboard,
  MessageCircleQuestion,
  MessagesSquare,
  Mic,
  Phone,
  Send,
  Smile,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Logo } from "@/components/brand";
import { AskCard } from "./ask-card";
import { Conversations, NextVisit, StatusCalendar } from "./patient-screens";
import { DEMO_PATIENT_ID } from "@/lib/demo/seed";
import { DRUGS, hasImmunotherapy } from "@/lib/domain/drugs";
import { summarize } from "@/lib/domain/summary";
import { SYMPTOMS } from "@/lib/domain/symptoms";
import { isEmergency, triage } from "@/lib/domain/triage";
import type { Message, Report, SymptomId } from "@/lib/domain/types";
import { useKairo } from "@/lib/store";
import { useSpeech } from "@/lib/use-speech";
import type { ExtractResponse } from "@/app/api/extract/route";
import { cn, relativeTime } from "@/lib/utils";

/**
 * App del paciente. Pensada para personas mayores y poco digitales:
 * una tarea por pantalla, una frase de respuesta, letra grande y nada de términos clínicos.
 */

/** Nombres llanos para devolver al paciente lo que hemos entendido, sin jerga. */
const PLAIN: Partial<Record<SymptomId, string>> = {
  mano_pie: "molestias en manos o pies",
  mucositis: "llagas en la boca",
  disgeusia: "cambios en el gusto",
  ictericia: "ojos amarillos u orina oscura",
  confusion: "confusión",
  vision: "cambios en la vista",
};

function understood(report: Report): string[] {
  const items = report.symptoms.map((x) => PLAIN[x.id] ?? SYMPTOMS[x.id].label.toLowerCase());
  const m = report.measurements;
  if (m.systolic && m.diastolic) items.push(`tensión ${m.systolic}/${m.diastolic}`);
  if (m.temperature) items.push(`temperatura ${m.temperature.toLocaleString("es-ES")} °C`);
  if (m.missedDose) items.push("que no has tomado alguna dosis");
  return items;
}

function list(items: string[]): string {
  return items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} y ${items.at(-1)}`;
}

type View = "inicio" | "contar" | "escribir" | "duda" | "cita" | "historial" | "calendario";

export function PatientApp({ patientId: fixedId }: { patientId?: string } = {}) {
  const fromUrl = useSearchParams().get("p");
  const patientId = fixedId ?? fromUrl ?? DEMO_PATIENT_ID;
  const { data, error, store } = useKairo();
  const [view, setView] = useState<View>("inicio");
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [lastSent, setLastSent] = useState<Report | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const speech = useSpeech();

  if (error) return <p className="p-6 text-lg text-rojo">{error}</p>;
  if (!data || !store) return <p className="p-6 text-lg text-muted">Cargando…</p>;

  const patient = data.patients.find((p) => p.id === patientId);
  if (!patient) return <p className="p-6 text-lg">No encontramos a este paciente. Revisa el enlace.</p>;

  const s = summarize(patient, data.reports);
  const firstName = patient.name.split(" ")[0];
  const messages = data.messages.filter((m) => m.patientId === patient.id);
  // Respuesta de enfermería posterior al último registro: es lo primero que tiene que ver.
  const since = s.latest?.createdAt ?? "";
  const nurseNews = messages.filter((m) => m.sender === "enfermeria" && m.createdAt > since).at(-1);

  async function send(raw: string, source: Report["source"]) {
    if (!store || !raw.trim()) return;
    setSending(true);
    setSendError(null);
    try {
      const res = await fetch("/api/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: raw, drugId: patient!.drugId }),
      });
      if (!res.ok) throw new Error();
      const { symptoms, measurements, engine } = (await res.json()) as ExtractResponse;
      const result = triage(symptoms, measurements, s.reports, undefined, new Date(), {
        immunotherapy: hasImmunotherapy(patient!),
      });
      const report = await store.addReport({
        patientId: patient!.id,
        source,
        engine,
        rawText: raw,
        symptoms,
        measurements,
        triage: result,
      });
      setLastSent(report);
      setText("");
      setView("inicio");
    } catch {
      setSendError("No se ha podido enviar. Comprueba la conexión e inténtalo de nuevo.");
    } finally {
      setSending(false);
    }
  }

  function startTalking() {
    if (speech.supported) speech.start();
    else setView("escribir");
  }

  function sendSpeech() {
    speech.stop();
    void send(speech.transcript, "voz");
  }

  function backHome() {
    setLastSent(null);
    setSendError(null);
    setView("inicio");
  }

  const errorBox = (sendError || speech.error) && (
    <p role="alert" className="rounded-xl bg-rojo-tint p-4 text-lg text-rojo">
      {sendError ?? speech.error}
    </p>
  );

  // ── Después de enviar: una pantalla y una frase, según el semáforo ──
  if (lastSent) {
    const items = understood(lastSent);
    const heard = items.length > 0 && <p className="text-lg leading-snug">Nos has contado: {list(items)}.</p>;

    if (lastSent.triage.level === "rojo") {
      const now = isEmergency(lastSent.symptoms);
      const oral = DRUGS[patient.drugId]?.route === "oral";
      return (
        <section
          role="alert"
          className="flex min-h-[100dvh] flex-col gap-6 bg-rojo p-6 text-white md:min-h-[780px] md:rounded-[2rem]"
        >
          <Logo className="h-6 self-start text-white" />
          <h1 className="font-display text-3xl leading-tight font-bold">
            {now ? "Llama ahora al 112" : "Esto necesita atención hoy"}
          </h1>
          <p className="text-xl leading-snug">
            {now
              ? "Lo que nos cuentas no puede esperar. Llama al 112 o ve a urgencias."
              : "Tu enfermera ya tiene el aviso y te llamará hoy. Ten el teléfono cerca."}
          </p>
          {now && oral && (
            <p className="text-xl leading-snug">No tomes la siguiente dosis hasta hablar con tu equipo.</p>
          )}
          <a
            href="tel:112"
            className="flex min-h-16 items-center justify-center gap-3 rounded-full bg-white text-xl font-bold text-rojo"
          >
            <Phone className="size-6" aria-hidden /> Llamar al 112
          </a>
          {!now && (
            <p className="text-lg leading-snug">
              Llama al 112 si te falta el aire, te duele el pecho, sangras o te notas confuso.
            </p>
          )}
          {nurseNews && <NurseNews message={nurseNews} tone="rojo" />}
          <div className="mt-auto flex flex-col gap-4 border-t border-white/30 pt-5">
            {heard}
            <button onClick={backHome} className="min-h-14 rounded-full border-2 border-white text-lg font-bold">
              Volver al inicio
            </button>
          </div>
        </section>
      );
    }

    return (
      <div className="flex flex-col gap-6 p-6 text-lg">
        <Logo className="h-6 self-start text-brand" />
        <section aria-live="polite" className="flex flex-col gap-4">
          <span
            aria-hidden
            className={cn(
              "flex size-16 items-center justify-center rounded-full text-white",
              lastSent.triage.level === "ambar" ? "bg-ambar" : "bg-verde",
            )}
          >
            <Check className="size-9" />
          </span>
          <h1 className="font-display text-3xl font-bold">Gracias, {firstName}</h1>
          <p className="text-xl leading-snug">
            {lastSent.triage.level === "ambar"
              ? "Tu enfermera lo revisará y te dirá algo en uno o dos días. Te escribirá aquí o te llamará."
              : "Lo hemos apuntado en tu calendario y se lo hemos enviado a tu enfermera."}
          </p>
          {heard}
        </section>
        {nurseNews && <NurseNews message={nurseNews} />}
        <button onClick={backHome} className="min-h-14 rounded-full bg-brand text-lg font-bold text-white">
          Volver al inicio
        </button>
      </div>
    );
  }

  // ── Hablando ──
  if (speech.listening || (sending && speech.transcript)) {
    return (
      <section aria-live="polite" className="flex flex-col items-center gap-6 p-6 text-lg">
        <Logo className="h-6 self-start text-brand" />
        <span className="relative mt-4 flex size-28 items-center justify-center">
          <span aria-hidden className="absolute inset-0 animate-ping rounded-full bg-brand/25 motion-reduce:animate-none" />
          <span className="relative flex size-28 items-center justify-center rounded-full bg-brand text-white">
            <Mic className="size-11" aria-hidden />
          </span>
        </span>
        <p className="min-h-[4.5rem] w-full text-center text-xl leading-snug">
          {speech.transcript || "Te escuchamos. Cuéntalo con tus palabras."}
        </p>
        <button
          onClick={sendSpeech}
          disabled={!speech.transcript || sending}
          className="flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-brand text-lg font-bold text-white disabled:opacity-40"
        >
          <Send className="size-5" aria-hidden /> {sending ? "Enviando…" : "Enviar a mi enfermera"}
        </button>
        <button
          onClick={() => {
            speech.stop();
            setText(speech.transcript);
            setView("escribir");
          }}
          className="flex min-h-12 items-center gap-2 font-bold text-brand underline underline-offset-4"
        >
          <Keyboard className="size-5" aria-hidden /> Prefiero escribirlo
        </button>
        {errorBox}
      </section>
    );
  }

  // ── No se encuentra bien: elige cómo contarlo ──
  if (view === "contar") {
    return (
      <section className="flex flex-col gap-5 p-6 text-lg">
        <BackButton onClick={backHome} />
        <div>
          <h1 className="font-display text-3xl font-bold">Cuéntanos qué te pasa</h1>
          <p className="mt-2 text-lg leading-snug text-muted">
            Con tus palabras. Se lo enviamos a tu enfermera y queda en tu calendario.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <button
            onClick={() => setView("escribir")}
            className="flex aspect-square flex-col items-center justify-center gap-3 rounded-3xl border-2 border-brand bg-surface text-brand active:scale-[0.97]"
          >
            <Keyboard className="size-11" strokeWidth={1.75} aria-hidden />
            <span className="text-xl font-bold">Escribir</span>
          </button>
          <button
            onClick={startTalking}
            className="flex aspect-square flex-col items-center justify-center gap-3 rounded-3xl bg-brand text-white shadow-[0_14px_30px_-14px_var(--brand)] active:scale-[0.97]"
          >
            <Mic className="size-11" strokeWidth={1.75} aria-hidden />
            <span className="text-xl font-bold">Hablar</span>
          </button>
        </div>
        {errorBox}
      </section>
    );
  }

  // ── Escribir ──
  if (view === "escribir") {
    return (
      <section className="flex flex-col gap-4 p-6 text-lg">
        <BackButton onClick={backHome} />
        <label htmlFor="relato" className="font-display text-2xl font-bold">
          ¿Cómo te encuentras hoy?
        </label>
        <textarea
          id="relato"
          autoFocus
          rows={6}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Por ejemplo: llevo dos días con diarrea, unas seis veces al día."
          className="rounded-2xl border-2 border-line p-4 text-lg leading-snug focus:border-brand focus:outline-none"
        />
        <button
          disabled={!text.trim() || sending}
          onClick={() => send(text, "texto")}
          className="flex min-h-14 items-center justify-center gap-2 rounded-full bg-brand text-lg font-bold text-white disabled:opacity-40"
        >
          <Send className="size-5" aria-hidden /> {sending ? "Enviando…" : "Enviar a mi enfermera"}
        </button>
        {errorBox}
      </section>
    );
  }

  // ── Duda sobre la medicación ──
  if (view === "duda") {
    return (
      <div className="flex flex-col gap-4 p-6 text-lg">
        <BackButton onClick={backHome} />
        <AskCard
          patient={patient}
          store={store}
          onReport={(q) => {
            void send(q, "texto");
          }}
        />
      </div>
    );
  }

  // ── Cita, conversaciones y calendario ──
  if (view === "cita" || view === "historial" || view === "calendario") {
    return (
      <div className="flex flex-col gap-4 p-6 text-lg">
        <BackButton onClick={backHome} />
        {view === "cita" && <NextVisit s={s} />}
        {view === "historial" && <Conversations messages={messages} />}
        {view === "calendario" && <StatusCalendar s={s} />}
      </div>
    );
  }

  // ── Inicio ──
  return (
    <div className="flex flex-col gap-7 p-6 text-lg">
      <header>
        <Logo className="h-6 text-brand" />
        <h1 className="mt-6 font-display text-3xl font-bold">Hola, {firstName}</h1>
      </header>

      {nurseNews && <NurseNews message={nurseNews} />}

      <section aria-labelledby="como-estas" className="flex flex-col gap-4">
        <div>
          <h2 id="como-estas" className="font-display text-2xl font-bold">
            ¿Cómo te encuentras hoy?
          </h2>
          <p className="mt-1 text-lg text-muted">Tu enfermera lo verá.</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <FeelingButton
            icon={Smile}
            label="Estoy bien"
            tone="verde"
            busy={sending}
            onClick={() => send("Hoy me encuentro bien", "texto")}
          />
          <FeelingButton icon={Frown} label="No me encuentro bien" tone="ambar" onClick={() => setView("contar")} />
        </div>
      </section>

      {errorBox}

      <section aria-labelledby="dudas" className="flex flex-col gap-3">
        <h2 id="dudas" className="text-lg leading-snug text-muted">
          Consulta aquí las dudas sobre tu medicación
        </h2>
        <MenuRow icon={MessageCircleQuestion} label="Tengo una duda" onClick={() => setView("duda")} strong />
      </section>

      <section aria-labelledby="otras" className="flex flex-col gap-3">
        <h2 id="otras" className="text-lg text-muted">
          Otras consultas
        </h2>
        <MenuRow
          icon={CalendarClock}
          label="Cuándo es mi próxima cita"
          onClick={() => setView("cita")}
        />
        <MenuRow icon={MessagesSquare} label="Mis conversaciones" onClick={() => setView("historial")} />
        <MenuRow icon={CalendarDays} label="Cómo he estado" onClick={() => setView("calendario")} />
      </section>

      <footer className="text-base leading-snug text-muted">
        {store.mode !== "producto" && "Prototipo con pacientes ficticios. "}
        <Link href="/aviso" className="font-bold text-brand underline underline-offset-4">
          Cómo funciona Kairo
        </Link>
      </footer>
    </div>
  );
}

function FeelingButton({
  icon: Icon,
  label,
  tone,
  onClick,
  busy,
}: {
  icon: LucideIcon;
  label: string;
  tone: "verde" | "ambar";
  onClick: () => void;
  busy?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={busy}
      className={cn(
        "flex min-h-40 flex-col items-center justify-center gap-3 rounded-3xl border-2 bg-surface px-3 text-center active:scale-[0.97] disabled:opacity-60",
        tone === "verde" ? "border-verde/40 hover:border-verde" : "border-ambar/40 hover:border-ambar",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "flex size-16 items-center justify-center rounded-full",
          tone === "verde" ? "bg-verde-tint text-verde" : "bg-ambar-tint text-ambar-ink",
        )}
      >
        <Icon className="size-10" strokeWidth={1.5} />
      </span>
      <span className="text-lg leading-tight font-bold">{busy ? "Enviando…" : label}</span>
    </button>
  );
}

function MenuRow({
  icon: Icon,
  label,
  hint,
  onClick,
  strong,
}: {
  icon: LucideIcon;
  label: string;
  hint?: string;
  onClick: () => void;
  strong?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "flex min-h-16 items-center gap-4 rounded-2xl px-4 text-left active:scale-[0.98]",
        strong ? "border-2 border-brand bg-brand-tint" : "border-2 border-line bg-surface hover:border-brand",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-full",
          strong ? "bg-brand text-white" : "bg-paper text-brand",
        )}
      >
        <Icon className="size-5" />
      </span>
      <span className="flex-1 text-lg font-bold">{label}</span>
      {hint && <span className="text-base text-muted">{hint}</span>}
      <ChevronRight className="size-5 text-muted" aria-hidden />
    </button>
  );
}

function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex min-h-12 items-center gap-2 self-start text-lg font-bold text-brand">
      <ArrowLeft className="size-6" aria-hidden /> Volver
    </button>
  );
}

function NurseNews({ message, tone }: { message: Message; tone?: "rojo" }) {
  return (
    <section
      aria-live="polite"
      className={cn("rounded-2xl p-5", tone === "rojo" ? "bg-white text-ink" : "border-2 border-brand bg-brand-tint")}
    >
      <h2 className="font-display text-xl font-bold">Tu enfermera te ha escrito</h2>
      <p className="mt-2 text-xl leading-snug whitespace-pre-line">{message.body}</p>
      <p className="mt-2 text-base text-muted">{relativeTime(message.createdAt)}</p>
    </section>
  );
}
