-- =============================================================================
-- 0176 — Ce qu'une école ne règle pas elle-même
-- =============================================================================
-- 1. schools : avec le droit « réglages », une école pouvait changer TOUTES les
--    colonnes de sa fiche avec sa session, donc lever sa suspension, ou changer
--    son adresse web et son code. Réservés à la plateforme et au serveur.
-- 2. membership_roles : une fonction appartenant à une AUTRE école pouvait être
--    attribuée. Même garde qu'en 0050, plus ce contrôle.
-- 3. RLS forcée sur les tables récentes, comme partout ailleurs.
-- =============================================================================

create or replace function app.guard_school_columns()
returns trigger
language plpgsql
security definer
set search_path = app, public, pg_temp
as $$
begin
  -- Serveur (clé de service, sans personne) et Super Admin : libres.
  if auth.uid() is null or app.is_platform_admin() then
    return new;
  end if;
  if (new.id, new.slug, new.status, new.login_code, new.country_code, new.currency, new.parent_portal_enabled, new.created_at)
     is distinct from
     (old.id, old.slug, old.status, old.login_code, old.country_code, old.currency, old.parent_portal_enabled, old.created_at) then
    raise exception 'Ce reglage est reserve a la plateforme.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function app.guard_school_columns() from public, anon, authenticated;

drop trigger if exists schools_guard_columns on public.schools;
create trigger schools_guard_columns before update on public.schools
  for each row execute function app.guard_school_columns();

create or replace function app.guard_membership_roles()
returns trigger
language plpgsql
security definer
set search_path = app, public, pg_temp
as $$
declare
  v_role public.roles;
  v_school uuid;
  v_missing text;
begin
  if current_setting('app.roles_provisioning', true) = 'on' then
    return coalesce(new, old);
  end if;
  if auth.uid() is null or app.is_platform_admin() then
    return coalesce(new, old);
  end if;
  select * into v_role from public.roles where id = coalesce(new.role_id, old.role_id);
  if v_role.code = 'SCHOOL_ADMIN' then
    raise exception 'Le role Fondateur ne peut etre ni attribue ni retire.' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' then
    select school_id into v_school from public.school_memberships where id = new.membership_id;
    if v_role.school_id is not null and v_role.school_id is distinct from v_school then
      raise exception 'Cette fonction appartient a un autre etablissement.' using errcode = '42501';
    end if;
    select p.code into v_missing
    from public.role_permissions rp
    join public.permissions p on p.id = rp.permission_id
    where rp.role_id = new.role_id and not app.has_permission(v_school, p.code)
    limit 1;
    if v_missing is not null then
      raise exception 'Vous ne pouvez pas attribuer une fonction qui contient un droit que vous ne possedez pas (%).', v_missing
        using errcode = '42501';
    end if;
  end if;
  return coalesce(new, old);
end;
$$;

alter table platform_notifications      force row level security;
alter table platform_notification_reads force row level security;
alter table push_subscriptions          force row level security;
alter table notification_preferences    force row level security;
alter table parent_portal_rules         force row level security;
alter table student_parent_access       force row level security;
alter table test_journal                force row level security;
