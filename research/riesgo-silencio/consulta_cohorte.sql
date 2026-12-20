-- Kairo · Cohorte de días-paciente para el riesgo de silencio, con datos reales.
--
-- Produce exactamente las columnas que espera caracteristicas.py, para poder
-- sustituir el simulador sin tocar nada más:
--
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f consulta_cohorte.sql \
--     --csv -o datos/cohorte.csv && gzip -f datos/cohorte.csv
--
-- DOS COLUMNAS NO EXISTEN HOY EN EL ESQUEMA (migración 0004):
--   · ingresado            no hay registro de ingresos hospitalarios. Se deja a 0,
--                          lo que mete ruido: los días de ingreso parecen silencio
--                          del paciente cuando son otra cosa. Para un piloto, lo
--                          correcto es añadir una tabla de ingresos.
--   · baja_competencia     no se recoge la soltura digital del paciente. Se deja a 0.
--                          Si el centro la valora en el alta, se añade aquí.
-- Mientras no estén, hay que entrenar sin ellas y decirlo.
--
-- Zona horaria: el día clínico es el de España, no UTC.

with parametros as (
  select 'Europe/Madrid'::text as tz
),
dias as (
  select
    p.id                                                as paciente,
    (d)::date                                           as fecha,
    (d::date - (p.created_at at time zone x.tz)::date)  as dias_desde_alta,
    p.age, p.cycle_start, p.next_visit, p.drug_id, p.co_drug_ids
  from public.prod_patients p
  cross join parametros x
  cross join lateral generate_series(
    (p.created_at at time zone x.tz)::date,
    least(current_date, (p.created_at at time zone x.tz)::date + interval '365 days')::date,
    interval '1 day'
  ) as d
),
registros as (
  select
    r.patient_id,
    (r.created_at at time zone x.tz)::date as fecha,
    count(*)                                              as n,
    -- Peor nivel del día: el triaje se guarda en triage->>'level'.
    max(case r.triage->>'level' when 'rojo' then 2 when 'ambar' then 1 else 0 end) as nivel,
    max(case when r.measurements->>'missedDose' = 'true' then 1 else 0 end)        as tomas_saltadas,
    avg(case when r.source = 'voz' then 1.0 else 0.0 end)                          as prop_voz_dia,
    min(r.created_at)                                                              as primer_aviso,
    bool_or(r.triage->>'level' in ('rojo', 'ambar'))                               as hubo_aviso
  from public.prod_reports r
  cross join parametros x
  group by 1, 2
),
-- Primera respuesta de enfermería a un aviso del día, para saber si contestó y en cuánto.
respuestas as (
  select
    g.patient_id,
    g.fecha,
    min(m.created_at) as primera_respuesta
  from registros g
  join public.prod_messages m
    on m.patient_id = g.patient_id
   and m.sender = 'enfermeria'
   and m.created_at >= g.primer_aviso
   and m.created_at <  g.primer_aviso + interval '48 hours'
  where g.hubo_aviso
  group by 1, 2
)
select
  d.paciente,
  (d.fecha - min(d.fecha) over (partition by d.paciente))::int as dia,
  coalesce((g.n > 0)::int, 0)                                   as registro,
  case
    when g.n is null then 'sin_registro'
    when g.nivel = 2 then 'rojo'
    when g.nivel = 1 then 'ambar'
    else 'verde'
  end                                                           as color,
  -- El resto en Postgres puede ser negativo si la fecha es anterior al inicio del ciclo.
  ((((d.fecha - d.cycle_start)::int % 21) + 21) % 21 + 1)::int   as dia_ciclo,
  (d.next_visit - d.fecha)::int                                 as dias_a_cita,
  (extract(isodow from d.fecha) >= 6)::int                      as finde,
  0                                                             as ingresado,
  coalesce(g.tomas_saltadas, 0)                                 as tomas_saltadas,
  case when g.hubo_aviso then (r.primera_respuesta is not null)::int end          as enf_respondio,
  case when r.primera_respuesta is not null
       then extract(epoch from r.primera_respuesta - g.primer_aviso) / 3600.0 end as horas_respuesta,
  case
    when d.age < 50 then '<50'
    when d.age < 60 then '50-59'
    when d.age < 70 then '60-69'
    else '70+'
  end                                                           as banda_edad,
  -- Proporción de voz acumulada hasta hoy, no la del día: un día sin registro no
  -- significa que el paciente no use la voz. La ventana ignora los días sin registro.
  coalesce(avg(g.prop_voz_dia) over (partition by d.paciente order by d.fecha
                                     rows between unbounded preceding and current row), 0) as prop_voz,
  -- Inmunoterapia: los fármacos intravenosos del catálogo (src/lib/domain/drugs.ts).
  (d.drug_id = any (array['pembrolizumab','nivolumab','ipilimumab','avelumab'])
   or d.co_drug_ids && array['pembrolizumab','nivolumab','ipilimumab','avelumab'])::int as inmunoterapia,
  0                                                             as baja_competencia,
  d.dias_desde_alta::int                                        as dias_desde_alta
from dias d
left join registros  g on g.patient_id = d.paciente and g.fecha = d.fecha
left join respuestas r on r.patient_id = d.paciente and r.fecha = d.fecha
order by d.paciente, d.fecha;
