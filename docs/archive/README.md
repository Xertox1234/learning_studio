# Archive

Reports, plans, audits and session summaries from July to October 2025. They are kept for history and are not maintained.

Much of what they describe has since changed: the forum was django-machina and is now the `wagtail_forum` package, Django went from 5 to 6.1 and Wagtail to 8.1, and the test and CI setup is different. Do not treat anything here as a description of the current code. The root `CLAUDE.md` and `.claude/rules/` are the current guidance.

Links from these files to documents outside this folder may be broken, because the files were moved here together without rewriting them.

- `PHASE1_*`, `PHASE2_*`, `REMAINING_P1_PRIORITY_ASSESSMENT.md`, `SESSION_SUMMARY_2025_10_20.md`: the phased hardening work of October 2025.
- `audits/`, `comprehensive-code-review-2025.md`, `code-review-report.md`, `SECURITY_AUDIT_SUMMARY.md`, `SECURITY_REMEDIATION_GUIDE.md`: code and security reviews.
- `research/`, `CASCADE_DELETE_RESEARCH.md`, `git-history-analysis.md`, `DOCUMENTATION_ANALYSIS_2025.md`: background research.
- `forum-architecture.md`, `FORUM_INTEGRATION.md`, `forum-testing.md`, `forum-statistics-tests.md`: the django-machina forum, which has been removed.
- `headless-cms-migration-plan.md`, `migration-notes.md`: the move to a React front end on a Wagtail API.
- `dependency-audit-report-2025-10.md`, `recommended-updates-october-2025.md`, `security-performance-resolution-plan.md`, `TYPE_HINTS_COMPLETION_REPORT.md`: dependency and code-quality reports.
- Retired in the December 2026 docs audit, with the code they described: `ACCESSIBILITY_COMPLIANCE.md`, `KEYBOARD_NAVIGATION.md`, `codemirror-integration.md`, `fill-in-the-blank-exercises.md` (the pre-puzzle-card exercise editor); `theme-system.md` (Bootswatch-era theming); `api-reference.md`, `database-indexes.md` (the deleted ViewSet API and machina/legacy-model indexes); `security-README.md`, `security-complete.md`, `CVE_TRACKER.md`, `PR-23-N-PLUS-ONE-AUDIT.md`, `idor-bola-prevention-guide.md`, `idor-quick-reference.md` (the October 2025 security programme; the still-current CSRF note moved to `.claude/rules/api.md` and the still-open `page_size` finding to `todos/P2-2026-12-16-unbounded-page-size-wagtail-lists.md`); `SECURITY_UPDATES.md`, `QUICK_START_UPDATES.md`, `UPDATE_AUTOMATION_SUMMARY.md` (the October 2025 patch scripts); `e2e-testing.md` (the PR #15 guide); `business-model.md` (pre-launch market analysis).
