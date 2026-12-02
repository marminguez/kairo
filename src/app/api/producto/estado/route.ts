import { connection } from "next/server";
import { isNurse, productStatus } from "@/lib/producto/auth";

/** Si el producto está configurado en este despliegue y si hay una sesión de enfermería abierta. */
export async function GET() {
  await connection(); // siempre en el momento de la petición, nunca prerenderizado
  const status = productStatus();
  return Response.json(
    { ...status, nurse: status.configured ? await isNurse() : false },
    { headers: { "Cache-Control": "no-store" } },
  );
}
