#!/usr/bin/env bash
set -euo pipefail

REPO_SLUG="Jihoo125/gameitall"
HTTPS_URL="https://github.com/${REPO_SLUG}.git"
SSH_URL="git@github.com:${REPO_SLUG}.git"
BRANCH="${GAMEITALL_BRANCH:-main}"
COMMIT_MESSAGE="${1:-Update GameItAll site}"

cd "$(dirname "${BASH_SOURCE[0]}")"

print_auth_help() {
  cat <<EOF

GitHub upload failed.

This script cannot push to GitHub unless your machine has one of these:

1. GitHub CLI login:
   gh auth login
   ./upload-to-github.sh

2. SSH key access:
   ssh -T git@github.com
   GAMEITALL_AUTH=ssh ./upload-to-github.sh

3. Personal access token:
   export GITHUB_TOKEN="your_token_here"
   GAMEITALL_AUTH=token ./upload-to-github.sh

If GitHub says the branch has remote changes, run:
   git pull --rebase origin ${BRANCH}
   ./upload-to-github.sh
EOF
}

has_gh_auth() {
  if ! command -v gh >/dev/null 2>&1; then
    return 1
  fi

  gh_status="$(gh auth status -h github.com 2>&1 || true)"
  case "$gh_status" in
    *"Logged in to github.com account"*) return 0 ;;
    *) return 1 ;;
  esac
}

set_origin_url() {
  next_url="$1"

  if git remote get-url origin >/dev/null 2>&1; then
    current_url="$(git remote get-url origin)"
    if [ "$current_url" != "$next_url" ]; then
      git remote set-url origin "$next_url"
    fi
  else
    git remote add origin "$next_url"
  fi
}

if ! command -v git >/dev/null 2>&1; then
  echo "Error: git is not installed or not available in PATH." >&2
  exit 1
fi

if ! git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  if [ -d ".git" ]; then
    backup=".git.invalid.$(date +%Y%m%d%H%M%S)"
    echo "Found an invalid .git directory. Moving it to $backup"
    mv ".git" "$backup"
  fi

  echo "Initializing git repository..."
  git init
fi

git config user.name >/dev/null 2>&1 || git config user.name "Jihoo Lee"
git config user.email >/dev/null 2>&1 || git config user.email "jihoo125@j1t.xyz"

current_branch="$(git branch --show-current || true)"
if [ "$current_branch" != "$BRANCH" ]; then
  git checkout -B "$BRANCH"
fi

auth_mode="${GAMEITALL_AUTH:-auto}"
token="${GITHUB_TOKEN:-${GH_TOKEN:-}}"
use_token="false"
use_gh="false"

case "$auth_mode" in
  auto)
    if [ -n "${GAMEITALL_REMOTE:-}" ]; then
      repo_url="$GAMEITALL_REMOTE"
    elif [ -n "$token" ]; then
      repo_url="$HTTPS_URL"
      use_token="true"
    elif has_gh_auth; then
      repo_url="$HTTPS_URL"
      use_gh="true"
    else
      echo "Error: no GitHub authentication found for auto upload." >&2
      echo "Run 'gh auth login', set GITHUB_TOKEN, or use GAMEITALL_AUTH=ssh after setting up an SSH key." >&2
      print_auth_help
      exit 1
    fi
    ;;
  token)
    if [ -z "$token" ]; then
      echo "Error: GAMEITALL_AUTH=token requires GITHUB_TOKEN or GH_TOKEN." >&2
      print_auth_help
      exit 1
    fi
    repo_url="$HTTPS_URL"
    use_token="true"
    ;;
  gh)
    if ! has_gh_auth; then
      echo "Error: GAMEITALL_AUTH=gh requires GitHub CLI login." >&2
      print_auth_help
      exit 1
    fi
    repo_url="$HTTPS_URL"
    use_gh="true"
    ;;
  ssh)
    repo_url="$SSH_URL"
    ;;
  https)
    repo_url="$HTTPS_URL"
    ;;
  *)
    echo "Error: unknown GAMEITALL_AUTH mode: $auth_mode" >&2
    echo "Use one of: auto, token, gh, ssh, https." >&2
    exit 1
    ;;
esac

set_origin_url "$repo_url"

git add -A

if git diff --cached --quiet; then
  echo "No file changes to commit."
else
  git commit -m "$COMMIT_MESSAGE"
fi

if [ "$use_gh" = "true" ]; then
  gh auth setup-git >/dev/null
fi

if [ "$repo_url" = "$SSH_URL" ]; then
  export GIT_SSH_COMMAND="${GIT_SSH_COMMAND:-ssh -o BatchMode=yes -o StrictHostKeyChecking=accept-new}"
fi

echo "Uploading to $repo_url on branch $BRANCH..."

if [ "$use_token" = "true" ]; then
  askpass="$(mktemp)"
  cleanup() {
    rm -f "$askpass"
  }
  trap cleanup EXIT

  cat >"$askpass" <<'EOF'
#!/usr/bin/env sh
case "$1" in
  *Username*) printf '%s\n' 'x-access-token' ;;
  *Password*) printf '%s\n' "$GAMEITALL_GIT_TOKEN" ;;
  *) printf '\n' ;;
esac
EOF
  chmod 700 "$askpass"

  if ! GAMEITALL_GIT_TOKEN="$token" GIT_ASKPASS="$askpass" GIT_TERMINAL_PROMPT=0 git push -u origin "$BRANCH"; then
    print_auth_help
    exit 1
  fi
else
  if ! git push -u origin "$BRANCH"; then
    print_auth_help
    exit 1
  fi
fi

echo "Done."
