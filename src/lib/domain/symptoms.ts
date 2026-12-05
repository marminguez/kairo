import type { Grade, SymptomId } from "./types";

export interface SymptomDef {
  id: SymptomId;
  label: string;
  /** Cómo lo diría un paciente; ayuda a la IA y a la búsqueda local. */
  patientWords: string[];
  /** Descripción de cada grado en lenguaje del paciente (orientativa, pendiente de validación clínica). */
  grades: Partial<Record<Grade, string>>;
  /** Si es síntoma de alarma, cualquier grado ≥1 se trata como rojo. */
  redFlag?: boolean;
}

// Síntomas frecuentes con los tratamientos del cáncer renal avanzado (inhibidores de tirosina quinasa orales,
// everolimus, belzutifán e inmunoterapia) más síntomas de alarma. Los grados siguen PRO-CTCAE/CTCAE y la
// herramienta de triaje telefónico de UKONS (versión 3). Las fuentes de cada regla están en /reglas.
export const SYMPTOMS: Record<SymptomId, SymptomDef> = {
  diarrea: {
    id: "diarrea",
    label: "Diarrea",
    patientWords: ["diarrea", "suelto", "cagalera", "voy al baño", "salgo del baño", "deposiciones"],
    grades: {
      1: "Menos de 4 deposiciones al día más de lo habitual",
      2: "De 4 a 6 deposiciones al día más de lo habitual",
      3: "7 o más deposiciones al día, o no puede hacer vida normal",
      4: "Riesgo vital: deshidratación grave",
    },
  },
  nauseas: {
    id: "nauseas",
    label: "Náuseas",
    patientWords: ["náuseas", "nauseas", "mareo de estómago", "ganas de vomitar", "revuelto"],
    grades: {
      1: "Pérdida de apetito sin cambiar lo que come",
      2: "Come menos, sin perder peso ni deshidratarse",
      3: "No consigue comer ni beber lo suficiente",
    },
  },
  vomitos: {
    id: "vomitos",
    label: "Vómitos",
    patientWords: ["vómito", "vomito", "devuelto", "he vomitado"],
    grades: {
      1: "1 o 2 episodios en 24 horas",
      2: "3 a 5 episodios en 24 horas",
      3: "6 o más episodios en 24 horas",
      4: "Riesgo vital",
    },
  },
  fatiga: {
    id: "fatiga",
    label: "Cansancio",
    patientWords: ["cansado", "cansada", "agotado", "agotada", "sin fuerzas", "fatiga", "no me tengo en pie"],
    grades: {
      1: "Se alivia descansando",
      2: "No se alivia descansando y limita algunas tareas",
      3: "Le impide cuidarse por sí mismo",
    },
  },
  mano_pie: {
    id: "mano_pie",
    label: "Síndrome mano-pie",
    patientWords: ["palmas", "plantas", "manos rojas", "pies", "escuecen", "ampollas"],
    grades: {
      1: "Enrojecimiento o hinchazón sin dolor",
      2: "Dolor, ampollas o descamación que limita algunas tareas",
      3: "Lesiones graves con dolor que impiden cuidarse",
    },
  },
  mucositis: {
    id: "mucositis",
    label: "Llagas en la boca",
    patientWords: ["llagas", "boca", "aftas", "escozor al comer"],
    grades: {
      1: "Molestias leves",
      2: "Dolor que obliga a cambiar la dieta",
      3: "Dolor intenso que impide comer",
    },
  },
  inapetencia: {
    id: "inapetencia",
    label: "Falta de apetito",
    patientWords: ["sin hambre", "no tengo hambre", "apetito", "no me apetece comer"],
    grades: {
      1: "Come algo menos de lo habitual",
      2: "Come bastante menos, sin perder mucho peso",
      3: "Pérdida de peso importante o necesita ayuda para alimentarse",
    },
  },
  disgeusia: {
    id: "disgeusia",
    label: "Alteración del gusto",
    patientWords: ["sabor", "gusto", "sabe a metal", "no me sabe"],
    grades: {
      1: "Sabor alterado sin cambiar la dieta",
      2: "Sabor alterado que le hace cambiar la dieta",
    },
  },
  cefalea: {
    id: "cefalea",
    label: "Dolor de cabeza",
    patientWords: ["cabeza", "jaqueca", "migraña"],
    grades: {
      1: "Leve",
      2: "Moderado, limita algunas tareas",
      3: "Intenso, impide cuidarse",
    },
  },
  sangrado: {
    id: "sangrado",
    label: "Sangrado",
    patientWords: ["sangre", "sangrado", "sangro", "hemorragia"],
    redFlag: true,
    grades: { 1: "Cualquier sangrado nuevo" },
  },
  disnea: {
    id: "disnea",
    label: "Falta de aire",
    patientWords: ["ahogo", "me ahogo", "falta de aire", "no puedo respirar"],
    redFlag: true,
    grades: { 1: "Falta de aire nueva" },
  },
  dolor_toracico: {
    id: "dolor_toracico",
    label: "Dolor en el pecho",
    patientWords: ["pecho", "opresión", "dolor torácico"],
    redFlag: true,
    grades: { 1: "Dolor u opresión en el pecho" },
  },
  dolor: {
    id: "dolor",
    label: "Dolor",
    patientWords: ["dolor de espalda", "dolor de tripa", "dolor de barriga", "dolor de estomago", "dolor de estómago", "dolor de huesos", "me duelen los huesos", "me duele la espalda", "me duele la barriga"],
    grades: {
      1: "Leve, no interfiere en la vida diaria",
      2: "Moderado, interfiere en la vida diaria",
      3: "Intenso, le impide hacer vida normal",
      4: "Intenso e incapacitante",
    },
  },
  confusion: {
    id: "confusion",
    label: "Confusión o convulsiones",
    patientWords: ["confundido", "confundida", "desorientado", "desorientada", "convulsion", "convulsión", "no sé dónde estoy", "se me va la cabeza"],
    redFlag: true,
    grades: { 1: "Confusión, desorientación, somnolencia anormal o convulsiones nuevas" },
  },
  vision: {
    id: "vision",
    label: "Alteración de la vista",
    patientWords: ["veo borroso", "vista borrosa", "no veo bien", "visión", "vision", "veo doble", "pierdo la vista"],
    redFlag: true,
    grades: { 1: "Visión borrosa, doble o pérdida de visión nueva" },
  },
  ictericia: {
    id: "ictericia",
    label: "Ojos amarillos u orina oscura",
    patientWords: ["ojos amarillos", "blanco de los ojos amarillo", "orina oscura", "orina muy oscura", "pis oscuro", "color coñac", "heces blancas", "heces claras"],
    redFlag: true,
    grades: {
      1: "Ojos amarillos, orina oscura o heces muy claras. La piel amarillenta sin ojos amarillos es un efecto conocido del sunitinib y NO cuenta aquí",
    },
  },
};

export const SYMPTOM_IDS = Object.keys(SYMPTOMS) as SymptomId[];
