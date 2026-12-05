"use client";

import { CircleAlert, Phone, PhoneCall } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Message } from "@/lib/domain/types";

/**
 * Pantalla de alerta del paciente (semáforo rojo).
 * Pensada para una persona mayor que se encuentra mal: un mensaje y, como mucho, una decisión por pantalla.
 * Kairo vigila el tiempo por el paciente: si pasa el plazo sin respuesta de enfermería, la pantalla cambia sola.
 *
 * Estados:
 * - Urgencia («Llama ahora al 112»): rojo completo, el 112 es la acción principal.
 * - 1 · Recibido: fondo blanco, franja roja. «Enfermería ha recibido tu aviso» con la hora, y la hora a la que,
 *   si no ha hablado con enfermería, debe llamar a oncología. No promete una llamada ni un plazo del equipo.
 * - 2 · Visto: fondo blanco, franja roja. «Enfermería ha visto tu aviso» con la hora, y su mensaje, grande.
 * - 3 · Pasa el plazo sin respuesta: rojo completo. «Llama tú a oncología».
 *
 * Contraste: texto blanco sobre rojo-alerta (#a8222b) y rojo-alerta sobre blanco = 7,17:1 (WCAG AAA).
 */

/** Tiempo sin respuesta de enfermería antes de pedir al paciente que llame él. Pendiente de validar por enfermería. */
export const PLAZO_MINUTOS = 60;

/** Teléfono del servicio de oncología del centro. Sin él (demo), el botón se ve pero no llama. */
const ONCOLOGY_PHONE = process.env.NEXT_PUBLIC_KAIRO_TELEFONO_ONCOLOGIA?.replace(/[^\d+]/g, "") || null;

const HOUR = new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit" });
const at = (iso: string | number) => HOUR.format(new Date(iso));

export function AlertScreen({
  emergency,
  oralDrug,
  nurseNews,
  sentAt,
  onHome,
}: {
  emergency: boolean;
  oralDrug: boolean;
  nurseNews?: Message;
  sentAt: string;
  onHome: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  const [forced, setForced] = useState(false);
  const taps = useRef<number[]>([]);

  // Revisa el plazo cada 30 segundos.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  // Demo: saltar al estado 3 sin esperar. Alt + Mayús + P en el ordenador, o tres toques seguidos en el icono.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && e.shiftKey && e.code === "KeyP") setForced(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  function tapIcon() {
    const t = Date.now();
    taps.current = [...taps.current.filter((x) => t - x < 1200), t];
    if (taps.current.length >= 3) setForced(true);
  }

  const sent = new Date(sentAt).getTime();
  const overdue = forced || now - sent > PLAZO_MINUTOS * 60_000;

  if (emergency) {
    return (
      <RedScreen>
        <PhoneCall className="size-10" aria-hidden />
        <h1 className="font-display text-3xl leading-tight font-bold">Llama ahora al 112</h1>
        <p className="text-xl leading-snug">Lo que nos cuentas no puede esperar.</p>
        {oralDrug && <p className="text-xl leading-snug">No tomes la siguiente dosis hasta hablar con tu equipo.</p>}
        <a href="tel:112" className={`${pill} bg-white text-rojo-alerta`}>
          <Phone className="size-6" aria-hidden /> Llamar al 112
        </a>
        <Footer onHome={onHome} tone="rojo" />
      </RedScreen>
    );
  }

  if (!nurseNews && overdue) {
    return (
      <RedScreen>
        <span onClick={tapIcon} aria-hidden className="self-start">
          <Phone className="size-10" />
        </span>
        <h1 className="font-display text-3xl leading-tight font-bold">Llama tú a oncología</h1>
        <p className="text-xl leading-snug">No hemos podido hablar contigo todavía.</p>
        <OncologyButton />
        <Footer onHome={onHome} tone="rojo" ask112 />
      </RedScreen>
    );
  }

  return (
    <section
      role="alert"
      className="flex min-h-[100dvh] flex-col bg-white text-ink md:min-h-[780px] md:overflow-hidden md:rounded-[2rem]"
    >
      <p className="flex items-center gap-2 bg-rojo-alerta px-6 py-3 text-lg font-bold text-white">
        <CircleAlert className="size-5" aria-hidden /> Atención hoy
      </p>
      <div className="flex flex-1 flex-col gap-5 p-6">
        {nurseNews ? (
          <>
            <h1 className="font-display text-3xl leading-tight font-bold">Enfermería ha visto tu aviso</h1>
            <div aria-live="assertive" className="rounded-2xl bg-brand-tint p-5">
              <p className="text-lg">Te ha escrito a las {at(nurseNews.createdAt)}</p>
              <p className="mt-1 text-2xl leading-snug font-bold whitespace-pre-line">«{nurseNews.body}»</p>
            </div>
          </>
        ) : (
          <>
            <span onClick={tapIcon} aria-hidden className="self-start text-rojo-alerta">
              <PhoneCall className="size-10" />
            </span>
            <h1 className="font-display text-3xl leading-tight font-bold">Enfermería ha recibido tu aviso</h1>
            <p className="text-xl leading-snug">
              Lo ha recibido a las <strong>{at(sentAt)}</strong>. Ten el teléfono cerca.
            </p>
            <p className="text-xl leading-snug">
              Si a las <strong>{at(sent + PLAZO_MINUTOS * 60_000)}</strong> no has hablado con enfermería, llama a oncología.
              Te lo recordaremos aquí.
            </p>
          </>
        )}
        <Footer onHome={onHome} tone="blanco" ask112 />
      </div>
    </section>
  );
}

const pill = "flex min-h-14 items-center justify-center gap-3 rounded-full text-xl font-bold";

function RedScreen({ children }: { children: React.ReactNode }) {
  return (
    <section
      role="alert"
      aria-live="assertive"
      className="flex min-h-[100dvh] flex-col gap-5 bg-rojo-alerta p-6 text-white md:min-h-[780px] md:rounded-[2rem]"
    >
      {children}
    </section>
  );
}

function OncologyButton() {
  const [demoNote, setDemoNote] = useState(false);
  const cls = `${pill} bg-white text-rojo-alerta`;
  if (ONCOLOGY_PHONE) {
    return (
      <a href={`tel:${ONCOLOGY_PHONE}`} className={cls}>
        <Phone className="size-6" aria-hidden /> Llamar a oncología
      </a>
    );
  }
  return (
    <>
      <button type="button" onClick={() => setDemoNote(true)} className={cls}>
        <Phone className="size-6" aria-hidden /> Llamar a oncología
      </button>
      {demoNote && (
        <p role="status" className="text-lg">
          En la demo no se hace la llamada. En un hospital, este botón llama al teléfono de su servicio de oncología.
        </p>
      )}
    </>
  );
}

function Footer({ onHome, tone, ask112 = false }: { onHome: () => void; tone: "rojo" | "blanco"; ask112?: boolean }) {
  const red = tone === "rojo";
  return (
    <div className={`mt-auto flex flex-col gap-3 border-t pt-5 ${red ? "border-white/40" : "border-line"}`}>
      {ask112 && (
        <>
          <p className="text-xl leading-snug">¿Te falta el aire, te duele el pecho o sangras?</p>
          <a
            href="tel:112"
            className={`${pill} border-2 ${red ? "border-white text-white" : "border-rojo-alerta text-rojo-alerta"}`}
          >
            <Phone className="size-6" aria-hidden /> Llamar al 112
          </a>
        </>
      )}
      {/* Enlace de texto, con área táctil de 48 px de alto. */}
      <button
        type="button"
        onClick={onHome}
        className={`min-h-12 self-center px-4 text-lg underline underline-offset-4 ${red ? "text-white" : "text-brand"}`}
      >
        Volver al inicio
      </button>
    </div>
  );
}
