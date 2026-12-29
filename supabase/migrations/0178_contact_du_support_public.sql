-- 0178 — Le contact du support, visible sans être connecté.
-- Une personne bloquée à la connexion n'avait aucun moyen de joindre la plateforme.
-- La fonction (0150) ne rend que le nom, le téléphone et l'e-mail du support, saisis
-- pour être affichés ; le reste des réglages reste fermé.
grant execute on function public.platform_contact_public() to anon;
