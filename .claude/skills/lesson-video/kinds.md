# The three kinds of video

| | Intro | Chapter film | Recap |
|---|---|---|---|
| For | Every lesson but the chapter quiz | Every chapter | Every lesson but the chapter quiz |
| Length | 40 to 60 s | 80 to 105 s | 38 to 55 s |
| Plays | After the opening card | After the chapter quiz | In place of the lesson's last card |
| Clips | 7 to 10, then the shared ending | About 17 | 7 to 9 |
| Folder | `l<number>` | `c<number>` | `recap<number>` |
| File in `keep/` | `HTML lesson 14 intro.mp4` | `HTML chapter 3 end video.mp4` | `Lesson 14 recap.mp4` |

## Intro

It makes somebody want to do the lesson. Eight lines, in this order:

1. **Hello.** "Hello again, and welcome to lesson twelve." All four faces.
2. **The page and what is wrong,** with whose page it is.
3. **What that did to somebody.** The funny or sad moment.
4. **The fix, in plain words,** as the big picture happens.
5. **How it works,** the one thing to notice.
6. **A twist or a warning,** if the lesson has one.
7. **What you will do, and for whom.** A face for each name.
8. **"By the end, you'll..."** What they can do afterwards, on an example of the film's own.

The kit adds "Ready?" and "Let's go!". Do not put them in `lines.json`.

Line 4 may show the idea at work: the lesson teaches it on card 1. What stays hidden is the answer to a question that checks it. Show a blank there, as lesson 12's film does. Check every part of the code against the questions, not only the words: lesson 17 hides the tag's name and `href` too, because a card asks for them.

```bash
bash kit/mix.sh <name> <E> "HTML lesson <n> intro.mp4" <start ms of each clip...>      # length: E + 3.55
```

## Chapter film

It looks back at a whole chapter as one story, and rewards finishing it.

- **Get the outline approved before you build.** Write `outline.md`: the story in a few lines, then each part with its words, its picture and its time. `outline.md` in `c1`, `c2`, `c3` and `c4` are the models. Show it and wait.
- It is one story, not a list of lessons: the same place, first with every problem of the chapter, then as each skill mends one, then working.
- It plays after the quiz, because the quiz's page is in it. If the owner wants a film before a quiz, that is another film, and it must leave the quiz's answers out.
- Do not promise a chapter that is not written.
- It starts with "You did it!" and ends with "Chapter two: done!", without "Ready? Let's go!".

Start from `c4`, the newest, or from `c3` if the picture changes place with each scene: `c4` is one big world that the camera travels over. Their scenes are in `scenes.js`, and `make.py` puts them together with parts of the older films. Each has its own `score-chapter.mjs`, whose music changes with the story, and its own `mix-chapter.sh` (length: E + 4.6).

## Recap with the last question

About 30 seconds of looking back, a stop on the lesson's last question, then about 15 seconds that prove the answer.

1. "Nice work! Let's look back at lesson eleven."
2. The lesson's problem and what mended it, in two or three lines.
3. "And you helped Joe, Shard, and Orb."
4. "Now, one last question." Then the question, word for word from the lesson's last card. **The film stops here.**
5. "Yes!" and why it is right.
6. What the wrong options would do on the page.
7. "And that's lesson eleven, done!"

- **Nothing before the stop gives the answer:** not a word, not the code window, not a picture. Decide what the answer is made of (a tag, a word, an order, a shape), and list everything that would show it. Then run `node leak.mjs <name> <stop> '<words to look for>'`. It reads text only, so also look at the frames before the stop.
- **At the stop, everything that matters is in the top 400 of the picture's 1080 pixels.** The app folds the film to that strip and puts the question under it.
- The options are real buttons on the page around the film. They sit over a clear lower half, or below it on a phone. A wrong pick can be tried again, and there is a "Skip to the question" button.
- Copy `index.html` from `lesson 11` in `keep/lesson-recaps/`: it wraps long tags on a phone. Take the options, the right one and the explanations from the lesson file.
- A recap's film is shown to the owner on that page, not only as a file.

```bash
bash record.sh <name>
node kit/score-recap.mjs <name> <E> <stop>                                          # the music dips at the stop
bash kit/mix-recap.sh <name> <E> "Lesson <n> recap.mp4" <start ms of each clip...>     # length: E + 3.55
```
