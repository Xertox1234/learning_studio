# The look and energy of the lesson videos

Taken from the films the owner approved: twenty-six intros, four chapter films and twenty-five recaps, up to the end of chapter 4 of the HTML course. `scripts/approved.json` holds their measured ranges.

Lesson 1 has two intros in `keep/`. The new one (`HTML lesson 1 new intro.mp4`, source `l1b`) is the one to learn from; the first one is plainer than the films that came after it.

## Which film to start from

| Your idea is about | Approved film | Its picture |
|---|---|---|
| Things that run together until something keeps them apart | Lesson 1, the new one | The page is a fridge door and the words are magnets: two notices snap together and read as one, until a pair of tag magnets makes the first spring free onto its own line |
| Something missing or broken | Lesson 3 | The heading's light floods the page until a golden slash shuts it off |
| Parts that belong to parts | Lesson 4 | The page hangs together like a mobile: pull one part, and only what belongs to it moves |
| Choosing the few that matter | Lesson 5 | Visitors walk past a warning; then a stage light picks out the marked words |
| What joins to what | Lesson 6 | Arcs of light join each opening tag to its closing tag |
| How something sounds or reads | Lesson 7 | The voice is a row of bars, and the stressed word jumps |
| Turning a mess into order | Lesson 9 | One sentence too long for the screen drops into rows |
| Steps and order | Lesson 10 | Soup is poured before there is a bowl |
| Finding the odd one out | Lesson 11 | A light runs down the list and skips what is not an item |
| Something inside something | Lesson 12 | An item is a toolbox that opens |
| Joining two places | Lesson 14 | A zip line over a gap, from the garden to the seed swap |
| Something that never ends | Lesson 15 | A glass lamp tube with one cap missing sucks the rest of the page in |
| Near against far | Lesson 16 | Two rooms with a door between them; the wrong link sends people off by rocket |
| Words that do not say enough | Lesson 17 | A signpost at night whose two arms say the same, and a visitor lands in the soup |
| One thing that should be several | Lesson 22 | The address is one long loaf, and the tag is a knife that chops it into lines |
| Something that has to be fetched from somewhere else | Lesson 23 | The browser is a dog: it reads a file's name on the wall, runs to the storeroom past the wrong boxes, and hangs the right picture where the tag was |
| Something one person gets and another does not | Lesson 24 | The page as a blind visitor hears it: a dark screen with file names, until each spoken word lights a lantern |
| Something that should say nothing | Lesson 25 | Megaphones on lines of leaves shout a file name between the jobs until night falls; with empty quote marks they blow empty bubbles |
| Something that arrives late and needs room | Lesson 26 | The page is a car park from above: a late truck shoves the words down, until two measuring tapes mark out its space |
| Two things that must stay together | Lesson 27 | The page is an airport baggage belt: a name lies loose between two pictures, until a strap with a tag on each end buckles it to its own |
| Something that looks like a way in, and is not | Lesson 28 | The page is a pinball table: visitors roll in as balls and bump into a dead picture, until a link runs round it like a rubber band and throws them where they want to go |
| A whole chapter | Chapter 2 | The yard is the page, and its tangle clears |
| A whole chapter, as one journey | Chapter 3 | Every link is a piece of railway track, and one little train rides them all |
| A whole chapter, as one thing that gets finished | Chapter 4 | The page is a giant pop-up book that lies flat, and each skill makes one part stand up |

Lesson 1's new intro has the newest source (`l1b`). Take its structure, and the picture's parts from the closest film.

## Parts you can reuse

These are functions in the `make.py` of each film. Read one before you use it, because it draws in that film's own scene.

| Film | Parts |
|---|---|
| Lesson 1, the new one (`l1b`) | `kitchen()` a kitchen with a big fridge whose door is the page (colours and name can change, and it reaches outside the frame for the camera), `letters()` coloured fridge letters, `mag()` a notice as a magnet that melts into its neighbour, with words that light up one by one, `tagM()` a tag as a magnet with a blank letter and a slash that grows, `push()` lines of force, `room()` a dining room from day to night, `tick3()` a wall clock, `hotdog()` a dog in a bun |
| Lesson 14 | `banks()` two sides of a gap, `rope()`, `rider()`, `shop()` |
| Lesson 15 | `tube()` and `cap()`, `suck()` words pulled into something |
| Lesson 16 | `site()` two rooms, `door()`, `rocket()`, `planet()`, `along()` a path through timed points, `walk()` |
| Lesson 17 | `arm()` a sign that turns over to a scribble, a blinking gap or words, `post()`, `way()` a dotted path, `dark()` lights off on the left or right, `bowl()`, `stop()` a bus and a clock, `hopTo()` |
| Lesson 22 | `loaf()` and `long()` bread with words on it, cut or whole, `chopper()` a knife whose handle is a tag with a blank name, `van()`, `oven()`, `slice()` a slice of bread with a tag, `cake()` |
| Lesson 23 | `dog()` a dog with a word on its coat that stands, runs, turns its head, lifts its ears and carries things (`bo` how much it bounces), `wall()` a gallery wall, `plaq()` words in a gold frame, `fr()` a picture in a frame, front or back, and `ART` what is in it (lanterns, a teapot, a boat, a tree, flowers, a stick), `bigTag()` a tag of light with two blank names, `store()` with `box()` and `boxF()` a storeroom and its boxes, `averaged()` a real blur, `field()` hills that run past, `pumpkin()`, `camp()`, `hearts()` |
| Lesson 24 | `lan()` a paper lantern, dark or lit, `frame()` a picture frame, `picL()`, `picS()` and `picC()` the pictures of lanterns, a sunset and a cat in a bath, `listener()` a visitor with headphones and a white cane, `reader()` a talking screen reader, `file()`, `sheet()` a page with pictures, `ticket()` words on a gold label, `night()` |
| Lesson 25 | `garden()` a path to walk along, from day to night, `sign()`, `stand()` a line of leaves with a megaphone, `leaf()`, `garland()`, `mega()`, `shout()`, `bubble()` and `blown()`, `quote()` big quote marks, `bench()`, `parrot()`, `say()`, `keyed()` a value through timed points, `smear()` a blur for things that pass at speed |
| Lesson 26 | `lot()` a car park from above, `bus()` a minibus with words on its roof and doors that open, `truck()` a picture on wheels that can be squashed, `bay()`, `cones()`, `tape()` a measuring tape with a gap for its number, `keeper()` the browser as an attendant, `bike()` and `cyc()` somebody with a bicycle, `phone()` a slow phone with a snail, `lantern()`, `boat()`, `buoy()`, `whale()`, `LCAM` and `ZCAM` a far and a near view |
| Lesson 27 | `hall()` an airport hall with a `belt()`, `pic()` a framed picture and `ART` what is in it (flowers, a sunset, lanterns, a big and a small dog), `plate()` words on a stand, `half()` one half of a strap with a tag that has a blank name, `bundle()` a picture and its words with the strap round them, `carousel()` a round belt drawn from its angle, `board()` letters that flip, `garden()` and `shed()`, `dusk()` a sunset at sea, `maker()` a photographer, `camera1()`, `cup()` a trophy, `say()`, `cricket()`, `heart()`, `confetti()`, `duck()`, `cactus()`, `plane()` |
| Lesson 28 | `table()` a pinball table with `peg()`, `flipper()` and a score `board()`, `ball()` a visitor in a clear ball, `path()` timed points with arcs between them, `bumper()` with `photo()` on it and `ART` what is in the photo (soup from above, a tortoise, a bench, a lamp, lanterns, flowers), `band()` a rubber band that dents where it is hit, `tg()` a tag of light with a blank name, `ripple()`, `night()` and `beds()`, `kitchen()`, `track()` a race track, `tort()` a tortoise, `zz()` |
| Lesson 24's recap | In `build24.py`: `thea()` a theatre with a curtain, a dimmer and a mini size, `actor()` anything on two walking legs, `star()` a picture as an actor, `stand()` words as an actor with arms and a hat, `brow()` the browser as an actor with a megaphone, `beam()` a spotlight, `crowd()`, `plate()`, `speech()`, `waves()`, `weed()`, `conf()` confetti, `go()` a walk through timed points |
| Lesson 25's recap | In `build25.py`: `arena()` a show-jumping arena at night, whole screen or in a frame, `horse()` the screen reader as a horse with a talking screen on its side, `ride()` its way through timed points with jumps, `hedge()` a hedge of leaves with a plate for its tag, `hurdle()` a row of dots that can be knocked down, `board()` a notice on two legs, `easel()` with `picF()` a picture of flowers, `heart()`, `say2()` a speech bubble with its tail in the middle |
| Lesson 26's recap | In `build26.py`: the page as a platform game at night, with `plat()` a platform with words on it, `player()` a visitor in a bike helmet who can run, hang in the air and get a lampshade on the head, `jump()` an arc from place to place, `space()` a kept space drawn as outlined tiles, `wait()` a box with a picture that is still on its way, `framed()` a picture in a frame that can be squeezed, `lampPic()`, `arrow()` a measure with a number, `say()` a shouted word |
| Lesson 27's recap | In `build27.py`: an ice rink at dusk with `rink()` (sky, hills, strings of lamps) and `ICE()` (boards and ice), `skP()` a picture on skates, `skW()` words on skates with a woolly hat and room for a medal, both of which can turn round and show their backs, `pair()` the two hand in hand, `ringF()` a ring of light on the ice that is drawn behind and in front of who stands in it, `tagF()`, `judges()` three people with score cards, `ART` what is in the picture (flowers, a sunset, a round tree), `snow()` |
| Lesson 28's recap | In `build28.py`: an old mansion at night with `hall()` (wallpaper, carpet, a cat's portrait whose eyes move, a window with a moon) and `sconce()`, `face()` a picture in a gold frame with `ART` what is in it (soup, a lamp) and `backF()` its back, `swing()` the picture as a door that opens in perspective with `knob()` and `hinge()`, `hole()` what is behind it (`bricks()`, `kitchenR()`, `workR()`) and `hole2()` people who are inside, `linkR()` a line of light that runs round the picture, `armour()` a suit of armour that reads aloud, `bub()` a speech bubble whose words can be covered, `vis()` a visitor with a candle, `WH` three pictures for a thought bubble |
| Lesson 23's recap | In `build23.py`: an amusement arcade with `room()` and `board()` the page as a board that turns over to show another page, a claw machine in two layers, `mBack()` and `mFront()`, with `rail()` and `heap()` the things inside it (`bear()`, `duck()`, `ball()`), `claw()` with `arm()` and a file's name on it, `trip()` one whole trip of the claw from the rail to the page, `pic()` a picture in a frame with `strip()` its file's name, `duster()` a feather duster on a cable with `poof()` its dust, `moth()`, `say2()` a speech bubble |
| Chapter 3 | In `scenes.js`: `cr()` and `pos()` a path and a place on it, `track()`, `train()` with cars that follow the path, `house()`, `spade()`, `seedtray()`, `mono()` a tag in coloured parts, `linkw()` words that become a link |
| Chapter 4 | In `scenes.js`: `CAM` and `cam()` a camera that travels over one big world, `world()` draws in it and `sx()`, `sy()` give the place on the screen, `book()` a book that falls, opens and lies on the ground, `stand()` anything that folds up out of a page, `flat()` words that lie on it, `card()` a picture with a white edge, `desk()`, `street()`, `camping()` and `light()` four lamps (the last a lighthouse on wheels), `bikePic()`, `lanPic()`, `address()` a paper strip that folds at each tag, `dot()` a dot with a mouth, `strap()` a band that runs round something, `people()` visitors with timed places who walk, tumble and get up |

A `make.py` reads parts out of other films' `film.html`, so those work folders must be there too: `l16` for lesson 17, `l20` for lessons 22 to 28, `l24` for lessons 23 and 25 to 28, `l27` for lessons 23 and 28, `l20`, `l22`, `l23`, `l24` and `l27` for `l1b`, `l7`, `l10`, `l11` and `l12` for lessons 14 to 16, `c1`, `c2` and `l11` for chapter 3, and `c1` and `c3` for chapter 4.

## What every film has

- **The picture fills the frame.** Words are huge, tags glow, things move through the whole screen. Dark blue ground, one bright idea at a time.
- **A small code window in the bottom right corner** types the real code as the picture shows it. It is never bigger than it is in the approved films, and it is valid HTML unless the film is about the mistake. A gap the lesson asks about stays blank there.
- **Fixed colours:** tags coral, the slash gold, right green, wrong red. Alto is amber, Orb pink, Shard cyan, Joe white.
- **Faces for about a second.** A coloured panel slams in, the face keeps moving, and it flies off. Never let one rest: held longer, "the stare appears". Use the four pictures in the work folder.
- **Everyday things** drawn in flat, bright shapes: soup, a wheel, a bird bath, a tent. The visitors are simple round figures.
- **A light touch.** Something goes a little wrong for somebody, because of the code: the bird bath stays dry, the soup hits the table.

## Energy

- A new thing happens every one to three seconds. Nothing is still for longer than about two.
- Things arrive with a slam, a bounce or a burst, and leave quickly. No slow fades from slide to slide.
- One loud moment in the middle, on the word that explains the idea. The rest builds to it.
- Every big movement has its own sound: a whoosh on the way in, a kick or slam as it lands, a pop for each small thing, ticks while code is typed.
- Music runs at 112 beats a minute, bright and light, and dips under the voice. `score.mjs` and the mix scripts do this: do not change their levels.

## The voice

The narrator is Kokoro `af_heart` at speed 0.95, the same in every film. She explains. A character never explains HTML in a film.

- Talk to one person: short sentences, everyday words, a question now and then.
- Say the problem as a story about a person, not as a rule. "So two people started with the glue. The hole? They had not even looked for it."
- Do not read symbols aloud. Say "the slash" or "a pair of tags", and show the thing as the word is said.
- Kokoro runs short sentences together and hardly lifts a question. Record such a line as its own clip and set the pause yourself.
- Listen for words that sound like others in the film's own world: "in a pair" became "in a pear" in a film full of food. Say it another way.
- It cannot lean on a word: capitals do nothing, and it reads asterisks aloud. `kit/stress.py` raises one word after recording.
- Never use Alto's own voice here: it costs credits, and it belongs to the lesson.

## What the owner turned down

| Tried | What they said or chose instead |
|---|---|
| Alto standing as a host in a kitchen | "Not what I want": use the characters' pictures |
| Faces that stay on screen | "The stare appears": close-ups of about a second |
| Code beside the page, or anything like a lesson screen | "It looks like you are redesigning the lesson interface" |
| A history told by dates | "Not very interesting": a person who wants something, and one moment in depth |
| "Ready? Let's go!" in one breath | "Sounds terrible": two clips with a pause, already in the kit |
| A puzzle inside an intro | Puzzles belong at the end, in the recap |

## Traps in the tools

- The shared `kit/kit.js` colours the tags `p`, `h1` to `h6`, `strong`, `em`, `ul`, `ol` and `li` in the code window, without attributes. Lessons 14 to 17 each have their own `kit/kit.js`, all the same, that also colours `<a href="...">` and makes a run of `_` a blinking gap: copy that one for a film about links. For any other tag, extend `col()` and `tagH()` first, and check that an old film still draws the same.
- `make.py` takes pieces out of earlier films by searching for text in them. Run it from the work folder, and do not edit those films.
- In a film whose times are in `beats.json`, use the names in both the film and `cues.mjs`. A time typed twice will drift.
- In a film made from lesson 14 or later, each scene sets `VO` to its own fade. Without it the round figures stay on after the rest of the scene has gone.
- `kit/voice.sh` finds its result by file name among old runs. Use a new folder name for each film.

## Faults to look for

Each of these was in a film before it was shown, and was found in stills or strips. Look for them in every new one.

| Fault | What put it right |
|---|---|
| Nothing on the stage for a moment between two scenes, or before a face | Start the next thing sooner: about 0.3 s of empty stage already shows |
| Half of the frame empty while something is awaited | Start in the middle, and slide aside when the other thing comes |
| A person hidden behind a sign or a wall | Move their path, or draw them in front |
| Something lying over a face, or a mark over the thing it points at | Move it, and look at the frames around it too |
| Words under a picture that look like a caption, when they belong inside its tag | Bring them in beside the picture, and drop them into the tag |
| A big thing that lands with a slam and covers a word still being read | Let it land smaller, or lower |
| A piece of a thing showing before the thing arrives | Fade every part with its scene |
| A big bright or red thing that slides across the screen, which `flash.py` counts as flashing | Let it stay in place and shake less, and give it a colour that is not red |
| A long row of bright and dark parts that passes at speed, like a train with windows, which `flash.py` counts as flashing | Move it a shorter way, or draw it a few times with small steps between, as a blur, until it stops |
| A walk past signs or leaves at speed, which `flash.py` counts as flashing | Walk in steps: stand still while each sign is read, and blur everything that passes in between |
| The moment that explains the idea gone in a fraction of a second, or under sparkles | Hold it for about a second with nothing over it, and move everything after it later |
| Empty quote marks drawn with a gap, which say a space and not nothing, or as four even bars | Close them up, with a little more room between the two marks than inside each |
| A thing hovering over the code line that the ending is explaining | Put the code at the very top, and make the thing small enough to hang between it and the picture |
| The whole screen shaking on a landing while bright shapes with straight edges fill it, which `flash.py` counts as flashing | Leave that time out of the list in `camera()`, and let only the thing that lands bounce |
| A person hidden behind the thing they push or carry | Put them beside it, and make them taller than it |
| The funny moment over in 0.3 s, because the person goes with everything else | Let the big thing land first, and the person after it |
| Many pictures and words that whirl past, which `flash.py` counts as flashing even at half the speed | A real blur: draw the scene 14 times along its path and average them, as `carousel()` in lesson 27 does, and let it stop before anything must be read |
| Small arrows on a belt that run fast, which flicker | Fade them into one plain band while the belt is fast |
| Two things that tremble before they meet, which `flash.py` counts as flashing | Pull them apart once, slowly, and then let them snap together |
| A scene whose movement was changed, with only some of its frames rendered again, so it jumps in the middle | Render every frame of the scene, and look at the frames where old and new meet |
| A big bright label with words on it that runs across the stage, tilting and bobbing, which `flash.py` counts as flashing | Let only its legs run: keep the label level, and give it a little longer to cross |
| Two values of a tag that change places and run over the attribute name between them | Fade the name and its equals sign out while they pass, one above and one below |
| A tag before the question with only its names covered, when the answer is which value goes where | Cover the whole tag: the order and the place of the values already give the answer |
| A one-word line that the voice says badly | Leave it out: a drawn word and a sound do it |
| People inside rolling balls, who end up upside down | Let them sway from side to side while the ball moves |
| A drawn word that the next thing to move runs over | Put it off the path that comes after it, not only clear of what is there now |
| The same words said several times, which the voice says exactly alike | Change the pitch and length of the later ones with `kit/stress.py` |
| A speech bubble whose tail points away from the speaker | Look at the tail in a still, and turn it |
| A big figure that runs in front of darker ground, whose legs and bounce `flash.py` counts as flashing | Make the ground about as bright as the legs, let the body bounce less, and take a longer stride |
| A figure that turns round in one frame | Squeeze its width to almost nothing and out again over about six frames |
| A question left open, and then a scene that seems to answer it: a bare wall, or the right picture beside the wrong name | Open the next scene with something that belongs to neither answer |
| A file name from the lesson's questions in the code window | Use a name that is in none of them |
| A picture that lands after its word, because the list from `kit/voice.sh` puts a word up to 0.8 s off | Hold the list against the `gaps` line under it: a word cannot lie in a silence, and the last word ends where the last silence starts |
| Four faces that leave together just as the next big word lands with a burst, which `flash.py` counts as flashing | Let the first three leave after a second, and land the word without the burst |
| Dots of a drawn path that run over the words on a sign | Start and end the path clear of the signs, and look at it at full size |
| A camera that travels fast over a bright page with dark pictures on it, which `flash.py` counts as flashing | Give the page an evening colour, pull the camera back in the middle of a long way, and darken the scene a little while it travels fast, as `scenes.js` of chapter 4 does |
| A camera that stops at a point in the middle of its way, so the light pulses | One smooth move from start to end, with the pull back added to it |
| People who jump to a new place in one frame while the camera sees them, or who lie in a heap and stand the next moment | Let them walk there, and get up over a third of a second |
| Lamps with white arms that spin twice in a second, which `flash.py` counts as flashing | One turn is enough |
| A glowing word that touches its neighbour as it lands with a bounce | Do not let it grow past its own size |
| A space drawn before the words below it have moved, so its lines lie over them | Move the words first, and draw the space into the gap |
| Two pairs of bright pictures that change places, which `flash.py` counts as flashing even at half the speed | Let nothing cross: they glide side by side towards the viewer. What counts is how many bright and dark edges pass one spot in a second |
| A bright figure that spins twice in a second and a half, which `flash.py` counts as flashing | One turn with an even ease (`ez()`, not `io()`), and a jump at the end |
| Confetti or a burst over the code line at the top | Clip the confetti below the code, and put the burst on the thing itself |
| Pieces of a big tag piled up at the left, because their class names are also in `kit.css` (`.a` is one) | Give the pieces names that `kit.css` does not have |
| A door that opens towards the viewer, whose near edge grows into the code line at the top | Weaken the perspective (`p=1/(1-z/2700)` in `swing()` of lesson 28's recap), and look at the widest moment |
| A glow drawn over a room and the people in it, which washes them out | Put the glow on the floor in front, and keep it weak |
| A cut from a bright scene to a dark ground on which bright things bounce in, which `flash.py` counts as flashing | Keep the bright ground through the cut, and have the things standing there already |
| A problem made up for the film, when the lesson has its own | Use the lesson's own notices and people, and keep an invented example for the ending |
| A toy that hangs in the air once the picture in front of it is taken away | Let it drop to the floor and bounce (`thud()` in lesson 23's recap), and look at every pile after something leaves it |
| An empty dark screen after "One last question", because the pictures wait for their word | Bring the pictures in as the words leave, and let only their names wait |
| A wrong ending drawn from what a tag ought to do | Try each wrong option in Chrome first: `<img="tree.jpg">` is not a picture tag at all |

After a repair, render only the frames it touches, then score and mix again. Look at the repaired stretch once more.
