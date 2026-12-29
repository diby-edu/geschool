#!/bin/bash
# Essai de restauration : prouve qu'une copie se relit vraiment, SANS toucher à la
# vraie base. À lancer sur le serveur :
#
#   bash restore-test.sh /var/www/geschool/backups/geschool-AAAAMMJJ-HHMM.dump
#
# Une base PostgreSQL temporaire, coupée du réseau et limitée en mémoire, reçoit la
# copie ; on compare le nombre de lignes de chaque table avec celui écrit dans la
# copie ; puis tout est effacé. Aucune donnée n'est affichée, seulement des comptes.
# Copie chiffrée : la passer d'abord dans backup-decrypt.mjs.
set -euo pipefail
DUMP=${1:?Usage : restore-test.sh <copie.dump>}
[ -r "$DUMP" ] || { echo "Copie introuvable : $DUMP"; exit 1; }
NAME=geschool-essai-restauration-$$
WORK=$(mktemp -d)
trap 'docker rm -f "$NAME" >/dev/null 2>&1 || true; rm -rf "$WORK"' EXIT

docker run -d --name "$NAME" --network none --memory 768m --cpus 0.5 \
  -e POSTGRES_HOST_AUTH_METHOD=trust -v "$(readlink -f "$DUMP")":/copie.dump:ro postgres:17-alpine >/dev/null
for _ in $(seq 60); do
  docker exec "$NAME" psql -h 127.0.0.1 -U postgres -qtc 'select 1' >/dev/null 2>&1 && break
  sleep 1
done
q() { docker exec -i "$NAME" psql -h 127.0.0.1 -U postgres -d essai -qAt "$@"; }
docker exec "$NAME" createdb -h 127.0.0.1 -U postgres essai

# Ce que Supabase fournit d'office et qu'une base vierge n'a pas.
q >/dev/null <<'SQL'
create role anon; create role authenticated; create role service_role; create role supabase_admin;
create role supabase_auth_admin; create role supabase_storage_admin; create role authenticator; create role dashboard_user;
SQL

docker exec "$NAME" pg_restore -h 127.0.0.1 -U postgres --no-owner --no-privileges -d essai /copie.dump 2>"$WORK/erreurs" || true

# Lignes attendues, lues dans la copie elle-même.
docker exec "$NAME" pg_restore --data-only -f - /copie.dump | awk '
  /^COPY / && !c { t=$2; c=1; n=0; next }
  c && $0 == "\\." { print t "|" n; c=0; next }
  c { n++ }' | sort >"$WORK/attendu"

ok=0; bad=0; rows=0
while IFS='|' read -r t n; do
  got=$(q -c "select count(*) from $t" </dev/null 2>/dev/null || echo absente)
  if [ "$got" = "$n" ]; then ok=$((ok + 1)); rows=$((rows + n)); else bad=$((bad + 1)); echo "  ECART $t : $n dans la copie, $got restaurees"; fi
done <"$WORK/attendu"

echo "Tables identiques : $ok ; en ecart : $bad ; lignes restaurees : $rows"
echo "Fonctions : $(q -c "select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('app','public')") ; regles d acces : $(q -c 'select count(*) from pg_policies')"
echo "Messages d erreur de pg_restore : $(grep -c 'error:' "$WORK/erreurs" || true)"
grep 'error:' "$WORK/erreurs" | sed 's/DETAIL.*//' | cut -c1-160 | sort | uniq -c | sort -rn | head -20 || true
[ "$bad" -eq 0 ]
