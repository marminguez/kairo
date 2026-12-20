"""
Kairo · ¿Cuánto depende el modelo de lo que le hemos metido al simulador?

El simulador tiene una suposición fuerte: si enfermería no contesta un aviso, el
paciente se desengancha. El modelo la recupera, y es el hallazgo más vistoso del
capítulo. Pero recuperar algo que tú mismo has metido no demuestra que ocurra en
la realidad, así que hay que medir cuánto del resultado se apoya en ello.

Tres escenarios, cada uno con varias semillas:

  base       el simulador tal cual
  sin_efecto el mismo simulador con la penalización a 0: enfermería puede no
             contestar y al paciente le da igual
  sin_var    el simulador tal cual, pero el modelo no ve las dos variables de
             respuesta de enfermería

Si el modelo solo funciona en «base», lo que hemos construido es un detector de
nuestra propia suposición. Si aguanta en los tres, hay señal en el resto.

    python3 sensibilidad.py
"""

from pathlib import Path

import pandas as pd

from caracteristicas import construir
from entrenar import ejecutar
from simular_cohorte import simular

SEMILLAS = [7, 13, 21]
PACIENTES, DIAS = 900, 120
VARS_ENFERMERIA = ["enf_respondio_ultimo_aviso", "horas_respuesta_media"]


def cohorte_activos(semilla, **ajustes):
    X = construir(simular(PACIENTES, DIAS, semilla, **ajustes))
    return X[X.dias_desde_ultimo_registro <= 7].reset_index(drop=True)


def main():
    Path("resultados").mkdir(exist_ok=True)
    filas = []
    for semilla in SEMILLAS:
        escenarios = {
            "base": (cohorte_activos(semilla), []),
            "sin_efecto": (cohorte_activos(semilla, penalizacion_sin_respuesta=0.0), []),
            "sin_var": (cohorte_activos(semilla), VARS_ENFERMERIA),
        }
        for nombre, (X, quitar) in escenarios.items():
            res, _, _ = ejecutar(X.drop(columns=quitar), nombre, silencioso=True)
            res["escenario"] = nombre
            res["semilla"] = semilla
            filas.append(res)

    todo = pd.concat(filas, ignore_index=True)
    todo.to_csv("resultados/sensibilidad.csv", index=False)

    resumen = (todo[todo.modelo != "Gradient boosting"]
               .groupby(["escenario", "modelo"])
               .agg(auc=("auc_roc", "mean"), auc_de=("auc_roc", "std"),
                    precision=("precision_panel", "mean"),
                    prevalencia=("prevalencia", "mean"))
               .round(3))
    print("\n=== Sensibilidad (cohorte de pacientes activos, 3 semillas) ===")
    print(resumen.to_string())

    log = todo[todo.modelo == "Regresión logística"].groupby("escenario").precision_panel.mean()
    print(f"\nPrecisión del panel · base {log['base']:.0%} · "
          f"sin el efecto en el simulador {log['sin_efecto']:.0%} · "
          f"sin las variables de enfermería {log['sin_var']:.0%}")
    print("Resultados en resultados/sensibilidad.csv")


if __name__ == "__main__":
    main()
