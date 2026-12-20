# Riesgo de silencio

Modelo que predice qué pacientes van a dejar de registrar, para que enfermería
pueda llamarlos antes de perderlos. Diciembre de 2026, para el Harvard HSIL
Hackathon 2027.

**Es investigación: no está en el producto y no toca el semáforo.** El color lo
siguen marcando las reglas de `src/lib/domain/triage.ts`. Este modelo solo
ordena una lista de llamadas.

Código, pruebas y cómo ejecutarlo: [`research/riesgo-silencio/`](../research/riesgo-silencio/README.md).

## El problema

Todo lo que hace Kairo empieza cuando el paciente habla. Del que deja de hablar
no sabemos nada, y hoy no hacemos nada. Este modelo estima, para cada paciente y
cada día, la probabilidad de que no registre nada en los próximos siete días.

## Datos

Sintéticos: 1.200 pacientes, 120 días, 115.000 filas paciente-día. No hay datos
reales porque no hay piloto. El simulador está calibrado con Pratap et al., *npj
Digital Medicine* 2020 (retención en 8 estudios de salud digital, más de 100.000
participantes), anclado al dato que más se parece a Kairo: los pacientes
derivados por un clínico aguantan una mediana de 44 días frente a 4 los que se
apuntan solos. Nuestra cohorte queda en 41.

## Resultados

Cohorte de pacientes activos (algún registro en los últimos 7 días), prevalencia
del silencio 27,7 %, 10 llamadas al día por cada 100 pacientes:

| Predictor | AUC | AUC-PR | Precisión del panel | Cobertura | Brier |
| --- | --- | --- | --- | --- | --- |
| Regla: días sin registrar | 0,658 | 0,390 | 47,0 % | 17,1 % | — |
| **Regresión logística** | **0,839** | **0,650** | **71,2 %** | 25,8 % | 0,142 |
| Gradient boosting | 0,823 | 0,615 | 66,7 % | 24,3 % | 0,149 |

Con separación temporal (entrenar con los primeros días del servicio y predecir
hacia delante) la logística sube a AUC 0,856.

La **regresión logística gana al gradient boosting**: el que funciona mejor es
también el que se puede leer coeficiente a coeficiente y auditar.

Con 5 semillas distintas: AUC 0,821 ± 0,008 y precisión 0,684 ± 0,037, frente a
0,438 ± 0,019 de la regla.

### Sobre todos los días, el modelo no aporta nada

Si la pregunta se hace sobre todos los pacientes, incluidos los que llevan
semanas callados, la regla trivial acierta el 91,7 % y la logística el 91,6 %.
Predecir que alguien a quien ya hemos perdido seguirá perdido es fácil e inútil.
El valor solo existe en la cohorte de activos.

## Qué anticipa el silencio

Coeficientes de la logística, en odds ratio:

| Variable | Efecto |
| --- | --- |
| Cuánto ha contado hasta hoy | ×0,29 |
| Último aviso en ámbar | ×0,63 |
| Tiempo desde el alta en Kairo | ×1,46 (riesgo) |
| Último aviso en rojo | ×0,68 |
| Registros en 28 días | ×0,74 |
| Enfermería contestó su último aviso | ×0,79 |

## Qué dice el análisis de sensibilidad

El simulador tiene metida a propósito la hipótesis de que un aviso sin contestar
desengancha al paciente, y el modelo la recupera en el coeficiente. Para saber
cuánto del resultado se apoya en esa suposición, `sensibilidad.py` compara tres
escenarios (3 semillas cada uno):

| Escenario | AUC | Precisión del panel |
| --- | --- | --- |
| Base | 0,826 | 69 % |
| Simulador sin ese efecto | 0,860 | 68 % |
| El modelo no ve las variables de enfermería | 0,822 | 71 % |

**El modelo no depende de esa suposición.** Funciona igual sin ella y funciona
igual sin esas dos variables: la señal está en el historial de registro del
paciente. Conviene decirlo así y no presentar la respuesta de enfermería como un
hallazgo: es una hipótesis razonable que el coeficiente refleja, pero no es lo
que hace funcionar al modelo, y solo un piloto puede decir si ocurre de verdad.

## Límites

- Datos sintéticos, escritos por quien escribió el modelo.
- Con 15 llamadas al día se llega a una cuarta parte de los que se callan. El
  modelo elige a quién llegar primero, no resuelve el problema entero.
- `consulta_cohorte.sql` deja claro que **dos variables no existen hoy** en el
  esquema (migración 0004): los ingresos hospitalarios y la soltura digital del
  paciente. Mientras no se recojan, hay que entrenar sin ellas.
- Ordenar a quién se llama es una decisión de priorización asistencial: hay que
  revisarlo con el Reglamento europeo de IA antes de ponerlo delante de nadie.
