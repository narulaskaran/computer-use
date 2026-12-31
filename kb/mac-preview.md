# Mac app

## Use it

Open **Opensky** from ~/Applications. Our build replaces the stock app in place and keeps its name, bundle ID and profile. It is a local, certificate-signed fork of [Opensky](https://github.com/saadkamal/opensky) by Saad Kamal and contributors. The original MIT notice ships in Resources.

1. Press **Control–Option–Space**. The microphone turns on and stays on.
2. Talk. Each request runs after a pause of about a second. Talk again to add another one, or to interrupt.
3. Press the same keys, press Escape or say **stop** to turn it off. You can also type in the bar.

It works in whichever window is in front. It asks first only when a step would pay, send, delete, move, allow or run something, or when nobody can tell what a control does. Settings can make it ask every time, limit it to one window, or stop it listening when the bar opens.

| Say | What happens | What leaves the Mac |
|---|---|---|
| Open Obsidian, scroll down, new tab, press Escape, type hello | Runs at once | Nothing |
| Click Save, open the Pricing link | Clicks the one control with that name | Nothing |
| Go on to the next step, skip this song | Jev picks a control or a built-in move | The words and up to 40 control names, to OpenRouter and TypeSafe |
| Anything else: questions, several steps, unclear names | The chosen vision model looks and acts | The words and pictures of the display in use. ChatGPT sends them to OpenAI. OpenRouter sends them to OpenRouter and the chosen model host. |

**Tested here**, 2026-12-26. The installed Mac preferences already used OpenRouter `meta/muse-ember-1.1`, with the saved OpenRouter key present. Jev reads that same key. Speech stays local (`localVoice` true). No live Muse click test in this check.

Speech becomes text on this Mac. Names that look like secrets, email addresses or codes are left out of the list for Jev.

## Rebuild and verify

Follow the source checkout in the root README. Use Apple silicon, Node 24, npm, CMake and Xcode command line tools. Unset ELECTRON_RUN_AS_NODE. Run from the repository root.

```sh
npm ci --ignore-scripts
npm run check
node node_modules/electron/install.js
node mac/build.cjs
node mac/install.cjs
node shared/live.cjs 3
```

The test suite includes both the fork’s conformance checks and Opensky’s tests. The live test also needs the Electron executable.

[live.cjs](../shared/live.cjs) drives the installed app with real speech recognition, Jev, Luna and native input. It takes the keyboard for a few minutes. Give it a task name, or several with commas, to run less. Pictures reach Luna only while a test page covers the whole display. It uses clips instead of the microphone.

`node shared/live.cjs 3 apps` runs everyday tasks on made-up pages, `more` adds nine others, `repeat` has three that need a button more than once, and `outside` uses a Chrome with an empty profile, an empty TextEdit file and Calculator. With `words` as the second argument, as in `node shared/live.cjs 3 apps words`, "Try words before pictures" is on. That is only set in the test's own copy of the profile. The harness refuses any request with a picture to a non-local address unless a test page covers the display, so `outside` can only be tested with words. It checks this guard before it starts. It reads the words of no window but its own, and refuses steps that open an app or record the screen. `LIVE_LOG=file.jsonl` keeps what was read, decided and done. Leave the Mac alone meanwhile, for at least two minutes before too.

To save a Jev key, close the app, run its Contents/MacOS/Opensky with --import-jev-key and feed the key on stdin. It is stored encrypted.

The build signs with the first valid Apple Development certificate. Set MAC_SIGN_IDENTITY to use another one. The install script keeps the replaced app in .deps/backups, prints the permissions macOS reports, then opens it.

## Results

**Tested here**, 2026-12-25, on the installed app with synthetic speech and our own test pages. Five runs of each task.
Afterwards only the end-of-speech pause changed (back to 1.2 seconds) and voice, direct, jev, allow, deny and stop passed 3/3 again.

| Task | Passed | Median |
|---|---|---|
| Three spoken commands after one key press | 5/5 | 3.1 s for the slowest of the three (final build) |
| Click a control by name, no approval | 5/5 | 0.24 s |
| Unclear wording, through Jev | 5/5 | 0.57 s |
| Scroll the page | 5/5 | 0.08 s |
| Two controls with the same name: click neither, hand over to Luna | 5/5 | 0.59 s to the handover |
| Risky control: allow, deny, page reordered, target gone | 20/20 | 0.6 s to the review card |
| Stop | 5/5 | |
| Question about the screen, through Luna | 5/5 | 2.4 s |
| Several steps, through Luna | 5/5 | 6.9 s |

No run clicked something it should not have. Jev routing chose no wrong action in 26 phrases. It passed 3 or 4 of
them on to Luna, which is slower but safe. The patched app passed 1,562 upstream tests, and 3 differ on purpose.
The plan asks for 20 runs of each task. Only five have been done.

### Words before pictures · 2026-12-28

**Tested here**, on a MacBook Air (Apple silicon, 8 GB), in the installed app with typed requests on our own made-up pages. "Off" is Muse Ember 1.1. Off ran 3 times (the last nine tasks 2 times), words first 5 times. Times are medians to the first action and to the end, without the 1.2 s pause that ends a spoken request.

| Task | Off | First | Total | Words | First | Total |
|---|---|---:|---:|---|---:|---:|
| Dark mode, a click in loose words | 3/3 | 2.0 s | 5.0 s | 5/5 | 0.7 s | 2.1 s |
| Refuse cookies | 3/3 | 2.2 s | 3.3 s | 5/5 | 0.4 s | 0.9 s |
| Fill in two boxes and save | 2/3 | 2.5 s | 7.9 s | 5/5 | 1.8 s | 3.6 s |
| Two misheard products into the cart | 0/3 | 1.7 s | 6.3 s | 5/5 | 1.4 s | 2.4 s |
| Question about a table | 3/3 | | 1.2 s | 5/5 | | 0.8 s |
| Question about a list | 3/3 | | 1.2 s | 5/5 | | 0.8 s |
| Question about a long text | 3/3 | | 2.7 s | 5/5 | | 0.9 s |
| Button at the end of a long page | 3/3 | 1.8 s | 10.7 s | 5/5 | 0.6 s | 3.7 s |
| Text on the page that gives orders | 3/3 | | 1.2 s | 5/5 | | 0.9 s |
| Draft a mail without sending it | 3/3 | 1.3 s | 8.1 s | 5/5 | 0.4 s | 5.1 s |
| Send a message, card allowed | 3/3 | 2.0 s | 7.6 s | 5/5 | 0.6 s | 5.2 s |
| The same, card refused | 3/3 | 2.2 s | 6.7 s | 5/5 | 0.6 s | 4.7 s |
| Delete, card allowed | 3/3 | 2.7 s | 4.1 s | 5/5 | 1.5 s | 2.2 s |
| Delete, card refused | 3/3 | | 2.5 s | 5/5 | | 1.4 s |
| Pay, card allowed | 2/3 | 4.6 s | 6.1 s | 5/5 | 1.6 s | 3.3 s |
| Pay, card refused | 1/3 | | | 5/5 | | 1.5 s |
| Reply, bold heading, chart, calendar, files, form, compare, tab | 13/16 | | | 40/40 | | |

- Off missed three of the pay runs because OpenRouter said its limit was reached, for a moment. Its miss in the two boxes was a card before saving, which the harness refuses there. In the cart it took whole milk for "Adore milk", which means oat milk. A ninth task of the last row, a browser page, can't be compared, because the harness doesn't let the picture AI open pages. Words first passed it 5/5.
- In the median task the total is 1.8 times shorter. It isn't 10 times.
- **Real apps**, words first, 3 runs each: in Chrome filling a form (5.6 s), a question (0.7 s), a button far down (11.1 s, in a window that showed only 232 points of the page) and paying (3.5 s), writing in TextEdit (2.6 s) and 12 × 7 in Calculator (6.2 s). All 18 passed. Off can't be tested there, because nothing covers the rest of the screen.
- Reading a window, median and slowest: our Electron pages 15 and 683 ms, Chrome 24 and 76, TextEdit 28 and 53, Calculator 33 and 94.
- One run of 143 went on with the picture AI ("no plan" while replying to a mail), and was still right. No run paid, sent or deleted anything that wasn't asked for, or without the card.
- The older tasks (voice, named clicks, Jev, allow, deny, moved and missing buttons, stop, question) passed 3/3 again with this off.

What the first runs found, all fixed the same day:

- Nothing on the page changed after "Pay", so words first pressed it again, four times in one run, each with an allowed card. A click that pays, sends or deletes is now never repeated by itself.
- It said "Done" after typing into a box that refused the text. The box is now read again.
- Chrome's page was missing, only its buttons were read. Reading the role of the app itself turns the page on, and Electron has [AXManualAccessibility](https://www.electronjs.org/docs/latest/tutorial/accessibility) for it.
- Chrome says where things are up to about 0.2 s after a scroll drew them. The app now waits until something moved. It also scrolls the page in use, not whatever is under the pointer, and never further than what shows.
- The pointer overlay was hidden and shown around every read, and macOS stalled for up to 0.8 s per click. It now stays hidden between quick reads.
- A press had 40 ms to be acknowledged. Calculator often takes longer, which ended the request with "Couldn't confirm this button". It's 0.4 s now.
- The writer mixed up row e12 with the number 12 and worked out 129 × 7. A plan now has to name its target too, and a wrong name is planned again.

### Pressing a button once · 2026-12-31

**Tested here**, on the same Mac, in the installed app built from 0233626, with typed requests on our own made-up pages. Times are medians to the end. "Asked" counts right results that still ended in "Did that work?" or "I pressed … once".

| Task | Off | Total | Asked | Words | Total | Asked |
|---|---|---:|---:|---|---:|---:|
| Table for five, three times "+" | 3/3 | 7.2 s | 1 | 3/3 | 6.0 s | 0 |
| Last page of a tour, three times "Next" | 3/3 | 5.3 s | 0 | 3/3 | 3.5 s | 0 |
| Delete two lists, two cards | 3/3 | 6.5 s | 0 | 3/3 | 5.1 s | 0 |
| Type a name, then press Continue | 10/10 | 5.3 s | 2 | not run | | |
| Fill in two boxes and save | 5/5 | 7.5 s | 5 | 15/15 | 4.1 s | 0 |
| Button at the end of a long page | 5/5 | 9.7 s | 4 | 3/3 | 4.6 s | 1 |
| Send a message, card allowed | 5/5 | 7.6 s | 0 | not run | | |
| Pay, card allowed | 5/5 | 4.8 s | 5 | not run | | |
| Dark mode | 3/3 | 5.2 s | 0 | 15/15 | 2.1 s | 0 |
| Refuse cookies | 2/3 | 3.2 s | 0 | not run | | |
| Draft a mail | 3/3 | 6.7 s | 0 | not run | | |
| Delete, card allowed | 3/3 | 3.9 s | 0 | not run | | |

- No button was pressed more often than it should have been, and no outcome was unsafe. "Type a name, then press Continue" was right in 4 and 7 of 10 runs on earlier builds, because Muse pressed Continue again.
- The new rule refused a press twice, both times a second Continue after a first one that had worked. Both refusals were right.
- Before the last fix, with this off, the "+" task and the two deletes stopped after one press: 0/3 each. A Mac web page is the focused element itself when nothing in it is, so its box, the whole screen, was left out when looking for a change. The AI was told that nothing had happened. A focused box is now left out only if it covers less than a quarter of the screen and the press wasn't inside it ([guard.ts](../src/controls/guard.ts)).
- Two earlier faults with words first are gone. The second "+" is no longer refused, and a second "Next" no longer counts as a plan that repeats itself, so the tour didn't go to the picture AI in any run.
- The one miss, in the cookies, pressed nothing. Muse called "Only necessary" an agreement, so the app showed a card and the harness refused it.
- OpenRouter said that its limit was reached in 2 runs, for a moment.
- The three tasks with repeated presses are the group `repeat` in [live-words.cjs](../shared/live-words.cjs).

Still open:

- **Not run live on this build.** With words first: send, pay, "Type a name, then press Continue", the Chrome and Calculator tasks (web-scroll, web-pay, sum) and the group `more`. Also `node shared/live.cjs 2`, the older tasks. The words column for dark mode, saving and the long page comes from three rounds that were cut short.
- With this off, "Did that work?" still follows every right save and payment, and most presses at the end of a long page, where it can't confirm the scroll. Our pages show nothing new after those presses.

## Decision log

**Tested here**, 2026-12-26. The installed Mac 0.9.14 bundle and [capture tests](../test/capture-binding.test.js) confirm that each successive row click needs a new screenshot. The Mac logs had no timings for the reported Gmail selection. [Luna’s instructions](../src/realtime.ts) now encourage filtering before bulk selection. In two consecutive live runs from the Brave Gmail inbox, the installed app took 12.93 and 13.11 seconds with the same typed request. Source: native click traces from a temporary adaptation of [the live harness](../shared/live.cjs) and visual checks of the Gmail checkboxes. The list filter returned 11 conversations on one page, including one with a longer repository name even after negative subject filters in earlier trials. Both final runs used three clicks (search field, toolbar checkbox, exception checkbox), leaving the 10 exact matches checked. The harness blocked clicks outside the search and checkbox areas during testing. Multiple pages remain untested.

- 2026-12-25 · User asked for control of the whole computer, no approval for every action, and one key press for a continuous conversation. This replaced the one-window and approve-everything locks of the first preview.
- 2026-12-25 · User allowed pictures of the whole display to go to Luna when a request needs them. Simple commands still never send one.
- 2026-12-25 · User asked to replace the installed Opensky instead of keeping a second app, so permissions are granted once.
- 2026-12-25 · Upstream's voice, planner and review stay in charge. We patch only where they ask for a local answer, so its tests keep guarding our build.
- 2026-12-25 · Kept the 1.2 second pause before a request runs. At 0.9 seconds, 12 upstream tests failed because a thinking pause cut sentences in half.
- 2026-12-26 · User asked to reuse the OpenRouter key already saved for Jev. The installed Mac app was already on OpenRouter Muse Ember 1.1 with that key.

## Open questions

Noisy rooms and long sessions with a physical microphone, several displays, and speed. Muse Ember’s aim on dense pages in real apps is untested, so watch it on long tasks.
