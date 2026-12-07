# Sourced by the font scripts. Provides the nixpkgs revision flake.lock pins, and a shell with that
# revision's fontTools, so generated fonts do not depend on what the host has installed.
# Expects $repo_root.

# The nixpkgs input flake.lock pins, found through the root node's inputs (not by position in the
# file), without copying the repository into the store.
nixpkgs="$(HARBOUR_FLAKE_LOCK="$repo_root/flake.lock" nix eval --impure --raw --expr '
  let
    lock = builtins.fromJSON (builtins.readFile (builtins.getEnv "HARBOUR_FLAKE_LOCK"));
    locked = lock.nodes.${lock.nodes.${lock.root}.inputs.nixpkgs}.locked;
  in
  if locked.type == "github" then "github:${locked.owner}/${locked.repo}/${locked.rev}"
  else throw "flake.lock pins nixpkgs as a ${locked.type} input; the font scripts expect github"
')"

# Re-runs the calling script inside the pinned fontTools (with Brotli, for WOFF2) unless it already
# runs there: enter_fonttools_shell "${BASH_SOURCE[0]}" "$@"
enter_fonttools_shell() {
  if [[ -z "${HARBOUR_FONTTOOLS_SHELL:-}" ]]; then
    HARBOUR_FONTTOOLS_SHELL=1 exec nix shell --impure --expr \
      "(builtins.getFlake \"${nixpkgs}\").legacyPackages.\${builtins.currentSystem}.python3.withPackages (p: [ p.fonttools p.brotli ])" \
      --command bash "$@"
  fi
  python3 -c 'import fontTools' && command -v pyftsubset >/dev/null
  # fontTools stamps head.modified with the current time unless SOURCE_DATE_EPOCH is set.
  export SOURCE_DATE_EPOCH=0
}
