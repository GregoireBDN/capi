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

echo "Installing Capi"
limit 120 xcrun simctl install "$phone" "$app"
app_id=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$app/Info.plist")

failed=0
for mode in light dark; do
  xcrun simctl ui "$phone" appearance "$mode"
  mkdir -p "$shots/$mode"
  echo "Playing the flows, $mode"
  limit 720 maestro --device "$phone" test -e APP_ID="$app_id" \
    --test-output-dir "$work/maestro-$mode" flows || failed=1
  find "$work/maestro-$mode" -path '*takeScreenshot*' -name '*.png' \
    -exec cp {} "$shots/$mode/" \;
  if [ "$failed" = 1 ]; then
    # What was on screen, and why the app stopped if it did.
    xcrun simctl io "$phone" screenshot "$shots/$mode/echec.png" || true
    xcrun simctl spawn "$phone" log show --last 5m --style compact \
      --predicate 'process == "Capi" AND messageType >= error' \
      >"$work/simulator-$mode.log" 2>&1 || true
    cp "$HOME"/Library/Logs/DiagnosticReports/Capi-*.ips "$work/" 2>/dev/null || true
    break
  fi
done

node gallery.mjs "$shots"
./log-captures.sh "$shots" || true
exit "$failed"
