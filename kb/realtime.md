# Acting while someone is still talking

2026-12-26. Built behind **Settings → Voice → Start while you’re still talking**, off by default, for ChatGPT and OpenRouter.
Not yet run on a Mac or Windows PC with a microphone.

## How it works

- **Step detector** ([steps.ts](../src/steps.ts)). The app finds finished steps, never the model. Two readings in a row have to
  agree. Only opening, scrolling and going somewhere start early. The first step that isn't one of those, or a
  correction such as “no” or “wait”, holds back everything after it. English only.
- **Early plan** ([head-start.ts](../src/head-start.ts), shared by both connections). After 0.26 s of quiet the AI gets the request and a picture. Its actions and its answer
  are held until the 1.2 s pause is over. Going on throws the plan away, which costs plan usage or credits.
- The rest of a request goes out with the whole request and what was already done. A question never opens mid-sentence.
- Switching to another service turns the setting off. It needs speech turned into text on the computer.
- With **Ask before → Every click and keystroke**, no step starts early.

**Tested here**, 2026-12-26. The real client with Codex 0.180.0 and gpt-6-luna on Linux, five runs each. Transcripts were
simulated with 120 ms per reading, pictures were public screenshots and clicks were recorded, not sent. Medians from the end of speech.

| Request | | First action | Answer |
|---|---|---:|---:|
| Open the voice page and then tell me … (6 s) | Off | 3.1 s | 4.6 s |
| | On | 1.1 s before the end | 1.8 s |
| What does the ask before setting do for me (3 s) | Off | | 2.4 s |
| | On | | 1.7 s |

**Tested here**, 2026-12-26. The same test with the real OpenRouter client and openai/gpt-6-luna, five runs each.

| Request | | First action | Answer |
|---|---|---:|---:|
| Open the voice page and then tell me … (6 s) | Off | 3.2 s | 5.3 s |
| | On | 2.1 s before the end | 1.4 s |
| What does the ask before setting do for me (3 s) | Off | | 2.3 s |
| | On | | 1.4 s |

**Tested here**, 2026-12-26. The same with meta/muse-ember-1.1. First request, five runs each: first action 2.2 s after the end
(off) and 1.9 s before it (on), answer 3.2 s and 1.3 s. None failed. The question took 5.3 s and 4.9 s, five runs each, leaving out
one failed run each.

**Tested here.** For that question Muse Ember often tries to highlight the setting and garbles the names of w and h ("w950", "h job").
Before the fix below, Opensky let it correct this once, then ended the request with "Invalid region": 4 of 11 runs with the setting off and 4 of 11 with it
on. In single calls 13 of 15 were garbled, and 14 of 15 with additionalProperties: false, so closing the schema doesn't help. The
close-up recovery covers zoom, not box.

**Tested here**, 2026-12-26. "Highlight the ask before setting", single calls with Opensky's own prompt and tool. gpt-6-luna gave 11 of 11
readable boxes. Muse Ember gave 0 of 11, and still 0 without number ranges (11) or with the names width and height (9). With every
step field listed as required it gave 11 of 11. All Muse Ember calls
were served by Google. Meta's host was blocked by the account's data policy and Azure wasn't available, so model and host can't be told apart.

**Tested here.** The detector on 121 typed-in requests, word by word. The first version started something unwanted in 5 of 40
requests it hadn't been tuned on, such as “Open Take and Go menu”. After the fix, 1 of 30 new ones, also fixed since.
Those are now [regression cases](../test/fixtures/steps.json), so they no longer estimate the error rate on real speech.

**Open.** Real Whisper transcripts and rooms, how often a plan is thrown away, and the bar briefly leaving the screen
for a picture while someone is still talking.

## Which model, and how much effort

**Tested here**, 2026-12-26. The [25 stand-in tasks](../scripts/understanding-apps.js) through the real OpenRouter client, with the
effort set in a local copy of the test, on Linux without a display. Typed requests, head start off, prices as billed by OpenRouter.

| Model | Effort | Passed | Median per task | Per 1,000 tasks |
|---|---|---:|---:|---:|
| GPT-6.1 Terra | high | 50 of 50 | 6.4 s | $7.36 |
| GPT-6.1 Terra | low (what the app sends) | 25 of 25 | 4.6 s | $8.01 |
| GPT-6 Luna | high | 48 of 50 | 7.7 s | $0.99 |
| GPT-6 Luna | low (what the app sends) | 46 of 50 | 6.0 s | $0.93 |
| Muse Ember 1.1 | high | 40 of 50 | 4.5 s | $0.82 |
| Muse Ember 1.1, every step field required | high | 49 of 50 | 5.0 s | $0.90 |

- **Decision:** Muse Ember 1.1 at high is the best balance of price and quality. The app now asks for high (before, OpenRouter used
  its default, max, which wasn't scored) and requires every step field for that model. That build passed 24 of 25, $0.81 per 1,000 tasks.
- Seven of Muse Ember's ten failures ended the request with an error about a garbled optional field: six "Invalid region", one
  "Invalid scroll amount". Requiring every field removed them.
- Muse Ember then puts x: 0, y: 0 on every type and press step, which would send the pointer to the corner first. `withoutFiller` in
  [commands.ts](../src/commands.ts) keeps only the fields an action uses. The stand-in apps don't show this.
- For every chat model, an unreadable box or line gets up to three corrections of its own, then ends the request.
- Luna at high and Muse Ember both took "Adore milk", a misheard "Add oat milk", for whole milk. Terra didn't.
- One or two runs each, so a task or two can go either way.

## Chunking test before building it

**Tested here**, 2026-12-26. GPT-6 Luna through OpenRouter, low effort, Opensky's own prompt and desktop tool, one public
screenshot (settings-main.png), text typed in on a simulated clock. Actions were recorded, not run. One spoken request
with three steps, six seconds long, ten runs each. Times are medians from the end of speech.

| How it is sent | First action | Last action | All three right |
|---|---:|---:|---:|
| Whole request after 1.2 s (today) | 3.5 s | 10.8 s | 9/10 |
| Whole request after 0.26 s | 2.9 s | 7.5 s | 10/10 |
| App splits it, one request per finished clause | 3.1 s before the end | 1.3 s | 10/10 |

- Clause requests ran in parallel on the first picture. Steps that depend on a new screen must wait for each other.
- Excludes Whisper, finding the clause boundary, taking the picture, approval and input. The split was given, not detected.
- Letting Luna decide when a growing transcript is ready failed. It acted on 2 of 12 finished clauses and too early
  in 9 of 24 cases, including "Open voice, no wait". Each decision took 1.2 s. One prompt was tried.
- Sending the picture ahead cached about 1,080 of 1,896 prompt tokens and saved about 0.1 s (0.91 to 0.82 s, five runs).
- Codex was at its plan limit then. The table above is through the ChatGPT sign-in.

## Other routes

- **Developer claim.** Skydive streams audio tokens and live desktop video into the model and often starts the first step
  during the request. The page names only the GPT-6 family and mentions no API. [OpenAI](https://openai.com/index/meet-skydive/)
- **Developer claim.** gpt-live-1.2 takes audio and video over WebRTC, $0.07 per minute with video, and can delegate to
  another model. The backend is billed separately. No statement on tool calls during speech.
  [Model page](https://developers.openai.com/api/docs/models/gpt-live-1.2)
- **Tested here.** Codex 0.180.0 lists turn/steer and experimental thread/realtime/* methods in its generated protocol.
  Neither has been exercised.
