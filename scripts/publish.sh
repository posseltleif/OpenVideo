#!/usr/bin/env bash
# Nach dem Build ausführen: Quellcode committen/pushen und Artefakte als GitHub-Release hochladen.
set -euo pipefail

cd "$(dirname "$0")/.."
export PATH="/home/leif/.local/node20/bin:/home/leif/.local/bin:$PATH"

TOKEN_FILE="${OPENVIDEO_GITHUB_TOKEN_FILE:-$HOME/.config/openvideo/github_token}"
if [ -f "$TOKEN_FILE" ]; then
  export GH_TOKEN="$(cat "$TOKEN_FILE")"
fi

VERSION="$(node -p "require('./package.json').version")"
TAG="v${VERSION}"
APPIMAGE="dist/OpenVideo-${VERSION}.AppImage"
DEB="dist/openvideo_${VERSION}_amd64.deb"

git add -A
if ! git diff --cached --quiet; then
  git commit -m "OpenVideo ${TAG}: Build und Aktualisierungen"
fi
git push origin HEAD:main

if [ -n "${GH_TOKEN:-}" ]; then
  if ! gh api user >/dev/null 2>&1; then
    echo "Hinweis: GitHub-Token funktioniert nicht. Quellcode wurde gepusht, Release ${TAG} wurde nicht hochgeladen." >&2
    exit 0
  fi
elif ! gh auth status >/dev/null 2>&1; then
  echo "Hinweis: gh ist nicht angemeldet. Quellcode wurde gepusht, Release ${TAG} wurde nicht hochgeladen." >&2
  exit 0
fi

for asset in "$APPIMAGE" "$DEB"; do
  if [ ! -f "$asset" ]; then
    echo "Fehlendes Artefakt: $asset" >&2
    exit 1
  fi
done

if gh release view "$TAG" >/dev/null 2>&1; then
  gh release upload "$TAG" "$APPIMAGE" "$DEB" --clobber
  echo "Release ${TAG} aktualisiert."
else
  gh release create "$TAG" "$APPIMAGE" "$DEB" \
    --title "OpenVideo ${VERSION}" \
    --notes "Automatischer Build: AppImage und deb für Linux."
  echo "Release ${TAG} erstellt."
fi
