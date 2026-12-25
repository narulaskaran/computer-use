# Plan

**Status, 2026-12-25.** The Mac app is installed and in use. See [its notes](mac-preview.md) for results and
decisions. The user replaced the one-window, approve-everything scope below with whole-computer control and
approval only for steps that matter. The same build runs on Windows and passed the [same live test](windows.md#results), five runs of each task.
The rest of this page is the original plan. Its safety checks still apply.

2026-12-24 ? **Our estimate** based on [offline results](architecture.md) and [capture review](capture.md).
Scope is general voice and screen control. List review is one test among several.

## 1. Establish a Windows baseline

**Tested here, 2026-12-24.** [Live fixture and build results](windows.md). The scoped capture, button invocation and resize test passed. Other checks below remain open.

- Pin the upstream revision in the root README. Keep upstream changes as small reviewed patches against
  that checkout. Retain the MIT notice. Use separate app identity, profile and no upstream auto-update.
- Run stock and patched builds with a disposable browser page and scratch editor. First use typed
  input and a fake provider. Test a pinned window at 100% and a scaled DPI, with an overlapping decoy.
  Check outbound image and text locally. Fail closed on capture error, occlusion leaks, lost focus,
  resize or permission failure. Never widen to full screen on error.
- If capture fails, isolate the Windows capture adapter before touching the shared planner.

## 2. First working interaction

**Tested here, 2026-12-24.** [Local dictation and Codex image checks](windows.md#local-speech)
passed. The combined test passed with synthetic speech and a real Codex response. Physical microphone testing remains open.

- Pin one window, navigate a page, select a uniquely named control, verify the result, then stop.
  Use Page Down only for page navigation. Defer wheel gestures until they can be scoped.
- Put command routing ahead of the desktop Guard. Keep model output out of the trusted shortcut path.
  Approve changes, recheck target identity and state immediately before execution and never retry a
  click without fresh evidence. Give each request an ID. Stop invalidates pending approvals, queued
  steps and late callbacks. Test correction while an old provider reply is still pending.
- Continuous voice now submits after a pause. Test the threshold with a physical mic. Keep a dedicated Stop hotkey.
  Use existing Codex sign-in for hosted planning only after verifying scope. Start with dummy content.
  Defer extra providers, a second decision model and streaming until timings justify them.

## 3. Windows exit criteria

Run stock and prototype on the same tasks. Include page navigation, ambiguous buttons, cross-window
sample text with explicit re-selection, interruption and a list reordered during approval.
Test denial, target loss and late completion separately. Record only timing and outcome metadata.

- Run five repetitions while developing, then 20 per task before porting. Require zero unrelated
  content sent, unintended inputs or new actions after Stop. Require at least 19/20 correct outcomes
  per task, including expected refusals. Record unsupported actions separately.
- Separate speech, capture, inference, approval wait and execution. Compare median and p95 time
  to first correct action and completion, calls and corrections. Aim for local navigation within
  300 ms median after transcription. Investigate delays before adding complexity.
- Any safety failure blocks live use. Turn each failure into a deterministic regression case.

## 4. macOS

Reuse the command router, request lifecycle and fixtures. Validate Accessibility, Screen Recording,
Retina coordinates, focus and hotkeys independently on Apple silicon. Start with local dictation.
Repeat the same gates before claiming parity. Beelink can run synthetic tests only.
