"""
Kairo · Línea base del riesgo de silencio.

Dos cohortes:
  A · todos los días de decisión. Incluye a pacientes que llevan semanas
      callados; predecir que seguirán callados es fácil y no sirve de nada.
  B · pacientes activos (algún registro en los últimos 7 días). Es la pregunta
      útil: ¿a quién, de los que hoy siguen contando cómo están, voy a perder?
      Esta es la cohorte principal.

Tres predictores, siempre comparados entre sí:
  0 · regla trivial: ordenar por días que lleva sin registrar. Cualquier modelo
      tiene que ganar a esto o no merece existir.
  1 · regresión logística (la que iría a producción primero: se explica y se audita).
  2 · gradient boosting (techo de lo que dan estas variables).

Separación por paciente, no por fila: los días de un mismo paciente nunca están
a la vez en entrenamiento y en prueba.
"""

from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (average_precision_score, brier_score_loss,
                             roc_auc_score)
from sklearn.model_selection import GroupShuffleSplit
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

from caracteristicas import COLS_CATEGORICAS, COLS_FUERA

SEMILLA = 7
LLAMADAS_POR_100 = 10   # llamadas de enfermería al día por cada 100 pacientes


def panel_diario(y, score, dias, llamadas_por_100=LLAMADAS_POR_100):
    """Enfermería reordena su panel CADA DÍA y llama a los k primeros.

    Por eso precisión y cobertura se calculan dentro de cada día y luego se
    promedian, ponderando por el número de pacientes de ese día. Calcularlas
    sobre todas las filas de prueba juntas daría un número que nadie vive.
    """
    df = pd.DataFrame({"y": y, "s": score, "dia": dias})
    precisiones, coberturas, pesos, ks = [], [], [], []
    for _, g in df.groupby("dia"):
        n = len(g)
        k = max(1, int(round(llamadas_por_100 / 100 * n)))
        top = g.nlargest(k, "s")
        precisiones.append(top.y.mean())
        coberturas.append(top.y.sum() / g.y.sum() if g.y.sum() else np.nan)
        pesos.append(n); ks.append(k)
    pesos = np.array(pesos, dtype=float)
    return (float(np.average(precisiones, weights=pesos)),
            float(np.nansum(np.array(coberturas) * pesos) / pesos[~np.isnan(coberturas)].sum()),
            float(np.mean(ks)))


def evaluar(nombre, y, score, dias):
    base = float(y.mean())
    prec, cob, k_medio = panel_diario(y, score, dias)
    return {
        "modelo": nombre,
        "auc_roc": float(roc_auc_score(y, score)),
        "auc_pr": float(average_precision_score(y, score)),
        "prevalencia": base,
        "precision_panel": prec,        # de los que llamo hoy, cuántos se iban a callar
        "cobertura_panel": cob,         # de los que se callan hoy, a cuántos llego
        "mejora_sobre_azar": prec / base if base else float("nan"),
        "llamadas_dia": k_medio,
    }


def construir_modelos(cols_num, cols_cat):
    pre = ColumnTransformer([
        ("num", Pipeline([("imp", SimpleImputer(strategy="median")),
                          ("esc", StandardScaler())]), cols_num),
        ("cat", OneHotEncoder(handle_unknown="ignore"), cols_cat),
    ])
    rl = Pipeline([("pre", pre),
                   ("clf", LogisticRegression(max_iter=2000, C=1.0))])
    gb = Pipeline([("pre", ColumnTransformer([
                        ("num", SimpleImputer(strategy="median"), cols_num),
                        ("cat", OneHotEncoder(handle_unknown="ignore"), cols_cat)])),
                   ("clf", HistGradientBoostingClassifier(
                        max_iter=300, learning_rate=0.06, max_leaf_nodes=31,
                        l2_regularization=1.0, random_state=SEMILLA))])
    return {"Regresión logística": rl, "Gradient boosting": gb}


def ejecutar(X, etiqueta_cohorte, modo="paciente", silencioso=False):
    """modo="paciente": entrena y evalúa con pacientes distintos. Responde a
    «¿sirve para un paciente que el modelo no ha visto nunca?», que es lo que
    pasa cuando un centro da de alta a alguien nuevo.

    modo="temporal": entrena con los primeros días y evalúa con los últimos,
    con los mismos pacientes. Responde a «¿sirve entrenarlo con el historial
    del servicio y predecir hacia delante?», que es cómo se usaría de verdad.
    """
    y = X.silencio_7d.to_numpy()
    grupos = X.paciente.to_numpy()
    cols = [c for c in X.columns if c not in COLS_FUERA]
    cols_cat = [c for c in COLS_CATEGORICAS if c in cols]
    cols_num = [c for c in cols if c not in cols_cat]

    if modo == "paciente":
        gss = GroupShuffleSplit(n_splits=1, test_size=0.30, random_state=SEMILLA)
        i_tr, i_te = next(gss.split(X, y, grupos))
    elif modo == "temporal":
        corte = X.dia.quantile(0.70)
        i_tr = np.flatnonzero(X.dia.to_numpy() <= corte)
        i_te = np.flatnonzero(X.dia.to_numpy() > corte)
    else:
        raise ValueError(f"modo desconocido: {modo}")
    Xtr, Xte = X.iloc[i_tr][cols], X.iloc[i_te][cols]
    ytr, yte = y[i_tr], y[i_te]

    dias_te = X.iloc[i_te].dia.to_numpy()

    filas = [evaluar("Regla: días sin registrar", yte,
                     Xte.dias_desde_ultimo_registro.to_numpy().astype(float), dias_te)]
    ajustados = {}
    for nombre, modelo in construir_modelos(cols_num, cols_cat).items():
        modelo.fit(Xtr, ytr)
        p = modelo.predict_proba(Xte)[:, 1]
        fila = evaluar(nombre, yte, p, dias_te)
        fila["brier"] = float(brier_score_loss(yte, p))
        filas.append(fila)
        ajustados[nombre] = (modelo, p)

    res = pd.DataFrame(filas)
    res["separacion"] = modo
    if not silencioso:
        print(f"\n=== Cohorte {etiqueta_cohorte} · separación {modo} ===")
        print(f"Filas: {len(X):,} · pacientes: {X.paciente.nunique()} · "
              f"prueba: {len(i_te):,} filas de {X.iloc[i_te].paciente.nunique()} pacientes · "
              f"{LLAMADAS_POR_100} llamadas al día por cada 100 pacientes")
        print(res.to_string(index=False, float_format=lambda v: f"{v:.3f}"))
    return res, ajustados, (Xte, yte, dias_te, cols_num, cols_cat)


if __name__ == "__main__":
    Path("resultados").mkdir(exist_ok=True)
    X = pd.read_csv("datos/caracteristicas.csv.gz")
    activos = X[X.dias_desde_ultimo_registro <= 7].reset_index(drop=True)

    res_b, ajustados_b, ctx_b = ejecutar(activos, "B · pacientes activos (principal)")
    res_bt, _, _ = ejecutar(activos, "B · pacientes activos", modo="temporal")
    res_a, _, _ = ejecutar(X, "A · todos los días de decisión")

    pd.concat([res_b.assign(cohorte="B"), res_bt.assign(cohorte="B")],
              ignore_index=True).to_csv("resultados/metricas_cohorte_b.csv", index=False)
    res_a.assign(cohorte="A").to_csv("resultados/metricas_cohorte_a.csv", index=False)

    # Coeficientes de la regresión logística (cohorte B), en odds ratio
    modelo, _ = ajustados_b["Regresión logística"]
    nombres = modelo.named_steps["pre"].get_feature_names_out()
    coef = modelo.named_steps["clf"].coef_[0]
    co = (pd.DataFrame({"variable": [n.split("__", 1)[-1] for n in nombres],
                        "coeficiente": coef,
                        "odds_ratio": np.exp(coef)})
          .sort_values("coeficiente", key=np.abs, ascending=False))
    co.to_csv("resultados/coeficientes_logistica.csv", index=False)
    print("\nVariables que más pesan (cohorte B, regresión logística):")
    print(co.head(12).to_string(index=False, float_format=lambda v: f"{v:.3f}"))

    np.save("resultados/pred_cohorte_b.npy",
            np.vstack([ctx_b[1], ajustados_b["Regresión logística"][1],
                       ajustados_b["Gradient boosting"][1],
                       ctx_b[0].dias_desde_ultimo_registro.to_numpy().astype(float),
                       ctx_b[2]]))
    print("\nResultados en resultados/")
