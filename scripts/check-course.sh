#!/usr/bin/env bash
# Check a course in a browser on a throwaway database: scripts/check-course.sh [--pool] <course-dir>
#
# Imports the course into a fresh database named learning_studio_coursecheck, publishes it
# there only, and has Playwright play every lesson as a learner and save every page in the
# Wagtail editor. Screenshots and report.md go to
# /Volumes/U34Bolt/learning_studio/tmp/course-check/<course>/<time>/. The server is stopped
# and the database dropped at the end, whether or not the check passed.
#
# --pool plays the course's question pool instead of its lessons: one lesson per pool file, puzzles
# first, written into the output folder, which is then named <course>-pool.
#
# The development database (learning_studio) is only read, once, to copy its concept lessons and
# the records of its lesson videos and voices (their files are read from media/, if there).
#
# Needs: U34Bolt mounted, the React build (cd frontend && npm run build), PostgreSQL on the
# local socket, the Docker daemon (Django's system checks), Google Chrome and port 8010 free.
# Without a .env, set SECRET_KEY; without one, a throwaway key is made for this run (never
# written anywhere). PYTHON overrides the interpreter (default .venv/bin/python).
set -euo pipefail

CHECK_DB=learning_studio_coursecheck
SOURCE_DB=learning_studio
PORT=8010
DRIVE=/Volumes/U34Bolt

usage() {
    echo "usage: scripts/check-course.sh [--pool] <course-dir>" >&2
    exit 2
}
POOL=""
if [ "${1:-}" = --pool ]; then
    POOL=1
    shift
fi
[ $# -eq 1 ] || usage

REPO="$(cd "$(dirname "$0")/.." && pwd)"
PYTHON="${PYTHON:-$REPO/.venv/bin/python}"
COURSE_DIR="$(cd "$1" 2>/dev/null && pwd)" || {
    echo "No such folder: $1" >&2
    exit 2
}
[ -f "$COURSE_DIR/course.json" ] || {
    echo "$COURSE_DIR has no course.json" >&2
    exit 2
}

# Refusals, before anything is created.
if [ -n "$POOL" ] && ! compgen -G "$COURSE_DIR/pool/*.json" >/dev/null; then
    echo "$COURSE_DIR: the course has no question pool" >&2
    exit 1
fi
if [ "$(df -P "$DRIVE" 2>/dev/null | awk 'NR==2{print $6}')" != "$DRIVE" ]; then
    echo "U34Bolt is not mounted; the screenshots go there. Refusing to run." >&2
    exit 1
fi
if [ ! -f "$REPO/static/react/index.html" ]; then
    echo "The React build is missing (static/react/index.html). Run: cd frontend && npm run build" >&2
    exit 1
fi
if [ ! -x "$PYTHON" ]; then
    echo "No Python at $PYTHON; set PYTHON to the project's interpreter." >&2
    exit 1
fi
if "$PYTHON" -c "import socket,sys; s=socket.socket(); s.settimeout(1); sys.exit(0 if s.connect_ex(('127.0.0.1', $PORT)) == 0 else 1)"; then
    echo "Something is already listening on port $PORT. Refusing to run." >&2
    exit 1
fi
if [ -z "${SECRET_KEY:-}" ] && [ ! -f "$REPO/.env" ]; then
    SECRET_KEY="$("$PYTHON" -c 'import secrets; print(secrets.token_urlsafe(50))')"
    export SECRET_KEY
fi

COURSE_SLUG="$("$PYTHON" -c 'import json,sys; print(json.load(open(sys.argv[1]))["slug"])' "$COURSE_DIR/course.json")"
OUT="$DRIVE/learning_studio/tmp/course-check/$COURSE_SLUG${POOL:+-pool}/$(date +%Y%m%d-%H%M%S)"
mkdir -p "$OUT"

export DJANGO_SETTINGS_MODULE=learning_community.settings.development
# A Redis database of its own, so the check's cache never mixes with development's (1) or the
# Redis tests' (15), which clear theirs. Every manage.py call and the server inherit it.
export REDIS_URL=redis://localhost:6379/14

# Django's development settings log every SQL query, so the commands' logs go to setup.log.
LOG="$OUT/setup.log"
: >"$LOG"

# Every manage.py call but the one dumpdata read goes to the check database. stdout is shown
# and kept in setup.log; stderr (logs, and the problems a command finds) goes to setup.log.
manage() {
    if ! DB_NAME="$CHECK_DB" "$PYTHON" "$REPO/manage.py" "$@" 2>>"$LOG" | tee -a "$LOG"; then
        echo "manage.py $1 failed. The end of $LOG:" >&2
        tail -n 25 "$LOG" >&2
        return 1
    fi
}

SERVER_PID=""
cleanup() {
    status=$?
    trap - EXIT INT TERM
    if [ -n "$SERVER_PID" ]; then
        kill "$SERVER_PID" 2>/dev/null || true
        wait "$SERVER_PID" 2>/dev/null || true
    fi
    if dropdb --if-exists "$CHECK_DB"; then
        echo "Dropped the database $CHECK_DB."
    else
        echo "Could not drop the database $CHECK_DB; drop it by hand: dropdb $CHECK_DB" >&2
    fi
    echo "Output: $OUT"
    exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT TERM

echo "== Fresh database $CHECK_DB"
dropdb --if-exists "$CHECK_DB"
createdb "$CHECK_DB"
# Before anything is written: the commands really do reach the check database.
manage shell -c '
from django.db import connection
assert connection.settings_dict["NAME"] == "'"$CHECK_DB"'", connection.settings_dict["NAME"]
'
manage migrate --noinput >/dev/null
manage create_wagtail_site
# The importer puts a course under the one learning index page; a fresh site has none.
manage shell -c '
from apps.blog.models import HomePage, LearningIndexPage
if not LearningIndexPage.objects.exists():
    HomePage.objects.get().add_child(instance=LearningIndexPage(title="Learn", slug="learn"))
'

if [ -n "$POOL" ]; then
    echo "== Question pool as a course"
    manage write_pool_course "$COURSE_DIR" "$OUT/course"
    COURSE_DIR="$OUT/course"
fi

echo "== Concept lessons, lesson videos and voices from $SOURCE_DB (read only)"
DB_NAME="$SOURCE_DB" "$PYTHON" "$REPO/manage.py" dumpdata blog.conceptlesson blog.lessonvideo \
    blog.lessonvoice blog.voiceline \
    --output "$OUT/concepts.json" \
    2>>"$LOG" || {
    echo "Reading the concept lessons, videos and voices from $SOURCE_DB failed (is it migrated?). The end of $LOG:" >&2
    tail -n 25 "$LOG" >&2
    exit 1
}
manage loaddata "$OUT/concepts.json"
shopt -s nullglob
for fixture in "$COURSE_DIR"/check-fixtures/*.json; do
    manage loaddata "$fixture"
done
shopt -u nullglob

echo "== Import and publish $COURSE_SLUG"
manage import_course "$COURSE_DIR"
manage publish_course_for_check "$COURSE_SLUG"

# The password lives only in this shell's memory and Playwright's environment.
COURSE_CHECK_PASSWORD="$("$PYTHON" -c 'import secrets; print(secrets.token_urlsafe(24))')"
# Its stderr is the SQL log, which would carry the password hash, so it goes nowhere.
DJANGO_SUPERUSER_PASSWORD="$COURSE_CHECK_PASSWORD" DB_NAME="$CHECK_DB" "$PYTHON" "$REPO/manage.py" \
    createsuperuser --noinput --username coursecheck --email coursecheck@example.com \
    2>/dev/null | tee -a "$LOG" || {
    echo "manage.py createsuperuser failed (its stderr is not kept: it holds the password hash)." >&2
    exit 1
}

echo "== Server on 127.0.0.1:$PORT"
DB_NAME="$CHECK_DB" "$PYTHON" "$REPO/manage.py" runserver "127.0.0.1:$PORT" --noreload --skip-checks \
    >"$OUT/server.log" 2>&1 &
SERVER_PID=$!
for _ in $(seq 60); do
    if curl -fsS -o /dev/null "http://127.0.0.1:$PORT/login/" 2>/dev/null; then
        break
    fi
    if ! kill -0 "$SERVER_PID" 2>/dev/null; then
        echo "The server stopped; see $OUT/server.log" >&2
        exit 1
    fi
    sleep 1
done
curl -fsS -o /dev/null "http://127.0.0.1:$PORT/login/" || {
    echo "The server did not answer on port $PORT; see $OUT/server.log" >&2
    exit 1
}

echo "== Playwright"
set +e
(
    cd "$REPO/frontend" &&
        COURSE_DIR="$COURSE_DIR" COURSE_CHECK_OUT="$OUT" COURSE_CHECK_PASSWORD="$COURSE_CHECK_PASSWORD" \
            COURSE_CHECK_BASE_URL="http://127.0.0.1:$PORT" \
            npx playwright test -c playwright.course-check.config.js
)
result=$?
set -e
if [ "$result" -eq 0 ]; then
    echo "Course check passed. Report: $OUT/report.md"
else
    echo "Course check FAILED. Report: $OUT/report.md" >&2
fi
exit "$result"
