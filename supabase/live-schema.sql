-- live-schema.sql: schema-only export of the live Supabase database (project vqbghwxzjxhdwgeykpua), generated read-only on 2027-01-02.
-- No data rows. Backup tables (*_backup_*, *_bak_*) are skipped.
-- Row-level security is on for every public table; there are no RLS policies (the app uses the service-role key).
-- Secret values live in table rows (access_guard.secret, security.config) and are not exported.
-- Other schemas on this database used by sister apps (east, north, sitecam, xvisit) are not included.

create schema if not exists security;
create schema if not exists access_guard;
create sequence if not exists security.alerts_id_seq;
create sequence if not exists public.security_events_id_seq;
create sequence if not exists public.access_log_id_seq;
create sequence if not exists public.site_events_id_seq;
create sequence if not exists public.stock_moves_id_seq;
create sequence if not exists public.drive_backups_id_seq;
create sequence if not exists public.login_otps_id_seq;
create sequence if not exists public.activity_log_id_seq;

-- ===================== public tables =====================

create table if not exists public.access_log (
  id bigint default nextval('access_log_id_seq'::regclass) not null,
  login_id text default ''::text not null,
  login_key text default ''::text not null,
  role text default ''::text not null,
  action text default ''::text not null,
  detail text default ''::text not null,
  ip text default ''::text not null,
  device text default ''::text not null,
  at bigint default ((EXTRACT(epoch FROM now()) * (1000)::numeric))::bigint not null,
  constraint access_log_pkey PRIMARY KEY (id)
);
alter table public.access_log enable row level security;

create table if not exists public.activity_log (
  id bigint default nextval('activity_log_id_seq'::regclass) not null,
  at bigint not null,
  name text default ''::text not null,
  role text default ''::text,
  tool text default ''::text not null,
  action text default ''::text not null,
  label text default ''::text not null,
  ro text default ''::text,
  site text default ''::text,
  detail text default ''::text,
  ip text default ''::text,
  device text default ''::text,
  constraint activity_log_pkey PRIMARY KEY (id)
);
alter table public.activity_log enable row level security;

create table if not exists public.app_kv (
  k text not null,
  v jsonb not null,
  constraint app_kv_pkey PRIMARY KEY (k)
);
alter table public.app_kv enable row level security;

create table if not exists public.app_users (
  id uuid default gen_random_uuid() not null,
  login_id text not null,
  display_name text not null,
  role text default 'uploader'::text not null,
  created_at bigint default ((EXTRACT(epoch FROM now()) * (1000)::numeric))::bigint not null,
  last_seen bigint default ((EXTRACT(epoch FROM now()) * (1000)::numeric))::bigint not null,
  pass_hash text,
  aliases text[] default '{}'::text[] not null,
  is_owner boolean default false not null,
  active boolean default true not null,
  totp_secret text,
  totp_pending text,
  email text,
  phone text,
  pass_enc text,
  geo_pause_until bigint,
  constraint app_users_login_id_key UNIQUE (login_id),
  constraint app_users_pkey PRIMARY KEY (id)
);
alter table public.app_users enable row level security;

create table if not exists public.client_feedback (
  site_id text not null,
  code text,
  stars integer not null,
  comment text,
  client_name text,
  at bigint not null,
  constraint client_feedback_pkey PRIMARY KEY (site_id),
  constraint client_feedback_stars_check CHECK (((stars >= 1) AND (stars <= 5)))
);
alter table public.client_feedback enable row level security;

create table if not exists public.client_portals (
  id uuid default gen_random_uuid() not null,
  name text not null,
  site_ids uuid[] default '{}'::uuid[] not null,
  created_by text default ''::text not null,
  created_at bigint not null,
  active boolean default true not null,
  constraint client_portals_pkey PRIMARY KEY (id)
);
alter table public.client_portals enable row level security;

create table if not exists public.client_sends (
  id uuid default gen_random_uuid() not null,
  site_id uuid not null,
  to_email text not null,
  cc text default ''::text not null,
  sent_by text default ''::text not null,
  sent_at bigint not null,
  reminders integer default 0 not null,
  last_at bigint not null,
  done boolean default false not null,
  constraint client_sends_pkey PRIMARY KEY (id)
);
alter table public.client_sends enable row level security;

create table if not exists public.clr_sites (
  ro text not null,
  data jsonb default '{}'::jsonb not null,
  updated_by text,
  updated_at bigint,
  constraint clr_sites_pkey PRIMARY KEY (ro)
);
alter table public.clr_sites enable row level security;

create table if not exists public.coordinator_contacts (
  name text not null,
  email text default ''::text not null,
  updated_by text,
  updated_at bigint,
  phone text default ''::text not null,
  constraint coordinator_contacts_pkey PRIMARY KEY (name)
);
alter table public.coordinator_contacts enable row level security;

create table if not exists public.dpr_activity (
  site_id uuid not null,
  item text not null,
  pct numeric,
  na boolean default false,
  remarks text default ''::text,
  done_dates text default ''::text,
  updated_by text,
  updated_at bigint,
  constraint dpr_activity_pkey PRIMARY KEY (site_id, item)
);
alter table public.dpr_activity enable row level security;

create table if not exists public.dpr_daily (
  id uuid default gen_random_uuid() not null,
  site_id uuid not null,
  day text not null,
  visit_no integer default 1,
  coordinator text default ''::text,
  employees text default ''::text,
  work text default ''::text,
  in_time text default ''::text,
  out_time text default ''::text,
  created_by text,
  created_at bigint,
  constraint dpr_daily_pkey PRIMARY KEY (id)
);
alter table public.dpr_daily enable row level security;

create table if not exists public.dpr_engineers (
  name text not null,
  zone text default 'east'::text not null,
  src text,
  active boolean default true not null,
  constraint dpr_engineers_pkey PRIMARY KEY (name)
);
alter table public.dpr_engineers enable row level security;

create table if not exists public.dpr_issues (
  id uuid default gen_random_uuid() not null,
  site_id uuid not null,
  kind text default 'site'::text not null,
  reported text not null,
  device text default ''::text,
  query text default ''::text,
  remarks text default ''::text,
  cleared boolean default false,
  cleared_date text,
  cleared_by text,
  created_by text,
  created_at bigint,
  constraint dpr_issues_pkey PRIMARY KEY (id)
);
alter table public.dpr_issues enable row level security;

create table if not exists public.dpr_master (
  id uuid default gen_random_uuid() not null,
  kind text not null,
  name text default ''::text not null,
  item text,
  make text,
  model text,
  active boolean default true not null,
  updated_by text,
  updated_at bigint,
  zone text,
  constraint dpr_master_pkey PRIMARY KEY (id)
);
alter table public.dpr_master enable row level security;

create table if not exists public.drive_backups (
  id bigint default nextval('drive_backups_id_seq'::regclass) not null,
  at bigint not null,
  files integer,
  detail text,
  constraint drive_backups_pkey PRIMARY KEY (id)
);
alter table public.drive_backups enable row level security;

create table if not exists public.irp_execution (
  folder_key text not null,
  project text default ''::text not null,
  code text default ''::text not null,
  name text default ''::text not null,
  status text default ''::text not null,
  updated_by text default ''::text not null,
  updated_at bigint default ((EXTRACT(epoch FROM now()) * (1000)::numeric))::bigint not null,
  remark text default ''::text not null,
  done_date text default ''::text not null,
  progress integer default 0 not null,
  stages jsonb default '{}'::jsonb not null,
  constraint irp_execution_pkey PRIMARY KEY (folder_key)
);
alter table public.irp_execution enable row level security;

create table if not exists public.live_presence (
  name text not null,
  tab text not null,
  page text default ''::text not null,
  ro text default ''::text not null,
  role text,
  at bigint not null,
  constraint live_presence_pkey PRIMARY KEY (name, tab)
);
alter table public.live_presence enable row level security;

create table if not exists public.login_geo (
  ip text not null,
  city text,
  region text,
  country text,
  isp text,
  mobile boolean,
  resolved_at timestamp with time zone default now(),
  constraint login_geo_pkey PRIMARY KEY (ip)
);
alter table public.login_geo enable row level security;

create table if not exists public.login_otps (
  id bigint default nextval('login_otps_id_seq'::regclass) not null,
  login_key text not null,
  code_hash text not null,
  channel text,
  created_at bigint not null,
  expires_at bigint not null,
  tries integer default 0 not null,
  used boolean default false not null,
  constraint login_otps_pkey PRIMARY KEY (id)
);
alter table public.login_otps enable row level security;

create table if not exists public.mat_sites (
  ro text not null,
  data jsonb default '{}'::jsonb not null,
  updated_by text default ''::text not null,
  updated_at bigint default ((EXTRACT(epoch FROM now()) * (1000)::numeric))::bigint not null,
  constraint mat_sites_pkey PRIMARY KEY (ro)
);
alter table public.mat_sites enable row level security;

create table if not exists public.mat_videos (
  id uuid default gen_random_uuid() not null,
  ro text not null,
  path text not null,
  name text default ''::text not null,
  note text default ''::text not null,
  mime text default ''::text not null,
  size bigint default 0 not null,
  orig_size bigint default 0 not null,
  secs integer default 0 not null,
  uploaded_by text default ''::text not null,
  uploaded_at bigint default 0 not null,
  constraint mat_videos_path_key UNIQUE (path),
  constraint mat_videos_pkey PRIMARY KEY (id)
);
alter table public.mat_videos enable row level security;

create table if not exists public.ml_cable_samples (
  ro text not null,
  size_m numeric default 0 not null,
  tanks integer default 0 not null,
  dus integer default 0 not null,
  cams integer default 0 not null,
  indoor integer default 0 not null,
  totem integer default 0 not null,
  signal_m numeric,
  braided_m numeric,
  cat6_m numeric,
  saved_by text,
  saved_at bigint,
  constraint ml_cable_samples_pkey PRIMARY KEY (ro)
);
alter table public.ml_cable_samples enable row level security;

create table if not exists public.photos (
  id uuid default gen_random_uuid() not null,
  site_id uuid not null,
  folder_id text not null,
  file_id text not null,
  file_name text default ''::text not null,
  mime text default 'image/jpeg'::text not null,
  size_bytes bigint default 0 not null,
  uploaded_at bigint default ((EXTRACT(epoch FROM now()) * (1000)::numeric))::bigint not null,
  uploaded_by text default ''::text not null,
  caption text default ''::text not null,
  phash text,
  serial jsonb,
  geo jsonb,
  geo_dist integer,
  constraint photos_pkey PRIMARY KEY (id)
);
alter table public.photos enable row level security;

create table if not exists public.prj_photos (
  id uuid default gen_random_uuid() not null,
  site_id uuid not null,
  folder_id text not null,
  file_id text not null,
  file_name text default ''::text not null,
  mime text default 'image/jpeg'::text not null,
  size_bytes bigint default 0 not null,
  uploaded_at bigint default ((EXTRACT(epoch FROM now()) * (1000)::numeric))::bigint not null,
  uploaded_by text default ''::text not null,
  caption text default ''::text not null,
  phash text,
  serial jsonb,
  geo jsonb,
  geo_dist integer,
  constraint prj_photos_pkey PRIMARY KEY (id)
);
alter table public.prj_photos enable row level security;

create table if not exists public.prj_reqs (
  key text not null,
  req jsonb default '[]'::jsonb not null,
  updated_by text,
  updated_at bigint,
  constraint prj_reqs_pkey PRIMARY KEY (key)
);
alter table public.prj_reqs enable row level security;

create table if not exists public.prj_sites (
  id uuid default gen_random_uuid() not null,
  project text default ''::text not null,
  code text not null,
  name text default ''::text not null,
  state text default ''::text not null,
  region text default 'east'::text not null,
  address text default ''::text not null,
  subfolders jsonb default '[]'::jsonb not null,
  created_by text default ''::text not null,
  created_at bigint default ((EXTRACT(epoch FROM now()) * (1000)::numeric))::bigint not null,
  updated_at bigint default ((EXTRACT(epoch FROM now()) * (1000)::numeric))::bigint not null,
  ppt_updated_by text default ''::text not null,
  ppt_updated_at bigint default 0 not null,
  latlong text default ''::text not null,
  layout text default ''::text not null,
  dpr_start text default ''::text not null,
  ppt_created_by text default ''::text not null,
  ppt_created_at bigint default 0 not null,
  work_status text default ''::text,
  work_by text default ''::text,
  work_at bigint default 0,
  ip_scheme jsonb,
  engineers text default ''::text not null,
  photo_marks jsonb,
  ph_req jsonb,
  valid_until bigint,
  constraint prj_sites_project_code_key UNIQUE (project, code),
  constraint prj_sites_pkey PRIMARY KEY (id)
);
alter table public.prj_sites enable row level security;

create table if not exists public.projects (
  key text not null,
  name text not null,
  file_id text not null,
  rules jsonb default '[]'::jsonb not null,
  active boolean default true not null,
  created_by text default ''::text not null,
  created_at bigint default ((EXTRACT(epoch FROM now()) * (1000)::numeric))::bigint not null,
  constraint projects_pkey PRIMARY KEY (key)
);
alter table public.projects enable row level security;

create table if not exists public.push_subs (
  endpoint text not null,
  sub jsonb not null,
  user_name text,
  role text,
  created_at bigint default ((EXTRACT(epoch FROM now()) * (1000)::numeric))::bigint not null,
  constraint push_subs_pkey PRIMARY KEY (endpoint)
);
alter table public.push_subs enable row level security;

create table if not exists public.reco_sheets (
  ro text not null,
  data jsonb default '{}'::jsonb not null,
  updated_by text default ''::text not null,
  updated_at bigint default ((EXTRACT(epoch FROM now()) * (1000)::numeric))::bigint not null,
  constraint reco_sheets_pkey PRIMARY KEY (ro)
);
alter table public.reco_sheets enable row level security;

create table if not exists public.reshoots (
  id uuid default gen_random_uuid() not null,
  scope text default 'nro'::text not null,
  site_id uuid not null,
  folder_id text not null,
  photo_id uuid,
  reason text default ''::text not null,
  requested_by text default ''::text not null,
  requested_at bigint not null,
  done_by text,
  done_at bigint,
  constraint reshoots_pkey PRIMARY KEY (id)
);
alter table public.reshoots enable row level security;

create table if not exists public.sc_certifications (
  id uuid default gen_random_uuid() not null,
  region text not null,
  site_code text not null,
  site_name text not null,
  scope text not null,
  business_type text default ''::text not null,
  site_engineer text default ''::text not null,
  network text default ''::text not null,
  cai_visit date,
  it_clearance text default ''::text not null,
  status text not null,
  missing text default 'Nil'::text not null,
  faulty text default 'Nil'::text not null,
  pending text default 'Nil'::text not null,
  visits numeric default 0 not null,
  man_days numeric default 0 not null,
  extra_man_days numeric default 0 not null,
  updated_by text default ''::text not null,
  updated_at timestamp with time zone default now() not null,
  created_at timestamp with time zone default now() not null,
  constraint sc_certifications_pkey PRIMARY KEY (id)
);
alter table public.sc_certifications enable row level security;

create table if not exists public.sc_dprs (
  id uuid default gen_random_uuid() not null,
  cert_id uuid not null,
  dpr_date date not null,
  file_name text not null,
  data text not null,
  uploaded_by text default ''::text not null,
  created_at timestamp with time zone default now() not null,
  constraint sc_dprs_pkey PRIMARY KEY (id)
);
alter table public.sc_dprs enable row level security;

create table if not exists public.sc_engineers (
  name text not null,
  constraint sc_engineers_pkey PRIMARY KEY (name)
);
alter table public.sc_engineers enable row level security;

create table if not exists public.security_events (
  id bigint default nextval('security_events_id_seq'::regclass) not null,
  at bigint not null,
  last_at bigint not null,
  count integer default 1 not null,
  kind text not null,
  label text default ''::text not null,
  login text default ''::text not null,
  role text default ''::text not null,
  ip text default ''::text not null,
  city text default ''::text not null,
  region text default ''::text not null,
  country text default ''::text not null,
  lat text default ''::text not null,
  lon text default ''::text not null,
  path text default ''::text not null,
  detail text default ''::text not null,
  device text default ''::text not null,
  seen boolean default false not null,
  constraint security_events_pkey PRIMARY KEY (id)
);
alter table public.security_events enable row level security;

create table if not exists public.site_comments (
  id uuid default gen_random_uuid() not null,
  scope text default 'nro'::text not null,
  site_id text not null,
  folder_id text,
  by_name text not null,
  role text,
  body text not null,
  photo_id text,
  at bigint not null,
  constraint site_comments_pkey PRIMARY KEY (id)
);
alter table public.site_comments enable row level security;

create table if not exists public.site_events (
  id bigint default nextval('site_events_id_seq'::regclass) not null,
  scope text default 'nro'::text not null,
  site_id uuid not null,
  action text not null,
  detail text default ''::text not null,
  by_name text default ''::text not null,
  at bigint not null,
  constraint site_events_pkey PRIMARY KEY (id)
);
alter table public.site_events enable row level security;

create table if not exists public.site_signoffs (
  id uuid default gen_random_uuid() not null,
  site_id text not null,
  code text,
  site_name text,
  client_name text not null,
  designation text,
  decision text not null,
  comment text,
  version_at bigint,
  at bigint not null,
  ip text,
  constraint site_signoffs_pkey PRIMARY KEY (id),
  constraint site_signoffs_decision_check CHECK ((decision = ANY (ARRAY['approved'::text, 'changes'::text])))
);
alter table public.site_signoffs enable row level security;

create table if not exists public.site_targets (
  key text not null,
  target_at bigint not null,
  set_by text default ''::text not null,
  set_at bigint default 0 not null,
  constraint site_targets_pkey PRIMARY KEY (key)
);
alter table public.site_targets enable row level security;

create table if not exists public.site_unblocks (
  site_key text not null,
  requested_by text,
  requested_at bigint,
  reason text,
  approved_by text,
  approved_at bigint,
  constraint site_unblocks_pkey PRIMARY KEY (site_key)
);
alter table public.site_unblocks enable row level security;

create table if not exists public.site_videos (
  id uuid default gen_random_uuid() not null,
  scope text default 'nro'::text not null,
  site_id text not null,
  folder_id text not null,
  path text not null,
  name text default ''::text not null,
  note text default ''::text not null,
  mime text default ''::text not null,
  size bigint default 0 not null,
  orig_size bigint default 0 not null,
  secs integer default 0 not null,
  uploaded_by text default ''::text not null,
  uploaded_at bigint default 0 not null,
  constraint site_videos_path_key UNIQUE (path),
  constraint site_videos_pkey PRIMARY KEY (id)
);
alter table public.site_videos enable row level security;

create table if not exists public.site_visits (
  id uuid default gen_random_uuid() not null,
  scope text default 'nro'::text not null,
  site_id uuid not null,
  user_name text default ''::text not null,
  in_at bigint not null,
  in_lat double precision,
  in_lng double precision,
  in_dist integer,
  out_at bigint,
  out_lat double precision,
  out_lng double precision,
  out_dist integer,
  constraint site_visits_pkey PRIMARY KEY (id)
);
alter table public.site_visits enable row level security;

create table if not exists public.sites (
  id uuid default gen_random_uuid() not null,
  code text not null,
  name text default ''::text not null,
  state text default ''::text not null,
  region text default 'east'::text not null,
  address text default ''::text not null,
  latlong text default ''::text not null,
  layout text default ''::text not null,
  subfolders jsonb default '[]'::jsonb not null,
  created_at bigint default ((EXTRACT(epoch FROM now()) * (1000)::numeric))::bigint not null,
  updated_at bigint default ((EXTRACT(epoch FROM now()) * (1000)::numeric))::bigint not null,
  dpr_start text default ''::text not null,
  ppt_created_by text default ''::text not null,
  ppt_created_at bigint default 0 not null,
  ppt_updated_by text default ''::text not null,
  ppt_updated_at bigint default 0 not null,
  work_status text default ''::text,
  work_by text default ''::text,
  work_at bigint default 0,
  ip_scheme jsonb,
  engineers text default ''::text not null,
  photo_marks jsonb,
  ph_req jsonb,
  valid_until bigint,
  constraint sites_code_key UNIQUE (code),
  constraint sites_pkey PRIMARY KEY (id)
);
alter table public.sites enable row level security;

create table if not exists public.stock_min (
  item text not null,
  min_qty integer default 2 not null,
  constraint stock_min_pkey PRIMARY KEY (item)
);
alter table public.stock_min enable row level security;

create table if not exists public.stock_moves (
  id bigint default nextval('stock_moves_id_seq'::regclass) not null,
  name text not null,
  item text not null,
  delta integer not null,
  serial text,
  site_id text,
  reason text,
  at bigint not null,
  by_name text,
  constraint stock_moves_serial_key UNIQUE (serial),
  constraint stock_moves_pkey PRIMARY KEY (id)
);
alter table public.stock_moves enable row level security;

create table if not exists public.ui_i18n (
  lang text not null,
  src text not null,
  txt text not null,
  constraint ui_i18n_pkey PRIMARY KEY (lang, src)
);
alter table public.ui_i18n enable row level security;

create table if not exists public.user_sessions (
  id uuid default gen_random_uuid() not null,
  login_id text not null,
  login_key text not null,
  role text,
  start_at bigint not null,
  last_at bigint not null,
  ended boolean default false not null,
  device text,
  ip text,
  page text,
  constraint user_sessions_pkey PRIMARY KEY (id)
);
alter table public.user_sessions enable row level security;

-- ===================== foreign keys =====================
alter table public.dpr_activity add constraint dpr_activity_site_id_fkey FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE;
alter table public.dpr_daily add constraint dpr_daily_site_id_fkey FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE;
alter table public.dpr_issues add constraint dpr_issues_site_id_fkey FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE;
alter table public.photos add constraint photos_site_id_fkey FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE;
alter table public.prj_photos add constraint prj_photos_site_id_fkey FOREIGN KEY (site_id) REFERENCES prj_sites(id) ON DELETE CASCADE;
alter table public.sc_dprs add constraint sc_dprs_cert_id_fkey FOREIGN KEY (cert_id) REFERENCES sc_certifications(id) ON DELETE CASCADE;

-- ===================== indexes =====================
CREATE INDEX access_log_at_idx ON public.access_log USING btree (at DESC);
CREATE INDEX access_log_key_idx ON public.access_log USING btree (login_key, at DESC);
CREATE INDEX activity_log_at ON public.activity_log USING btree (at DESC);
CREATE INDEX activity_log_name ON public.activity_log USING btree (name);
CREATE INDEX activity_log_ro ON public.activity_log USING btree (ro);
CREATE INDEX client_sends_open ON public.client_sends USING btree (done, last_at);
CREATE INDEX dpr_daily_site ON public.dpr_daily USING btree (site_id, day);
CREATE INDEX dpr_issues_site ON public.dpr_issues USING btree (site_id);
CREATE INDEX login_otps_key ON public.login_otps USING btree (login_key, created_at DESC);
CREATE INDEX mat_videos_ro ON public.mat_videos USING btree (ro);
CREATE INDEX photos_folder_idx ON public.photos USING btree (site_id, folder_id);
CREATE INDEX photos_geo_dist_idx ON public.photos USING btree (geo_dist) WHERE (geo_dist IS NOT NULL);
CREATE INDEX photos_phash ON public.photos USING btree (phash) WHERE (phash IS NOT NULL);
CREATE INDEX photos_site_idx ON public.photos USING btree (site_id);
CREATE INDEX photos_uploaded_at_idx ON public.photos USING btree (uploaded_at);
CREATE INDEX prj_photos_geo_dist_idx ON public.prj_photos USING btree (geo_dist) WHERE (geo_dist IS NOT NULL);
CREATE INDEX prj_photos_phash ON public.prj_photos USING btree (phash) WHERE (phash IS NOT NULL);
CREATE INDEX prj_photos_site_idx ON public.prj_photos USING btree (site_id);
CREATE INDEX prj_sites_project_idx ON public.prj_sites USING btree (project, region);
CREATE INDEX reshoots_open ON public.reshoots USING btree (scope, site_id) WHERE (done_at IS NULL);
CREATE UNIQUE INDEX sc_cert_uniq ON public.sc_certifications USING btree (region, upper(site_code), upper(scope));
CREATE INDEX sc_dprs_cert ON public.sc_dprs USING btree (cert_id);
CREATE INDEX security_events_ip_kind_at ON public.security_events USING btree (ip, kind, at DESC);
CREATE INDEX security_events_last_at ON public.security_events USING btree (last_at DESC);
CREATE INDEX security_events_unseen ON public.security_events USING btree (seen) WHERE (NOT seen);
CREATE INDEX site_comments_site ON public.site_comments USING btree (site_id, at DESC);
CREATE INDEX site_events_site ON public.site_events USING btree (site_id, at DESC);
CREATE INDEX site_signoffs_site ON public.site_signoffs USING btree (site_id, at DESC);
CREATE INDEX site_videos_site ON public.site_videos USING btree (scope, site_id, folder_id);
CREATE INDEX site_visits_site ON public.site_visits USING btree (scope, site_id, in_at DESC);
CREATE INDEX sites_created_at_idx ON public.sites USING btree (created_at);
CREATE INDEX sites_region_idx ON public.sites USING btree (region);
CREATE INDEX stock_moves_name ON public.stock_moves USING btree (lower(name));
CREATE INDEX user_sessions_key_last ON public.user_sessions USING btree (login_key, last_at DESC);
CREATE INDEX user_sessions_start ON public.user_sessions USING btree (start_at DESC);

-- ===================== security / access_guard schemas =====================
create table if not exists security.alerts (
  id bigint not null,
  at timestamp with time zone default now() not null,
  kind text not null,
  key text not null,
  title text not null,
  detail text default ''::text not null,
  n integer default 1 not null,
  claimed_at timestamp with time zone,
  attempts integer default 0 not null,
  sent_at timestamp with time zone,
  constraint alerts_pkey PRIMARY KEY (id)
);

create table if not exists security.config (
  id integer default 1 not null,
  email text not null,
  url text not null,
  constraint config_id_check CHECK ((id = 1)),
  constraint config_pkey PRIMARY KEY (id)
);

create table if not exists security.deletions (
  at timestamp with time zone default now() not null,
  tbl text not null,
  n integer not null
);

create table if not exists access_guard.secret (
  id integer default 1 not null,
  value text not null,
  constraint secret_id_check CHECK ((id = 1)),
  constraint secret_pkey PRIMARY KEY (id)
);

create table if not exists access_guard.state (
  id integer default 1 not null,
  data jsonb not null,
  updated_at timestamp with time zone default now() not null,
  constraint state_id_check CHECK ((id = 1)),
  constraint state_pkey PRIMARY KEY (id)
);

-- ===================== functions =====================
CREATE OR REPLACE FUNCTION security.raise_alert(p_kind text, p_key text, p_title text, p_detail text, p_cooldown interval DEFAULT NULL::interval)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
begin
  if p_cooldown is not null then
    if exists (select 1 from security.alerts a where a.key = p_key and a.at > now() - p_cooldown) then return; end if;
  else
    update security.alerts a set n = a.n + 1, detail = left(a.detail || E'\n' || p_detail, 3000)
      where a.id = (select b.id from security.alerts b where b.key = p_key and b.claimed_at is null and b.sent_at is null order by b.id desc limit 1);
    if found then return; end if;
  end if;
  insert into security.alerts(kind, key, title, detail) values (p_kind, p_key, p_title, left(p_detail, 3000));
end $function$;

CREATE OR REPLACE FUNCTION security.on_ddl()
 RETURNS event_trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
declare r record;
begin
  begin
    for r in select command_tag, object_type, schema_name, object_identity from pg_catalog.pg_event_trigger_ddl_commands()
      where coalesce(schema_name, '') !~ '^(pg_|cron|net|auth|storage|realtime|extensions|graphql|vault|supabase_)' limit 40
    loop
      perform security.raise_alert('structure', 'ddl', 'Database structure was changed', r.command_tag || ': ' || coalesce(r.object_identity, r.object_type, '') || ' (by ' || session_user || ')');
    end loop;
  exception when others then raise warning 'security.on_ddl: %', sqlerrm; end;
end $function$;

CREATE OR REPLACE FUNCTION security.on_drop()
 RETURNS event_trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
declare r record;
begin
  begin
    for r in select object_type, object_identity from pg_catalog.pg_event_trigger_dropped_objects()
      where original and coalesce(schema_name, '') !~ '^(pg_|cron|net|auth|storage|realtime|extensions|graphql|vault|supabase_)' limit 40
    loop
      perform security.raise_alert('structure', 'ddl', 'Database structure was changed', 'DROPPED ' || r.object_type || ': ' || coalesce(r.object_identity, '') || ' (by ' || session_user || ')');
    end loop;
  exception when others then raise warning 'security.on_drop: %', sqlerrm; end;
end $function$;

CREATE OR REPLACE FUNCTION security.on_delete()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
declare c int;
begin
  begin
    select count(*) into c from gone;
    if c > 0 then insert into security.deletions(tbl, n) values (tg_table_name, c); end if;
  exception when others then raise warning 'security.on_delete: %', sqlerrm; end;
  return null;
end $function$;

CREATE OR REPLACE FUNCTION security.on_user()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
declare d text := null;
begin
  begin
    if tg_op = 'DELETE' then d := 'Login deleted: ' || old.login_id || case when old.is_owner then ' (Admin)' else '' end;
    elsif tg_op = 'INSERT' then
      if new.is_owner then d := 'New Admin login created: ' || new.login_id;
      elsif new.role = 'ppt' then d := 'New PPT team login created: ' || new.login_id; end if;
    else
      d := concat_ws('; ',
        case when new.is_owner and not coalesce(old.is_owner, false) then 'Admin rights given' end,
        case when coalesce(old.is_owner, false) and not coalesce(new.is_owner, false) then 'Admin rights removed' end,
        case when new.role is distinct from old.role then 'role changed from ' || coalesce(old.role, '-') || ' to ' || coalesce(new.role, '-') end,
        case when old.is_owner and new.pass_hash is distinct from old.pass_hash then 'Admin password changed' end,
        case when old.is_owner and (new.email is distinct from old.email or new.phone is distinct from old.phone) then 'Admin e-mail or phone for login codes changed' end,
        case when old.is_owner and old.totp_secret is not null and new.totp_secret is null then 'Admin two-step login switched off' end,
        case when old.is_owner and new.active is distinct from old.active then 'Admin login switched ' || case when new.active then 'on' else 'off' end end);
      if d = '' then d := null; else d := new.login_id || ': ' || d; end if;
    end if;
    if d is not null then perform security.raise_alert('login', 'users', 'Logins or Admin rights were changed', d); end if;
  exception when others then raise warning 'security.on_user: %', sqlerrm; end;
  return null;
end $function$;

-- security.scan() also reads tables of sister apps in schemas east, north, sitecam, xvisit (not included here).
CREATE OR REPLACE FUNCTION security.scan()
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
declare r record; since bigint := (extract(epoch from now() - interval '15 minutes') * 1000)::bigint;
begin
  for r in select l.login_key, max(l.login_id) who, count(*) c, string_agg(distinct l.ip, ', ') ips, bool_or(u.id is not null) adm
      from public.access_log l left join public.app_users u on u.is_owner and regexp_replace(lower(u.login_id), '[^a-z0-9]+', '', 'g') = l.login_key
      where l.action = 'login_failed' and l.at > since group by l.login_key having count(*) >= case when bool_or(u.id is not null) then 5 else 8 end loop
    perform security.raise_alert('guessing', 'login:' || r.login_key, 'Repeated wrong passwords' || case when r.adm then ' on an Admin login' else '' end,
      r.who || ': ' || r.c || ' wrong tries in 15 minutes, from IP ' || coalesce(r.ips, '-') || '. This can also be the person forgetting the password.', interval '1 hour');
  end loop;
  for r in select l.ip, count(*) c, count(distinct l.login_key) k, left(string_agg(distinct l.login_id, ', '), 300) who from public.access_log l
      where l.action = 'login_failed' and l.at > since and coalesce(l.ip, '') <> '' group by l.ip having count(distinct l.login_key) >= 4 and count(*) >= 12 loop
    perform security.raise_alert('guessing', 'ip:' || r.ip, 'One address is trying many logins', 'IP ' || r.ip || ': ' || r.c || ' wrong tries on ' || r.k || ' logins in 15 minutes (' || r.who || ')', interval '1 hour');
  end loop;
  for r in select * from (
        select 'East Site Safety' app, emp_id who, count(*) c from east.login_log where event = 'FAILED' and created_at > now() - interval '15 minutes' group by emp_id
        union all select 'North Site Safety', emp_id, count(*) from north.login_log where event = 'FAILED' and created_at > now() - interval '15 minutes' group by emp_id
        union all select 'Site Camera', name, count(*) from sitecam.access_log where action = 'Refused sign-in' and at > now() - interval '15 minutes' group by name
        union all select 'Extra Visit', name, count(*) from xvisit.access_log where action = 'Refused sign-in' and at > now() - interval '15 minutes' group by name) x where c >= 8 loop
    perform security.raise_alert('guessing', 'app:' || r.app || ':' || r.who, 'Repeated wrong passwords in ' || r.app, r.who || ': ' || r.c || ' wrong tries in 15 minutes', interval '1 hour');
  end loop;
  for r in select tbl, sum(n) c from security.deletions where at > now() - interval '15 minutes' group by tbl
      having sum(n) >= case when tbl in ('access_log', 'activity_log') then 1 when tbl in ('sites', 'prj_sites', 'projects', 'clr_sites', 'mat_sites', 'reco_sheets') then 3 when tbl in ('photos', 'prj_photos') then 150 else 50 end loop
    perform security.raise_alert('deletion', 'del:' || r.tbl, case when r.tbl in ('access_log', 'activity_log') then 'History records were deleted' else 'Many records were deleted' end,
      r.c || ' rows deleted from ' || r.tbl || ' in 15 minutes. The Activity page shows who did it, if it was done through the platform.', interval '1 hour');
  end loop;
  delete from security.deletions where at < now() - interval '30 days';
end $function$;

CREATE OR REPLACE FUNCTION security.tick()
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
begin
  begin perform security.scan(); exception when others then raise warning 'security.scan: %', sqlerrm; end;
  if exists (select 1 from security.alerts where sent_at is null and attempts < 30 and (claimed_at is null or claimed_at < now() - interval '5 minutes')) then
    perform net.http_post(url := (select url from security.config), body := '{}'::jsonb, timeout_milliseconds := 20000);
  end if;
end $function$;

CREATE OR REPLACE FUNCTION public.ag_get_state(p_secret text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
begin
  if not exists (select 1 from access_guard.secret where value = p_secret) then raise exception 'forbidden'; end if;
  return (select data from access_guard.state where id = 1);
end $function$;

CREATE OR REPLACE FUNCTION public.ag_set_state(p_secret text, p_data jsonb)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
begin
  if not exists (select 1 from access_guard.secret where value = p_secret) then raise exception 'forbidden'; end if;
  insert into access_guard.state(id, data, updated_at) values (1, p_data, now())
  on conflict (id) do update set data = excluded.data, updated_at = now();
end $function$;

CREATE OR REPLACE FUNCTION public.prj_sites_project()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO ''
AS $function$
begin
  if new.layout like 'PRJ:%' then new.project := substr(new.layout, 5); end if;
  if coalesce(new.project, '') = '' then new.project := 'OTHER'; end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.security_alerts_claim()
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
declare out jsonb;
begin
  with c as (
    update security.alerts a set claimed_at = now(), attempts = a.attempts + 1
    where a.id in (select id from security.alerts where sent_at is null and attempts < 30 and (claimed_at is null or claimed_at < now() - interval '5 minutes') order by id limit 25 for update skip locked)
    returning a.id, a.at, a.kind, a.title, a.detail, a.n)
  select jsonb_build_object('to', (select email from security.config), 'alerts', coalesce(jsonb_agg(to_jsonb(c) order by c.id), '[]')) into out from c;
  return out;
end $function$;

CREATE OR REPLACE FUNCTION public.security_alerts_sent(p_ids bigint[])
 RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO ''
AS $function$ update security.alerts set sent_at = now() where id = any(p_ids) and claimed_at is not null $function$;

-- ===================== triggers =====================
CREATE TRIGGER prj_sites_project BEFORE INSERT OR UPDATE ON public.prj_sites FOR EACH ROW EXECUTE FUNCTION prj_sites_project();
CREATE TRIGGER security_users AFTER INSERT OR DELETE OR UPDATE OF role, is_owner, pass_hash, email, phone, totp_secret, active ON public.app_users FOR EACH ROW EXECUTE FUNCTION security.on_user();
DO $$ declare t text; begin
  foreach t in array array['mat_sites','sites','prj_sites','photos','prj_photos','clr_sites','dpr_master','dpr_daily','dpr_activity','site_signoffs','site_comments','site_visits','site_videos','stock_moves','access_log','activity_log','reco_sheets','projects'] loop
    execute format('CREATE TRIGGER security_deletes AFTER DELETE ON public.%I REFERENCING OLD TABLE AS gone FOR EACH STATEMENT EXECUTE FUNCTION security.on_delete()', t);
  end loop;
end $$;

-- ===================== cron (pg_cron) =====================
-- cron job security-tick: schedule '*/2 * * * *'  -> select security.tick();  (exact command not exported)
-- cron job security-cron-log-trim: schedule '17 3 * * *'  (command not exported)

-- ===================== storage buckets =====================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('clearance', 'clearance', false, null, null) on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('east-photos', 'east-photos', false, null, null) on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('mat-videos', 'mat-videos', false, 52428800, null) on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('north-photos', 'north-photos', false, 5242880, '{image/jpeg,image/png}') on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('photos', 'photos', false, null, null) on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('ppt-versions', 'ppt-versions', false, 52428800, null) on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('project-photos', 'project-photos', false, null, null) on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('sitecam', 'sitecam', false, 5242880, '{image/jpeg}') on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('xvisit', 'xvisit', false, 10485760, '{application/pdf,image/jpeg,image/png,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv,application/vnd.openxmlformats-officedocument.wordprocessingml.document}') on conflict (id) do nothing;
