-- Producto: cuándo envió enfermería el último resumen de 14 días al oncólogo del paciente.
alter table public.prod_patients add column if not exists summary_sent_at timestamptz;
