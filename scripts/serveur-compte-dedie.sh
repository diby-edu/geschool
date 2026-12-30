#!/bin/bash
# Sort l'application du compte root (audit, MOYEN-21). À lancer UNE fois, en root,
# sur le serveur. Rejouable sans risque. Revient tout seul en arrière si le site ou
# le worker ne repart pas ; retour manuel : bash serveur-compte-dedie.sh --annuler
#
# Ne touche à AUCUN autre projet du serveur.
set -euo pipefail
APP=/var/www/geschool
MARK=$APP/compte-dedie
NODE_SRC=/root/.nvm/versions/node/v22.23.1
CRON=/etc/cron.d/geschool-pm2

relancer() {
  pm2 delete geschool geschool-worker >/dev/null 2>&1 || true
  pm2 start "$APP/ecosystem.config.cjs" --only geschool,geschool-worker >/dev/null
}
en_marche() {
  curl -sf -m 5 --retry 25 --retry-all-errors --retry-delay 1 http://127.0.0.1:3110/api/health >/dev/null || return 1
  curl -sf -m 15 http://127.0.0.1:3110/login >/dev/null || return 1
  sleep 12
  [ "$(pm2 jlist | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s).filter(p=>p.name.startsWith("geschool")&&p.pm2_env.status==="online"&&p.pm2_env.restart_time===0).length))')" = 2 ]
}
annuler() {
  rm -f "$MARK" "$CRON"
  relancer
  en_marche && echo "Revenu à l'ancien fonctionnement (root) : le site répond." || echo "ATTENTION : le site ne répond pas, voir pm2 logs geschool."
}

if [ "${1:-}" = "--annuler" ]; then annuler; exit 0; fi
grep -q compte-dedie "$APP/ecosystem.config.cjs" || { echo "Mettre d'abord en ligne la version qui connaît ce compte."; exit 1; }

id geschool >/dev/null 2>&1 || useradd --system --user-group --home-dir /var/lib/geschool --create-home --shell /usr/sbin/nologin geschool
# Node vit dans /root, fermé aux autres comptes : une copie lisible, à part.
[ -x /opt/geschool-node/bin/node ] || { mkdir -p /opt/geschool-node/bin; cp "$NODE_SRC/bin/node" /opt/geschool-node/bin/node; chmod 755 /opt/geschool-node /opt/geschool-node/bin /opt/geschool-node/bin/node; }

# Lire les réglages, sans pouvoir les changer ; écrire seulement les sauvegardes et le cache.
chown root:geschool "$APP/shared/.env.local"; chmod 640 "$APP/shared/.env.local"
mkdir -p "$APP/backups" "$APP/school-backups" "$APP/run"
chown -R geschool:geschool "$APP/backups" "$APP/school-backups"
chmod 700 "$APP/backups" "$APP/school-backups"
find "$APP/backups" -type f -name 'geschool-*' -exec chmod 600 {} +
CUR=$(readlink -f "$APP/current"); mkdir -p "$CUR/.next/cache"; chown -R geschool:geschool "$CUR/.next/cache"

# La page Technique montre l'état des programmes, que seul root peut demander à PM2.
# Root dépose le strict nécessaire dans un fichier : la liste complète de PM2 contient
# les réglages secrets des autres projets.
cat > "$APP/run/pm2-etat.cjs" <<'JS'
let s = '';
process.stdin.on('data', (d) => (s += d)).on('end', () => {
  const out = JSON.parse(s).map((p) => ({ name: p.name, monit: { memory: p.monit?.memory }, pm2_env: { status: p.pm2_env?.status, restart_time: p.pm2_env?.restart_time, pm_uptime: p.pm2_env?.pm_uptime } }));
  const f = '/var/www/geschool/run/pm2.json';
  require('node:fs').writeFileSync(`${f}.tmp`, JSON.stringify(out), { mode: 0o644 });
  require('node:fs').renameSync(`${f}.tmp`, f);
});
JS
echo '4-59/5 * * * * root PATH=/usr/local/bin:/usr/bin:/bin HOME=/root sh -c "pm2 jlist | node /var/www/geschool/run/pm2-etat.cjs" >/dev/null 2>&1' > "$CRON"
chmod 644 "$CRON"
pm2 jlist | node "$APP/run/pm2-etat.cjs"

touch "$MARK"
relancer
if en_marche; then
  pm2 save --force >/dev/null
  echo "L'application tourne sous le compte geschool :"
  ps -o user=,args= -C node,next-server 2>/dev/null | grep -E '^geschool' || ps -eo user,args | grep '^geschool'
else
  echo "Échec : retour en arrière." >&2
  pm2 logs geschool geschool-worker --nostream --lines 8 --err 2>&1 | tail -12 >&2
  annuler
  exit 1
fi
