// node tests/unit-node.mjs: the unit tests without a browser.
import { unit } from "./unit.js";
let failed = 0, n = 0;
unit((name, cond) => { n++; if (!cond) { failed++; console.log("FAIL " + name); } });
console.log(`${n - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
