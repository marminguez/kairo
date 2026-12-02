import type { Metadata } from "next";
import { ProductPanel } from "./product-panel";

export const metadata: Metadata = { title: "Kairo · Enfermería" };

export default function ProductPanelPage() {
  return <ProductPanel />;
}
