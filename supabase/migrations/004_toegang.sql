-- =====================================================================
-- WSVW Planningtool - migratie 004: toegang voor ingelogde gebruikers
-- Zonder deze rechten geeft de tool "permission denied for table ...".
-- Wat iemand echt mag zien en wijzigen, blijft per rol bepaald door de
-- Row Level Security-regels uit 001_basis.sql. Niet-ingelogde bezoekers
-- (anon) krijgen niets.
-- =====================================================================
grant usage on schema public to authenticated;

grant select, insert, update, delete on
  public.teams, public.profielen, public.extra_rollen, public.team_managers,
  public.ouder_kind, public.teamhistorie, public.activiteiten, public.aanwezigheid,
  public.gasten, public.activiteit_trainers, public.trainer_beschikbaarheid,
  public.ribs, public.mb_activiteiten, public.rib_toewijzingen, public.tarieven
to authenticated;
