"""
Kairo · Pruebas del riesgo de silencio.

Lo que se comprueba aquí es lo único que puede invalidar todo el trabajo:
que la etiqueta sea la que decimos y que ninguna variable mire al futuro.
Un modelo con fuga de futuro da resultados preciosos y no sirve para nada.

    pytest -q
"""

import numpy as np
import pandas as pd
import pytest

from caracteristicas import COLS_FUERA, construir
from entrenar import panel_diario
from simular_cohorte import simular

COLUMNAS = ["paciente", "dia", "registro", "color", "dia_ciclo", "dias_a_cita", "finde",
            "ingresado", "tomas_saltadas", "enf_respondio", "horas_respuesta",
            "banda_edad", "prop_voz", "inmunoterapia", "baja_competencia", "dias_desde_alta"]


def cohorte_a_mano(registros, ingresado=None, n=40):
    """Un solo paciente, `n` días, con los días de registro que se indiquen."""
    ingresado = ingresado or []
    filas = []
    for d in range(n):
        filas.append((0, d, int(d in registros), "verde" if d in registros else "sin_registro",
                      d % 21 + 1, 21 - (d % 21 + 1), int(d % 7 >= 5), int(d in ingresado),
                      0, np.nan, np.nan, "60-69", 0.8, 0, 0, d))
    return pd.DataFrame(filas, columns=COLUMNAS)


def test_etiqueta_es_no_registrar_en_siete_dias():
    # Registra los días 0-9 y nada más. Desde el día 10 en adelante, los siguientes
    # siete días están vacíos, así que la etiqueta debe ser 1.
    X = construir(cohorte_a_mano(registros=set(range(10))))
    por_dia = X.set_index("dia").silencio_7d
    assert por_dia[7] == 0          # aún quedan registros los días 8 y 9
    assert por_dia[9] == 1          # del 10 al 16 no hay nada
    assert por_dia[15] == 1


def test_dias_desde_ultimo_registro():
    X = construir(cohorte_a_mano(registros={0, 5, 12})).set_index("dia")
    assert X.dias_desde_ultimo_registro[7] == 2      # el último fue el día 5
    assert X.dias_desde_ultimo_registro[12] == 7     # hoy registra, pero el anterior fue el 5
    assert X.dias_desde_ultimo_registro[20] == 8


def test_no_hay_fuga_de_futuro():
    """La foto de un día no puede cambiar porque cambie el futuro.

    Se construyen las variables dos veces con el mismo pasado y futuros
    distintos. Todo lo que no sea la etiqueta tiene que salir idéntico.
    """
    datos = simular(n_pacientes=60, n_dias=80, semilla=3)
    corte = 40

    alterado = datos.copy()
    futuro = alterado.dia > corte
    alterado.loc[futuro, "registro"] = 1 - alterado.loc[futuro, "registro"]
    alterado.loc[futuro, "color"] = "rojo"
    alterado.loc[futuro, "tomas_saltadas"] = 1

    a = construir(datos).query("dia <= @corte").reset_index(drop=True)
    b = construir(alterado).query("dia <= @corte").reset_index(drop=True)

    variables = [c for c in a.columns if c not in COLS_FUERA]
    assert len(a) == len(b) > 0
    pd.testing.assert_frame_equal(a[variables], b[variables])


def test_se_excluyen_los_dias_de_ingreso():
    # Ingresado del 20 al 25: esos días no son decisiones de enfermería.
    X = construir(cohorte_a_mano(registros=set(range(20)), ingresado=list(range(20, 26))))
    assert not set(range(20, 26)) & set(X.dia)


def test_exige_historia_minima_y_futuro_completo():
    X = construir(cohorte_a_mano(registros={0, 3, 8}, n=40))
    assert X.dia.min() >= 7          # hacen falta 7 días de historia
    assert X.dia.max() <= 40 - 1 - 7  # y 7 días de futuro para poder etiquetar


def test_las_ventanas_cuentan_el_dia_de_hoy_y_no_mas():
    X = construir(cohorte_a_mano(registros={10, 11, 12})).set_index("dia")
    assert X.registros_7d[12] == 3
    assert X.registros_7d[19] == 0   # la ventana de 7 días ya los dejó atrás
    assert X.registros_28d[19] == 3


def test_el_panel_diario_premia_el_orden_correcto():
    y = np.array([1, 0, 0, 0, 1, 0, 0, 0])
    dias = np.array([1, 1, 1, 1, 2, 2, 2, 2])
    perfecto = np.array([9, 1, 1, 1, 9, 1, 1, 1])  # pone primero al que se calla
    pesimo = 10 - perfecto

    prec_ok, cob_ok, _ = panel_diario(y, perfecto, dias, llamadas_por_100=25)
    prec_mal, _, _ = panel_diario(y, pesimo, dias, llamadas_por_100=25)
    assert prec_ok == pytest.approx(1.0)
    assert cob_ok == pytest.approx(1.0)
    assert prec_mal == pytest.approx(0.0)


def test_solo_se_usan_variables_que_kairo_recoge():
    """Candado: si alguien añade una variable, que sea una decisión consciente."""
    X = construir(cohorte_a_mano(registros={1, 2, 3}))
    esperadas = {
        "dias_desde_ultimo_registro", "racha_actual", "mayor_silencio_previo",
        "registros_7d", "registros_14d", "registros_28d", "tendencia_7_28",
        "tasa_registro_historica", "dias_desde_alta", "dia_ciclo", "dias_a_cita",
        "finde", "tomas_saltadas_7d", "n_rojos", "n_ambares", "dias_desde_ultimo_rojo",
        "ultimo_color", "enf_respondio_ultimo_aviso", "horas_respuesta_media",
        "banda_edad", "prop_voz", "inmunoterapia", "baja_competencia_digital",
    }
    assert {c for c in X.columns if c not in COLS_FUERA} == esperadas
