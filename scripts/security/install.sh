#!/bin/sh
# Install a verified Gitleaks binary and a trusted snapshot of the checks.
set -eu
umask 077
command -v python3 >/dev/null
cd "$(git rev-parse --show-toplevel)"
if [ "$#" -eq 0 ]; then
  if git config --get core.hooksPath >/dev/null; then
    echo "Existing core.hooksPath detected. Integrate the checks with your hooks." >&2
    exit 1
  fi
  hooks="$(git rev-parse --git-path hooks)"
  dest="$hooks/website-security"
  for hook in pre-commit pre-push; do
    if [ -e "$hooks/$hook" ] && ! grep -q '^# website-security hook$' "$hooks/$hook"; then
      echo "Refusing to replace existing $hook." >&2
      exit 1
    fi
  done
elif [ "$1" = "--ci" ]; then
  dest="$(mktemp -d)"
else
  echo "Usage: scripts/security/install.sh [--ci]" >&2
  exit 1
fi

case "$(uname -s)-$(uname -m)" in
  Darwin-arm64) platform=darwin_arm64; digest=b40ab0ae55c505963e365f271a8d3846efbc170aa17f2607f13df610a9aeb6a5 ;;
  Darwin-x86_64) platform=darwin_x64; digest=dfe101a4db2255fc85120ac7f3d25e4342c3c20cf749f2c20a18081af1952709 ;;
  Linux-x86_64) platform=linux_x64; digest=551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb ;;
  Linux-aarch64) platform=linux_arm64; digest=e4a487ee7ccd7d3a7f7ec08657610aa3606637dab924210b3aee62570fb4b080 ;;
  *) echo "Unsupported platform" >&2; exit 1 ;;
esac
mkdir -p "$dest"
version=8.30.1
archive="$dest/scanner.tar.gz"
curl --proto '=https' --proto-redir '=https' -fsSL --retry 3 \
  "https://github.com/gitleaks/gitleaks/releases/download/v$version/gitleaks_$version""_$platform.tar.gz" -o "$archive"
echo "$digest  $archive" | shasum -a 256 -c -
tar xzf "$archive" -C "$dest" gitleaks
cp scripts/security/scan.py scripts/security/gitleaks.toml "$dest/"
if [ "$#" -gt 0 ]; then
  exec python3 -I "$dest/scan.py" ci
fi

for hook in pre-commit pre-push; do
  cat > "$hooks/$hook" <<'EOF'
#!/bin/sh
# website-security hook
exec python3 -I "$(dirname "$0")/website-security/scan.py" "$(basename "$0")"
EOF
  chmod 700 "$hooks/$hook"
done
echo "Installed pre-commit and pre-push checks for this clone."
