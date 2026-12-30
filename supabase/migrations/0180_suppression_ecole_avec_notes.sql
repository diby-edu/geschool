-- 0180 — Supprimer une école qui a des classes ou des notes échouait.
--
-- Les tables effacées en cascade déclenchent bump_grade_version (0160), qui voulait
-- noter une nouvelle version pour une école déjà supprimée : la clé étrangère
-- refusait, et toute la suppression était annulée. L'inscription d'une école, quand
-- elle échoue en route, efface justement l'école qu'elle vient de créer.
-- Une école qui n'existe plus n'a plus besoin de numéro de version.
create or replace function app.bump_grade_version()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then
    insert into app.school_grade_versions as v (school_id)
    select distinct o.school_id from old_rows o
     where exists (select 1 from public.schools s where s.id = o.school_id)
    on conflict (school_id) do update set version = v.version + 1, changed_at = now();
  else
    insert into app.school_grade_versions as v (school_id)
    select distinct school_id from new_rows where school_id is not null
    on conflict (school_id) do update set version = v.version + 1, changed_at = now();
  end if;
  return null;
end; $$;
