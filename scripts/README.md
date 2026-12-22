# Scripts Directory

This directory contains utility scripts for maintaining and updating the Learning Studio project.

## Available Scripts

### Security & Updates

#### `update_security_patches.sh`
Automatically updates packages with security vulnerabilities (non-breaking changes only).

```bash
# Dry run to see what would be updated
./scripts/update_security_patches.sh --dry-run

# Apply security patches
./scripts/update_security_patches.sh
```

**Features:**
- Automatic backups before updates
- Updates Python and JavaScript packages
- Post-update security audit
- Safe rollback capability

#### `update_vite_major.sh`
Updates Vite to v7 (fixes esbuild security vulnerability, but includes breaking changes).

```bash
# Dry run
./scripts/update_vite_major.sh --dry-run

# Apply update (test thoroughly after!)
./scripts/update_vite_major.sh
```

### Courses

#### `check-course.sh`
Plays a course from `content/courses/` in a browser before it goes near the development database.

```bash
scripts/check-course.sh content/courses/sample-html
scripts/check-course.sh --pool content/courses/<course>    # the course's question pool
```

It creates a throwaway database, `learning_studio_coursecheck`, imports the course there, publishes
it there only (`manage.py publish_course_for_check`, which refuses any other database), and runs
Playwright (`frontend/playwright.course-check.config.js`) on a server at port 8010: every lesson is
played as a learner with the answers from the files, and every page is saved in the Wagtail editor.
Screenshots, `report.md` and the logs go to
`/Volumes/U34Bolt/learning_studio/tmp/course-check/<course>/<time>/`. The server is stopped and the
database dropped at the end, pass or fail. The development database is only read, to copy its
concept lessons.

With `--pool` it plays the course's question pool instead of its lessons: `manage.py
write_pool_course` turns each `pool/<chapter key>.json` into one lesson, puzzles first, then quizzes.
The output goes to `course-check/<course>-pool/<time>/`, the written course in its `course/` folder.
A course with no pool is refused.

**Needs:** U34Bolt mounted, the React build (`cd frontend && npm run build`), PostgreSQL on the local
socket, Docker running, Google Chrome (no Playwright browser is downloaded) and port 8010 free.
`SECRET_KEY` comes from `.env` or the environment, else a throwaway key is made for the run.
`PYTHON` overrides the interpreter (default `.venv/bin/python`). In a Claude Code session, Chrome
does not start inside the sandbox; run the script outside it.

### Database

#### `validate_indexes.py`
Validates database index migrations and provides deployment guidance.

```bash
python scripts/validate_indexes.py
```

---

## Documentation

- **Quick Start Guide:** `../docs/QUICK_START_UPDATES.md`
- **Detailed Documentation:** `../docs/SECURITY_UPDATES.md`

---

## Script Requirements

All scripts assume:
- Virtual environment at `venv/` in project root
- Node.js and npm installed
- Project structure intact

---

## Creating New Scripts

When adding new scripts:
1. Add execute permission: `chmod +x scripts/your_script.sh`
2. Include help/usage information
3. Support `--dry-run` flag when applicable
4. Update this README
5. Add documentation in `docs/`
