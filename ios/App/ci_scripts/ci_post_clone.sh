#!/bin/sh
set -euo pipefail

export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
export HOMEBREW_NO_AUTO_UPDATE=1

echo "=== Space Enthusiast: Xcode Cloud ci_post_clone ==="

if ! command -v node >/dev/null 2>&1; then
  echo "Installing Node.js via Homebrew..."
  brew install node
fi

if ! command -v pod >/dev/null 2>&1; then
  echo "Installing CocoaPods via Homebrew..."
  brew install cocoapods
fi

cd "$CI_PRIMARY_REPOSITORY_PATH"
echo "Node $(node -v) | npm $(npm -v) | CocoaPods $(pod --version)"

npm ci
npm run ios:sync

echo "=== Space Enthusiast iOS workspace ready for Xcode Cloud Archive ==="
