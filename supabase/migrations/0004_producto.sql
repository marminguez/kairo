-- Kairo · producto funcional
-- Tablas separadas de la demo. Solo el servidor de Kairo (rol service_role) puede leerlas y escribirlas:
-- RLS activado sin políticas para anon/authenticated, así que desde el navegador no se puede acceder.
-- Enfermería entra con el código de acceso del centro y cada paciente con su enlace personal.

create extension if not exists pgcrypto;

create table if not exists public.prod_patients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  age int not null check (age between 18 and 120),
  sex text not null check (sex in ('F', 'M')),
  diagnosis text not null,
  drug_id text not null,
  co_drug_ids text[] not null default '{}',
  dose text not null,
  cycle_start date not null,
  next_visit date not null,
  oncologist text not null,
  -- Solo se guarda el hash SHA-256 del enlace del paciente, nunca el enlace.
  token_hash text not null unique,
  consent_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.prod_reports (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.prod_patients(id) on delete cascade,
  created_at timestamptz not null default now(),
  source text not null check (source in ('voz', 'texto')),
  engine text check (engine in ('ia', 'local')),
  raw_text text not null default '',
  symptoms jsonb not null default '[]',
  measurements jsonb not null default '{}',
  triage jsonb not null
);

create table if not exists public.prod_messages (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.prod_patients(id) on delete cascade,
  created_at timestamptz not null default now(),
  sender text not null check (sender in ('paciente', 'enfermeria', 'sistema')),
  body text not null,
  report_id uuid references public.prod_reports(id) on delete set null
);

create index if not exists prod_reports_patient_created_idx on public.prod_reports (patient_id, created_at desc);
create index if not exists prod_messages_patient_created_idx on public.prod_messages (patient_id, created_at);

alter table public.prod_patients enable row level security;
alter table public.prod_reports enable row level security;
alter table public.prod_messages enable row level security;

revoke all on public.prod_patients, public.prod_reports, public.prod_messages from anon, authenticated;
grant all on public.prod_patients, public.prod_reports, public.prod_messages to service_role;
