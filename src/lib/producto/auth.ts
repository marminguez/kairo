import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { productDb, productStorage } from "./db";

// Acceso al producto.
// - Enfermería: código de acceso del centro (KAIRO_ACCESS_CODE). Al entrar se guarda una cookie de sesión firmada,
//   httpOnly, de 12 horas. En un despliegue real se sustituye por el inicio de sesión corporativo del hospital.
// - Paciente: enlace personal con un token aleatorio de 192 bits. Solo se guarda su hash SHA-256.

const COOKIE = "kairo_sesion";
const SESSION_HOURS = 12;

function secret(): string | null {
  return process.env.KAIRO_SESSION_SECRET || process.env.KAIRO_ACCESS_CODE || null;
}

export function productStatus() {
  const storage = productStorage();
  return { configured: Boolean(process.env.KAIRO_ACCESS_CODE && storage), storage };
}

const sha256 = (s: string) => createHash("sha256").update(s).digest();
const sign = (payload: string) => createHmac("sha256", secret()!).update(payload).digest("base64url");

function safeEqual(a: Buffer, b: Buffer) {
  return a.length === b.length && timingSafeEqual(a, b);
}

export function checkAccessCode(code: string): boolean {
  const expected = process.env.KAIRO_ACCESS_CODE;
  if (!expected) return false;
  return safeEqual(sha256(code.trim()), sha256(expected));
}

export async function startNurseSession() {
  const expires = Date.now() + SESSION_HOURS * 3_600_000;
  const payload = `enfermeria.${expires}`;
  (await cookies()).set(COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_HOURS * 3600,
  });
}

export async function endNurseSession() {
  (await cookies()).delete(COOKIE);
}

export async function isNurse(): Promise<boolean> {
  if (!secret()) return false;
  const value = (await cookies()).get(COOKIE)?.value;
  if (!value) return false;
  const i = value.lastIndexOf(".");
  const payload = value.slice(0, i);
  const signature = value.slice(i + 1);
  if (!safeEqual(Buffer.from(signature), Buffer.from(sign(payload)))) return false;
  const expires = Number(payload.split(".")[1]);
  return Number.isFinite(expires) && expires > Date.now();
}

export function newPatientToken(): { token: string; hash: string } {
  const token = randomBytes(24).toString("base64url");
  return { token, hash: hashToken(token) };
}

export function hashToken(token: string): string {
  return sha256(token).toString("hex");
}

/** Paciente al que pertenece el enlace, o null si el enlace no es válido. */
export async function patientFromToken(token: string) {
  if (!/^[A-Za-z0-9_-]{32}$/.test(token)) return null;
  return productDb().patientByTokenHash(hashToken(token));
}

// Límite sencillo de intentos de acceso por IP (en memoria, por instancia).
const attempts = new Map<string, { count: number; until: number }>();
export function tooManyAttempts(ip: string): boolean {
  const now = Date.now();
  const a = attempts.get(ip);
  if (!a || a.until < now) {
    attempts.set(ip, { count: 1, until: now + 15 * 60_000 });
    return false;
  }
  a.count++;
  return a.count > 10;
}
