-- =============================================================================
-- 0175 — Accès, envois d'identifiants et appartenances : écrits par le serveur seul
-- =============================================================================
-- Constaté à l'audit du 2026-12-25. Avec sa seule session, un membre du personnel
-- ayant le droit d'envoyer ou de réinitialiser des accès pouvait écrire en base :
--   - un envoi d'identifiants visant n'importe quel compte, vers son propre
--     numéro : le serveur changeait alors le mot de passe et le lui envoyait ;
--   - l'appartenance d'un compte étranger à son école (droit users.create), pour
--     ensuite « remettre en main propre » un nouveau mot de passe.
-- Les politiques vérifiaient le droit dans l'école, jamais la personne visée.
--
-- L'application n'écrit JAMAIS ces tables avec la session d'une personne : tout
-- passe par le serveur (services/, clé de service), qui vérifie la personne
-- (services/person-guard.ts). On retire donc le droit d'écrire, sans toucher aux
-- lectures. membership_roles reste ouvert : le personnel y attribue des fonctions
-- avec sa session, sous la garde du déclencheur de la 0050.
-- =============================================================================

revoke insert, update, delete, truncate
  on public.account_access,
     public.credential_deliveries,
     public.credential_delivery_batches,
     public.school_memberships
  from authenticated, anon;

-- Mots de passe temporaires restés dans le journal des SMS (ADR-006 : jamais
-- conservés). Le reste du message est gardé.
update public.sms_messages
   set body = regexp_replace(body, '(Mot de passe temporaire\s*:\s*)\S+', '\1********', 'gi')
 where kind = 'CREDENTIALS'
   and body ~* 'Mot de passe temporaire\s*:\s*[^*[:space:]]';
