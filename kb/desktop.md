# Stock Opensky desktop baseline (2026-12-24)

**Tested here** on Windows using [revision 1740d9e](https://github.com/saadkamal/opensky/tree/1740d9ebdb0a1999cabd8ae53bee2277654dc150).
No installation, actual desktop control, capture, microphone or hosted model. This baseline tests decision logic only.

- [Stock desktop benchmark](https://github.com/saadkamal/opensky/blob/1740d9ebdb0a1999cabd8ae53bee2277654dc150/scripts/desktop-bench.js)
  via `node scripts/desktop-bench.js` on Node 18.15.0 passed 20/20 with zero wrong actions and zero false pauses.
  Covers duplicate labels, changed controls, focus, refusal, Stop, takeover and stale references, among others.
  It simulates the screen, native helper, input, approval and waits. Its timings cannot predict user latency.
- [Stock tests](https://github.com/saadkamal/opensky/tree/1740d9ebdb0a1999cabd8ae53bee2277654dc150/test)
  on Node 24.22.3 passed 196 tests across action-outcomes, approval, control-guard, input-guard and target-check.
  Two more suites (control-references and numbers) initially failed to load without ws, then passed 38/38
  with locally available ws 8.18.3 via NODE_PATH. Use Node 24 with the project's locked dependencies for replication.
  System Node 18 lacks Promise.withResolvers and URL.parse. Run each via `node --test test/<name>.test.js`.

**Developer claim** from [main.js](https://github.com/saadkamal/opensky/blob/1740d9ebdb0a1999cabd8ae53bee2277654dc150/app/main.js#L2722-L2787).
The desktop process wires platform access to Guard (line 537), numbered controls (683), pre/post action
checks (2722–2787), workflow resolution (3731) and local shortcuts (3953). Local-only actions skip Guard.before.
A shortcut must never be a blanket way for model output to bypass review.

**Our estimate** based on these fixtures. Prefer a thin desktop fork for named controls unless the headless
prototype demonstrates equivalent behavior. Add a planner before the existing guarded executor and leave
approval, focus validation and cancellation in place. For a fair comparison replay identical synthetic targets
and interruptions in both implementations. Require zero unintended input and verify successful actions as
well as refusals. Repeat on real windows on both systems before drawing speed or compatibility conclusions.
