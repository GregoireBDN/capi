#!/usr/bin/env bash
# Rebuilds assets/breached-passwords.txt.gz (#567, ADR 0010): the most common
# leaked passwords long enough to pass the 12-character rule, lower-cased, one
# per line. Sources: SecLists (MIT, Daniel Miessler), lists of passwords only,
# no e-mail address or user name. Run from apps/api, then commit the file.
set -euo pipefail
base=https://raw.githubusercontent.com/danielmiessler/SecLists/master/Passwords/Common-Credentials
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
for list in Pwdb_top-1000000.txt xato-net-10-million-passwords-1000000.txt 100k-most-used-passwords-NCSC.txt; do
  curl -fsSL "$base/$list" -o "$tmp/$list"
done
cat "$tmp"/*.txt | tr -d '\r' |
  LC_ALL=C grep -E '^[!-~][ -~]*$' |
  awk 'length($0) >= 12 && length($0) <= 72' |
  tr 'A-Z' 'a-z' |
  LC_ALL=C sort -u |
  gzip -9 -n >assets/breached-passwords.txt.gz
echo "assets/breached-passwords.txt.gz: $(gzip -dc assets/breached-passwords.txt.gz | wc -l) passwords"
