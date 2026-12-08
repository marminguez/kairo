# Kairo

**Actuar a tiempo, no en la próxima cita.**

Kairo es una plataforma de telemonitorización para pacientes con tratamiento oncológico oral. El paciente cuenta con su voz cómo se encuentra; Kairo lo convierte en síntomas graduados (escala PRO-CTCAE) y avisa a enfermería solo cuando hace falta, con el contexto ya preparado.

Proyecto para el **Hackathon Salud 2026**, reto Instituto #SaludsinBulos: telemonitorización, comunicación con el paciente y continuidad asistencial.

> Prototipo. Todos los pacientes son ficticios. Kairo no sustituye el criterio clínico.

## Cómo funciona

1. **El paciente habla, no rellena formularios.** Desde el móvil pulsa "Estoy bien" o, si no, lo cuenta en un chat hablando o escribiendo.
2. **La IA extrae y gradúa síntomas.** Diarrea, síndrome mano-pie, fatiga, tensión arterial, fiebre…
3. **Reglas clínicas fijas deciden la prioridad.** Verde, ámbar o rojo. La IA nunca decide sola el nivel de alerta: las reglas son auditables y configurables por el servicio (`src/lib/domain/triage.ts`).
4. **Enfermería ve en tiempo real quién necesita atención**, por qué, qué ha contado el paciente y la acción sugerida, y le responde desde el panel.
5. **Dudas sin bulos.** El paciente pregunta y Kairo responde solo con el prospecto oficial de su medicamento (CIMA, AEMPS), citando el fragmento en el que se apoya.
6. **Resumen para la consulta.** Con un clic, el oncólogo recibe la evolución de los últimos 14 días.

## Arrancar en local

```bash
npm install
npm run dev
```

- Portada: http://localhost:3000
- App del paciente: http://localhost:3000/paciente
- Panel de enfermería: http://localhost:3000/panel
- Demo en paralelo (para el vídeo): http://localhost:3000/demo
- Evidencia científica: http://localhost:3000/evidencia

Sin configurar nada, Kairo funciona en **modo demo local**: los datos viven en el navegador y las pestañas se sincronizan entre sí. Es también la red de seguridad para la demo en directo.

### Con IA

Añade `ANTHROPIC_API_KEY` en `.env.local`. Sin clave, o si la IA falla, Kairo usa un extractor local de palabras clave para que la demo nunca se quede sin respuesta. El modelo se puede cambiar con `ANTHROPIC_MODEL`.

La voz usa el reconocimiento del navegador: funciona en Chrome, Edge y Safari, en español.

### Con un modelo médico abierto en local (prueba)

`npm run test:medgemma` compara la extracción de MedGemma 1.5 4B, que corre en el portátil sin enviar datos fuera, con Claude y con el extractor local. Usa las mismas instrucciones que la app y mide si el semáforo sale igual:

```bash
brew install llama.cpp
llama-server -hf unsloth/medgemma-1.5-4b-it-GGUF:UD-Q4_K_XL --jinja --port 8080   # la primera vez descarga ~3 GB
npm run test:medgemma
```

Con `CASOS=scripts/casos-sinteticos.json` pasa además 35 casos sintéticos (coloquial, negaciones, datos incompletos, errores de dictado, inmunoterapia y síntomas nuevos). Criterios, resultados antes y después de los arreglos, y límites: [docs/banco-de-pruebas.md](docs/banco-de-pruebas.md).

Investigación documental sobre cáncer renal y cáncer de mama con tratamiento oral (fuentes oficiales: OMS, Comisión Europea, EMA, AEMPS, FDA, NCI), de Daniela: [docs/investigacion-renal-mama.pdf](docs/investigacion-renal-mama.pdf). Resumen en el capítulo 7 del [libro de Kairo](public/libro-de-kairo.pdf).

### Con Supabase (sincronizar entre dispositivos)

1. Crea un proyecto en [Supabase](https://supabase.com).
2. En *SQL Editor*, ejecuta en orden `supabase/migrations/0001_init.sql`, `0002_engine.sql` y `0003_grants.sql`.
3. Copia `.env.example` como `.env.local` y rellena las claves.
4. Carga los pacientes ficticios: `npm run db:seed`.

## Scripts

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm test` | Tests del motor de triaje y del extractor |
| `npm run lint` | Linter |
| `npm run build` | Build de producción |
| `npm run db:seed` | Carga los datos de demo en Supabase |

## Estructura

```
src/
  app/
    page.tsx            Portada
    paciente/           App del paciente (móvil)
    panel/              Panel de enfermería
    demo/               Las dos vistas a la vez
  components/           Semáforo y la tira "entre citas"
  lib/
    domain/             Síntomas, fármacos, motor de triaje (con tests)
    demo/seed.ts        Pacientes ficticios
    store/              Datos: modo local o Supabase con tiempo real
supabase/migrations/    Esquema de base de datos
```

## Demo y producto

Kairo tiene dos partes que comparten el mismo motor de triaje, la misma IA y las mismas pantallas:

| | Demo | Producto |
| --- | --- | --- |
| Dónde | `/demo`, `/paciente`, `/panel` | `/producto` (enfermería) y `/p/<enlace>` (paciente) |
| Pacientes | Seis ficticios; se reinician con el icono ↺ bajo la lista o Alt + Mayús + R | Los que da de alta enfermería |
| Acceso | Público | Enfermería con el código del centro; cada paciente con su enlace personal y código QR |
| Datos | Tablas `patients`, `reports`, `messages` | Tablas `prod_*`, solo accesibles desde el servidor |
| Triaje | En el navegador | Recalculado siempre en el servidor con el historial guardado |

Seguridad del producto: la sesión de enfermería es una cookie httpOnly firmada (12 horas); los enlaces de paciente son tokens aleatorios de 192 bits de los que solo se guarda el hash SHA-256; el paciente acepta un aviso de uso de datos e IA antes de empezar; las tablas `prod_*` tienen RLS sin políticas públicas. En un despliegue real, el código del centro se sustituye por el inicio de sesión corporativo del hospital.

### Activar el producto en Vercel

1. En Supabase, abre **SQL Editor** y ejecuta `supabase/migrations/0004_producto.sql`.
2. En Vercel, **Settings → Environment Variables**, añade `SUPABASE_SERVICE_ROLE_KEY` (Supabase → Project Settings → API Keys → clave *secret*), `KAIRO_ACCESS_CODE` (el código que usará enfermería) y `KAIRO_SESSION_SECRET` (un texto aleatorio largo).
3. **Deployments → Redeploy**.

En local no hace falta Supabase: con `KAIRO_ACCESS_CODE` en `.env.local`, los datos del producto se guardan en `.data/producto.json`. Sirve también de plan B sin red.

## Reglas del semáforo

El motor (`src/lib/domain/triage.ts`) sigue la herramienta de triaje telefónico de UKONS v3, CTCAE v5, la guía IC-OS de cardio-oncología y las fichas técnicas. Cada regla, con su fuente, se publica en `/reglas`, generada desde el mismo código.

## Medicamentos

Catálogo de 13 medicamentos del cáncer renal avanzado (antiangiogénicos orales, everolimus, belzutifán e inmunoterapia). Las dudas se responden solo con el prospecto oficial de CIMA (AEMPS); para cualquier otro medicamento que escriba el paciente, Kairo busca su prospecto en la API de CIMA.

## Marca

Logotipo y monograma en `public/brand/` (pizarra `#2F495D` y versión blanca). En el código se usan como componentes en `src/components/brand.tsx`. Paleta: pizarra sobre papel crema `#F6F2EA`; el verde, ámbar y rojo del semáforo son los únicos colores vivos. Títulos en Figtree, texto en Atkinson Hyperlegible.

## Evidencia

La página `/evidencia` recoge los ensayos sobre monitorización de síntomas comunicados por el paciente (Basch 2016 y 2017, Denis 2019, PRO-TECT 2025), la guía ESMO 2022 y cómo se traduce cada dato en una decisión de diseño, con sus referencias.

## Stack

Next.js, TypeScript, Tailwind CSS, Supabase (Postgres + Realtime), API de Claude (Anthropic). Tipografía Atkinson Hyperlegible, diseñada para personas con baja visión.

## Equipo

Mar Mínguez (diseño y datos), Jose Manuel Palomino (enfermería) y Daniela Galeano.

El libro del proyecto, con toda la documentación, está en [`public/libro-de-kairo.pdf`](public/libro-de-kairo.pdf) y se lee en la web en [/libro](https://kairo-zeta-umber.vercel.app/libro) (página `public/libro.html`), con enlace en el pie.
