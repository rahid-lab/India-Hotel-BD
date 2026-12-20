import assert from "node:assert/strict";
import { isUserDeletable } from "../src/lib/user-deletion";

assert.equal(isUserDeletable(0), true);
assert.equal(isUserDeletable(1), false);
assert.equal(isUserDeletable(10), false);
assert.equal(isUserDeletable(-1), false);
assert.equal(isUserDeletable(0.5), false);

console.log("User deletion safety checks passed.");
