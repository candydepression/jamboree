# currant: the look, and how to build it

For Claude Code. Written 2026-12-14 against `candydepression/jamboree` at commit `046f4ef` (Expo SDK 58, React Native 0.88).

This replaces every earlier look document and the old tokens (cobalt ink, pink, Schibsted Grotesk, Fragment Mono, the 16px grid, Archivo). Where this file and an older one disagree about how something **looks**, this file wins. How the product **works** is unchanged: the decisions document and the database still rule there.

Design canvas: https://claude.ai/artifact/JYKUkDNe7AJNscivPCMmJv (tabs "pages" and "rulebook"). It is private to Sido. Everything you need is in this folder.

## What is in this folder

| path | what it is |
| --- | --- |
| `CURRANT-LOOK.md` | this file |
| `pages/` | all 49 pages as pictures, 390 x 844 at 2x. **These are what "done" looks like.** |
| `rulebook/` | the 8 rulebook boards as pictures |
| `code/ui/tokens.ts` | colours, type, grid. Ready to use |
| `code/ui/paper.tsx` | `Paper`, `Grid`, `Grain`, `Txt`, `Box`, `OnMark`. Ready to use |
| `code/starter-check-390.jpg` | those components running in your app's web build |
| `assets/paper/` | `grain` (1x, 2x, 3x) and `party`, the "we're on" cloud (1x, 2x) |
| `assets/neighborhoods.json` | outlines for the 30 areas in `public.areas`, plus the rest of Seattle as background |

**Tested:** the starter code was run in this repo's web build at 360, 375, 390, 393, 402, 412 and 430 wide. Every box landed within 0.15px of a grid line. **Not tested:** a real iPhone or Android phone. Check there first.

## How to work

1. Copy this folder to `docs/look/`, the `code/ui` files over `src/currant/ui/`, and `assets/paper` to `assets/paper`.
2. Add a short pointer in `CLAUDE.md`: "All UI follows docs/look/CURRANT-LOOK.md. Never set a colour, size or font in a screen."
3. Build in the order under "Build order". One pull request per step. Stop after steps 1 and 2 and show Sido on his own phone before going on.
4. For each page: look at its picture, build it, take a screenshot at 390 x 844, compare the two side by side, then run "The test" at the bottom.
5. If a page needs something this file does not have, do not invent a one-off. Stop and ask Sido, then add it here.
6. Names, times, places and addresses in the pictures are made up. Never ship them, and never show a fact the app does not have.

## The idea

At an open jam there is a sheet of paper with slots. A full slot is someone who is in. An empty slot is for you. Every screen is that sheet: ruled boxes drawn on graph paper, in one ink, with one colour that means a jam is on.

When two rules pull against each other: readable beats consistent, consistent beats good-looking.

## The grid

Everything is measured in **u**.

- `u = screen width / 30`, rounded **down** to a whole device pixel. `gridFor()` does this. On a 390 phone, u is 13.
- Across: about 1u margin, 28u of content, about 1u margin. The margins take the odd pixels left over, so always use `left` from `useGrid()`, never `u`, for the side margin.
- 28u is seven columns of 4u, because the app shows seven days.
- Heights, gaps and padding are whole numbers of u. The usual gap between blocks is 2u.
- A faint line every 1u. A stronger line every 2u: across, starting at the left margin; down, starting at the top of the paper.
- **Blocks start on a stronger line** (an even number of u from the top). This is what keeps words between the lines instead of on them.

**Boxes.** A box that covers w x h cells is `w*u + 1` by `h*u + 1`, and hangs 1 over the box to its right and below. That way neighbours share one 1px edge, and the edge sits on the grid line. `Box` does this. So:

- The parent of a row or column of boxes must have its size set in u (for example `height: 4 * u`). Do not let the extra 1px add up.
- The thick edge (3px) is drawn inside the box. It never changes the box's size.
- Text inside a box starts 1u from its left edge and, in boxes 4u or taller, 1u from its top.

**Phone sizes.**

| width | u | one day cell |
| --- | --- | --- |
| 360 | 12 | 48 |
| 375 | 12.5 | 50 |
| 390, 393 | 13 | 52 |
| 402 | 13.33 | 53.3 |
| 412 | 13.71 | 54.9 |
| 430 | 14.33 | 57.3 |

**Safe areas.** The paper runs under the status bar, all the way to the top. The top bar sits at `nextLine(insets.top, u)`, the first stronger line below the safe area. Bottom buttons sit 3u above the bottom of the screen, or just above the bottom inset if that is larger.

**Scrolling.** The paper is inside the `ScrollView` and scrolls with the content, so boxes never slide off their lines. Give it a minimum height of the screen. The bottom buttons stay put on their own piece of `Paper`, with 2u of paper above them.

**Large text.** Let text scale. Boxes use `minHeight` and grow. Round the new height up to the next 2u so the page below stays on its lines. Words wrap. Never cut with "…". Cap only the 78 size, at about 1.3 times.

## The paper

Four layers, bottom to top: cream, grid, grain, then words and boxes.

| surface | what it has |
| --- | --- |
| the page | cream + grid + grain |
| empty boxes, fields, notices, sheets | cream + grain, **no grid inside** |
| full boxes (pale sage) | flat colour |
| every button | flat colour, **never grain** |
| words | flat colour, **never grain**, and never a pale patch behind them |
| mauve boxes and marks | mauve + grain |
| the top of a jam that is on | mauve + cream grid + grain |
| the "we're on" page | `party` picture + cream grid + grain. Nowhere else |

Exact values are in `tokens.ts`: lines at 6% and 8% sage on cream, 5% and 9% cream on mauve.

Two traps, both already handled in `Grain`:

- React Native shrinks a repeating image that is bigger than its view, so grain inside a small box would come out finer. The image has a minimum size and the box crops it.
- The web build needs a 1x file next to the 2x and 3x ones, or it asks for a file that is not there.

If many grain layers make long lists slow on an older Android phone, drop the grain inside list boxes first. Keep it on the page.

## Type

One family: **Radio Canada Big**, from `@expo-google-fonts/radio-canada-big`. Load `RadioCanadaBig_400Regular` and `RadioCanadaBig_600SemiBold` only. Remove the Schibsted Grotesk and Fragment Mono packages once nothing uses them.

| kind | size | line | weight | spacing | used for |
| --- | --- | --- | --- | --- | --- |
| `big` | 78 | 6u | 600 | -3.12 | the one big thing: a jam's time, a deadline, "tonight", "we're on", the name on sign-up. One per screen |
| `title` | 34 | 3u | 600 | -0.68 | the name of the page, a form question, a sheet's question. In a list, the time |
| `text` | 17 | 2u | 400 | 0 | everything you read |
| `bold` | 17 | 2u | 600 | 0 | the answer: a name that is in, a button, the first words of bad news |
| `small` | 14 | 2u | 400 | 0 | facts beside the main one. One line only |

- Sizes do not change with the phone. Line heights do, because they are in u.
- A one-line title sits in a block 4u tall. A two-line title sits in 6u.
- A big word that is one long word ("wednesday" on a 360 phone) shrinks to fit 28u rather than run off the page. Words that can wrap keep full size. (Added in the build; not yet OK'd by Sido.)
- `big` moves 3px left so its edge lines up with the small text.
- If a jam's name does not fit on one line, it wraps to a second.
- No italics, no third weight, no second font, no all-caps, nothing centred.

## Colour

| name | hex | job | contrast |
| --- | --- | --- | --- |
| cream | `#f2eddb` | the paper, an open spot, words on mauve | |
| sage | `#2f5a44` | words, edges, the main button | 6.7:1 on cream |
| soft sage | `#4b6353` | small facts, placeholders, a button you cannot use. On cream only | 5.6:1 on cream |
| pale sage | `#bccbb0` | full: a person or a jam is there | sage on it 4.6:1 |
| mauve | `#7e4a6e` | a jam that is on, right now. Nothing else | cream on it 5.8:1 |

- No red and no other colours. Errors and deleting are said in words.
- Never put soft sage on pale sage.
- Dark mode follows the phone's setting. See "Dark mode (night paper)" just below.

### Dark mode (night paper)

Picked by Sido, 2026-12-14 (sample A). Board: `rulebook/9-Dark.png`. Pages: `dark/`.

#### The rule
Dark mode follows the phone's setting (`userInterfaceStyle: "automatic"`). Grid, grain, type, the six marks, every size and every layout stay the same. Only colours swap, one swap per job. Screens never set a colour: they read the theme (`useColor()` from tokens), so light and dark can't drift.

#### Tokens
| job | light | dark |
| --- | --- | --- |
| paper (page, open spot, empty box) | cream `#f2eddb` | night paper `#151411` |
| ink (words, edges, thick edge) | sage `#2f5a44` | cream ink `#ebe4cf` |
| soft (small facts, placeholders, can't-use button) | soft sage `#4b6353` | soft cream `#a59f8b` |
| full (taken) | pale sage `#bccbb0` | dark sage `#34403a` |
| on | mauve `#7e4a6e` | night mauve `#8a5480` |
| words on mauve | cream `#f2eddb` | `#f6efdc` |
| main button | sage fill, cream words | cream ink fill, night paper words |
| second button, tag | cream fill, sage edge | night paper fill, cream ink edge |
| pressed | empty→pale sage, full→cream, main→soft sage | empty→dark sage, full→night paper, main→soft cream |
| grid lines on paper | sage 6% / 8% | cream ink `rgba(235,228,207,0.045)` / `0.07` |
| grid lines on mauve | cream 5% / 9% | same |
| hatching | 1px sage, 45°, 6px apart | 1px cream ink at 40%, 45°, 6px apart |
| sheet backdrop | page under cream at 86% | page under night paper at 86% |
| grain | page, empty boxes, fields, notices, sheets, mauve | same places, at 60% strength (Sido, 2026-12-14 10:54 PM PT: "too grainy"; 10:59 PM: keep it on the boxes) |
| party cloud | as drawn | same file, grain on top as on mauve |
| status bar / splash | dark icons / cream | light icons / `#151411` |

Contrast (WCAG): ink on paper 14.5:1, soft on paper 7.0:1, ink on full 8.5:1, words on mauve 5.0:1, mauve vs paper 3.2:1, night paper on soft cream (pressed main) 7.0:1.

#### Rules that change at night
- The main button flips to a light fill with dark words. Everything on mauve stays light.
- Never soft cream on dark sage (4.1:1). Same rule as soft sage on pale sage.
- The map keeps its light street style until a dark map style is drawn and approved. Do not invent one.
- No other new colours.

#### Grain at night (2026-12-14, 10:54 and 10:59 PM PT)
In dark mode only, the grain layer is at opacity 0.6. It stays everywhere it is in light mode: page, empty boxes, fields, notices, sheets and mauve. Sido tried flat boxes at night and wanted the grain back on them. Light mode is unchanged.
- Built: `grain` in the palette (1 light, 0.6 dark). `grainOnBoxes` is true in both, and `<Grain box />` marks the grain inside boxes in case that changes again.

#### Build notes
- Built: `palette.light` and `palette.dark` in `src/currant/ui/tokens.ts`, same keys by job (paper, ink, soft, full, on, onText, mainFill, mainText, hatch, grid, backdrop); `useColor()` picks by `useColorScheme()`.
- `app.json`: `userInterfaceStyle` -> `automatic`; splash/Android dark background `#151411` (today it is `#0A0A09` from the old look). The old `src/ui/theme.ts` dark palette is legacy: don't reuse its colours.
- Screenshot every built page in both schemes at 390 x 844 and compare with the canvas.


## Logo: "the dot"

Picked by Sido, 2026-12-14, 11:03 PM PT (round 3, "3a the dot"). Board: https://claude.ai/artifact/JYKUkDNe7AJNscivPCMmJv#page-logo . Files: `logo/` (LOGO.md, icons, splash, wordmark).

- **Wordmark:** a solid mauve dot, then "currant" in Inter Tight 600, lowercase, letter-spacing -0.045em. Dot = 0.52 x the font size, gap to the "c" = 0.16 x, the dot's bottom on the baseline. Light: sage word, mauve dot. Dark: cream ink word, night mauve dot. Built as `Wordmark` in `parts.tsx` and used in the home top bar at 22. Inter Tight (`InterTight_600SemiBold`) is for the wordmark only. All other text stays Radio Canada Big.
- **App icon:** a mauve dot (42% of the tile) centred on cream, flat, no grain. Dark (iOS): night paper with a night mauve dot. Android adaptive: the dot on `#f2eddb`.
- **Splash:** the dot on cream, or on night paper in dark.
- The dot is mauve, which in the app means "on". The logo is the one place mauve shows without the word "on", a brand exception Sido accepted by picking it.

## The six marks

| mark | means | never |
| --- | --- | --- |
| empty box | open: a spot nobody has, a step not reached, a field not filled in, a day with no jams | an empty box just for looks |
| full box (pale sage) | taken: a person in a spot, a finished step, a day with jams | emphasis, grouping |
| hatched | not happening: a skipped date, a fizzled or closed jam, a button you cannot use yet | behind words |
| solid sage | the main button | two on one screen, a header, a chosen item |
| mauve | on, right now | an accent, an error, a badge |
| thick edge | you: the day you chose, the step you are at, the field you are typing in, your own spot, your pick | decoration |

Hatching: 1px sage lines at 45 degrees, 6px apart, on cream.

**On is always mauve.** Sido's rule: anything that is on right now is highlighted in mauve.

- Wherever the app says a jam is on, those words sit on mauve with cream text, even in the middle of a line: "3 jams. [1 is on]". Use `OnMark`.
- In a list, the time box turns mauve and says "on". On the map, the label and the neighborhood do. On its own page, the whole top does. In the steps, the last box does.
- Mauve always comes with the word "on". Sage and mauve are almost equally dark, so colour alone is not enough.
- **No sage on mauve, anywhere** (Sido, 2026-12-14 11:13 PM PT). Every word, link, underline and edge on a mauve surface is cream (`onText`), including the back link over the mauve top of a jam that is on (`TopBar on`) and a box's own edge when it is mauve.
- Not mauve: the "on" step before it is true, the "we're on" button, a day in the week strip.
- Because "on" is reserved, do not use it loosely. Write "you play keys", not "you're on keys".

**Underline = tap.** A small action is an underlined word beside the thing it changes. A person's name inside a sentence is underlined too, and opens them. Nothing else is underlined. No arrows, icons or pills. Whole rows, days and boxes with a name in them are tappable without an underline.

## The parts

Build each as one component in `src/currant/ui/parts.tsx`. Screens only arrange them. Sizes are in u, width x height.

| part | size | how it is built |
| --- | --- | --- |
| `TopBar` | 28 x 2 | left: back, as an underlined word for where it goes ("home", "jam"). right: one underlined action, or the step count ("2 of 5") in soft sage. Home has the wordmark (see "Logo") instead of back |
| `Big` | 28 x 6 | the big thing. On a jam that is on, "on" in `title` sits at the far right |
| `Name` | 28 x 4 | `title` |
| `Line` | 28 x 2 per line | `text` |
| `Week` | boxes of 8 x 6, swipes sideways | full day name in `small` ("today" first, then "tuesday"; never "tue"), date under it. Snaps to a box. Days with jams are full with a bold date. The chosen day has the thick edge (Sido, 2026-12-14) |
| `CountLine` | 28 x 2 | "3 jams.", then `OnMark` "1 is on" if any, then one underlined switch at the right |
| `JamRow` | 28 x 8 | time in `title` in the left 8u; name in `bold`, area in `small` soft sage, then two small boxes (2u tall): "3 in" (3u wide, full) and what it needs (9 or 10u, empty). On: the time box is mauve with "on" under the time. Yours: thick edge. Fizzled or closed: name struck through, a hatched box in place of the two |
| `Steps` | three equal boxes across 28u x 5 (122/122/123 at 390) | number (`small`) over the label. Now: thick edge, bold, "1 forming" / "2 finding place". Done: full, the check goes next to the number ("1 ✓" over "formed", "2 ✓" over "place found") so the label fits one line. Not yet: soft, "3 on". Forming is done at 2 players. Once the jam is on: no steps, the mauve top says it (Sido, 2026-12-14) |
| `Spot` | 8 + 20 x 4 | instrument left, who right. A person: full, bold. Open: empty, says "open", with "invite" at the right once you are in. You: full with the thick edge, says "you". Listeners: "listening" on the left |
| `Fact` | 8 + 20 x 4 | same shape as `Spot`, nothing filled |
| `DateRow` | 8 + 20 x 6 | day and date left. Right: "4 in" (full), "shows up dec 15" (empty), or "skipped" (8u) next to a hatched box (12u) |
| `Message` | 8 + 20 x 4 or more | name in bold left, words right. Grows 2u per line |
| `Notice` | 28 x 4 or more | bad news. First words bold and they say it. Plain empty box, no colour |
| `Row` | 28 x 4, or 6 with a second line | second line in `text`, soft sage. Optional underlined action at the right |
| `PickRow` | same as `Row` | the picked one has the thick edge and bold |
| `Field` | 28 x 6 (8 for two lines) | label in `small` soft sage inside the box, words under it. Focus is the thick edge. Error goes under the box, first words bold |
| `ThreeWay` | 16 + 4 + 4 + 4 x 4 | push settings: name, then ping, quiet, off |
| `Main` | 28 x 4, or 16 in a pair | solid sage, cream bold text, left aligned. On the "we're on" page: cream with sage text |
| `Pair` | 12 + 16 x 4 | second (cream, sage edge) left, main right. If a label does not fit, stack them full width with main at the bottom |
| `NotYet` | 12 + 16 x 4 | label in soft sage, a hatched box beside it, and the reason as a `Line` just above |
| `MapLabel` | as wide as its words | paper box, 1px ink edge, time in bold over the need in `small`. On: mauve fill, cream words, mauve edge. Yours: thick edge. A new day's labels rise 6px and fade in, 40ms apart |
| `Sheet` | full width | slides up over the page. Page behind fades under cream at 86%. 1px sage line on top, 2u padding, cream + grain. A question, one sentence, then buttons in the usual place. No handle, no round corners |

**Pressed:** an empty box or second button turns pale sage, a full box turns cream, the main button turns soft sage. No fading, no scaling.
**Busy:** the main button keeps its size and says what is happening ("sending"). No spinner.

## How a page goes together

Same order every time. Skip what you do not need, never reorder. From a page's top on a 390 phone:

| from the top | what | height |
| --- | --- | --- |
| 4u | top bar | 2u |
| 8u | the big thing | 6u |
| 14u | name, then the line that places it | 4u + 2u |
| 22u | status: what happens next | 2u per line |
| +2u | steps | 4u |
| +2u | lineup, fields or list | 4u a row |
| 3u above the bottom | buttons | 4u |

Pages without a big thing (lists, forms, settings) put the name or question at 8u. On a jam that is on, the top 14u is mauve, the name starts at 16u, and the steps go away.

## The pages

In the pictures, open `pages/` at the number. Routes are suggestions; `/home`, `/find`, `/menu`, `/make`, `/jam/[id]` and `/sign-up/*` exist already. Data names are from `src/currant/api.ts`, `jam.ts` and `home.ts`.

| # | page | picture | route | data | notes |
| --- | --- | --- | --- | --- | --- |
| 1 | sign-up, phone | `pages/01-SignUp.jpg` | `/sign-up/phone` | `sendCode` | Keep the test-build sign-in that is there now, as plain rows under the text. |
| 2 | sign-up, wrong code | `pages/02-SignUpCode.jpg` | `/sign-up/code` | auth.ts | The drawing shows the wrong-code state. The normal state is the same without the error line. The error goes under the field. |
| 3 | sign-up, name | `pages/03-SignUpName.jpg` | `/sign-up/name` | `saveNameAndYear` | Birth year is optional and private. |
| 4 | home | `pages/04-Home.jpg` | `/home` | `mapJams(7)`, `week()`, `map_jams.friends` | **Opens on the map** (Sido, 2026-12-14). Order: top bar, big word ("tonight", "tomorrow", then the full day name), week, friends line, count line with the switch, then ONE content box (28u x 26u), then the buttons. The switch ("see the list" / "see the map") changes only what is inside that box, with a 0.2s cross-fade; nothing above or below moves. The friends line comes from `friends`; leave it out if empty. "1 is on" counts jams with status `on`; leave it out at zero. |
| 5 | home, the map, once you’re in a jam | `pages/05-HomeMap.jpg` | `/home` | `mapJams` | Superseded by 4: the map is the street map (MapLibre + OpenFreeMap, the prototype's style), and your own jam is marked by the thick edge on its label or row. No separate "your jam" box, so nothing moves. |
| 6 | find a jam | `pages/06-Find.jpg` | `/find` | `mapJams(7)` | Grouped by day, in time order. Skip days with nothing. Your own jam gets the thick edge. |
| 7 | home, nothing tonight | `pages/07-HomeEmpty.jpg` | `/home` | `week()`, `hiddenJamCount` | Say which days do have jams. |
| 8 | home, loading | `pages/08-HomeLoading.jpg` | `/home` | none | Empty boxes in the same places. No spinner. |
| 9 | home, no internet | `pages/09-HomeOffline.jpg` | `/home` | last good result | Keep showing the last data, with the time it is from. Retry quietly. |
| 10 | jam, you’re not in yet | `pages/10-JamNotIn.jpg` | `/jam/[id]` | `jamPage`, `tracker()`, `openSpots()` | `fizzles_at` gives the fizzle time. Listeners cannot join until the jam is on. |
| 11 | already in another jam | `pages/11-SwitchJam.jpg` | `/jam/[id]` | `joinJam({switchFromBusy:true})` | Shown when joining fails because the times overlap. |
| 12 | what are you bringing? | `pages/12-Bringing.jpg` | `/jam/[id]/join` | `joinJam` | Open spots first, then "something else", which opens the instrument list. |
| 13 | jam, you’re in | `pages/13-JamIn.jpg` | `/jam/[id]` | `jamPage`, `leaveJam` | Leave is one tap, no confirm. "invite" on an open spot only shows once you are in. |
| 14 | invite someone | `pages/14-Invite.jpg` | `/jam/[id]/invite` | `invitePerson`, invite link | Friends who play that instrument first, then the rest. "send them a link" opens the phone's share sheet; hide it if the jam does not allow joining from a link. |
| 15 | jam, the place fell through | `pages/15-PlacePulled.jpg` | `/jam/[id]` | event `place_pulled` | The notice sits above the steps. The address locks again. |
| 16 | we’re on | `pages/16-WereOn.jpg` | `/jam/[id]/on` | `jamPage`, `getAddress` | Full screen, once per person per jam, then never again. The only page that uses the cloud. |
| 17 | jam, it’s on and you’re in | `pages/17-JamOn.jpg` | `/jam/[id]` | `getAddress` | Address, then house rules. "get directions" opens the phone's maps app. |
| 18 | jam, it’s on and you can listen | `pages/18-JamListen.jpg` | `/jam/[id]` | `joinJam(role:listener)` | If there are still player spots, show two buttons: "come listen" and "i'm down to play" as main. |
| 19 | jam, it’s on and full | `pages/19-JamFull.jpg` | `/jam/[id]` | place limits | No waitlist. |
| 20 | you were removed | `pages/20-Removed.jpg` | `/jam/[id]` | `jamPage` returns `removed` | Plain, no reason given. |
| 21 | chat | `pages/21-Chat.jpg` | `/jam/[id]/chat` | `chat`, `sendMessage` | Newest at the bottom, live. People's words as typed. |
| 22 | make a jam, start or offer | `pages/22-MakeStart.jpg` | `/make` | none | Two rows, no main button: each row is the choice. |
| 23 | make a jam, name | `pages/23-MakeName.jpg` | `/make/name` | draft | The draft is kept on the phone until posted. |
| 24 | make a jam, when | `pages/24-MakeWhen.jpg` | `/make/when` | draft | Day and times open the phone's own pickers. Start is required. |
| 25 | make a jam, repeats | `pages/25-Repeats.jpg` | `/make/when` | **no database yet** | Choices are worked out from the chosen day. |
| 26 | make a jam, who | `pages/26-MakeWho.jpg` | `/make/who` | `instruments` | Your own instrument is the first row. |
| 27 | make a jam, where | `pages/27-MakeWhere.jpg` | `/make/where` | `myPlaces`, `areaNear`, `areas` | Ask for location here the first time, with one line on why. If refused, pick a neighborhood from a list. |
| 28 | make a jam, check | `pages/28-MakeCheck.jpg` | `/make/check` | `createJam` | Each line opens its step. "who sees it" maps to `openToEveryone`, "link" to `inviteOpen`. A jam at a home can never be public. |
| 29 | your jam, pick a place | `pages/29-PickPlace.jpg` | `/jam/[id]` | `offers`, `setPlace` | Only the starter sees "pick". "we're on" is hatched until there is a place. |
| 30 | your jam, ready | `pages/30-PlaceSet.jpg` | `/jam/[id]` | `goOn` | "we're on" just goes, no confirm. It is a sage button: not mauve until it is true. |
| 31 | your jam, about to fizzle | `pages/31-Fizzle.jpg` | `/jam/[id]` | `giveMoreTime` | From 15 minutes before it fizzles. The big number is the deadline. +30 minutes each time. |
| 32 | close a jam, confirm | `pages/32-CloseJam.jpg` | `/jam/[id]` | `closeJam` | Sheet. Long labels, so the buttons stack. |
| 33 | offer my place, which jam | `pages/33-OfferPlace.jpg` | `/offer` | `mapJams` where `has_place` is false |  |
| 34 | offer my place, confirm | `pages/34-OfferConfirm.jpg` | `/offer/[jam]` | `offerPlace` | If they have no places yet, go to "add a place" first. |
| 35 | your place is offered | `pages/35-Offered.jpg` | `/jam/[id]` | `takeBackPlace` | The host's view of the same jam page. |
| 36 | edit a jam | `pages/36-EditJam.jpg` | `/jam/[id]/edit` | `editJam` | Same layout as the check page. |
| 37 | your jam, still going? | `pages/37-StillGoing.jpg` | `/jam/[id]` | `stillGoing` | From the push at the end time, for the starter and the host. There is no "end" button. |
| 38 | series, for the organizer | `pages/38-Series.jpg` | `/series/[id]` | **no database yet** | Dates show up for others 7 days ahead. |
| 39 | edit a date, this one or all | `pages/39-EditSeries.jpg` | `/series/[id]` | **no database yet** |  |
| 40 | skip a date, confirm | `pages/40-SkipDate.jpg` | `/series/[id]` | **no database yet** |  |
| 41 | stop repeating, confirm | `pages/41-StopSeries.jpg` | `/series/[id]` | **no database yet** |  |
| 42 | menu | `pages/42-Menu.jpg` | `/menu` | `signOut` | "1 new" only when there is a friend request. |
| 43 | friends | `pages/43-Friends.jpg` | `/friends` | `acceptFriend`, `friendSuggestions` | Requests first. |
| 44 | a friend’s profile | `pages/44-Profile.jpg` | `/person/[id]` | profiles; **together, hosted, both know have no query yet** | Leave out any line with nothing in it. "more" holds block and report. |
| 45 | my profile | `pages/45-MyProfile.jpg` | `/me` | profiles | Photo is not in release 1. |
| 46 | my places | `pages/46-MyPlaces.jpg` | `/places` | `myPlaces` |  |
| 47 | add a place | `pages/47-AddPlace.jpg` | `/places/edit` | `saveMyPlace` | House rules are kept as separate keys in the database (shoes, parking, pets, kids, noise, gear). One box is fine to start: save it under one key. |
| 48 | push settings | `pages/48-Pushes.jpg` | `/pushes` | push settings | Every push can be turned off. |
| 49 | delete my account, confirm | `pages/49-DeleteAccount.jpg` | `/menu` | `supabase/functions/delete-account`, **not called by the app yet** | Sheet. |

Every page also needs its loading, empty, offline and error versions. Follow 7, 8 and 9. For an error that stops the page: a `Notice` at the top saying what went wrong and the way out, with "try again" underlined under it.

## Words

- All app text is lowercase. People's own words (names, jam names, notes, chat) stay exactly as typed. Do not use `textTransform`.
- Buttons start with a verb. Exceptions: "i'm down to play" and "we're on".
- Say what happens and when: "it fizzles at 8:30".
- Errors say what went wrong, then the way out: "that code didn't work. check the text, or get a new one."
- An action keeps its name: "skip this date" on the button, "skipped" after.
- Use commas, not middle dots. `home.ts` joins with " · " today: change that.
- No "please", "oops" or "successfully", no exclamation marks, no emoji.
- Times look like `8:00` in lists, titles and sentences, and `8:00 pm` in a field. `shortTime` gives `8 pm` today, so add a new function for this. Morning jams need "am" somewhere: put it on the line under the name.

## Behaviour

- One main action per page, at the bottom.
- Confirm only what cannot be undone: closing a jam, skipping a date, stopping a series, removing someone, deleting an account. Leaving as a player is one tap. The starter leaving closes the jam, so that one does need the close sheet.
- Anything you tap is at least 4u tall. Give underlined words `hitSlop` so they reach 44.
- Nothing jumps when data arrives.
- Motion only answers a tap. "We're on" is the exception. Until Sido picks an animation: a plain fade, or nothing if `AccessibilityInfo.isReduceMotionEnabled()` is true.
- Pages use the phone's own stack motion: iOS push with swipe-back, Android's own back. Sheets rise from the bottom. Presses change colour at once. Reduced motion: fades only. Prototype timings for reference: push 0.4s, back 0.35s, sheet 0.42s, curve cubic-bezier(.32,.72,0,1).
- Screen readers: every tappable thing has a label that makes sense alone ("drums, maya" not "maya"; "bass, open, invite someone"). Chosen days, steps and picks set `accessibilityState.selected`. Grid, grain and hatching are hidden from them.

## What the code and database do not have yet

Found by reading the repo. Check before building on them.

1. **Series: nothing in the database.** Pages 25 and 38 to 41 cannot work until there are tables and functions. Build everything else first. Until then, leave "repeats" out of the form.
2. **How many listener spots are left** is not in `map_jams`. The list and map need it ("2 listener spots"). Without it, show "come listen".
3. **Profile counts** (jams together, jams hosted, friends in common): no query found.
4. **Delete account**: the function `delete-account` exists, but nothing in `src/currant` calls it. Check that it closes the person's jams and sends the pushes, since it was written before this version of the database.
5. **A home can never be public**: decided, but no check for it turned up in the migrations. Confirm, and add one.
6. **The README and `app.json`** still say OneTwoThreeFour. The app name, splash and icon need currant's own. The logo is decided (see "Logo"). The display name is now currant; the slug, bundle id and package still say onetwothreefour.

## The map

The app has a working MapLibre street map. The new drawing is different: flat neighborhood shapes, filled when a jam is there, mauve when one is on. It never shows more than a rough area, which is the privacy rule anyway.

- **Decided (Sido, 2026-12-14): the street map**, MapLibre + OpenFreeMap with the home prototype's style (cream land, `#d9dfc9` water, sage roads in three strengths, soft sage area names). It stays light in dark mode until a dark map is drawn. The neighborhood drawing below is not being built.
- If he says yes, use `assets/neighborhoods.json` with `react-native-svg`: draw `background` and `areas` as 1px sage outlines, fill an area by matching its `name` to `map_jams.area`. It starts on the area with the most jams, and pans and zooms inside its box.
- The outlines come from a public GitHub dataset. **Its licence was not checked.** Confirm it, or redraw them, before launch.
- The drawing does not show the difference between a friend's jam and a friend of a friend's.

## Build order

1. **Foundation.** Packages, fonts, tokens, `paper.tsx`, then every part in `parts.tsx`. Add a page at `/parts` (development only) that shows all of them, to match `rulebook/6-Parts.png`. Replace `useInk`, `edge` and the old parts everywhere. Delete what is left over.
2. **Restyle what exists:** sign-up (1 to 3), home (4, 5, 7, 8, 9), find (6), menu (42). **Stop here and show Sido on his phone.**
3. **The jam page:** 10 to 20.
4. **Chat:** 21.
5. **Make a jam:** 22 to 28, without repeats.
6. **Running a jam:** 29 to 32, 36, 37.
7. **Offering a place:** 33 to 35, 46, 47.
8. **People and settings:** 43 to 45, 48, 49.
9. **Series:** database first, then 25 and 38 to 41.

Before each pull request: `npm run check`, and the repo's own rules in `README.md` (screens never call Supabase directly).

## The test

A page fails if any of these is true.

- a box edge that is not on a grid line
- a pale patch behind words
- grain on words or buttons
- something on that is not mauve, or mauve on something that is not on
- two solid sage buttons
- two things at the biggest size
- a rounded corner, pill, shadow or smooth gradient
- tiny labels, codes or numbers there for style
- an icon where a word would do
- a small label sitting above a heading
- centred text
- a part that is not in this file
- words that could be in any app
- you cover the name, and it could be any app

To check the grid by machine: give every box a `testID` of `box` in the web build and confirm that `(left - margin) / u` and `top / u` are whole numbers, at 360, 390, 402 and 430 wide.

## Open decisions

Ask Sido. Do not settle these quietly. (Settled: the main button once you are in is "invite someone", Sido 2026-12-14 6:45 PM PT.)

| what | drawn as | the alternative |
| --- | --- | --- |
| make a jam, 5 steps | name, when, who, where, check | |
| chat, people, places, offers, edit, pushes | first versions | he has not reviewed these one by one |
| his handwriting font | not placed | |
| drawings on empty pages | none | only if a person draws them |
| the "we're on" animation | a still page | |
