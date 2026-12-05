import Link from "next/link";
import { Logo } from "@/components/brand";

export const metadata = { title: "Kairo · IA y datos" };

// Información de transparencia (art. 50 del Reglamento de IA) y sobre el tratamiento de datos del prototipo.
export default function AvisoPage() {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-10 text-lg leading-relaxed">
      <Link href="/" aria-label="Kairo, ir a la portada" className="inline-block text-brand">
        <Logo className="h-7" />
      </Link>
      <h1 className="mt-8 font-display text-3xl font-bold">Cómo usa Kairo la inteligencia artificial y los datos</h1>

      <h2 className="mt-8 text-xl font-bold">Es un prototipo</h2>
      <p className="mt-2">
        Kairo es un prototipo de investigación creado para el Hackathon Salud 2026. Todos los pacientes que aparecen son
        ficticios. No es un producto sanitario con marcado CE y no debe usarse para tomar decisiones sobre pacientes
        reales. No escribas datos personales reales.
      </p>

      <h2 className="mt-8 text-xl font-bold">Dónde hay inteligencia artificial</h2>
      <ul className="mt-2 list-disc space-y-2 pl-6">
        <li>
          Cuando el paciente cuenta cómo se encuentra, una IA (Claude, de Anthropic) identifica los síntomas y les asigna
          un grado orientativo según la escala PRO-CTCAE. Guarda la frase del paciente que justifica cada grado.
        </li>
        <li>
          Cuando el paciente pregunta una duda, la IA responde solo con el prospecto oficial de su medicamento publicado
          por la AEMPS, y muestra el fragmento en el que se apoya.
        </li>
        <li>El resumen previo a la consulta lo redacta la IA a partir de los registros del paciente.</li>
      </ul>

      <h2 className="mt-8 text-xl font-bold">Qué no hace la inteligencia artificial</h2>
      <ul className="mt-2 list-disc space-y-2 pl-6">
        <li>
          No decide el nivel de alerta. Verde, ámbar y rojo salen de reglas clínicas fijas, revisables por el servicio.
        </li>
        <li>No diagnostica ni cambia el tratamiento. Todas las acciones son sugerencias para el equipo sanitario.</li>
        <li>No recibe el nombre del paciente.</li>
      </ul>

      <h2 className="mt-8 text-xl font-bold">Si la IA no está disponible</h2>
      <p className="mt-2">
        Kairo sigue funcionando con un sistema sin IA basado en palabras clave, menos preciso. La app indica en cada
        caso qué sistema se ha usado.
      </p>

      <h2 className="mt-8 text-xl font-bold">Quién es responsable de los datos</h2>
      <p className="mt-2">
        En este prototipo, el equipo de Kairo (contacto: hola@marminguez.com). Cuando un hospital use Kairo con sus
        pacientes, el responsable será el hospital, con su delegado de protección de datos, y Kairo tratará los datos
        por encargo suyo y solo para lo que indique.
      </p>

      <h2 className="mt-8 text-xl font-bold">Para qué y con qué base</h2>
      <p className="mt-2">
        Para que tu equipo de enfermería sepa cómo estás entre consultas y pueda responderte. En un uso asistencial, la
        base es la prestación de asistencia sanitaria (art. 9.2.h del RGPD); en un piloto o estudio, tu consentimiento,
        que puedes retirar cuando quieras.
      </p>

      <h2 className="mt-8 text-xl font-bold">Qué datos y quién los ve</h2>
      <ul className="mt-2 list-disc space-y-2 pl-6">
        <li>Lo que cuentas, las mediciones que das (temperatura, tensión), los mensajes con tu equipo y la fecha.</li>
        <li>Solo tu equipo de enfermería y oncología. Cada paciente entra con su propio enlace y solo ve lo suyo.</li>
        <li>
          Antes de enviar tu texto a la IA, Kairo quita tu nombre, teléfonos, DNI y correos. Aun así, no escribas datos
          que no hagan falta.
        </li>
      </ul>

      <h2 className="mt-8 text-xl font-bold">Dónde se procesan</h2>
      <ul className="mt-2 list-disc space-y-2 pl-6">
        <li>La web y su servidor funcionan en Vercel, en Fráncfort (Unión Europea).</li>
        <li>La base de datos está en Supabase.</li>
        <li>
          La IA es Claude, de Anthropic, que hoy procesa en Estados Unidos y no usa estos datos para entrenar sus modelos.
        </li>
        <li>
          Si dictas por voz, tu navegador convierte la voz en texto. En Chrome, esa conversión se hace en servidores de
          Google. Si lo prefieres, escribe en lugar de dictar.
        </li>
      </ul>
      <p className="mt-2">
        En este prototipo los datos son ficticios. Un uso con pacientes reales requeriría una evaluación de impacto en
        protección de datos, procesamiento de la IA y de la voz en la Unión Europea, el contrato de encargo con el
        hospital y la autorización como producto sanitario.
      </p>

      <h2 className="mt-8 text-xl font-bold">Cuánto tiempo</h2>
      <p className="mt-2">
        En el prototipo, hasta el final del Hackathon Salud 2026; después se borran. En un uso real, el plazo lo fija el
        hospital según la normativa de documentación clínica.
      </p>

      <h2 className="mt-8 text-xl font-bold">Tus derechos</h2>
      <p className="mt-2">
        Puedes pedir ver tus datos, corregirlos, borrarlos, llevártelos, limitar su uso u oponerte, y retirar tu
        consentimiento, escribiendo al responsable. Si crees que no se respetan, puedes reclamar ante la Agencia
        Española de Protección de Datos (aepd.es).
      </p>
    </main>
  );
}
