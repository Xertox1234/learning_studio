# Lesson and chapter videos in the app: plan (APPROVED by the owner 2026-12-25, intros start by themselves)

Scope: the eleven lesson intros and two chapter-end videos of HTML chapters 1 and 2. Not the recaps with a question (other session).

## What learners see
- Intro: chapter card (first lesson only) -> opening card, "Start" -> video -> first card. The press on Start lets the browser play sound.
- It is a leading card in StepPlayer, like chapterIntro and opening, so saved places (lesson's own cards only) do not shift and a learner who resumes skips it.
- "Skip" from the first second; Continue at the end. No points, never needed for completion.
- Pause, seek, sound, full screen, captions, transcript below. No self-start with reduced motion or data saver: poster + play button. A video that fails to load never blocks the lesson.
- Chapter film: "Watch the film" in the ChapterComplete dialog, beside Next chapter. Only after the quiz. The course's last chapter shows the Course Complete screen instead: it needs the same button.
- Finished lessons and chapters: can be watched again (reopen the lesson; chapter film from the course page once the quiz is done).

## Storage
- New snippet LessonVideo: title, slug, video file, poster, captions (.vtt), transcript. LessonPage.intro_video and CourseChapter.end_video point to it.
- Files under MEDIA_ROOT, not git. 720p copies: lesson 3 5.9 MB (was 27), chapter 1 film 10.6 MB (was 42).
- /media/ is open to anyone with the address. Fine for this free course; a paid course needs protected addresses first.
- nginx: client_max_body_size 10m is too small for the admin upload of the chapter films. nginx serves byte ranges itself; Django's development file view has none (source read, not run), so seeking, and Safari, need a small development-only view.
- Production CSP: default-src 'self' already covers same-site video and captions.
- Importer: optional "intro_video" per lesson and "end_video" per chapter, by slug, as concept cards do. Course copies keep both.

## Steps
1. Web copies, posters, captions and transcripts for all 13 (outside git); check for flashing.
2. PR 1, backend: model, admin upload checks, API fields, importer, copy, dev ranges, nginx limit, tests.
3. PR 2, frontend: video card, chapter film button, tests, accessibility check.
4. Upload locally, watch lesson 1 and quiz 8 in the browser, then the owner watches.
Review pass on both PRs. Merging, publishing and any live server stay with the owner.

## Owner decides
Start by itself after Start (recommended) or wait for a press on play.
