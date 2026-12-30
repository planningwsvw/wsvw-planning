-- =====================================================================
-- WSVW Planningtool - migratie 005: alles opslaan
-- Extra velden die de schermen al gebruikten, en strengere regels nu
-- wijzigingen echt worden bewaard.
-- =====================================================================

-- ---------- Extra velden ----------
alter table public.profielen
  add column if not exists contact_verplicht boolean,
  add column if not exists extra_team_ids bigint[] not null default '{}';
alter table public.mb_activiteiten add column if not exists locatie text;

-- Het scherm kent ook "Sr. lidmaatschap / Ouder"
alter table public.profielen drop constraint if exists profielen_lid_type_check;
alter table public.profielen add constraint profielen_lid_type_check
  check (lid_type in ('jeugd','ouder','geen'));

-- Alleen jeugdlidnummers moeten uniek zijn
alter table public.profielen drop constraint if exists profielen_lidnummer_key;
create unique index if not exists profielen_jeugdlidnummer_uniek
  on public.profielen (lidnummer) where lid_type = 'jeugd';

-- ---------- Extra teams tellen mee bij wat iemand mag zien ----------
create or replace function public.mag_team_zien(t bigint)
returns boolean language sql stable security definer set search_path = public as $$
  select public.ziet_alle_teams() or exists (
    select 1 from public.profielen p
    where (p.id = public.mijn_profiel_id() or p.id in (select public.mijn_kinderen()))
      and (p.team_id = t
           or (p.id = public.mijn_profiel_id() and t = any (p.extra_team_ids))
           or exists (select 1 from public.teamhistorie h where h.profiel_id = p.id and h.team_id = t))
  )
$$;

-- ---------- Wie mag wat aan een profiel wijzigen ----------
-- Alleen een basis admin kan iemand basis admin maken of een basis admin wijzigen.
create or replace function public.bescherm_profiel()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.gewijzigd_op := now();
  -- Systeemacties (koppeling bij eerste login, SQL-editor) hebben geen ingelogde gebruiker.
  if auth.uid() is null or public.heeft_rol('basis_admin') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.hoofdrol = 'basis_admin' then
      raise exception 'Alleen een basis admin kan een basis admin toevoegen';
    end if;
    if new.auth_user_id is not null then
      raise exception 'Een inlogaccount wordt automatisch gekoppeld';
    end if;
    if not public.is_beheerder() and new.hoofdrol <> 'teamlid' then
      raise exception 'Je mag alleen teamleden toevoegen';
    end if;
    return new;
  end if;

  if new.auth_user_id is distinct from old.auth_user_id then
    raise exception 'Een inlogaccount wordt automatisch gekoppeld';
  end if;
  if new.hoofdrol is distinct from old.hoofdrol
     and 'basis_admin' in (new.hoofdrol, old.hoofdrol) then
    raise exception 'Alleen een basis admin kan deze rol wijzigen';
  end if;
  if old.hoofdrol = 'basis_admin' and old.id is distinct from public.mijn_profiel_id() then
    raise exception 'Alleen een basis admin kan een basis admin wijzigen';
  end if;
  if public.is_beheerder() then
    return new;
  end if;
  if public.heeft_rol('teammanager') and public.beheert_team(old.team_id)
     and new.hoofdrol = old.hoofdrol then
    return new;  -- teammanager mag leden van eigen team bijwerken, geen rollen
  end if;
  if new.hoofdrol is distinct from old.hoofdrol
     or new.team_id is distinct from old.team_id
     or new.extra_team_ids is distinct from old.extra_team_ids
     or new.status is distinct from old.status
     or new.email is distinct from old.email
     or new.lidnummer is distinct from old.lidnummer then
    raise exception 'Je mag rol, team, status, e-mail of lidnummer niet zelf wijzigen';
  end if;
  return new;
end;
$$;

drop trigger if exists profiel_beschermen on public.profielen;
create trigger profiel_beschermen
before insert or update on public.profielen
for each row execute function public.bescherm_profiel();

create or replace function public.bescherm_extra_rol()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.rol = 'basis_admin' and auth.uid() is not null
     and not public.heeft_rol('basis_admin') then
    raise exception 'Alleen een basis admin kan iemand basis admin maken';
  end if;
  return new;
end;
$$;

drop trigger if exists extra_rol_beschermen on public.extra_rollen;
create trigger extra_rol_beschermen
before insert or update on public.extra_rollen
for each row execute function public.bescherm_extra_rol();
