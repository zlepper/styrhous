#!/usr/bin/env bash
# Regenerates the WOFF2 fonts the website and licensing portal serve from the Google Fonts sources
# in docs/design-oracles/harbour/fonts/ (see README.md).
#
# - Figtree keeps its weight axis.
# - Bricolage Grotesque is pinned to weight 700 and normal width, and keeps its optical-size axis,
#   which browsers set from the font size.
# - IBM Plex is only compressed. Its licence reserves the name "Plex" for unmodified fonts.
#
# Usage: scripts/design-oracles/web-fonts.sh
set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo_root="$(cd "$script_dir/../.." && pwd)"
src="$repo_root/docs/design-oracles/harbour/fonts"
out="$repo_root/licensing/portal/src/fonts"

# Run inside the fontTools of the nixpkgs revision flake.lock pins, so the output is reproducible.
source "$script_dir/fonttools-shell.sh"
enter_fonttools_shell "${BASH_SOURCE[0]}" "$@"

work="$(mktemp -d)"
trap 'rm -rf -- "$work"' EXIT

rm -rf -- "$out"
for family in figtree bricolagegrotesque ibmplexmono ibmplexsanscondensed; do
  mkdir -p "$out/$family"
  cp "$src/$family/OFL.txt" "$out/$family/OFL.txt"
done

compress() {
  fonttools ttLib.woff2 compress -o "$out/$2" "$1"
}

fonttools varLib.instancer --quiet "$src/bricolagegrotesque/BricolageGrotesque[opsz,wdth,wght].ttf" \
  wdth=100 wght=700 --output "$work/bricolage.ttf"
compress "$work/bricolage.ttf" bricolagegrotesque/BricolageGrotesque-Bold-opsz.woff2
compress "$src/figtree/Figtree[wght].ttf" figtree/Figtree-wght.woff2
compress "$src/ibmplexmono/IBMPlexMono-Regular.ttf" ibmplexmono/IBMPlexMono-Regular.woff2
compress "$src/ibmplexmono/IBMPlexMono-Medium.ttf" ibmplexmono/IBMPlexMono-Medium.woff2
compress "$src/ibmplexsanscondensed/IBMPlexSansCondensed-Medium.ttf" \
  ibmplexsanscondensed/IBMPlexSansCondensed-Medium.woff2

ls -l "$out"/*/
