#!/usr/bin/env bash
# Puts the app's JavaScript and its images in `$APP_PATH`, built or taken from
# the cache. Apart from `build-ios.sh`, which the cache's key depends on.
set -euo pipefail
cd "$(dirname "$0")/.."

app=${APP_PATH:?the folder of Capi.app}

# With the gallery of the components, for its screenshots.
EXPO_PUBLIC_GALLERY=1 CI=1 npx expo export:embed --platform ios --dev false --bytecode true \
  --entry-file "$(node -p "require.resolve('expo-router/entry')")" \
  --bundle-output "$app/main.jsbundle" --assets-dest "$app"
