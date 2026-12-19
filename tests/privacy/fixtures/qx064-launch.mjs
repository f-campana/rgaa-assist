// Child-only preload for qx064 (M3 C4). Reject at the launch boundary so
// the real audit promise rejects without starting a browser.
import { writeSync } from "node:fs";
import { chromium } from "playwright";

class Qx064PrivateError extends Error {}

const launch = {
  async ["qx064-function"]() {
    const error = new Qx064PrivateError("qx064-message\nqx064-second-line");
    error.name = "qx064-name\nqx064-name-line";
    // A separate pipe records reach only after V8 has actually included the
    // marked function and source file. Do not send the stack to the parent.
    const stack = error.stack ?? "";
    if ([error.name, error.message, "qx064-function", "qx064-launch.mjs"].every(part => stack.includes(part))) {
      writeSync(3, "marked stack reached");
    }
    throw error;
  },
};
chromium.launch = launch["qx064-function"];
