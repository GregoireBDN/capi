#!/usr/bin/env bash
# Builds the app for the iPhone simulator, as it would be installed: release
# mode, its own JavaScript inside, no Metro and no Expo Go. The slow part (Pods
# and Xcode) depends only on the native side: the workflow keeps `$APP_PATH`
# in a cache under Expo's fingerprint of it, and the JavaScript is put in on
# every run.
set -euo pipefail
cd "$(dirname "$0")/.."

app=${APP_PATH:?where to put Capi.app}
work=${WORK_DIR:?the folder of the run}
mkdir -p "$work" "$(dirname "$app")"

if [ ! -d "$app" ]; then
  git diff --quiet -- app.json || { echo "app.json has local changes"; exit 1; }
  CI=1 npx expo prebuild --platform ios --no-install --clean
  # Prebuild writes the default bundle identifier there; #1349 will choose one.
  git checkout -- app.json
  (cd ios && pod install)
  if ! SKIP_BUNDLING=1 xcodebuild -workspace ios/Capi.xcworkspace -scheme Capi \
    -configuration Release -sdk iphonesimulator \
    -destination 'generic/platform=iOS Simulator' -derivedDataPath "$work/build" \
    ARCHS=arm64 ONLY_ACTIVE_ARCH=YES COMPILER_INDEX_STORE_ENABLE=NO \
    build >"$work/xcodebuild.log" 2>&1; then
    grep -E '(error|fatal error):' "$work/xcodebuild.log" | sort -u | head -n 30
    tail -n 30 "$work/xcodebuild.log"
    echo "::error::The iPhone app did not build"
    exit 1
  fi
  cp -R "$work/build/Build/Products/Release-iphonesimulator/Capi.app" "$app"
fi

CI=1 npx expo export:embed --platform ios --dev false --bytecode true \
  --entry-file "$(node -p "require.resolve('expo-router/entry')")" \
  --bundle-output "$app/main.jsbundle" --assets-dest "$app"
