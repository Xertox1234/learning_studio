---
paths:
  - "apps/blog/**"
  - "apps/api/views/wagtail.py"
  - "apps/api/urls.py"
  - "frontend/src/components/code-editor/**"
---

# Wagtail pages and exercises

- **Where things are.** Every page model is in `apps/blog/models.py`, courses, lessons and exercises included. React reads them through the function views in `apps/api/views/wagtail.py`, which look pages up by slug (Django models elsewhere in the API use ids); routes are in `apps/api/urls.py`. A new page type needs a view and a route there before React can see it.
- **Exercises.** Fill-in-the-blank templates mark blanks as `{{BLANK_1}}`, `{{BLANK_2}}`, and solutions are a JSON object keyed by blank number. Hints carry `triggerTime` and `triggerAttempts`. The editor widget is `BlankWidget` in `frontend/src/components/code-editor/InteractiveCodeEditor.jsx`.
