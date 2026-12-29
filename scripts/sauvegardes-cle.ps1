# Cree la cle qui chiffre les sauvegardes, sur le serveur, et l'affiche UNE fois
# dans ce terminal pour que vous la rangiez ailleurs (gestionnaire de mots de passe).
#
#   powershell -ExecutionPolicy Bypass -File scripts\sauvegardes-cle.ps1 -Serveur root@<adresse>
#
# ATTENTION : sans cette cle, une sauvegarde chiffree est illisible, pour tout le
# monde. Si le serveur disparait et que la cle n'est gardee nulle part ailleurs,
# les sauvegardes sont perdues. Ne la collez jamais dans une conversation.
# Sans effet si la cle existe deja.

param([Parameter(Mandatory = $true)][string]$Serveur)

$bash = @'
#!/bin/bash
set -e
E=/var/www/geschool/shared/.env.local
if grep -q '^BACKUP_ENCRYPTION_KEY=.' "$E"; then
  echo "La cle des sauvegardes existe deja : rien a faire."
  exit 0
fi
umask 077
KEY=$(openssl rand -hex 32)
cp -p "$E" "$E.sauvegarde-cle"
sed -i '/^BACKUP_ENCRYPTION_KEY=/d' "$E"
[ -n "$(tail -c1 "$E")" ] && echo >> "$E"
printf 'BACKUP_ENCRYPTION_KEY=%s\n' "$KEY" >> "$E"
pm2 restart geschool geschool-worker --update-env >/dev/null
echo
echo "Cle creee. Copiez-la MAINTENANT dans votre gestionnaire de mots de passe :"
echo
echo "   $KEY"
echo
echo "Puis fermez ce terminal. Ne l'envoyez a personne."
'@

$tmp = Join-Path $env:TEMP ('cle-' + [guid]::NewGuid().ToString() + '.sh')
try {
  [IO.File]::WriteAllText($tmp, ($bash -replace "`r", ''), (New-Object System.Text.UTF8Encoding($false)))
  Write-Host "Envoi au serveur..."
  scp -q $tmp ${Serveur}:/root/sauvegardes-cle.sh
  ssh $Serveur "bash /root/sauvegardes-cle.sh; rm -f /root/sauvegardes-cle.sh"
} finally {
  Remove-Item $tmp -Force -ErrorAction SilentlyContinue
}
