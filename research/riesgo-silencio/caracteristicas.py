"""
Kairo · Características y etiqueta del riesgo de silencio.

Etiqueta: para cada paciente y cada día de decisión t, vale 1 si el paciente
NO registra nada entre t+1 y t+7.

Regla de oro: solo se usan variables que Kairo ya tiene en sus tablas prod_*.
Nada de datos clínicos que el producto no recoja, nada que identifique a nadie.
Los días en los que el paciente está ingresado se excluyen: ahí el silencio no
es un problema de seguimiento, y predecirlo inflaría el resultado.
"""

import numpy as np
import pandas as pd

VENTANA = 7          # días del horizonte de predicción
HISTORIA_MIN = 7     # días de historia exigidos antes de predecir


def construir(datos, ventana=VENTANA, historia_min=HISTORIA_MIN):
    datos = datos.sort_values(["paciente", "dia"]).reset_index(drop=True)
    salida = []

    for pid, g in datos.groupby("paciente", sort=False):
        g = g.reset_index(drop=True)
        reg = g.registro.to_numpy()
        dias = g.dia.to_numpy()
        n = len(g)

        # Etiqueta: ningún registro en los próximos `ventana` días
        futuro = np.array([reg[i + 1: i + 1 + ventana].sum() for i in range(n)])
        completo = np.array([i + ventana < n for i in range(n)])

        # Historia acumulada
        dias_desde_ultimo = np.empty(n)
        racha = np.zeros(n)
        mayor_silencio = np.zeros(n)
        ultimo = -1
        racha_actual = 0
        peor = 0
        for i in range(n):
            dias_desde_ultimo[i] = (dias[i] - ultimo) if ultimo >= 0 else 999
            racha[i] = racha_actual
            mayor_silencio[i] = peor
            if reg[i]:
                racha_actual = racha_actual + 1 if (ultimo == dias[i] - 1) else 1
                if ultimo >= 0:
                    peor = max(peor, dias[i] - ultimo - 1)
                ultimo = dias[i]
            else:
                racha_actual = 0

        def ventana_suma(v, k):
            return np.array([v[max(0, i - k + 1): i + 1].sum() for i in range(n)])

        reg_7 = ventana_suma(reg, 7)
        reg_14 = ventana_suma(reg, 14)
        reg_28 = ventana_suma(reg, 28)
        saltadas_7 = ventana_suma(g.tomas_saltadas.to_numpy(), 7)

        es_rojo = (g.color == "rojo").to_numpy().astype(int)
        es_ambar = (g.color == "ambar").to_numpy().astype(int)
        n_rojos = np.cumsum(es_rojo)
        n_ambares = np.cumsum(es_ambar)

        dias_desde_rojo = np.empty(n)
        ultimo_rojo = -1
        for i in range(n):
            dias_desde_rojo[i] = (dias[i] - ultimo_rojo) if ultimo_rojo >= 0 else 999
            if es_rojo[i]:
                ultimo_rojo = dias[i]

        # Último color registrado y respuesta de enfermería al último aviso
        colores = g.color.to_numpy()
        resp = g.enf_respondio.to_numpy(dtype=float)
        horas = g.horas_respuesta.to_numpy(dtype=float)
        ultimo_color = np.empty(n, dtype=object)
        resp_ultimo = np.empty(n)
        horas_media = np.empty(n)
        c_act, r_act = "ninguno", np.nan
        suma_h, cnt_h = 0.0, 0
        for i in range(n):
            ultimo_color[i] = c_act
            resp_ultimo[i] = r_act
            horas_media[i] = (suma_h / cnt_h) if cnt_h else np.nan
            if reg[i]:
                c_act = colores[i]
                if not np.isnan(resp[i]):
                    r_act = resp[i]
                if not np.isnan(horas[i]):
                    suma_h += horas[i]; cnt_h += 1

        tasa_hist = np.array([reg[: i + 1].mean() for i in range(n)])

        df = pd.DataFrame({
            "paciente": pid,
            "dia": dias,
            "dias_desde_ultimo_registro": np.minimum(dias_desde_ultimo, 60),
            "racha_actual": racha,
            "mayor_silencio_previo": mayor_silencio,
            "registros_7d": reg_7,
            "registros_14d": reg_14,
            "registros_28d": reg_28,
            "tendencia_7_28": reg_7 / 7 - reg_28 / 28,
            "tasa_registro_historica": tasa_hist,
            "dias_desde_alta": g.dias_desde_alta.to_numpy(),
            "dia_ciclo": g.dia_ciclo.to_numpy(),
            "dias_a_cita": g.dias_a_cita.to_numpy(),
            "finde": g.finde.to_numpy(),
            "tomas_saltadas_7d": saltadas_7,
            "n_rojos": n_rojos,
            "n_ambares": n_ambares,
            "dias_desde_ultimo_rojo": np.minimum(dias_desde_rojo, 60),
            "ultimo_color": ultimo_color,
            "enf_respondio_ultimo_aviso": resp_ultimo,
            "horas_respuesta_media": horas_media,
            "banda_edad": g.banda_edad.to_numpy(),
            "prop_voz": g.prop_voz.to_numpy(),
            "inmunoterapia": g.inmunoterapia.to_numpy(),
            "baja_competencia_digital": g.baja_competencia.to_numpy(),
            "ingresado": g.ingresado.to_numpy(),
            "silencio_7d": (futuro == 0).astype(int),
            "_valido": completo & (g.dias_desde_alta.to_numpy() >= historia_min) & (g.ingresado.to_numpy() == 0),
        })
        salida.append(df)

    todo = pd.concat(salida, ignore_index=True)
    return todo[todo._valido].drop(columns="_valido").reset_index(drop=True)


COLS_CATEGORICAS = ["ultimo_color", "banda_edad"]
COLS_FUERA = ["paciente", "dia", "silencio_7d", "ingresado"]


if __name__ == "__main__":
    datos = pd.read_csv("datos/cohorte.csv.gz")
    X = construir(datos)
    X.to_csv("datos/caracteristicas.csv.gz", index=False, compression="gzip")
    print(f"Filas de decisión: {len(X):,}  ·  pacientes: {X.paciente.nunique()}")
    print(f"Prevalencia de silencio a 7 días: {X.silencio_7d.mean():.1%}")
    print(f"Variables: {len([c for c in X.columns if c not in COLS_FUERA])}")
    print("\nSilencio según los días que lleva callado:")
    tramos = pd.cut(X.dias_desde_ultimo_registro, [-1, 1, 3, 7, 14, 60],
                    labels=["0-1", "2-3", "4-7", "8-14", "15+"])
    print(X.groupby(tramos, observed=True).silencio_7d.agg(["mean", "size"]).to_string())
