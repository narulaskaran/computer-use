# Computer Use

Computer Use is an independent fork of [Opensky](https://github.com/saadkamal/opensky) by **Saad Kamal and Opensky contributors**. Their MIT-licensed desktop app provides the command bar, speech engine, accessibility drivers, provider clients and action review. We maintain patches against [1740d9e](https://github.com/saadkamal/opensky/tree/1740d9ebdb0a1999cabd8ae53bee2277654dc150). See the [original copyright and MIT license](OPENSKY-LICENSE.txt).

Our changes put a fast local and [Jev](https://openrouter.ai/typesafe/jev-1.16) path in front of GPT-6 Luna, correct where Luna clicks, keep listening until told to stop, and open any installed Mac app by name. The same patches build the [Mac app](kb/mac-preview.md) and the [Windows app](kb/windows.md). See [the plan](kb/plan.md) for rollout criteria.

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
