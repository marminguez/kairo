# Riesgo de silencio

Predice qué pacientes van a dejar de contar cómo están, para que enfermería
pueda llamarlos antes de perderlos.

**No toca el semáforo.** El color lo siguen decidiendo las reglas UKONS de
`src/lib/domain/triage.ts`. Este modelo solo ordena una lista de llamadas.
Es investigación: no está en el producto.

Está contado para personas en el capítulo 13 del Libro de Kairo y, con más
detalle, en [`docs/riesgo-silencio.md`](../../docs/riesgo-silencio.md).

## Los datos son sintéticos

No hay datos reales de uso de Kairo porque no hay piloto. La cohorte la genera
`simular_cohorte.py` con parámetros calibrados con Pratap et al., *npj Digital
Medicine* 2020 (retención en 8 estudios de salud digital, más de 100.000
participantes). Esto demuestra que el problema es aprendible con las variables
que Kairo ya recoge, y nada más. No es evidencia de rendimiento clínico.

## Cómo se ejecuta

```bash
pip install -r requirements.txt

python3 simular_cohorte.py     # datos/cohorte.csv.gz
python3 caracteristicas.py     # datos/caracteristicas.csv.gz
python3 entrenar.py            # resultados/metricas_*.csv
python3 figuras.py             # figuras/
python3 comprobar.py           # estabilidad con 5 semillas
python3 sensibilidad.py        # ¿depende el modelo de lo que metimos al simulador?
python3 puntuar.py             # resultados/panel.json: a quién llamar hoy
pytest -q                      # 8 pruebas
```

## Qué decide el diseño

- **Etiqueta.** Para cada paciente y día: ¿se queda sin registrar nada los
  próximos 7 días?
- **Cohorte B, la principal.** Solo pacientes activos, con algún registro en los
  últimos 7 días. Predecir que un paciente que lleva un mes callado seguirá
  callado es fácil e inútil: ya lo hemos perdido. Sobre *todos* los días
  (cohorte A), la regla trivial empata con el modelo.
- **Dos separaciones.** Por paciente (¿sirve para alguien a quien no ha visto?)
  y temporal (¿sirve entrenarlo con el historial del servicio y predecir hacia
  delante?). Las dos se publican.
- **Métrica de producto.** Enfermería reordena su panel cada día y llama a los
  primeros. La precisión se calcula dentro de cada día y se promedia, no sobre
  todas las filas juntas.
- **Comparador obligatorio.** La regla trivial de ordenar por días sin
  registrar. Si el modelo no le gana, sobra.
- **Variables.** 23, todas derivables de `prod_patients`, `prod_reports` y
  `prod_messages`. Ninguna variable clínica que el producto no recoja.

## Las pruebas

`pytest` comprueba lo único que puede invalidar el trabajo entero: que la
etiqueta sea la que decimos y que ninguna variable mire al futuro
(`test_no_hay_fuga_de_futuro` reconstruye las variables con el mismo pasado y
futuros distintos, y exige que salgan idénticas). También hay un candado sobre
la lista de variables, para que añadir una sea una decisión consciente.

## Para pasar a datos reales

1. `consulta_cohorte.sql` saca de Supabase las mismas columnas que produce el
   simulador, una fila por paciente y día.
2. Ese fichero avisa de **dos columnas que hoy no existen** en el esquema
   (migración 0004): `ingresado`, porque no hay registro de ingresos
   hospitalarios, y `baja_competencia`, porque no se recoge la soltura digital
   del paciente. Mientras no estén, hay que entrenar sin ellas y decirlo.
3. El resto del código no cambia.

Otras fuentes externas candidatas están en `claude/kairo-datasets-ml.md` del
proyecto.

## Antes de ponerlo delante de alguien

Hacen falta datos de un piloto, que enfermería revise si la lista que sale tiene
sentido, y mirarlo con el Reglamento europeo de IA en la mano: ordenar a quién se
llama es una decisión de priorización asistencial, aunque sea de organización del
trabajo y no de triaje clínico.
