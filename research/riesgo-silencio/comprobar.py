"""Kairo · Comprobación: ¿aguantan los resultados al cambiar la semilla?

Repite todo (cohorte nueva, características, entrenamiento) con varias semillas.
Si el resultado solo existe con una semilla, no es un resultado.
"""
import numpy as np, pandas as pd
from simular_cohorte import simular
from caracteristicas import construir
from entrenar import ejecutar

filas = []
for semilla in [7, 13, 21, 42, 101]:
    datos = simular(900, 120, semilla)
    X = construir(datos)
    activos = X[X.dias_desde_ultimo_registro <= 7].reset_index(drop=True)
    res, _, _ = ejecutar(activos, f"semilla {semilla}")
    res["semilla"] = semilla
    filas.append(res)

todo = pd.concat(filas, ignore_index=True)
resumen = todo.groupby("modelo").agg(
    auc_media=("auc_roc", "mean"), auc_de=("auc_roc", "std"),
    precision_media=("precision_panel", "mean"), precision_de=("precision_panel", "std"),
    cobertura_media=("cobertura_panel", "mean"),
).round(3)
todo.to_csv("resultados/estabilidad_semillas.csv", index=False)
print("\n=== Estabilidad con 5 semillas (cohorte B) ===")
print(resumen.to_string())
