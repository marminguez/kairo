// Seudonimización antes de enviar texto del paciente a la IA.
// La IA nunca recibe el nombre del paciente, pero en lo que cuenta puede aparecer un teléfono, un DNI o un correo.
// Esos datos no sirven para graduar síntomas ni para responder dudas, así que se sustituyen antes de salir del servidor.
// Lo que se guarda para el equipo de enfermería es el texto original.

const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}/gu;
const DNI = /\b\d{8}[\s-]?[A-HJ-NP-TV-Za-hj-np-tv-z]\b/g;
const NIE = /\b[XYZxyz][\s-]?\d{7}[\s-]?[A-Za-z]\b/g;
// Secuencias de 9 a 11 cifras, con espacios, puntos o guiones entre medias. Se validan después.
const PHONE_CANDIDATE = /(?:\+\s?)?(?:\d[\s.-]?){8,10}\d/g;

function isPhone(candidate: string): boolean {
  const digits = candidate.replace(/\D/g, "");
  if (digits.length === 9) return /^[6789]/.test(digits);
  if (digits.length === 11) return digits.startsWith("34") && /^[6789]/.test(digits.slice(2));
  return false;
}

/** Sustituye correos, DNI/NIE y teléfonos españoles por marcadores. No toca temperaturas, tensiones ni dosis. */
export function redactIdentifiers(text: string): string {
  return text
    .replace(EMAIL, "[correo]")
    .replace(NIE, "[documento]")
    .replace(DNI, "[documento]")
    .replace(PHONE_CANDIDATE, (m) => {
      if (!isPhone(m)) return m;
      // Conserva el espacio final si la coincidencia lo incluía.
      return m.endsWith(" ") ? "[teléfono] " : "[teléfono]";
    });
}
