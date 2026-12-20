"""Kairo · Figuras del riesgo de silencio (cohorte B, pacientes activos)."""
import numpy as np, pandas as pd, matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from sklearn.calibration import calibration_curve
from sklearn.metrics import precision_recall_curve

S1, S2, S3 = "#257de0", "#f47230", "#00b894"      # categóricos 1-3 (validados)
TXT, TXT2, GRIS = "#191919", "#666666", "#d4d4d4"
ROJO = "#ec4647"
plt.rcParams.update({
    "figure.dpi": 160, "savefig.dpi": 160, "font.size": 9.5,
    "font.family": "DejaVu Sans", "axes.edgecolor": GRIS,
    "axes.labelcolor": TXT2, "text.color": TXT,
    "xtick.color": TXT2, "ytick.color": TXT2,
    "axes.spines.top": False, "axes.spines.right": False,
    "figure.facecolor": "white", "axes.facecolor": "white",
})

y, p_rl, p_gb, regla, dias = np.load("resultados/pred_cohorte_b.npy")
y = y.astype(int)
prev = y.mean()
MODELOS = [("Regresión logística", p_rl, S1), ("Gradient boosting", p_gb, S2),
           ("Regla: días sin registrar", regla, S3)]


def rejilla(ax, eje="y"):
    ax.grid(axis=eje, color=GRIS, lw=0.6, alpha=0.7)
    ax.set_axisbelow(True)


def precision_panel(score, llamadas_por_100):
    df = pd.DataFrame({"y": y, "s": score, "d": dias})
    precs, pesos = [], []
    for _, g in df.groupby("d"):
        k = max(1, int(round(llamadas_por_100 / 100 * len(g))))
        precs.append(g.nlargest(k, "s").y.mean()); pesos.append(len(g))
    return float(np.average(precs, weights=pesos))


# 1 · Precisión del panel según el número de llamadas ---------------------------
fig, ax = plt.subplots(figsize=(6.4, 4.0))
xs = np.arange(2, 31, 2)
desplaz = {"Regresión logística": 5, "Gradient boosting": -7, "Regla: días sin registrar": 0}
for nombre, score, color in MODELOS:
    ys = [precision_panel(score, x) for x in xs]
    ax.plot(xs, ys, lw=2, color=color, solid_capstyle="round")
    ax.annotate(nombre, (xs[-1], ys[-1]), xytext=(6, desplaz[nombre]),
                textcoords="offset points", color=color, va="center", fontsize=9)
ax.axhline(prev, color=TXT2, lw=1.2, ls=(0, (4, 3)))
ax.annotate(f"Sin modelo, al azar · {prev:.0%}", (2.6, prev + 0.025),
            color=TXT2, va="bottom", fontsize=9)
ax.set_xlabel("Llamadas de enfermería al día por cada 100 pacientes activos")
ax.set_ylabel("De los que llamo, cuántos se iban a callar")
ax.set_title("A quién llamar hoy", fontsize=12, fontweight="semibold", color=TXT, loc="left", pad=12)
ax.set_ylim(0, 1); ax.set_xlim(2, 44)
ax.set_xticks([5, 10, 15, 20, 25, 30])
ax.yaxis.set_major_formatter(lambda v, _: f"{v:.0%}")
rejilla(ax)
fig.tight_layout(); fig.savefig("figuras/1-precision-panel.png", bbox_inches="tight"); plt.close(fig)

# 2 · Curva precisión-cobertura -------------------------------------------------
fig, ax = plt.subplots(figsize=(5.6, 4.0))
for nombre, score, color in MODELOS:
    pr, rc, _ = precision_recall_curve(y, score)
    ax.plot(rc, pr, lw=2, color=color, label=nombre, solid_capstyle="round")
ax.axhline(prev, color=TXT2, lw=1.2, ls=(0, (4, 3)))
ax.annotate("Al azar", (0.02, prev + 0.02), color=TXT2, fontsize=9)
ax.set_xlabel("Cobertura (de los que se callan, a cuántos llego)")
ax.set_ylabel("Precisión")
ax.set_title("Precisión frente a cobertura", fontsize=12, fontweight="semibold",
             color=TXT, loc="left", pad=12)
ax.set_xlim(0, 1); ax.set_ylim(0, 1)
ax.xaxis.set_major_formatter(lambda v, _: f"{v:.0%}")
ax.yaxis.set_major_formatter(lambda v, _: f"{v:.0%}")
leg = ax.legend(frameon=False, fontsize=8.5, loc="upper right")
for t in leg.get_texts(): t.set_color(TXT)
rejilla(ax); fig.tight_layout()
fig.savefig("figuras/2-precision-cobertura.png", bbox_inches="tight"); plt.close(fig)

# 3 · Calibración ---------------------------------------------------------------
fig, ax = plt.subplots(figsize=(5.2, 4.0))
ax.plot([0, 1], [0, 1], color=TXT2, lw=1.2, ls=(0, (4, 3)))
ax.annotate("Calibración perfecta", (0.83, 0.855), color=TXT2, fontsize=8.5, rotation=38)
for nombre, score, color in MODELOS[:2]:
    obs, pred = calibration_curve(y, score, n_bins=10, strategy="quantile")
    ax.plot(pred, obs, "o-", lw=2, ms=5, color=color, mec="white", mew=1.2, label=nombre)
ax.set_xlabel("Riesgo que dice el modelo"); ax.set_ylabel("Silencio observado")
ax.set_title("¿Se puede creer la probabilidad?", fontsize=12, fontweight="semibold",
             color=TXT, loc="left", pad=12)
ax.set_xlim(0, 1); ax.set_ylim(0, 1)
ax.xaxis.set_major_formatter(lambda v, _: f"{v:.0%}")
ax.yaxis.set_major_formatter(lambda v, _: f"{v:.0%}")
leg = ax.legend(frameon=False, fontsize=8.5, loc="upper left")
for t in leg.get_texts(): t.set_color(TXT)
rejilla(ax); fig.tight_layout()
fig.savefig("figuras/3-calibracion.png", bbox_inches="tight"); plt.close(fig)

# 4 · Qué pesa en el riesgo ------------------------------------------------------
co = pd.read_csv("resultados/coeficientes_logistica.csv")
co = co[~co.variable.str.startswith("banda_edad_")]
ETIQ = {
    "tasa_registro_historica": "Cuánto ha contado hasta hoy",
    "ultimo_color_ambar": "Último aviso en ámbar",
    "ultimo_color_rojo": "Último aviso en rojo",
    "ultimo_color_verde": "Último registro en verde",
    "dias_desde_alta": "Tiempo desde el alta en Kairo",
    "registros_28d": "Registros en 28 días",
    "registros_7d": "Registros en 7 días",
    "enf_respondio_ultimo_aviso": "Enfermería contestó su último aviso",
    "dias_desde_ultimo_registro": "Días que lleva sin registrar",
    "horas_respuesta_media": "Horas que tarda enfermería",
    "baja_competencia_digital": "Poca soltura con el móvil",
    "prop_voz": "Usa la voz",
    "tendencia_7_28": "Tendencia 7 frente a 28 días",
    "racha_actual": "Días seguidos registrando",
    "mayor_silencio_previo": "Mayor silencio anterior",
    "tomas_saltadas_7d": "Tomas saltadas",
    "dias_a_cita": "Días hasta la cita", "dia_ciclo": "Día del ciclo",
    "n_rojos": "Avisos rojos acumulados", "n_ambares": "Avisos ámbar acumulados",
    "dias_desde_ultimo_rojo": "Días desde el último rojo",
    "inmunoterapia": "Inmunoterapia", "finde": "Fin de semana",
    "ultimo_color_ninguno": "Aún sin registros",
}
top = co.head(10).iloc[::-1]
fig, ax = plt.subplots(figsize=(6.6, 4.2))
colores = [ROJO if c > 0 else S1 for c in top.coeficiente]
ax.barh(range(len(top)), top.coeficiente, color=colores, height=0.6)
ax.set_yticks(range(len(top)), [ETIQ.get(v, v) for v in top.variable], color=TXT, fontsize=9)
for i, c in enumerate(top.coeficiente):
    ax.annotate(f"×{np.exp(c):.2f}", (c, i), xytext=(7 if c > 0 else -7, 0),
                textcoords="offset points", va="center",
                ha="left" if c > 0 else "right", fontsize=8.5, color=TXT2)
ax.axvline(0, color=TXT2, lw=1)
ax.set_xlabel("← menos riesgo de silencio      ·      más riesgo →")
ax.set_title("Qué anticipa que un paciente va a callarse", fontsize=12,
             fontweight="semibold", color=TXT, loc="left", pad=12)
ax.set_xlim(top.coeficiente.min() - 0.5, max(0.65, top.coeficiente.max() + 0.5))
rejilla(ax, "x"); ax.spines["left"].set_visible(False); ax.tick_params(axis="y", length=0)
fig.tight_layout(); fig.savefig("figuras/4-que-pesa.png", bbox_inches="tight"); plt.close(fig)

print("Figuras en figuras/")
for x in [5, 10, 15, 20]:
    print(f"  {x:>2} llamadas/100 · logística {precision_panel(p_rl, x):.0%} · "
          f"regla {precision_panel(regla, x):.0%} · azar {prev:.0%}")
