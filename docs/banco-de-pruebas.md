# Banco de pruebas de Kairo

Cómo comprobamos que Kairo lee bien lo que cuenta el paciente antes de que el semáforo decida. Actualizado el 5 de diciembre de 2026.

## Qué se prueba

Kairo tiene dos piezas: una que **lee** el relato del paciente y lo convierte en síntomas graduados y mediciones (la IA o, si no hay conexión, un extractor local de palabras clave) y otra que **decide** el color con reglas fijas y publicadas (`src/lib/domain/triage.ts`, página `/reglas`). El banco de pruebas mide la primera: si la lectura es correcta, el color también lo es.

El error que más importa es el **infratriaje**: dar a un paciente un color más bajo del que le corresponde. Un sobretriaje (un color más alto) genera trabajo de más, pero no deja a nadie sin atender.

## Los casos

- **9 frases fijas** (dentro de `scripts/medgemma-test.ts`): la frase de la demo y ocho situaciones típicas.
- **35 casos sintéticos** (`scripts/casos-sinteticos.json`): relatos ficticios escritos como los diría un paciente con tratamiento oral para cáncer renal, en siete grupos: lenguaje coloquial (8), negaciones (6), datos incompletos (6), errores de dictado (6), inmunoterapia (3), síntomas que el catálogo no cubría (4) y «estoy bien» (2).

Cada caso lleva su resultado esperado y el criterio del que sale:

- El **grado** de cada síntoma, según CTCAE v5 y las filas de la herramienta de triaje telefónico de UKONS (versión 3).
- El **color**, calculado por las reglas publicadas de Kairo sobre la lectura correcta.
- En los relatos vagos o fuera del catálogo, lo esperado es «como mínimo ámbar»: Kairo nunca da verde por no entender algo.

El resultado esperado se fijó **antes** de pasar los casos por Kairo y no se ha cambiado después.

## Cómo se ejecuta

```bash
npm run test:medgemma                                                     # las 9 frases fijas
CASOS=scripts/casos-sinteticos.json INFORME=informe.tsv npm run test:medgemma   # los 35 casos, con informe
```

Con `ANTHROPIC_API_KEY` en `.env.local` compara también con Claude. Con un modelo abierto en local (por ejemplo, Ollama con MedGemma) se indica con `MEDGEMMA_URL` y `MEDGEMMA_MODEL`; los pasos están en el README.

## Resultados

### 35 casos sintéticos

| Motor | Antes de los arreglos | Después (5 de diciembre) |
| --- | --- | --- |
| **Claude** (claude-sonnet-5-5, el que usa la app) | 25 de 35 · **8 infratriajes** · 2 sobretriajes | **34 de 35 · 0 infratriajes** · 1 sobretriaje |
| Extractor local (respaldo sin IA) | 17 de 35 · 16 infratriajes · 2 sobretriajes | 35 de 35 · 0 infratriajes* |

\* El extractor local se corrigió mirando estos mismos casos, así que su 35 de 35 solo dice que ya no falla en ellos; no demuestra que acierte con frases nuevas.

**Qué falló antes y cómo se corrigió**

- Con Claude, los 8 infratriajes tenían la misma causa: relatos vagos («me duele», «me encuentro regular», «tengo la tensión alta» sin cifras) o síntomas que el catálogo no tenía (mareo, caídas, estreñimiento, piel). Si no reconocía ningún síntoma, el relato acababa en verde.
  - Ahora la IA indica si ha podido interpretar el relato. Si no, Kairo pide al paciente que lo cuente con más detalle; si sigue sin entenderlo, lo envía a enfermería en ámbar con la regla «Relato que Kairo no ha podido interpretar».
  - Se añadieron al catálogo mareo o vértigo, caídas, estreñimiento y erupción en la piel, con grados de CTCAE y UKONS.
  - Se pidió a la IA que no cuente los retortijones de la diarrea como un dolor aparte (antes sumaba dos ámbar y escalaba a rojo).
- En el extractor local: negaciones («no me duele el pecho» daba rojo), temperatura sin la palabra fiebre («Tengo 37,8» daba verde), cifras dichas con palabras, «17 con 10», «se me a olvidado», vómitos por número de episodios y grados según cuánto limita el síntoma.

**El sobretriaje que queda (Claude):** «Tengo diarrea», sin decir cuántas veces, sale en ámbar como relato sin interpretar; el esperado era verde (diarrea de grado 1). Es coherente con el criterio de pedir aclaración cuando faltan datos: en la app, Kairo pregunta antes de enviar.

### 9 frases fijas y modelos abiertos

| Motor | Semáforo correcto | Infratriajes | Por frase |
| --- | --- | --- | --- |
| Claude Sonnet 5.5 | 9 de 9 | 0 | 1,7 s |
| MedGemma 1.5 4B (Google, abierto, en un portátil) | 7 de 9, por accidente | 0 | 17 s |
| Extractor local | 9 de 9* | 0 | al instante |

MedGemma 4B acertaba el color por accidente: se inventaba mediciones (una temperatura de 0 grados, una tensión copiada del ejemplo de las instrucciones) y marcaba en rojo a pacientes que estaban bien. No sirve tal como está; cualquier modelo abierto que se proponga para un hospital tendrá que pasar antes este banco de pruebas.

## Límites

- **Son casos sintéticos, pendientes de validación clínica.** Los criterios son publicados, pero ningún profesional sanitario ha revisado todavía los resultados esperados.
- **No son independientes.** Los escribió quien desarrolló el extractor. Para reducir el sesgo, el esperado se fijó antes de ejecutar y no se ha tocado.
- **Treinta y cinco casos sirven para encontrar fallos, no para validar.** La validación real es la fase 1 de la hoja de ruta: relatos reales anonimizados, con el grado que asigna enfermería.
- Los grados y niveles de los síntomas nuevos (mareo, caídas, estreñimiento, piel) son una propuesta a partir de CTCAE y UKONS; deben validarse con el equipo clínico.

## Siguiente paso

Que enfermería revise primero los casos dudosos (la caída con golpe en la cabeza, el sangrado leve que cede solo, el sarpullido con inmunoterapia, la diarrea sin número) y añadir casos nuevos que el desarrollo no haya visto. Cada fallo que se corrija se convierte en un test automático (`src/lib/domain/sin-interpretar.test.ts`).
