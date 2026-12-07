-- =====================================================================
-- WSVW Planningtool - migratie 001: basisstructuur
-- Bron: mockup wsvw_kalender_v36.html (Arjan Rijnaard, mei 2026)
-- Inloggen: e-mailadres + eenmalige code (Supabase Auth), geen wachtwoorden.
-- Elke tabel heeft Row Level Security: zonder passende regel ziet niemand iets.
-- =====================================================================

-- ---------- Rollen ----------
create type public.rol as enum (
  'basis_admin',
  'technische_commissie',
  'teammanager',
  'jeugdcommissaris',
  'trainer',
  'materiaalbeheerder',
  'haventeam',
  'ouder',
  'teamlid'
);

-- ---------- Teams ----------
create table public.teams (
  id         bigint generated always as identity primary key,
  naam       text not null unique,
  kleur      text not null default '#003366',
  boottype   text not null default 'eenmans' check (boottype in ('eenmans','tweemans')),
  actief     boolean not null default true,
  aangemaakt_op timestamptz not null default now()
);

-- ---------- Profielen (leden, ouders, trainers, begeleiders) ----------
-- Een profiel bestaat voordat iemand voor het eerst inlogt. Bij de eerste
-- login wordt het Supabase-account op e-mailadres aan het profiel gekoppeld.
create table public.profielen (
  id               uuid primary key default gen_random_uuid(),
  auth_user_id     uuid unique references auth.users(id) on delete set null,
  naam             text not null,
  email            text not null unique,
  telefoon         text,
  hoofdrol         public.rol not null,
  team_id          bigint references public.teams(id) on delete set null,
  status           text not null default 'actief' check (status in ('actief','inactief')),
  lid_type         text check (lid_type in ('jeugd','geen')),
  lidnummer        text unique,
  kwalificatie     text,
  contactpersoon   text,
  bootpartner_id   uuid references public.profielen(id) on delete set null,
  agenda_voorkeur  text,
  toestemming_ouder_op date,   -- AVG: toestemming ouder voor kinderen < 16
  gedeactiveerd_op date,
  aangemaakt_op    timestamptz not null default now(),
  gewijzigd_op     timestamptz not null default now()
);
create index on public.profielen (team_id);
create index on public.profielen (lower(email));

create table public.extra_rollen (
  profiel_id uuid not null references public.profielen(id) on delete cascade,
  rol        public.rol not null,
  primary key (profiel_id, rol)
);

create table public.team_managers (
  profiel_id uuid   not null references public.profielen(id) on delete cascade,
  team_id    bigint not null references public.teams(id) on delete cascade,
  primary key (profiel_id, team_id)
);

-- Een ouder kan meerdere kinderen hebben, een kind meerdere ouders.
create table public.ouder_kind (
  ouder_id uuid not null references public.profielen(id) on delete cascade,
  kind_id  uuid not null references public.profielen(id) on delete cascade,
  primary key (ouder_id, kind_id),
  check (ouder_id <> kind_id)
);
create index on public.ouder_kind (kind_id);

create table public.teamhistorie (
  id         bigint generated always as identity primary key,
  profiel_id uuid   not null references public.profielen(id) on delete cascade,
  team_id    bigint not null references public.teams(id) on delete cascade,
  van        date   not null,
  tot        date,
  check (tot is null or tot >= van)
);
create index on public.teamhistorie (profiel_id);

-- ---------- Activiteiten ----------
create table public.activiteiten (
  id               bigint generated always as identity primary key,
  team_id          bigint not null references public.teams(id) on delete cascade,
  soort            text   not null default 'training' check (soort in ('training','wedstrijd','overig')),
  naam             text   not null,
  startdatum       date   not null,
  einddatum        date,
  starttijd        time,
  eindtijd         time,
  locatie          text,
  rib_heen         text,
  rib_terug        text,
  rib_trailer_type text,
  rib_tonnetjes    boolean not null default false,
  geen_rib_nodig   boolean not null default false,
  trainer_nodig    boolean not null default false,
  geen_verrekening boolean not null default false,
  tarief_afwijking jsonb,   -- {"haven":..,"buiten":..,"rib_gebruik":..} per activiteit
  aangemaakt_door  uuid references public.profielen(id) on delete set null,
  aangemaakt_op    timestamptz not null default now(),
  gewijzigd_op     timestamptz not null default now(),
  check (einddatum is null or einddatum >= startdatum)
);
create index on public.activiteiten (team_id, startdatum);
create index on public.activiteiten (startdatum);

create table public.aanwezigheid (
  activiteit_id  bigint not null references public.activiteiten(id) on delete cascade,
  profiel_id     uuid   not null references public.profielen(id) on delete cascade,
  status         text   not null default '??' check (status in ('ja','nee','??')),
  gewijzigd_door uuid references public.profielen(id) on delete set null,
  gewijzigd_op   timestamptz not null default now(),
  primary key (activiteit_id, profiel_id)
);
create index on public.aanwezigheid (profiel_id);

-- Gasten: een lid uit een ander team (profiel_id) of iemand van buiten (naam).
create table public.gasten (
  id            bigint generated always as identity primary key,
  activiteit_id bigint not null references public.activiteiten(id) on delete cascade,
  profiel_id    uuid references public.profielen(id) on delete cascade,
  naam          text,
  status        text not null default 'ja' check (status in ('ja','nee','??')),
  check (profiel_id is not null or naam is not null)
);
create index on public.gasten (activiteit_id);

-- ---------- Trainers ----------
create table public.activiteit_trainers (
  activiteit_id bigint not null references public.activiteiten(id) on delete cascade,
  trainer_id    uuid   not null references public.profielen(id) on delete cascade,
  dag           date,  -- bij meerdaagse activiteiten: welke dag; leeg = hele activiteit
  primary key (activiteit_id, trainer_id)
);

create table public.trainer_beschikbaarheid (
  trainer_id    uuid   not null references public.profielen(id) on delete cascade,
  activiteit_id bigint not null references public.activiteiten(id) on delete cascade,
  status        text   not null check (status in ('wel','niet')),
  gewijzigd_op  timestamptz not null default now(),
  primary key (trainer_id, activiteit_id)
);

-- ---------- Ribs & trailers ----------
create table public.ribs (
  id         bigint generated always as identity primary key,
  nummer     integer,
  naam       text not null,
  type       text,
  motor      text,
  vermogen   text,
  wegtrailer text check (wegtrailer in ('ja','nee','')),
  status     text not null default 'beschikbaar'
             check (status in ('beschikbaar','in onderhoud','defect')),
  aangemaakt_op timestamptz not null default now()
);

-- Activiteiten van de materiaalbeheerder (bv. verhuur aan derden)
create table public.mb_activiteiten (
  id             bigint generated always as identity primary key,
  naam           text not null,
  label          text,
  startdatum     date not null,
  einddatum      date,
  contactpersoon text,
  email          text,
  telefoon       text,
  aangemaakt_op  timestamptz not null default now()
);

create table public.rib_toewijzingen (
  id               bigint generated always as identity primary key,
  rib_id           bigint not null references public.ribs(id) on delete cascade,
  activiteit_id    bigint references public.activiteiten(id) on delete cascade,
  mb_activiteit_id bigint references public.mb_activiteiten(id) on delete cascade,
  dag              date,  -- leeg = hele (eendaagse) activiteit
  aangemaakt_door  uuid references public.profielen(id) on delete set null,
  aangemaakt_op    timestamptz not null default now(),
  check (num_nonnulls(activiteit_id, mb_activiteit_id) = 1)
);
create index on public.rib_toewijzingen (rib_id);
create index on public.rib_toewijzingen (activiteit_id);

-- ---------- Tarieven (historie: het tarief dat gold op de datum telt) ----------
create table public.tarieven (
  id              bigint generated always as identity primary key,
  geldig_vanaf    date    not null unique,
  eenmans_haven   numeric(8,2) not null,
  eenmans_buiten  numeric(8,2) not null,
  tweemans_haven  numeric(8,2) not null,
  tweemans_buiten numeric(8,2) not null,
  rib_gebruik     numeric(8,2) not null,
  gewijzigd_door  uuid references public.profielen(id) on delete set null,
  gewijzigd_op    timestamptz not null default now()
);

-- =====================================================================
-- Hulpfuncties voor de rechten
-- (security definer: ze mogen de tabellen lezen zonder zelf door RLS
--  geblokkeerd te worden; ze geven alleen ja/nee of id's terug)
-- =====================================================================

create or replace function public.mijn_profiel_id()
returns uuid language sql stable security definer set search_path = public as $$
  select id from public.profielen
  where auth_user_id = auth.uid() and status = 'actief'
$$;

create or replace function public.heeft_rol(r public.rol)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profielen p
    where p.id = public.mijn_profiel_id()
      and (p.hoofdrol = r
           or exists (select 1 from public.extra_rollen e where e.profiel_id = p.id and e.rol = r))
  )
$$;

-- Basis admin of technische commissie
create or replace function public.is_beheerder()
returns boolean language sql stable as $$
  select public.heeft_rol('basis_admin') or public.heeft_rol('technische_commissie')
$$;

-- Rollen die in de mockup alle teams zien
create or replace function public.ziet_alle_teams()
returns boolean language sql stable as $$
  select public.heeft_rol('basis_admin') or public.heeft_rol('technische_commissie')
      or public.heeft_rol('teammanager') or public.heeft_rol('jeugdcommissaris')
      or public.heeft_rol('trainer')     or public.heeft_rol('materiaalbeheerder')
$$;

create or replace function public.beheert_team(t bigint)
returns boolean language sql stable security definer set search_path = public as $$
  select public.heeft_rol('basis_admin')
      or (public.heeft_rol('teammanager') and exists (
            select 1 from public.team_managers
            where profiel_id = public.mijn_profiel_id() and team_id = t))
$$;

create or replace function public.mijn_kinderen()
returns setof uuid language sql stable security definer set search_path = public as $$
  select kind_id from public.ouder_kind where ouder_id = public.mijn_profiel_id()
$$;

create or replace function public.mijn_ouders()
returns setof uuid language sql stable security definer set search_path = public as $$
  select ouder_id from public.ouder_kind where kind_id = public.mijn_profiel_id()
$$;

create or replace function public.team_van_profiel(p uuid)
returns bigint language sql stable security definer set search_path = public as $$
  select team_id from public.profielen where id = p
$$;

create or replace function public.team_van_activiteit(a bigint)
returns bigint language sql stable security definer set search_path = public as $$
  select team_id from public.activiteiten where id = a
$$;

-- Teams die ik mag zien: alles (staf), of mijn eigen team(s) en die van mijn kinderen,
-- inclusief teams uit de historie (nodig voor het financiële overzicht).
create or replace function public.mag_team_zien(t bigint)
returns boolean language sql stable security definer set search_path = public as $$
  select public.ziet_alle_teams() or exists (
    select 1 from public.profielen p
    where (p.id = public.mijn_profiel_id() or p.id in (select public.mijn_kinderen()))
      and (p.team_id = t or exists (
            select 1 from public.teamhistorie h where h.profiel_id = p.id and h.team_id = t))
  )
$$;

create or replace function public.ziet_ribs()
returns boolean language sql stable as $$
  select public.heeft_rol('basis_admin') or public.heeft_rol('materiaalbeheerder')
      or public.heeft_rol('haventeam')   or public.heeft_rol('jeugdcommissaris')
      or public.heeft_rol('technische_commissie') or public.heeft_rol('teammanager')
$$;

create or replace function public.beheert_ribs()
returns boolean language sql stable as $$
  select public.heeft_rol('basis_admin') or public.heeft_rol('materiaalbeheerder')
$$;

-- =====================================================================
-- Koppeling inloggen <-> profiel
-- Alleen wie al een profiel heeft, wordt gekoppeld. Zet in Supabase bij
-- Authentication > Sign In / Providers "Allow new users to sign up" UIT,
-- dan kan niemand zonder uitnodiging een account maken.
-- =====================================================================
create or replace function public.koppel_nieuwe_gebruiker()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.profielen
     set auth_user_id = new.id
   where lower(email) = lower(new.email)
     and auth_user_id is null;
  return new;
end;
$$;

create trigger bij_nieuwe_gebruiker
after insert on auth.users
for each row execute function public.koppel_nieuwe_gebruiker();

-- Wie geen beheerder is, mag in zijn eigen profiel alleen contactgegevens
-- en voorkeuren wijzigen, niet zijn rol, team, status of koppelingen.
create or replace function public.bescherm_profiel()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.gewijzigd_op := now();
  -- Systeemacties (koppeling bij eerste login, SQL-editor) hebben geen ingelogde gebruiker.
  if auth.uid() is null or public.is_beheerder() then
    return new;
  end if;
  if public.heeft_rol('teammanager') and public.beheert_team(old.team_id)
     and new.hoofdrol = old.hoofdrol then
    return new;  -- teammanager mag leden van eigen team bijwerken, geen rollen
  end if;
  if new.hoofdrol is distinct from old.hoofdrol
     or new.team_id is distinct from old.team_id
     or new.status is distinct from old.status
     or new.email is distinct from old.email
     or new.auth_user_id is distinct from old.auth_user_id
     or new.lidnummer is distinct from old.lidnummer then
    raise exception 'Je mag rol, team, status, e-mail of lidnummer niet zelf wijzigen';
  end if;
  return new;
end;
$$;

create trigger profiel_beschermen
before update on public.profielen
for each row execute function public.bescherm_profiel();

create or replace function public.zet_gewijzigd_op()
returns trigger language plpgsql as $$
begin
  new.gewijzigd_op := now();
  return new;
end;
$$;

create trigger activiteit_gewijzigd
before update on public.activiteiten
for each row execute function public.zet_gewijzigd_op();

-- =====================================================================
-- Row Level Security
-- =====================================================================
alter table public.teams                   enable row level security;
alter table public.profielen               enable row level security;
alter table public.extra_rollen            enable row level security;
alter table public.team_managers           enable row level security;
alter table public.ouder_kind              enable row level security;
alter table public.teamhistorie            enable row level security;
alter table public.activiteiten            enable row level security;
alter table public.aanwezigheid            enable row level security;
alter table public.gasten                  enable row level security;
alter table public.activiteit_trainers     enable row level security;
alter table public.trainer_beschikbaarheid enable row level security;
alter table public.ribs                    enable row level security;
alter table public.mb_activiteiten         enable row level security;
alter table public.rib_toewijzingen        enable row level security;
alter table public.tarieven                enable row level security;

-- Teams: iedereen die is ingelogd ziet de teams; beheerders wijzigen.
create policy teams_lezen    on public.teams for select to authenticated using (true);
create policy teams_beheren  on public.teams for all    to authenticated
  using (public.is_beheerder()) with check (public.is_beheerder());

-- Profielen
create policy profielen_lezen on public.profielen for select to authenticated using (
  public.ziet_alle_teams()
  or id = public.mijn_profiel_id()
  or id in (select public.mijn_kinderen())
  or id in (select public.mijn_ouders())
);
create policy profielen_toevoegen on public.profielen for insert to authenticated
  with check (public.is_beheerder() or public.beheert_team(team_id));
create policy profielen_wijzigen on public.profielen for update to authenticated
  using (public.is_beheerder() or public.beheert_team(team_id) or id = public.mijn_profiel_id())
  with check (public.is_beheerder() or public.beheert_team(team_id) or id = public.mijn_profiel_id());
create policy profielen_verwijderen on public.profielen for delete to authenticated
  using (public.is_beheerder());

-- Extra rollen en teammanagers: zichtbaar voor staf en voor jezelf; beheerders wijzigen.
create policy extra_rollen_lezen on public.extra_rollen for select to authenticated
  using (public.ziet_alle_teams() or profiel_id = public.mijn_profiel_id());
create policy extra_rollen_beheren on public.extra_rollen for all to authenticated
  using (public.is_beheerder()) with check (public.is_beheerder());

create policy team_managers_lezen on public.team_managers for select to authenticated using (true);
create policy team_managers_beheren on public.team_managers for all to authenticated
  using (public.is_beheerder()) with check (public.is_beheerder());

-- Ouder-kind
create policy ouder_kind_lezen on public.ouder_kind for select to authenticated using (
  public.ziet_alle_teams() or ouder_id = public.mijn_profiel_id() or kind_id = public.mijn_profiel_id()
);
create policy ouder_kind_beheren on public.ouder_kind for all to authenticated
  using (public.is_beheerder()
         or public.beheert_team(public.team_van_profiel(kind_id)))
  with check (public.is_beheerder()
         or public.beheert_team(public.team_van_profiel(kind_id)));

-- Teamhistorie
create policy teamhistorie_lezen on public.teamhistorie for select to authenticated using (
  public.ziet_alle_teams() or profiel_id = public.mijn_profiel_id()
  or profiel_id in (select public.mijn_kinderen())
);
create policy teamhistorie_beheren on public.teamhistorie for all to authenticated
  using (public.is_beheerder() or public.beheert_team(team_id))
  with check (public.is_beheerder() or public.beheert_team(team_id));

-- Activiteiten: zien wie het team mag zien.
-- Wijzigen: basis admin en teammanager van het team altijd;
-- technische commissie alleen activiteiten die nog niet begonnen zijn.
create policy activiteiten_lezen on public.activiteiten for select to authenticated
  using (public.mag_team_zien(team_id));
create policy activiteiten_beheren on public.activiteiten for all to authenticated
  using (public.beheert_team(team_id)
         or (public.heeft_rol('technische_commissie') and startdatum >= current_date))
  with check (public.beheert_team(team_id)
         or (public.heeft_rol('technische_commissie') and startdatum >= current_date));

-- Aanwezigheid: staf ziet alles; leden en ouders alleen hun eigen regels
-- (aantallen per activiteit komen later via een aparte, anonieme telling).
create policy aanwezigheid_lezen on public.aanwezigheid for select to authenticated using (
  public.ziet_alle_teams() or profiel_id = public.mijn_profiel_id()
  or profiel_id in (select public.mijn_kinderen())
);
create policy aanwezigheid_invullen on public.aanwezigheid for all to authenticated
  using (
    profiel_id = public.mijn_profiel_id()
    or profiel_id in (select public.mijn_kinderen())
    or public.beheert_team(public.team_van_activiteit(activiteit_id))
  )
  with check (
    profiel_id = public.mijn_profiel_id()
    or profiel_id in (select public.mijn_kinderen())
    or public.beheert_team(public.team_van_activiteit(activiteit_id))
  );

-- Gasten
create policy gasten_lezen on public.gasten for select to authenticated using (
  public.mag_team_zien(public.team_van_activiteit(activiteit_id))
);
create policy gasten_beheren on public.gasten for all to authenticated
  using (public.beheert_team(public.team_van_activiteit(activiteit_id)))
  with check (public.beheert_team(public.team_van_activiteit(activiteit_id)));

-- Trainers
create policy activiteit_trainers_lezen on public.activiteit_trainers for select to authenticated
  using (public.mag_team_zien(public.team_van_activiteit(activiteit_id)));
create policy activiteit_trainers_beheren on public.activiteit_trainers for all to authenticated
  using (public.beheert_team(public.team_van_activiteit(activiteit_id)))
  with check (public.beheert_team(public.team_van_activiteit(activiteit_id)));

create policy trainer_beschikbaarheid_lezen on public.trainer_beschikbaarheid for select to authenticated
  using (public.heeft_rol('basis_admin') or public.heeft_rol('jeugdcommissaris')
         or public.heeft_rol('technische_commissie') or public.heeft_rol('teammanager')
         or trainer_id = public.mijn_profiel_id());
create policy trainer_beschikbaarheid_invullen on public.trainer_beschikbaarheid for all to authenticated
  using (trainer_id = public.mijn_profiel_id() and public.heeft_rol('trainer'))
  with check (trainer_id = public.mijn_profiel_id() and public.heeft_rol('trainer'));

-- Ribs
create policy ribs_lezen on public.ribs for select to authenticated using (public.ziet_ribs());
create policy ribs_beheren on public.ribs for all to authenticated
  using (public.beheert_ribs()) with check (public.beheert_ribs());

create policy mb_activiteiten_lezen on public.mb_activiteiten for select to authenticated using (public.ziet_ribs());
create policy mb_activiteiten_beheren on public.mb_activiteiten for all to authenticated
  using (public.beheert_ribs()) with check (public.beheert_ribs());

create policy rib_toewijzingen_lezen on public.rib_toewijzingen for select to authenticated using (public.ziet_ribs());
create policy rib_toewijzingen_beheren on public.rib_toewijzingen for all to authenticated
  using (public.beheert_ribs()) with check (public.beheert_ribs());

-- Tarieven: iedereen ingelogd mag lezen (nodig voor Financieel); basis admin wijzigt.
create policy tarieven_lezen on public.tarieven for select to authenticated using (true);
create policy tarieven_beheren on public.tarieven for all to authenticated
  using (public.heeft_rol('basis_admin')) with check (public.heeft_rol('basis_admin'));

-- Niet-ingelogde bezoekers krijgen nergens toegang toe.
revoke all on all tables in schema public from anon;
