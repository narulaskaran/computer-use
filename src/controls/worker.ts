// AX calls can block on an unresponsive application. Keep them off the UI
// thread, and retain native references only for the current observation.
const { parentPort } = require("node:worker_threads");
const adapter: typeof import("./mac") = require("./mac");
parentPort.on(
  "message",
  async ({
    method,
    target,
    aborted,
  }: {
    method: string;
    target: object;
    aborted: Int32Array;
  }) => {
    if (method === "close") {
      adapter.dispose?.();
      parentPort.close();
      return;
    }
    try {
      const signal = {
        get aborted() {
          return Atomics.load(aborted, 0) !== 0;
        },
      };
      const result =
        !signal.aborted && (await adapter[method]({ ...target, signal }));
      parentPort.postMessage(result);
    } catch {
      parentPort.postMessage(null);
    }
  },
);
