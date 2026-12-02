// Medicamentos del cáncer renal avanzado. El prospecto oficial de cada uno se descarga de CIMA (AEMPS),
// que es la única fuente que usa Kairo para responder dudas del paciente.
// Si un medicamento no tiene URL fija, se busca en CIMA por su principio activo (ver lib/ai/prospecto.ts).

export type DrugGroup = "antiangiogenico" | "mtor" | "hif2a" | "inmunoterapia";

export interface DrugDef {
  id: string;
  name: string;
  brand: string;
  group: DrugGroup;
  route: "oral" | "intravenosa";
  /** Pauta habitual, orientativa. La pauta real del paciente la fija su oncólogo. */
  schedule: string;
  /** Principio activo tal como lo busca CIMA. */
  activeIngredient: string;
  /** Prospecto oficial en CIMA, cuando está comprobado. Si falta, se busca en CIMA al preguntar. */
  prospectoUrl?: string;
}

export const DRUG_GROUP_LABEL: Record<DrugGroup, string> = {
  antiangiogenico: "Antiangiogénicos orales",
  mtor: "Inhibidor de mTOR",
  hif2a: "Inhibidor de HIF-2α",
  inmunoterapia: "Inmunoterapia (intravenosa)",
};

export const DRUGS: Record<string, DrugDef> = {
  sunitinib: {
    id: "sunitinib",
    name: "Sunitinib",
    brand: "Sutent",
    group: "antiangiogenico",
    route: "oral",
    schedule: "4 semanas sí, 2 semanas de descanso",
    activeIngredient: "sunitinib",
    prospectoUrl: "https://cima.aemps.es/cima/dochtml/p/06347001/P_06347001.html",
  },
  pazopanib: {
    id: "pazopanib",
    name: "Pazopanib",
    brand: "Votrient",
    group: "antiangiogenico",
    route: "oral",
    schedule: "Diario continuo",
    activeIngredient: "pazopanib",
    prospectoUrl: "https://cima.aemps.es/cima/dochtml/p/10628004/Prospecto.html",
  },
  cabozantinib: {
    id: "cabozantinib",
    name: "Cabozantinib",
    brand: "Cabometyx",
    group: "antiangiogenico",
    route: "oral",
    schedule: "Diario continuo",
    activeIngredient: "cabozantinib",
    prospectoUrl: "https://cima.aemps.es/cima/dochtml/p/1161136004/Prospecto.html",
  },
  axitinib: {
    id: "axitinib",
    name: "Axitinib",
    brand: "Inlyta",
    group: "antiangiogenico",
    route: "oral",
    schedule: "Dos veces al día, continuo",
    activeIngredient: "axitinib",
    prospectoUrl: "https://cima.aemps.es/cima/dochtml/p/12777005/Prospecto.html",
  },
  lenvatinib: {
    id: "lenvatinib",
    name: "Lenvatinib",
    brand: "Kisplyx",
    group: "antiangiogenico",
    route: "oral",
    schedule: "Una vez al día, continuo (con everolimus o pembrolizumab)",
    activeIngredient: "lenvatinib",
    prospectoUrl: "https://cima.aemps.es/cima/dochtml/p/1161128002/P_1161128002.html",
  },
  tivozanib: {
    id: "tivozanib",
    name: "Tivozanib",
    brand: "Fotivda",
    group: "antiangiogenico",
    route: "oral",
    schedule: "3 semanas sí, 1 semana de descanso",
    activeIngredient: "tivozanib",
  },
  sorafenib: {
    id: "sorafenib",
    name: "Sorafenib",
    brand: "Nexavar",
    group: "antiangiogenico",
    route: "oral",
    schedule: "Dos veces al día, continuo",
    activeIngredient: "sorafenib",
  },
  everolimus: {
    id: "everolimus",
    name: "Everolimus",
    brand: "Afinitor",
    group: "mtor",
    route: "oral",
    schedule: "Una vez al día, continuo",
    activeIngredient: "everolimus",
  },
  belzutifan: {
    id: "belzutifan",
    name: "Belzutifán",
    brand: "Welireg",
    group: "hif2a",
    route: "oral",
    schedule: "Una vez al día, continuo",
    activeIngredient: "belzutifan",
  },
  pembrolizumab: {
    id: "pembrolizumab",
    name: "Pembrolizumab",
    brand: "Keytruda",
    group: "inmunoterapia",
    route: "intravenosa",
    schedule: "Infusión cada 3 o 6 semanas en el hospital de día",
    activeIngredient: "pembrolizumab",
  },
  nivolumab: {
    id: "nivolumab",
    name: "Nivolumab",
    brand: "Opdivo",
    group: "inmunoterapia",
    route: "intravenosa",
    schedule: "Infusión cada 2 o 4 semanas en el hospital de día",
    activeIngredient: "nivolumab",
  },
  ipilimumab: {
    id: "ipilimumab",
    name: "Ipilimumab",
    brand: "Yervoy",
    group: "inmunoterapia",
    route: "intravenosa",
    schedule: "Infusión cada 3 semanas, 4 dosis junto a nivolumab",
    activeIngredient: "ipilimumab",
  },
  avelumab: {
    id: "avelumab",
    name: "Avelumab",
    brand: "Bavencio",
    group: "inmunoterapia",
    route: "intravenosa",
    schedule: "Infusión cada 2 semanas junto a axitinib",
    activeIngredient: "avelumab",
  },
};

export const ORAL_DRUGS = Object.values(DRUGS).filter((d) => d.route === "oral");
export const IMMUNOTHERAPY_DRUGS = Object.values(DRUGS).filter((d) => d.group === "inmunoterapia");

/** ¿El esquema del paciente incluye inmunoterapia? Cambia cómo se interpretan la diarrea y el cansancio. */
export function hasImmunotherapy(patient: { drugId: string; coDrugIds?: string[] }): boolean {
  return [patient.drugId, ...(patient.coDrugIds ?? [])].some((id) => DRUGS[id]?.group === "inmunoterapia");
}

/** Nombre del esquema: "Axitinib + Pembrolizumab". */
export function regimenName(patient: { drugId: string; coDrugIds?: string[] }): string {
  return [patient.drugId, ...(patient.coDrugIds ?? [])].map((id) => DRUGS[id]?.name ?? id).join(" + ");
}

/** Esquema con la dosis del fármaco oral: "Axitinib 5 mg cada 12 h + Pembrolizumab". */
export function regimenWithDose(patient: { drugId: string; coDrugIds?: string[]; dose: string }): string {
  const main = `${DRUGS[patient.drugId]?.name ?? patient.drugId} ${patient.dose}`;
  const others = (patient.coDrugIds ?? []).map((id) => DRUGS[id]?.name ?? id);
  return [main, ...others].join(" + ");
}
