-- CAI Photo Upload Platform : database schema
-- Run this once in the Supabase SQL editor.

create extension if not exists "pgcrypto";

create table if not exists app_users (
  id uuid primary key default gen_random_uuid(),
  login_id text not null unique,
  display_name text not null,
  role text not null default 'admin',
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  last_seen bigint not null default (extract(epoch from now()) * 1000)::bigint
);

create table if not exists sites (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null default '',
  state text not null default '',
  region text not null default 'east',
  address text not null default '',
  latlong text not null default '',
  layout text not null default '',
  subfolders jsonb not null default '[]'::jsonb,
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  updated_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

create index if not exists sites_region_idx on sites (region);

create table if not exists photos (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references sites (id) on delete cascade,
  folder_id text not null,
  file_id text not null,
  file_name text not null default '',
  mime text not null default 'image/jpeg',
  size_bytes bigint not null default 0,
  uploaded_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  uploaded_by text not null default '',
  caption text not null default ''
);

create index if not exists photos_site_idx on photos (site_id);
create index if not exists photos_folder_idx on photos (site_id, folder_id);

-- Private bucket that holds every uploaded photo.
insert into storage.buckets (id, name, public)
values ('photos', 'photos', false)
on conflict (id) do nothing;

-- Row level security stays on. The server talks to Supabase with the
-- service role key, which bypasses RLS, so no public access is granted.
alter table app_users enable row level security;
alter table sites enable row level security;
alter table photos enable row level security;

-- ---------------------------------------------------------------------------
-- Individual logins, PPT document history and the access log
-- ---------------------------------------------------------------------------

-- PPT team members sign in with their own login ID and password (role 'ppt').
-- Everyone else uses the shared photo-upload access (role 'uploader').
alter table app_users add column if not exists pass_hash text;
alter table app_users add column if not exists aliases text[] not null default '{}';
alter table app_users add column if not exists is_owner boolean not null default false;
alter table app_users add column if not exists active boolean not null default true;
alter table app_users alter column role set default 'uploader';

-- Page 2 of the PPT (Document Owners / Change History) is filled from these.
alter table sites add column if not exists dpr_start text not null default '';
alter table sites add column if not exists ppt_created_by text not null default '';
alter table sites add column if not exists ppt_created_at bigint not null default 0;
alter table sites add column if not exists ppt_updated_by text not null default '';
alter table sites add column if not exists ppt_updated_at bigint not null default 0;

-- Who opened the website, signed in, generated a PPT, and when.
create table if not exists access_log (
  id bigserial primary key,
  login_id text not null default '',
  login_key text not null default '',
  role text not null default '',
  action text not null default '',
  detail text not null default '',
  ip text not null default '',
  device text not null default '',
  at bigint not null default (extract(epoch from now()) * 1000)::bigint
);
create index if not exists access_log_at_idx on access_log (at desc);
create index if not exists access_log_key_idx on access_log (login_key, at desc);
alter table access_log enable row level security;

-- Project types added by the PPT team (CBG, MDU and C-Store are built in, in public/templates).
create table if not exists projects (
  key text primary key,
  name text not null,
  file_id text not null,
  rules jsonb not null default '[]'::jsonb,
  active boolean not null default true,
  created_by text not null default '',
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);
alter table projects enable row level security;

-- PPT Projects (CBG, MDU, C-Store, CCTV Refresh …): kept apart from NRO in their own tables and bucket.
create table if not exists prj_sites (
  id uuid primary key default gen_random_uuid(),
  project text not null,
  code text not null,
  name text not null default '',
  state text not null default '',
  region text not null default 'east',
  address text not null default '',
  subfolders jsonb not null default '[]'::jsonb,
  created_by text not null default '',
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  updated_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  ppt_updated_by text not null default '',
  ppt_updated_at bigint not null default 0,
  unique (project, code)
);
create index if not exists prj_sites_project_idx on prj_sites (project, region);
create table if not exists prj_photos (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references prj_sites (id) on delete cascade,
  folder_id text not null,
  file_id text not null,
  file_name text not null default '',
  mime text not null default 'image/jpeg',
  size_bytes bigint not null default 0,
  uploaded_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  uploaded_by text not null default ''
);
create index if not exists prj_photos_site_idx on prj_photos (site_id);
alter table prj_sites enable row level security;
alter table prj_photos enable row level security;
insert into storage.buckets (id, name, public) values ('project-photos', 'project-photos', false) on conflict (id) do nothing;
-- Material Reconciliation (/materials): one row per RO code, the whole site (header + items) in data
create table if not exists mat_sites (
  ro text primary key,
  data jsonb not null default '{}'::jsonb,
  updated_by text not null default '',
  updated_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);
alter table mat_sites enable row level security;

-- Clearance Mails (/clearance)
create table if not exists public.clr_sites (ro text primary key, data jsonb not null default '{}', updated_by text, updated_at bigint);
alter table public.clr_sites enable row level security;
insert into storage.buckets (id, name, public) values ('clearance','clearance',false) on conflict (id) do nothing;

-- Pending uploads (/pending): email of each coordinator / CC person for the daily alert
create table if not exists public.coordinator_contacts (name text primary key, email text not null default '', updated_by text, updated_at bigint);
alter table public.coordinator_contacts enable row level security;
alter table public.coordinator_contacts add column if not exists phone text not null default '';

-- Material Balance Sheet (/reco)
create table if not exists public.reco_sheets (ro text primary key, data jsonb not null default '{}'::jsonb, updated_by text not null default '', updated_at bigint not null default (extract(epoch from now())*1000)::bigint);
alter table public.reco_sheets enable row level security;

-- sort indexes for the startup list query
create index if not exists photos_uploaded_at_idx on public.photos (uploaded_at);
create index if not exists sites_created_at_idx on public.sites (created_at);

-- Site-wise engineer access: comma-separated engineer names; empty = open to every engineer
alter table sites add column if not exists engineers text not null default '';
alter table prj_sites add column if not exists engineers text not null default '';

-- IRP Execution (/irp): Yes/No per PPT folder
create table if not exists public.irp_execution (folder_key text primary key, project text not null default '', code text not null default '', name text not null default '', status text not null default '', updated_by text not null default '', updated_at bigint not null default (extract(epoch from now())*1000)::bigint);
alter table public.irp_execution enable row level security;
-- Site Certification (/site-cert): certifications, their DPR files, and the site engineer list. Server only (RLS on, no policies).
create table if not exists public.sc_certifications (id uuid primary key default gen_random_uuid(), region text not null, site_code text not null, site_name text not null, scope text not null, business_type text not null default '', site_engineer text not null default '', network text not null default '', cai_visit date, it_clearance text not null default '', status text not null, missing text not null default 'Nil', faulty text not null default 'Nil', pending text not null default 'Nil', visits numeric not null default 0, man_days numeric not null default 0, extra_man_days numeric not null default 0, updated_by text not null default '', updated_at timestamptz not null default now(), created_at timestamptz not null default now());
create unique index if not exists sc_cert_uniq on public.sc_certifications (region, upper(site_code), upper(scope));
alter table public.sc_certifications enable row level security;
create table if not exists public.sc_dprs (id uuid primary key default gen_random_uuid(), cert_id uuid not null references public.sc_certifications(id) on delete cascade, dpr_date date not null, file_name text not null, data text not null, uploaded_by text not null default '', created_at timestamptz not null default now());
create index if not exists sc_dprs_cert on public.sc_dprs (cert_id);
alter table public.sc_dprs enable row level security;
create table if not exists public.sc_engineers (name text primary key);
alter table public.sc_engineers enable row level security;
