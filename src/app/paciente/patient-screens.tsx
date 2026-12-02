"use client";

import { CalendarDays, Pill, Stethoscope } from "lucide-react";
import { DRUGS, regimenName } from "@/lib/domain/drugs";
import { dailyLevels, type PatientSummary } from "@/lib/domain/summary";
import type { Message, TriageLevel } from "@/lib/domain/types";
import { cn, relativeTime } from "@/lib/utils";

/** Pantallas secundarias de la app del paciente: cita, conversaciones y calendario. */

const DATE_LONG = new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long" });

function daysFromToday(n: number) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + n);
  return d;
}

export function NextVisit({ s }: { s: PatientSummary }) {
  const when = s.daysToVisit === 0 ? "Hoy" : s.daysToVisit === 1 ? "Mañana" : `Dentro de ${s.daysToVisit} días`;
  const drug = DRUGS[s.patient.drugId];
  return (
    <section className="flex flex-col gap-5">
      <h1 className="font-display text-3xl font-bold">Tu próxima cita</h1>
      <div className="rounded-3xl bg-brand p-6 text-white">
        <p className="text-lg text-white/80">{when}</p>
        <p className="mt-1 font-display text-3xl leading-tight font-bold first-letter:uppercase">
          {DATE_LONG.format(daysFromToday(s.daysToVisit))}
        </p>
        <p className="mt-4 flex items-center gap-3 text-xl">
          <Stethoscope className="size-6 shrink-0" aria-hidden /> Con {s.patient.oncologist}
        </p>
      </div>
      <div className="flex items-start gap-3 rounded-2xl bg-paper p-5">
        <Pill className="mt-0.5 size-6 shrink-0 text-brand" aria-hidden />
        <p className="text-lg leading-snug">
          Llevas {s.dayOfCycle} días con {regimenName(s.patient)}.
          {drug?.schedule && <span className="mt-1 block text-muted">Pauta: {drug.schedule.toLowerCase()}.</span>}
        </p>
      </div>
      <p className="text-lg leading-snug text-muted">
        Lo que nos cuentes hasta entonces le llegará resumido a {s.patient.oncologist}, para que la consulta se
        centre en lo importante.
      </p>
    </section>
  );
}

export function Conversations({ messages }: { messages: Message[] }) {
  return (
    <section className="flex flex-col gap-5">
      <h1 className="font-display text-3xl font-bold">Tus conversaciones</h1>
      {messages.length === 0 ? (
        <p className="text-lg text-muted">Cuando tu enfermera te escriba, lo verás aquí.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {messages.map((m) => (
            <li
              key={m.id}
              className={cn(
                "max-w-[90%] rounded-2xl px-4 py-3 text-lg leading-snug whitespace-pre-line",
                m.sender === "paciente" ? "self-end rounded-br-md bg-brand text-white" : "rounded-bl-md bg-paper",
              )}
            >
              {m.body}
              <span className={cn("mt-1 block text-base", m.sender === "paciente" ? "text-white/85" : "text-muted")}>
                {m.sender === "enfermeria" ? "Tu enfermera" : m.sender === "sistema" ? "Prospecto oficial" : "Tú"},{" "}
                {relativeTime(m.createdAt)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const PLAIN_LEVEL: Record<TriageLevel, { label: string; dot: string }> = {
  verde: { label: "Te encontrabas bien", dot: "bg-verde text-white" },
  ambar: { label: "Tenías molestias", dot: "bg-ambar text-white" },
  rojo: { label: "Necesitaste atención", dot: "bg-rojo text-white" },
};
const WEEKDAYS = ["L", "M", "X", "J", "V", "S", "D"];
const MONTH = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long" });

export function StatusCalendar({ s }: { s: PatientSummary }) {
  const DAYS = 28;
  const levels = dailyLevels(s.reports, DAYS);
  const first = daysFromToday(-(DAYS - 1));
  const offset = (first.getDay() + 6) % 7; // lunes = 0
  const cells: ({ date: Date; level: TriageLevel | null; today: boolean } | null)[] = [
    ...Array(offset).fill(null),
    ...levels.map((level, i) => ({ date: daysFromToday(i - (DAYS - 1)), level, today: i === DAYS - 1 })),
  ];
  const told = levels.filter(Boolean).length;

  return (
    <section className="flex flex-col gap-5">
      <h1 className="font-display text-3xl font-bold">Cómo has estado</h1>
      <p className="text-lg leading-snug">
        En las últimas 4 semanas nos has contado cómo estabas {told} {told === 1 ? "día" : "días"}.
      </p>
      <div className="rounded-3xl border-2 border-line p-4">
        <p className="mb-3 text-center text-base text-muted">
          Del {MONTH.format(first)} a hoy
        </p>
        <div className="grid grid-cols-7 gap-1.5 text-center" role="grid" aria-label="Calendario de las últimas 4 semanas">
          {WEEKDAYS.map((d) => (
            <span key={d} className="pb-1 text-base font-bold text-muted">
              {d}
            </span>
          ))}
          {cells.map((c, i) =>
            c ? (
              <span
                key={i}
                role="gridcell"
                aria-label={`${DATE_LONG.format(c.date)}: ${c.level ? PLAIN_LEVEL[c.level].label : "no nos contaste nada"}`}
                className={cn(
                  "flex aspect-square items-center justify-center rounded-full text-base font-bold",
                  c.level ? PLAIN_LEVEL[c.level].dot : "border-2 border-dashed border-line text-muted",
                  c.today && "ring-3 ring-brand ring-offset-2",
                )}
              >
                {c.date.getDate()}
              </span>
            ) : (
              <span key={i} />
            ),
          )}
        </div>
      </div>
      <ul className="flex flex-col gap-2 text-lg">
        {(["verde", "ambar", "rojo"] as TriageLevel[]).map((l) => (
          <li key={l} className="flex items-center gap-3">
            <span aria-hidden className={cn("size-5 rounded-full", PLAIN_LEVEL[l].dot)} /> {PLAIN_LEVEL[l].label}
          </li>
        ))}
        <li className="flex items-center gap-3">
          <span aria-hidden className="size-5 rounded-full border-2 border-dashed border-line" /> No nos contaste nada
        </li>
      </ul>
      <p className="flex items-start gap-3 rounded-2xl bg-paper p-4 text-lg leading-snug">
        <CalendarDays className="mt-0.5 size-6 shrink-0 text-brand" aria-hidden />
        El círculo marcado es hoy. Tu próxima cita es dentro de {s.daysToVisit} días.
      </p>
    </section>
  );
}
