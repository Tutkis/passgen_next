#!/usr/bin/env bash
# push.sh — создать репозиторий на GitHub (если его ещё нет) и запушить проект.
#
# Токен берётся из .env (GITHUB_TOKEN). В git-конфиг и в remote URL он НЕ пишется:
# авторизация передаётся одноразовым заголовком на время команды.
#
# Использование:
#   bash push.sh                 # первый пуш / обычный пуш
#   bash push.sh "сообщение"     # закоммитить изменения с сообщением и запушить
#
set -euo pipefail
cd "$(dirname "$0")"

die() { echo "ошибка: $*" >&2; exit 1; }

[ -f .env ] || die "нет файла .env — скопируйте .env.example в .env и впишите GITHUB_TOKEN"

# .env читаем построчно и чистим CR (файл мог быть сохранён в Notepad)
set -a
# shellcheck disable=SC1091
. <(tr -d '\r' < .env)
set +a

[ -n "${GITHUB_TOKEN:-}" ] || die "GITHUB_TOKEN пуст — впишите токен в .env"

REPO_NAME="${GITHUB_REPO:-passgen}"
PRIVATE="${GITHUB_PRIVATE:-true}"
API="https://api.github.com"
AUTH=(-H "Authorization: Bearer ${GITHUB_TOKEN}" -H "Accept: application/vnd.github+json")

json_str() { # $1 — поле, stdin — JSON
  sed -n 's/.*"'"$1"'"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | head -1
}

echo "== проверяю токен"
HTTP=$(curl -sS -o /tmp/gh_user.json -w '%{http_code}' "${AUTH[@]}" "$API/user") \
  || die "не удалось связаться с api.github.com"
[ "$HTTP" = "200" ] || die "GitHub ответил $HTTP на /user — токен неверный или просрочен"

LOGIN=$(json_str login < /tmp/gh_user.json)
[ -n "$LOGIN" ] || die "не смог определить логин по токену"
LOGIN="${GITHUB_USER:-$LOGIN}"
echo "   пользователь: $LOGIN"

# git-идентичность: ставим локально, если ещё не задана
if [ -z "$(git config user.email || true)" ]; then
  UID_JSON=$(grep -o '"id":[[:space:]]*[0-9]*' /tmp/gh_user.json | head -1 | tr -dc '0-9')
  git config user.name "$LOGIN"
  git config user.email "${UID_JSON:-$LOGIN}+${LOGIN}@users.noreply.github.com"
  echo "   git identity: $LOGIN <$(git config user.email)>"
fi

# репозиторий: создать, если его нет
HTTP=$(curl -sS -o /dev/null -w '%{http_code}' "${AUTH[@]}" "$API/repos/$LOGIN/$REPO_NAME")
if [ "$HTTP" = "404" ]; then
  echo "== создаю репозиторий $LOGIN/$REPO_NAME (private=$PRIVATE)"
  HTTP=$(curl -sS -o /tmp/gh_repo.json -w '%{http_code}' "${AUTH[@]}" \
    -X POST "$API/user/repos" \
    -d "{\"name\":\"$REPO_NAME\",\"private\":$PRIVATE,\"description\":\"passgen: консольный порт passgen.exe (Delphi)\"}")
  [ "$HTTP" = "201" ] || { cat /tmp/gh_repo.json; die "не смог создать репозиторий (HTTP $HTTP)"; }
else
  echo "== репозиторий $LOGIN/$REPO_NAME уже существует"
fi

URL="https://github.com/$LOGIN/$REPO_NAME.git"

# git init + remote
if [ ! -d .git ]; then
  echo "== git init"
  git init -b main >/dev/null
fi
git remote get-url origin >/dev/null 2>&1 \
  && git remote set-url origin "$URL" \
  || git remote add origin "$URL"

# коммит
git add -A
if [ -n "${1:-}" ]; then
  git commit -m "$1"
elif ! git rev-parse HEAD >/dev/null 2>&1; then
  git commit -m "passgen_cli: консольный порт passgen.exe"
elif ! git diff --cached --quiet; then
  git commit -m "update"
else
  echo "== новых изменений нет"
fi
git branch -M main

echo "== push -> $URL"
git -c http.extraheader="AUTHORIZATION: basic $(printf 'x-access-token:%s' "$GITHUB_TOKEN" | base64 -w0)" \
    push -u origin main

echo "готово: https://github.com/$LOGIN/$REPO_NAME"
