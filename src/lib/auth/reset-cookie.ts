/**
 * Posé par /auth/callback quand la personne arrive du lien « mot de passe
 * oublié » : elle a une session, mais doit pouvoir ouvrir /first-login pour
 * choisir son nouveau mot de passe (le middleware l'en renverrait sinon).
 */
export const PASSWORD_RESET_COOKIE = 'mdp_oublie';
export const PASSWORD_RESET_MAX_AGE = 15 * 60;
