"""
Kairo · Puntuar una cohorte real y sacar el panel de enfermería del día.

Entrena con el histórico que haya y escribe, para el último día disponible, la
lista de pacientes ordenada por riesgo de quedarse en silencio. Esa lista es lo
que tendría que entrar en el panel.

    python3 puntuar.py --cohorte datos/cohorte.csv.gz --llamadas-por-100 10

Con datos reales, antes hay que sacar la cohorte con consulta_cohorte.sql y
quitar las columnas que ese fichero avisa de que no existen todavía.
"""

import argparse
import json
from pathlib import Path

import pandas as pd

from caracteristicas import COLS_CATEGORICAS, COLS_FUERA, construir
from entrenar import construir_modelos


def panel_del_dia(cohorte, llamadas_por_100=10, modelo="Regresión logística"):
    X = construir(cohorte)
    activos = X[X.dias_desde_ultimo_registro <= 7].reset_index(drop=True)
    if activos.empty:
        raise SystemExit("no hay pacientes activos: nadie ha registrado en los últimos 7 días")

    hoy = activos.dia.max()
    entrena, predice = activos[activos.dia < hoy], activos[activos.dia == hoy]
    if entrena.empty or predice.empty:
        raise SystemExit("hace falta más de un día de historia para entrenar y predecir")

    cols = [c for c in activos.columns if c not in COLS_FUERA]
    cols_cat = [c for c in COLS_CATEGORICAS if c in cols]
    m = construir_modelos(cols_cat=cols_cat, cols_num=[c for c in cols if c not in cols_cat])[modelo]
    m.fit(entrena[cols], entrena.silencio_7d)

    panel = predice[["paciente", "dia", "dias_desde_ultimo_registro", "ultimo_color"]].copy()
    panel["riesgo"] = m.predict_proba(predice[cols])[:, 1]
    panel = panel.sort_values("riesgo", ascending=False).reset_index(drop=True)
    panel["llamar_hoy"] = panel.index < max(1, round(llamadas_por_100 / 100 * len(panel)))
    return panel, hoy, len(entrena)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--cohorte", default="datos/cohorte.csv.gz")
    ap.add_argument("--llamadas-por-100", type=float, default=10)
    ap.add_argument("--salida", default="resultados/panel.json")
    a = ap.parse_args()

    panel, hoy, n_entrena = panel_del_dia(pd.read_csv(a.cohorte), a.llamadas_por_100)
    Path(a.salida).parent.mkdir(parents=True, exist_ok=True)
    Path(a.salida).write_text(json.dumps({
        "dia": int(hoy),
        "filas_de_entrenamiento": int(n_entrena),
        "llamadas_por_100": a.llamadas_por_100,
        "pacientes": panel.assign(riesgo=panel.riesgo.round(3)).to_dict("records"),
    }, ensure_ascii=False, indent=2, default=str), encoding="utf-8")

    llamar = panel[panel.llamar_hoy]
    print(f"Día {hoy} · {len(panel)} pacientes activos · entrenado con {n_entrena:,} filas")
    print(f"\nA quién llamar hoy ({len(llamar)}):")
    print(llamar[["paciente", "riesgo", "dias_desde_ultimo_registro", "ultimo_color"]]
          .to_string(index=False, float_format=lambda v: f"{v:.2f}"))
    print(f"\nPanel completo en {a.salida}")
