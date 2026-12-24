#!/usr/bin/env bash
# Plays every flow of `flows/` on a new iPhone simulator, in light then dark
# mode, and keeps their screenshots in `$SHOTS_DIR/<mode>/`, with one page that
# shows them all (`captures-iphone.html`). Fails when a flow fails: an app that
# crashes at start never reaches its first screen.
set -euo pipefail
cd "$(dirname "$0")"

app=${APP_PATH:?the folder of Capi.app}
work=${WORK_DIR:?the folder of the run}
shots=${SHOTS_DIR:?where to put the screenshots}
model=${IPHONE:-iPhone 17}
mkdir -p "$work" "$shots"

# A step that hangs fails the run while its logs can still be read.
limit() { perl -e 'alarm shift; exec @ARGV or die "$!"' "$@"; }

echo "Creating the $model"
phone=$(xcrun simctl create capi-screenshots "$model")
trap 'xcrun simctl delete "$phone" >/dev/null 2>&1 || true' EXIT

# A French iPhone (the comma on the amount's keyboard). Written before its first
# start: a restart takes minutes on a runner.
settings="$HOME/Library/Developer/CoreSimulator/Devices/$phone/data/Library/Preferences"
mkdir -p "$settings"
defaults write "$settings/.GlobalPreferences" AppleLanguages -array fr-FR
defaults write "$settings/.GlobalPreferences" AppleLocale -string fr_FR
# No « slide to type » lesson over the keyboard.
defaults write "$settings/com.apple.keyboard.preferences" DidShowContinuousPathIntroduction -bool true
echo "Starting it"
xcrun simctl boot "$phone"
limit 600 xcrun simctl bootstatus "$phone"
xcrun simctl status_bar "$phone" override --time 9:41 --batteryState charged \
  --batteryLevel 100 --wifiBars 3 --cellularBars 4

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

failed=0
for mode in light dark; do
  xcrun simctl ui "$phone" appearance "$mode"
  mkdir -p "$shots/$mode"
  echo "Playing the flows, $mode"
  limit 900 maestro --device "$phone" test -e APP_ID="$app_id" \
    --test-output-dir "$work/maestro-$mode" flows || failed=1
  find "$work/maestro-$mode" -path '*takeScreenshot*' -name '*.png' \
    -exec cp {} "$shots/$mode/" \;
  if [ "$failed" = 1 ]; then
    # What each flow saw when it failed, what is on screen, and why the app stopped if it did.
    find "$work/maestro-$mode" -name '*.png' ! -path '*takeScreenshot*' |
      sort | tail -n 6 | while read -r shot; do
        cp "$shot" "$shots/$mode/echec-$(basename "$shot" | tr -cd '[:alnum:].-')"
      done
    xcrun simctl io "$phone" screenshot "$shots/$mode/echec.png" || true
    xcrun simctl spawn "$phone" log show --last 5m --style compact \
      --predicate 'process == "Capi" AND messageType >= error' \
      >"$work/simulator-$mode.log" 2>&1 || true
    echo "::group::The simulator and the API, at the end"
    uptime
    tail -n 60 "$work/simulator-$mode.log" | cut -c 1-400
    # The API's log holds paths and statuses, never a figure (demo data here).
    grep -o '"method":"[A-Z]*","url":"[^"]*"\|"statusCode":[0-9]*\|"responseTime":[0-9.]*' \
      "$work/api.log" | tail -n 60 | paste -sd ' ' - || true
    echo "::endgroup::"
    cp "$HOME"/Library/Logs/DiagnosticReports/Capi-*.ips "$work/" 2>/dev/null || true
    break
  fi
done

node gallery.mjs "$shots"
./log-captures.sh "$shots" || true
exit "$failed"
