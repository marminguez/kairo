"""
Kairo · Simulador de cohorte para el riesgo de silencio.

Genera el uso diario de Kairo de una cohorte sintética de pacientes con
tratamiento oncológico oral en domicilio. NO son datos reales: los parámetros
están calibrados con la literatura publicada de retención en salud digital
(Pratap et al., npj Digital Medicine 2020, 8 estudios, >100.000 participantes).

Supuestos tomados de ese trabajo y adaptados a Kairo:
  - Mediana de retención agrupada: 5,5 días (rango 2-26 entre estudios).
  - Derivación por un clínico: mediana 44 días frente a 4 de los que se
    apuntan solos (el mayor efecto del estudio).
  - Tener la enfermedad del estudio frente a ser control sano: 13 frente a 6 días.
  - 60 años o más: 7 días; 50-59: 4; 17-49: 2-3.
  - Más de la mitad abandona en la primera semana; el grupo "abandonador"
    es una mediana del 54,6 % de los participantes, con 1 día de uso.
  - Seguir activo los 8 primeros días: +25 días de mediana de retención.

En Kairo todos los pacientes entran derivados por enfermería y todos tienen la
enfermedad, es decir, el extremo bueno de esas dos variables. Por eso la cohorte
se calibra a una mediana de retención mucho más alta que los 5,5 días del
estudio, y la fracción de abandonadores se baja al 12 %. Ambos valores son
suposiciones declaradas, no datos: son los primeros números que el piloto debe
corregir.

Uso:  python3 simular_cohorte.py --pacientes 1200 --dias 120 --semilla 7
"""

import argparse
from pathlib import Path

import numpy as np
import pandas as pd

# --- Parámetros declarados (todos revisables) --------------------------------
PARAMETROS = dict(
    dias_ciclo=21,              # ciclo de tratamiento oral
    dias_entre_citas=21,        # los 21 días de Antonio
    frac_abandonadores=0.12,    # abandonan en los primeros días (Pratap: 54,6 % en estudios no derivados)
    frac_baja_competencia=0.25, # pacientes poco digitales
    prob_hospitalizacion_dia=0.0016,   # ~17 % en 120 días; silencio forzado mientras dura
    prob_retirada_dia=0.0009,          # salida del seguimiento (censura)
    horas_respuesta_enf_media=4.0,     # tiempo medio de respuesta de enfermería
    prob_enf_no_responde=0.18,         # avisos que se quedan sin respuesta
    penalizacion_sin_respuesta=0.55,   # caída del enganche si nadie contesta
    recompensa_con_respuesta=0.20,     # subida si enfermería contesta
)

BANDAS_EDAD = {          # (peso de la cohorte, desplazamiento del enganche)
    "<50":   (0.18, -0.35),
    "50-59": (0.24, -0.10),
    "60-69": (0.32, +0.15),
    "70+":   (0.26, +0.25),
}


def _logistica(x):
    return 1.0 / (1.0 + np.exp(-x))


def simular(n_pacientes=1200, n_dias=120, semilla=7, **ajustes):
    """Genera la cohorte. `ajustes` sobrescribe claves de P, para el análisis de
    sensibilidad: p. ej. simular(..., penalizacion_sin_respuesta=0.0)."""
    desconocidos = set(ajustes) - set(PARAMETROS)
    if desconocidos:
        raise ValueError(f"parámetros desconocidos: {sorted(desconocidos)}")
    P = {**PARAMETROS, **ajustes}
    rng = np.random.default_rng(semilla)

    bandas = list(BANDAS_EDAD)
    pesos = np.array([BANDAS_EDAD[b][0] for b in bandas])
    edad = rng.choice(bandas, size=n_pacientes, p=pesos / pesos.sum())
    efecto_edad = np.array([BANDAS_EDAD[b][1] for b in edad])

    # Enganche latente de cada paciente
    enganche0 = rng.normal(-0.15, 0.95, n_pacientes) + efecto_edad
    abandonador = rng.random(n_pacientes) < P["frac_abandonadores"]
    enganche0[abandonador] -= 3.2
    baja_competencia = rng.random(n_pacientes) < P["frac_baja_competencia"]
    enganche0[baja_competencia] -= 0.6

    carga_sintomas = rng.gamma(2.0, 0.5, n_pacientes)          # toxicidad basal
    inmunoterapia = rng.random(n_pacientes) < 0.35
    prop_voz = np.clip(rng.beta(5, 2, n_pacientes) - 0.35 * baja_competencia, 0.05, 1.0)
    dia_alta = rng.integers(0, max(1, n_dias // 3), n_pacientes)  # altas escalonadas

    filas = []
    for i in range(n_pacientes):
        enganche = enganche0[i]
        fin = None                 # día de censura (retirada) si la hay
        hosp_hasta = -1            # día hasta el que está ingresado
        ultimo_registro = -1
        rojos = ambares = 0
        sin_respuesta_seguidos = 0

        for d in range(dia_alta[i], n_dias):
            if fin is not None:
                break
            if rng.random() < P["prob_retirada_dia"]:
                fin = d
                break

            ingresado = d <= hosp_hasta
            if not ingresado and rng.random() < P["prob_hospitalizacion_dia"] * (1 + carga_sintomas[i]):
                hosp_hasta = d + rng.integers(3, 11)
                ingresado = True

            dia_ciclo = (d - dia_alta[i]) % P["dias_ciclo"] + 1
            dias_a_cita = P["dias_entre_citas"] - dia_ciclo
            finde = (d % 7) >= 5

            # Probabilidad de que el paciente cuente algo hoy
            lin = (
                enganche
                - 0.022 * (d - dia_alta[i])            # desgaste con el tiempo (calibrado a los 44 días de derivación clínica de Pratap 2020)
                + 0.45 * np.exp(-((dia_ciclo - 5) ** 2) / 18)  # pico de toxicidad del ciclo
                + 0.30 * (dias_a_cita <= 2)            # repunte antes de la cita
                - 0.18 * finde
                + 0.25 * carga_sintomas[i]
                - 0.9                                   # intercepto
            )
            p_registro = 0.0 if ingresado else _logistica(lin)
            registro = rng.random() < p_registro

            color = "sin_registro"
            tomas_saltadas = 0
            enf_respondio = np.nan
            horas_respuesta = np.nan

            if registro:
                gravedad = carga_sintomas[i] * rng.gamma(1.6, 0.6)
                if inmunoterapia[i]:
                    gravedad *= 1.25
                if gravedad > 2.6:
                    color, rojos = "rojo", rojos + 1
                elif gravedad > 1.5:
                    color, ambares = "ambar", ambares + 1
                else:
                    color = "verde"
                tomas_saltadas = int(rng.random() < 0.08)
                if tomas_saltadas and color == "verde":
                    color, ambares = "ambar", ambares + 1

                if color in ("rojo", "ambar"):
                    if rng.random() < P["prob_enf_no_responde"]:
                        enf_respondio, sin_respuesta_seguidos = 0, sin_respuesta_seguidos + 1
                        enganche -= P["penalizacion_sin_respuesta"]
                    else:
                        enf_respondio, sin_respuesta_seguidos = 1, 0
                        horas_respuesta = max(0.2, rng.exponential(P["horas_respuesta_enf_media"]))
                        enganche += P["recompensa_con_respuesta"]
                ultimo_registro = d

            filas.append((
                i, d, int(registro), color, dia_ciclo, int(dias_a_cita), int(finde),
                int(ingresado), tomas_saltadas, enf_respondio, horas_respuesta,
                edad[i], float(prop_voz[i]), int(inmunoterapia[i]),
                int(baja_competencia[i]), int(d - dia_alta[i]),
            ))

    datos = pd.DataFrame(filas, columns=[
        "paciente", "dia", "registro", "color", "dia_ciclo", "dias_a_cita", "finde",
        "ingresado", "tomas_saltadas", "enf_respondio", "horas_respuesta",
        "banda_edad", "prop_voz", "inmunoterapia", "baja_competencia", "dias_desde_alta",
    ])
    return datos


def resumen_retencion(datos, dias_silencio=14):
    """Mediana de días hasta un silencio sostenido, para comparar con Pratap 2020."""
    filas = []
    for pid, g in datos.groupby("paciente"):
        g = g.sort_values("dia")
        dias_con_registro = g.loc[g.registro == 1, "dia"].to_numpy()
        inicio = g.dia.min()
        if len(dias_con_registro) == 0:
            filas.append((pid, 0))
            continue
        huecos = np.diff(np.concatenate([[inicio], dias_con_registro]))
        corte = np.where(huecos >= dias_silencio)[0]
        ultimo = dias_con_registro[corte[0] - 1] if len(corte) and corte[0] > 0 else dias_con_registro[-1]
        filas.append((pid, int(ultimo - inicio)))
    return pd.DataFrame(filas, columns=["paciente", "dias_retenido"])


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--pacientes", type=int, default=1200)
    ap.add_argument("--dias", type=int, default=120)
    ap.add_argument("--semilla", type=int, default=7)
    ap.add_argument("--salida", default="datos/cohorte.csv.gz")
    ap.add_argument("--penalizacion-sin-respuesta", type=float, default=None,
                    help="Caída del enganche cuando enfermería no contesta un aviso. "
                         "0 apaga ese efecto (análisis de sensibilidad).")
    a = ap.parse_args()

    ajustes = {}
    if a.penalizacion_sin_respuesta is not None:
        ajustes["penalizacion_sin_respuesta"] = a.penalizacion_sin_respuesta

    Path(a.salida).parent.mkdir(parents=True, exist_ok=True)
    datos = simular(a.pacientes, a.dias, a.semilla, **ajustes)
    datos.to_csv(a.salida, index=False, compression="gzip")

    ret = resumen_retencion(datos)
    print(f"Pacientes: {datos.paciente.nunique()}  ·  filas paciente-día: {len(datos):,}")
    print(f"Días con registro: {datos.registro.mean():.1%}")
    print(f"Retención (mediana de días hasta 14 de silencio): {ret.dias_retenido.median():.0f}")
    print(f"  p25 {ret.dias_retenido.quantile(.25):.0f} · p75 {ret.dias_retenido.quantile(.75):.0f}")
    print(f"Pacientes con 1 día de uso o menos: {(ret.dias_retenido <= 1).mean():.1%}")
    print(f"Avisos sin respuesta de enfermería: {(datos.enf_respondio == 0).sum():,}")
    print(f"Guardado en {a.salida}")
