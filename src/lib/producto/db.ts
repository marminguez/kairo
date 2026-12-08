import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Message, Patient, Report } from "../domain/types";
import type { KairoData } from "../store/types";

// Datos del producto. Dos implementaciones con la misma interfaz:
// - Supabase con la clave de servidor (service_role): la de producción, en Vercel.
// - Archivo JSON local (.data/producto.json): para desarrollo y para el plan B sin red en el portátil.
// El navegador nunca habla con la base de datos: todo pasa por las rutas /api/producto, que comprueban el acceso.

export type NewPatient = Omit<Patient, "id" | "consentAt">;
export type NewProductReport = Omit<Report, "id" | "createdAt">;
export type NewProductMessage = Omit<Message, "id" | "createdAt">;

export interface ProductDb {
  readonly kind: "supabase" | "archivo";
  all(): Promise<KairoData>;
  forPatient(patientId: string): Promise<KairoData>;
  patientByTokenHash(hash: string): Promise<Patient | null>;
  patientById(id: string): Promise<Patient | null>;
  createPatient(p: NewPatient, tokenHash: string): Promise<Patient>;
  setTokenHash(patientId: string, tokenHash: string): Promise<void>;
  setConsent(patientId: string, at: string): Promise<void>;
  setSummarySent(patientId: string, at: string): Promise<void>;
  addReport(r: NewProductReport): Promise<Report>;
  addMessage(m: NewProductMessage): Promise<Message>;
}

export function productStorage(): "supabase" | "archivo" | null {
  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) return "supabase";
  // En Vercel el disco no persiste: sin Supabase, el producto no está disponible.
  if (!process.env.VERCEL) return "archivo";
  return null;
}

let instance: ProductDb | null = null;

export function productDb(): ProductDb {
  if (instance) return instance;
  const kind = productStorage();
  if (kind === "supabase") {
    instance = supabaseDb(createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
      auth: { persistSession: false },
    }));
  } else if (kind === "archivo") {
    instance = fileDb(path.join(process.cwd(), ".data", "producto.json"));
  } else {
    throw new Error("El producto no está configurado: faltan las variables de Supabase.");
  }
  return instance;
}

// ── Supabase ─────────────────────────────────────────────────────────────────

type PatientRow = {
  id: string; name: string; age: number; sex: "F" | "M"; diagnosis: string; drug_id: string; co_drug_ids: string[];
  dose: string; cycle_start: string; next_visit: string; oncologist: string; consent_at: string | null;
  summary_sent_at: string | null;
};
type ReportRow = {
  id: string; patient_id: string; created_at: string; source: "voz" | "texto"; engine: Report["engine"] | null;
  raw_text: string; symptoms: Report["symptoms"]; measurements: Report["measurements"]; triage: Report["triage"];
};
type MessageRow = {
  id: string; patient_id: string; created_at: string; sender: Message["sender"]; body: string; report_id: string | null;
};

const PATIENT_COLUMNS = "id,name,age,sex,diagnosis,drug_id,co_drug_ids,dose,cycle_start,next_visit,oncologist,consent_at,summary_sent_at";

const toPatient = (r: PatientRow): Patient => ({
  id: r.id, name: r.name, age: r.age, sex: r.sex, diagnosis: r.diagnosis, drugId: r.drug_id,
  coDrugIds: r.co_drug_ids ?? [], dose: r.dose, cycleStart: r.cycle_start, nextVisit: r.next_visit,
  oncologist: r.oncologist, consentAt: r.consent_at ?? undefined, summarySentAt: r.summary_sent_at ?? undefined,
});
const toReport = (r: ReportRow): Report => ({
  id: r.id, patientId: r.patient_id, createdAt: r.created_at, source: r.source, engine: r.engine ?? undefined,
  rawText: r.raw_text, symptoms: r.symptoms, measurements: r.measurements, triage: r.triage,
});
const toMessage = (r: MessageRow): Message => ({
  id: r.id, patientId: r.patient_id, createdAt: r.created_at, sender: r.sender, body: r.body,
  reportId: r.report_id ?? undefined,
});

function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

function supabaseDb(db: SupabaseClient): ProductDb {
  async function load(patientId?: string): Promise<KairoData> {
    const since = new Date(Date.now() - 60 * 86_400_000).toISOString();
    let p = db.from("prod_patients").select(PATIENT_COLUMNS).order("created_at");
    let r = db.from("prod_reports").select("*").gte("created_at", since).order("created_at");
    let m = db.from("prod_messages").select("*").gte("created_at", since).order("created_at");
    if (patientId) {
      p = p.eq("id", patientId);
      r = r.eq("patient_id", patientId);
      m = m.eq("patient_id", patientId);
    }
    const [patients, reports, messages] = await Promise.all([p, r, m]);
    return {
      patients: check<PatientRow[]>(patients).map(toPatient),
      reports: check<ReportRow[]>(reports).map(toReport),
      messages: check<MessageRow[]>(messages).map(toMessage),
    };
  }

  return {
    kind: "supabase",
    all: () => load(),
    forPatient: (id) => load(id),
    async patientByTokenHash(hash) {
      const res = await db.from("prod_patients").select(PATIENT_COLUMNS).eq("token_hash", hash).maybeSingle();
      const row = check<PatientRow | null>(res);
      return row ? toPatient(row) : null;
    },
    async patientById(id) {
      const res = await db.from("prod_patients").select(PATIENT_COLUMNS).eq("id", id).maybeSingle();
      const row = check<PatientRow | null>(res);
      return row ? toPatient(row) : null;
    },
    async createPatient(p, tokenHash) {
      const res = await db
        .from("prod_patients")
        .insert({
          name: p.name, age: p.age, sex: p.sex, diagnosis: p.diagnosis, drug_id: p.drugId, co_drug_ids: p.coDrugIds ?? [],
          dose: p.dose, cycle_start: p.cycleStart, next_visit: p.nextVisit, oncologist: p.oncologist, token_hash: tokenHash,
        })
        .select(PATIENT_COLUMNS)
        .single();
      return toPatient(check<PatientRow>(res));
    },
    async setTokenHash(patientId, tokenHash) {
      check(await db.from("prod_patients").update({ token_hash: tokenHash }).eq("id", patientId));
    },
    async setConsent(patientId, at) {
      check(await db.from("prod_patients").update({ consent_at: at }).eq("id", patientId));
    },
    async setSummarySent(patientId, at) {
      check(await db.from("prod_patients").update({ summary_sent_at: at }).eq("id", patientId));
    },
    async addReport(r) {
      const res = await db
        .from("prod_reports")
        .insert({
          patient_id: r.patientId, source: r.source === "voz" ? "voz" : "texto", engine: r.engine ?? null,
          raw_text: r.rawText, symptoms: r.symptoms, measurements: r.measurements, triage: r.triage,
        })
        .select("*")
        .single();
      return toReport(check<ReportRow>(res));
    },
    async addMessage(m) {
      const res = await db
        .from("prod_messages")
        .insert({ patient_id: m.patientId, sender: m.sender, body: m.body, report_id: m.reportId ?? null })
        .select("*")
        .single();
      return toMessage(check<MessageRow>(res));
    },
  };
}

// ── Archivo local ────────────────────────────────────────────────────────────

type FileData = KairoData & { tokens: Record<string, string> };

function fileDb(file: string): ProductDb {
  let queue: Promise<unknown> = Promise.resolve();

  async function read(): Promise<FileData> {
    try {
      return JSON.parse(await readFile(file, "utf8")) as FileData;
    } catch {
      return { patients: [], reports: [], messages: [], tokens: {} };
    }
  }
  async function write(data: FileData) {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(`${file}.tmp`, JSON.stringify(data, null, 2));
    await rename(`${file}.tmp`, file);
  }
  // Las escrituras se encadenan para que dos peticiones a la vez no se pisen.
  function update<T>(fn: (d: FileData) => T): Promise<T> {
    const next = queue.then(async () => {
      const d = await read();
      const out = fn(d);
      await write(d);
      return out;
    });
    queue = next.catch(() => undefined);
    return next;
  }
  const strip = (d: FileData, patientId?: string): KairoData => ({
    patients: d.patients.filter((p) => !patientId || p.id === patientId),
    reports: d.reports.filter((r) => !patientId || r.patientId === patientId),
    messages: d.messages.filter((m) => !patientId || m.patientId === patientId),
  });
  const now = () => new Date().toISOString();

  return {
    kind: "archivo",
    all: async () => strip(await read()),
    forPatient: async (id) => strip(await read(), id),
    async patientByTokenHash(hash) {
      const d = await read();
      const id = Object.entries(d.tokens).find(([, h]) => h === hash)?.[0];
      return d.patients.find((p) => p.id === id) ?? null;
    },
    patientById: async (id) => (await read()).patients.find((p) => p.id === id) ?? null,
    createPatient: (p, tokenHash) =>
      update((d) => {
        const patient: Patient = { ...p, id: randomUUID() };
        d.patients.push(patient);
        d.tokens[patient.id] = tokenHash;
        return patient;
      }),
    setTokenHash: (patientId, tokenHash) =>
      update((d) => {
        d.tokens[patientId] = tokenHash;
      }),
    setConsent: (patientId, at) =>
      update((d) => {
        const p = d.patients.find((x) => x.id === patientId);
        if (p) p.consentAt = at;
      }),
    setSummarySent: (patientId, at) =>
      update((d) => {
        const p = d.patients.find((x) => x.id === patientId);
        if (p) p.summarySentAt = at;
      }),
    addReport: (r) =>
      update((d) => {
        const report: Report = { ...r, id: randomUUID(), createdAt: now() };
        d.reports.push(report);
        return report;
      }),
    addMessage: (m) =>
      update((d) => {
        const message: Message = { ...m, id: randomUUID(), createdAt: now() };
        d.messages.push(message);
        return message;
      }),
  };
}
