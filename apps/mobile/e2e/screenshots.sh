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
echo "Starting it"
xcrun simctl boot "$phone"
limit 600 xcrun simctl bootstatus "$phone"
xcrun simctl status_bar "$phone" override --time 9:41 --batteryState charged \
  --batteryLevel 100 --wifiBars 3 --cellularBars 4

# A new simulator works for itself first (indexes, caches), and nothing else
# gets through: wait for the machine to be calm again.
for minute in $(seq 4); do
  busy=$(sysctl -n vm.loadavg | awk '{ print int($2) }')
  echo "Load $busy after $minute min"
  [ "$busy" -lt 10 ] && break
  sleep 60
done

echo "Installing Capi"
limit 120 xcrun simctl install "$phone" "$app"
app_id=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$app/Info.plist")

# TEMPORARY (#1327): why the sign-in page stays blank. One try per variant.
mkdir -p "$shots/light"
xcrun simctl ui "$phone" appearance light
try() { # name, gallery
  echo "== $1"
  (cd .. && EXPO_PUBLIC_PROBE="$1" EXPO_PUBLIC_GALLERY="$2" CI=1 npx expo export:embed --platform ios \
    --dev false --bytecode true --reset-cache --entry-file "$(node -p "require.resolve('expo-router/entry')")" \
    --bundle-output "$app/main.jsbundle" --assets-dest "$app" >"$work/bundle-$1.log" 2>&1) ||
    tail -n 20 "$work/bundle-$1.log"
  xcrun simctl terminate "$phone" "$app_id" 2>/dev/null || true
  limit 120 xcrun simctl uninstall "$phone" "$app_id"
  limit 120 xcrun simctl install "$phone" "$app"
  xcrun simctl launch "$phone" "$app_id"
  sleep 45
  xcrun simctl io "$phone" screenshot "$shots/light/$1.png" || true
  pid=$(pgrep -f 'Capi.app/Capi' | head -1)
  sample "$pid" 2 -file "$work/sample-$1.log" >/dev/null 2>&1 || true
  sed -n '/Call graph/,$p' "$work/sample-$1.log" | head -n 40 | cut -c 1-200
  uptime
}
try gallery 1
try nogallery ""
try gallery2 1
xcrun simctl spawn "$phone" log show --last 6m --style compact \
  --predicate 'process == "Capi" AND (subsystem CONTAINS "react" OR messageType >= error)' 2>/dev/null | tail -n 60 | cut -c 1-400
grep -o '"url":"[^"]*"\|"statusCode":[0-9]*' "$work/api.log" | uniq | paste -sd ' ' -
node gallery.mjs "$shots"
./log-captures.sh "$shots" || true
exit 1
