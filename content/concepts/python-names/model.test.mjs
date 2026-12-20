import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { simModel } from "./model.mjs";

// Expected values come from running the same five lines in CPython, not from the model:
//   nums = [1, 2]; other = nums; other.append(3); backup = nums.copy(); backup.append(4)
//   nums, other, backup, nums is other, nums is backup  ->  [1, 2, 3], [1, 2, 3], [1, 2, 3, 4], True, False
//   with backup = nums instead                         ->  [1, 2, 3, 4], [1, 2, 3, 4], [1, 2, 3, 4], True, True

describe("python-names model", () => {
  it("binds nums to a new two-item list on the first line", () => {
    const s = simModel({ line: 1 }, "copy");
    assert.equal(s.numsText, "[1, 2]");
    assert.equal(s.otherText, "—");
    assert.equal(s.listCount, 1);
    assert.equal(s.newList, "list_1");
  });

  it("other = nums creates no list: both names refer to list 1", () => {
    const s = simModel({ line: 2 }, "copy");
    assert.equal(s.listCount, 1);
    assert.equal(s.names.other, "list_1");
    assert.equal(s.numsIsOther, true);
  });

  it("appending through other changes what nums reads", () => {
    const s = simModel({ line: 3 }, "copy");
    assert.equal(s.numsText, "[1, 2, 3]");
    assert.equal(s.otherText, "[1, 2, 3]");
    assert.equal(s.changedList, "list_1");
  });

  it("nums.copy() makes a second list with the same items", () => {
    const s = simModel({ line: 4 }, "copy");
    assert.equal(s.listCount, 2);
    assert.equal(s.backupText, "[1, 2, 3]");
    assert.equal(s.numsIsBackup, false);
  });

  it("appending to the copy leaves nums and other alone", () => {
    const s = simModel({ line: 5 }, "copy");
    assert.equal(s.numsText, "[1, 2, 3]");
    assert.equal(s.otherText, "[1, 2, 3]");
    assert.equal(s.backupText, "[1, 2, 3, 4]");
  });

  it("with backup = nums there is still one list, so backup.append(4) shows in nums", () => {
    const s = simModel({ line: 5 }, "alias");
    assert.equal(s.listCount, 1);
    assert.equal(s.numsText, "[1, 2, 3, 4]");
    assert.equal(s.numsIsBackup, true);
    assert.equal(s.copyLine, "backup = nums");
  });

  it("is deterministic and clamps bad input", () => {
    assert.deepEqual(simModel({ line: 3 }, "copy"), simModel({ line: 3 }, "copy"));
    assert.equal(simModel({ line: -9 }, "copy").line, 1);
    assert.equal(simModel({ line: 99 }, "alias").line, 5);
    assert.equal(simModel({ line: Number.NaN }, "x").line, 5);
    assert.equal(simModel(undefined, undefined).variant, "copy");
  });

  it("the challenge passes only on the backup = nums preset with backup.append(4) run", () => {
    const challenge = (sim) => sim.variant === "alias" && sim.line === 5 && sim.numsText === "[1, 2, 3, 4]";
    assert.equal(challenge(simModel({ line: 5 }, "copy")), false);
    assert.equal(challenge(simModel({ line: 4 }, "alias")), false);
    assert.equal(challenge(simModel({ line: 5 }, "alias")), true);
  });
});
