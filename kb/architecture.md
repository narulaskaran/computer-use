# Why start with the desktop app?

**Tested here** on Windows, 2026-12-24. [Comparison code](../prototype/compare.cjs) against
[Opensky 1740d9e](https://github.com/saadkamal/opensky/tree/1740d9ebdb0a1999cabd8ae53bee2277654dc150).
Five deterministic rounds produced identical outcomes. Stock desktop passed its 20 workflow cases every round.
The prototype used the actual headless session, target checks and Windows runner with a scripted planner,
fake driver, synthetic crops and no waits. Both used the upstream desktop fixture.

| Shared scenario | Desktop workflow | Headless prototype |
|---|---|---|
| Advance one page | Clicked once | Clicked once |
| Already advanced or initially ambiguous | Stopped | Planner declined |
| Page changed during approval | Stopped | Stopped |
| A second Next appeared outside the checked area | Stopped | Clicked |
| Focus changed with identical local content | Stopped | Clicked |
| Approval denied or Stop requested | Stopped | Stopped |

The planner sees control data in place of an image. The simulated crop compares controls intersecting the
region. The focus test changes foreground identity while leaving the fixture visible. These are equivalent
scenarios with different approval and observation implementations. They do not establish an OS failure rate.
Local scroll used no planner call. The desktop one-window allowlist rejected wheel scroll and accepted Page Down.
No model, voice, real window capture or user-visible latency was tested.

**Developer claim** (source inspection, same revision). [Headless target checks](https://github.com/saadkamal/opensky/blob/1740d9ebdb0a1999cabd8ae53bee2277654dc150/app/headless/target.js)
bind keyboard input to focus and reviewed clicks to local patches. See [desktop controls](desktop.md)
and [capture](capture.md) for the extra desktop checks and scope differences.

**Our estimate.** Reusing desktop control saves us from reimplementing window scoping, named controls
and revalidation. Keep headless for comparison. Revisit a separate shell if we can deliver the same checks
through a small adapter. Consider a rewrite only if both paths block reliable input or cancellation.

## TypeScript desktop build

**Tested here**, 2026-12-26. From a clean export on Linux, [the build](../package.json) emitted 107 desktop scripts and the test suite passed with six platform skips. The [strict checks](../tsconfig.strict.json) cover selected modules. The [comparison](../prototype/compare.cjs) still reproduced the two simulated headless failures above. This run did not exercise native packaging.
