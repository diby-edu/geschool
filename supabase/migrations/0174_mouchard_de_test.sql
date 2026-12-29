-- =============================================================================
-- 0174 — Le mouchard du test complet
-- =============================================================================
-- Décidé le 2026-10-31 (plan docs/plan-de-test-complet.md, étape 0) : pendant
-- le test de bout en bout d'une école, tout ce qui cloche est noté ici, pour
-- que Claude le lise à chaque reprise :
--   server_error  une erreur du serveur (page, action, route) ;
--   client_error  une erreur à l'écran (JavaScript) ;
--   page_error    une page « Erreur » ou « introuvable » affichée ;
--   refused       une action refusée (droits, introuvable, conflit) ou en
--                 échec inattendu — pas les erreurs de saisie ;
--   slow          une page de plus de 3 secondes ;
--   report        un signalement écrit par le testeur (bouton « Signaler »).
-- Il se règle dans platform_settings (namespace « mouchard », enabled) et ne
-- garde rien d'autre que ce dont le test a besoin. Lisible du Super Admin seul ;
-- écrit par le serveur (service).
-- =============================================================================

create table if not exists test_journal (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  kind        text not null check (kind in ('server_error', 'client_error', 'page_error', 'refused', 'slow', 'report')),
  school_slug text,
  user_id     uuid,
  path        text,
  message     text not null,
  detail      jsonb not null default '{}'::jsonb
);
create index if not exists test_journal_created_idx on test_journal (created_at desc);

alter table test_journal enable row level security;
drop policy if exists test_journal_select on test_journal;
create policy test_journal_select on test_journal for select to authenticated using (app.is_platform_admin());
grant select on test_journal to authenticated;

insert into platform_settings (namespace, settings)
values ('mouchard', '{"enabled": true}'::jsonb)
on conflict (namespace) do update set settings = jsonb_set(platform_settings.settings, '{enabled}', 'true'::jsonb);
