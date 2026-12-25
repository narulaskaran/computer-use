# Computer Use

A Windows-first experiment in voice and screen control, with macOS planned. See [the decision](kb/README.md)
and [implementation plan](kb/plan.md). See the [Windows build and practice guide](kb/windows.md) for the live preview. The comparison below runs offline against a simulated desktop.

## Reproduce the comparison

With Git and Node 24, run these commands at the project root on a fresh checkout.
The first three obtain the upstream source. No package install or provider credentials required.

```sh
git init .deps/opensky
git -C .deps/opensky fetch --depth=1 https://github.com/saadkamal/opensky.git 1740d9ebdb0a1999cabd8ae53bee2277654dc150
git -C .deps/opensky checkout --detach FETCH_HEAD
node prototype/compare.cjs
```

A successful exit means the observed behavior was reproduced, including two unsafe simulated clicks.
The script never injects native input. See [results and limitations](kb/architecture.md).
