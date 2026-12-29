-- =============================================================================
-- 0177 — Une inscription vise une classe de SON école ; photos selon les droits
-- =============================================================================
-- 1. student_enrollments : la clé étrangère vérifiait que la classe existe, pas
--    qu'elle appartient à la même école et à la même année.
-- 2. Photos : tout membre d'une école (donc tout parent) pouvait lire la photo
--    de n'importe quel élève. On voit désormais la photo de qui on voit la
--    fiche : la règle de lecture des élèves, enseignants et comptes s'applique.
-- =============================================================================

create or replace function app.guard_enrollment_class()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not exists (
    select 1 from public.classes c
    where c.id = new.class_id and c.school_id = new.school_id and c.academic_year_id = new.academic_year_id
  ) then
    raise exception 'Cette classe n''appartient pas a cette annee de l''etablissement.' using errcode = '23514';
  end if;
  if not exists (select 1 from public.students s where s.id = new.student_id and s.school_id = new.school_id) then
    raise exception 'Cet eleve n''appartient pas a l''etablissement.' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function app.guard_enrollment_class() from public, anon, authenticated;

drop trigger if exists student_enrollments_guard_class on public.student_enrollments;
create trigger student_enrollments_guard_class
  before insert or update of school_id, student_id, academic_year_id, class_id on public.student_enrollments
  for each row execute function app.guard_enrollment_class();

-- schools/{ecole}/{students|teachers|users}/{id}/photo.ext — null si l'id n'en est pas un.
create or replace function app.storage_person_id(p_name text)
returns uuid
language sql
immutable
set search_path = pg_catalog, pg_temp
as $$
  select case
    when split_part(p_name, '/', 4) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then split_part(p_name, '/', 4)::uuid
  end;
$$;
grant execute on function app.storage_person_id(text) to authenticated, service_role;

drop policy if exists geschool_objects_select on storage.objects;
create policy geschool_objects_select on storage.objects for select to authenticated
using (
  bucket_id in ('documents', 'avatars', 'reports')
  and app.storage_school_id(name) is not null
  and (
    app.is_platform_admin()
    or (bucket_id = 'avatars' and app.is_member_of(app.storage_school_id(name)) and (
      case split_part(name, '/', 3)
        -- Ces lectures passent par la RLS de chaque table, pour la personne connectée.
        when 'students' then exists (select 1 from public.students s where s.id = app.storage_person_id(objects.name))
        when 'teachers' then exists (select 1 from public.teachers t where t.id = app.storage_person_id(objects.name))
        when 'users' then app.storage_is_own_avatar(objects.name)
          or exists (select 1 from public.users u where u.id = app.storage_person_id(objects.name))
        -- Logo de l'établissement
        when 'branding' then true
        else false
      end
    ))
    -- Documents et bulletins : visibles si la ligne documents l'est
    or exists (
      select 1 from public.documents d
      where d.storage_path = storage.objects.name
    )
  )
);
