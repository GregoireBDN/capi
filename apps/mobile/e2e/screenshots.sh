#!/usr/bin/env bash
# Plays every flow of `flows/` on a new iPhone simulator in light mode, then the
# gallery and the welcome in dark mode (every component is on the gallery, and
# the welcome has its own colours; `DARK_FLOWS=all` plays every flow in dark
# too, which no longer fits in the job's two hours), and
# keeps their screenshots in `$SHOTS_DIR/<mode>/`, with one page that shows
# them all (`captures-iphone.html`). Fails when a flow fails: an app that
# crashes at start never reaches its first screen.
# All the flows no longer fit in one job either (#1616, 38 flows of two
# minutes): `FLOWS_PART=1/3` plays one flow in three, `2/3` and `3/3` the
# others, each on its own Mac. The last part also plays dark mode, and each
# part's page has its number (`captures-iphone-1.html`).
set -euo pipefail
cd "$(dirname "$0")"

app=${APP_PATH:?the folder of Capi.app}
work=${WORK_DIR:?the folder of the run}
shots=${SHOTS_DIR:?where to put the screenshots}
model=${IPHONE:-iPhone 17}
mkdir -p "$work" "$shots"

# The flows of this run, in the order of their names: the parts of a flow
# (tag `part`, `config.yaml` leaves them out) are never played alone.
part=${FLOWS_PART:-1/1}
part_number=${part%/*}
part_count=${part#*/}
if ! [[ "$part" =~ ^[1-9][0-9]*/[1-9][0-9]*$ ]] || [ "$part_number" -gt "$part_count" ]; then
  echo "FLOWS_PART is <n>/<of>, not $part" >&2
  exit 2
fi
light_flows=()
index=0
while read -r flow; do
  [ $((index % part_count + 1)) = "$part_number" ] && light_flows+=("$flow")
  index=$((index + 1))
done < <(grep -L -x '  - part' flows/*.yaml | LC_ALL=C sort)
page=captures-iphone.html
[ "$part_count" = 1 ] || page=captures-iphone-$part_number.html
echo "Part $part: ${#light_flows[@]} of $index flows"

# A step that hangs fails the run while its logs can still be read.
limit() { perl -e 'alarm shift; exec @ARGV or die "$!"' "$@"; }

echo "Creating the $model"
phone=$(xcrun simctl create capi-screenshots "$model")
face=
trap '[ -z "$face" ] || kill "$face" 2>/dev/null || true; xcrun simctl delete "$phone" >/dev/null 2>&1 || true' EXIT

echo "Starting it"
xcrun simctl boot "$phone"
limit 600 xcrun simctl bootstatus "$phone"
xcrun simctl status_bar "$phone" override --time 9:41 --batteryState charged \
  --batteryLevel 100 --wifiBars 3 --cellularBars 4
# French for the apps opened from now on (the comma of the amount's keyboard);
# iOS itself stays in English, a restart takes minutes on a runner. And no
# « slide to type » lesson over the keyboard.
xcrun simctl spawn "$phone" defaults write -g AppleLanguages -array fr-FR
xcrun simctl spawn "$phone" defaults write -g AppleLocale -string fr_FR
xcrun simctl spawn "$phone" defaults write com.apple.keyboard.preferences \
  DidShowContinuousPathIntroduction -bool true

# Face ID is set up on this iPhone, as on its owner's: Capi opened with a
# session asks for it (`LockGate`), and without a face the iPhone asks for its
# code, which no flow can type (#1616).
xcrun simctl spawn "$phone" notifyutil -s com.apple.BiometricKit.enrollmentChanged 1 &&
  xcrun simctl spawn "$phone" notifyutil -p com.apple.BiometricKit.enrollmentChanged ||
  echo "::warning::Face ID was not set up: partager-releve will fail"

# Services of the iPhone that Capi never uses, and that keep a small runner busy.
xcrun simctl spawn "$phone" launchctl list >"$work/services.txt" || true
stopped=0
while read -r service; do
  for domain in system "user/$(id -u)"; do
    if limit 20 xcrun simctl spawn "$phone" launchctl bootout "$domain/$service" </dev/null 2>/dev/null; then
      stopped=$((stopped + 1))
      break
    fi
  done
done < <(awk '{ print $3 }' "$work/services.txt" | grep -iE \
  'photo(analysis|libraryd)|mediaanalysis|suggest|health|search|spotlight|assistant|siri|news|stocks|weather|chrono|cloudd|bird|itunes|storekit|appstore|knowledge|intelligence|biome|duet|proactive|triald|geoanalytics|maps|navd|homed|passd|financed|tipsd|generative|modelmanager|modelcatalog|translation|voicebanking|fitness|podcast|remindd|calaccess|gamed|screentime|familycircle' || true)
echo "Stopped $stopped of $(wc -l <"$work/services.txt") services"

# A new simulator works for itself first (indexes, caches), and nothing else
# gets through: wait for the machine to calm down.
for minute in $(seq 10); do
  busy=$(sysctl -n vm.loadavg | awk '{ print int($2) }')
  echo "Load $busy after $minute min"
  [ "$busy" -lt 40 ] && break
  sleep 60
done
echo "What still runs"
ps -Ao pcpu,time,comm -r | head -n 15 | cut -c 1-160 || true

# The files of `releves-format.yaml`, `partager-releve.yaml` and
# `bienvenue.yaml` (the web's made-up first statement), where the iPhone's file picker finds them (« Sur mon
# iPhone »). Without them those flows fail alone. A new simulator has that
# folder only once Files was opened.
echo "Putting the statements in the phone's files"
files_folder() {
  xcrun simctl get_app_container "$phone" com.apple.DocumentsApp groups 2>/dev/null |
    awk '/FileProvider.LocalStorage/ { print $2 }' || true
}
files=$(files_folder)
if [ -z "$files" ]; then
  xcrun simctl launch "$phone" com.apple.DocumentsApp >/dev/null 2>&1 || true
  for _ in $(seq 30); do
    files=$(files_folder)
    [ -n "$files" ] && break
    sleep 1
  done
  xcrun simctl terminate "$phone" com.apple.DocumentsApp >/dev/null 2>&1 || true
fi
if [ -n "$files" ]; then
  mkdir -p "$files/File Provider Storage"
  cp fixtures/format-inconnu.csv fixtures/releve-partage.pdf \
    fixtures/releve-octobre.pdf \
    ../../web/e2e/fixtures/premier-releve.csv \
    "$files/File Provider Storage/"
  echo "They are in the phone's files"
else
  echo "::warning::The phone's files were not found: releves-format, partager-releve and bienvenue will fail"
fi

echo "Installing Capi"
limit 120 xcrun simctl install "$phone" "$app"
app_id=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$app/Info.plist")

# A new simulator is slow for minutes: the first start of the app, seen when it
# calls the API, happens before the flows and their time limits.
echo "Opening Capi a first time"
xcrun simctl launch "$phone" "$app_id"
for second in $(seq 300); do
  if grep -q '/api/auth/me' "$work/api.log"; then
    echo "It called the API after $second s"
    break
  fi
  sleep 1
done
xcrun simctl terminate "$phone" "$app_id" || true

# Maestro keeps the whole log of the simulator while a flow plays, and has no
# switch for it: every service then writes each of its lines to `diagnosticd`,
# (#1795). Nobody reads that log (`log show` below asks what is
# kept), so Maestro finds an `xcrun` which answers that one call by waiting,
# and hands every other one over.
mkdir -p "$work/bin"
cat >"$work/bin/xcrun" <<'SHIM'
#!/bin/bash
case " $* " in
  *" log stream "*) exec sleep 86400 ;;
  *) exec /usr/bin/xcrun "$@" ;;
esac
SHIM
chmod +x "$work/bin/xcrun"

# Only these flows open Capi locked. Each call to the simulator starts a
# process or two, so the other parts do without the face.
locked=$(grep -l 'face-id.yaml' "${light_flows[@]}" || true)

# The owner's face, shown every few seconds while those flows play: a flow that
# finds Capi locked only waits for it (`flows/face-id.yaml`). And every five
# minutes, how busy the Mac is and with what: a Mac at a load of 100 answers
# no sign-in in the app's ten seconds, and the flows fail for no fault of theirs.
(
  tick=0
  shared=
  while sleep 4; do
    data=
    if [ -n "$locked" ]; then
      xcrun simctl spawn "$phone" notifyutil -p com.apple.BiometricKit_Sim.pearl.match || true
      # A file shared with Capi (`partager-releve.yaml`): when the iPhone left it
      # in Capi's inbox and when Capi took it (the names of made-up files).
      data=$(xcrun simctl get_app_container "$phone" "$app_id" data 2>/dev/null || true)
    fi
    # iOS 26 leaves none in `Documents/Inbox` (#1768): wherever one is.
    now=$([ -z "$data" ] || (cd "$data" && find Documents/Inbox Library/Caches/partages tmp -type f -name 'releve-*' 2>/dev/null |
      sed 's|partages/[^/]*/|partages/<user>/|' | sort | paste -sd ' ' -) || true)
    if [ "$now" != "$shared" ]; then
      shared=$now
      echo "$(date +%H:%M:%S) ${shared:-nothing}" >>"$work/shared.log"
    fi
    tick=$((tick + 1))
    if [ $((tick % 75)) = 0 ]; then
      {
        uptime
        ps -Ao pcpu,args -r | head -n 6 | cut -c 1-200 |
          awk '{ n = split($2, path, "/"); $2 = path[n]; print "  " $0 }'
      } >>"$work/load.log" 2>&1 || true
    fi
  done
) >/dev/null 2>&1 &
face=$!

failed=0
for mode in light dark; do
  # Dark mode is the last part's.
  [ "$mode" = dark ] && [ "$part_number" != "$part_count" ] && break
  xcrun simctl ui "$phone" appearance "$mode"
  mkdir -p "$shots/$mode"
  played=("${light_flows[@]}")
  seconds=${FLOWS_LIMIT:-4200}
  if [ "$mode" = dark ]; then
    # The welcome spent its invitation in light mode: the demo data again.
    echo "Making the demo data again"
    (. "$work/demo.env" && cd ../../.. && limit 300 pnpm --filter @capi/api db:demo --reset) >"$work/demo-again.log" 2>&1 ||
      echo "::warning::The demo data was not made again: bienvenue will fail"
    if [ "${DARK_FLOWS:-gallery}" != all ]; then
      played=(flows/galerie.yaml flows/bienvenue.yaml)
      seconds=1500
    fi
  fi
  echo "Playing ${#played[@]} flows, $mode: ${played[*]}"
  PATH="$work/bin:$PATH" limit "$seconds" maestro --device "$phone" test -e APP_ID="$app_id" \
    --test-output-dir "$work/maestro-$mode" "${played[@]}" || failed=1
  find "$work/maestro-$mode" -path '*takeScreenshot*' -name '*.png' \
    -exec cp {} "$shots/$mode/" \;
  if [ "$failed" = 1 ]; then
    # What each flow saw when it failed, what is on screen, and why the app stopped if it did.
    find "$work/maestro-$mode" -name '*.png' ! -path '*takeScreenshot*' |
      sort | tail -n 40 | while read -r shot; do
        # Named after its flow's folder too: two flows that stop at the same
        # step would leave one picture (#1795).
        name=${shot#"$work/maestro-$mode/"}
        cp "$shot" "$shots/$mode/echec-$(tr '/' '-' <<<"$name" | tr -cd '[:alnum:].-')"
      done
    xcrun simctl io "$phone" screenshot "$shots/$mode/echec.png" || true
    # A text drawn on `echec` but not in this list is one the iPhone does not
    # read, for a flow and for VoiceOver alike (#1885).
    echo "::group::What the iPhone reads on the screen, at the end"
    limit 180 maestro --device "$phone" hierarchy 2>/dev/null | node read-screen.mjs || true
    echo "::endgroup::"
    xcrun simctl spawn "$phone" log show --last 5m --style compact \
      --predicate 'process BEGINSWITH "Capi" AND messageType >= error AND subsystem != "com.apple.coregraphics"' \
      >"$work/simulator-$mode.log" 2>&1 || true
    echo "::group::The simulator and the API, at the end"
    uptime
    # Why Maestro stopped: a flow can fail without a word on its line.
    find "$work/maestro-$mode" "$HOME/.maestro/tests" -name 'maestro.log' 2>/dev/null |
      xargs ls -t 2>/dev/null | head -n 1 | while read -r log; do
        grep -n -i -B 2 -A 6 'failed\|exception' "$log" | tail -n 80 | cut -c 1-300
      done || true
    tail -n 60 "$work/simulator-$mode.log" | cut -c 1-400
    # The API's log holds paths and statuses, never a figure (demo data here).
    grep -o '"method":"[A-Z]*","url":"[^"]*"\|"statusCode":[0-9]*\|"responseTime":[0-9.]*' \
      "$work/api.log" | tail -n 60 | paste -sd ' ' - || true
    # A file the app sent (a statement, a format), and every refusal: a file
    # that never reached the API is the app's fault, not the flow's (#1577).
    echo "The files sent and what the API refused"
    grep -E '"url":"/api/(imports|import-profiles)|"statusCode":[45][0-9][0-9]' "$work/api.log" |
      grep -o '"method":"[A-Z]*","url":"[^"]*"\|"statusCode":[0-9]*\|"responseTime":[0-9.]*' |
      tail -n 90 | paste -sd ' ' - || true
    echo "The requests the iPhone could not make"
    limit 300 xcrun simctl spawn "$phone" log show --last 80m --style compact \
      --predicate 'process BEGINSWITH "Capi" AND subsystem == "com.apple.CFNetwork" AND messageType >= error' \
      2>&1 | tail -n 30 | cut -c 1-400 || true
    echo "::endgroup::"
    cp "$HOME"/Library/Logs/DiagnosticReports/Capi*.ips "$work/" 2>/dev/null || true
    break
  fi
done

echo "::group::The Mac's load, every five minutes, and the files shared with Capi"
cat "$work/load.log" "$work/shared.log" 2>/dev/null || true
echo "::endgroup::"
node gallery.mjs "$shots" "$page"
./log-captures.sh "$shots" || true
exit "$failed"
