import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { simModel } from "./model.mjs";

// The element tree and the paragraph moving up were read from Chrome (see evidence.json, "cases").

describe("html-layers model", () => {
  it("is flat to begin with, with all five elements there", () => {
    const s = simModel({ lift: 0 }, "whole");
    assert.equal(s.liftedCount, 0);
    assert.equal(s.elementCount, 5);
  });
  it("lifts the three elements inside body first, then strong", () => {
    assert.equal(simModel({ lift: 1 }, "whole").liftedCount, 3);
    assert.equal(simModel({ lift: 1 }, "whole").strongLifted, false);
    assert.equal(simModel({ lift: 2 }, "whole").liftedCount, 4);
  });
  it("puts strong inside the paragraph and the rest inside body", () => {
    const s = simModel({ lift: 2 }, "whole");
    assert.equal(s.strongParent, "p");
    assert.equal(s.insideBody, "h1, img, p");
  });
  it("gives the heading a closing tag and the picture none", () => {
    const s = simModel({ lift: 1 }, "whole");
    assert.equal(s.h1ClosingTag, true);
    assert.equal(s.pictureClosingTag, false);
  });
  it("moves the paragraph up by the picture's height and one gap", () => {
    // 0.45 + 1.5 + 0.3 + 4.2 + 0.3 = 6.75, and 0.45 + 1.5 + 0.3 = 2.25
    assert.equal(simModel({ lift: 2 }, "whole").paragraphTop, 6.75);
    assert.equal(simModel({ lift: 2 }, "nopicture").paragraphTop, 2.25);
  });
  it("is deterministic and clamps bad input", () => {
    assert.deepEqual(simModel({ lift: 1 }, "nopicture"), simModel({ lift: 1 }, "nopicture"));
    assert.equal(simModel({ lift: -3 }, "whole").lift, 0);
    assert.equal(simModel({ lift: 9 }, "whole").lift, 2);
    assert.equal(simModel(undefined, undefined).variant, "whole");
  });
  it("the challenge passes only without the picture", () => {
    const ok = (s) => s.variant === "nopicture" && !s.pictureOnPage && s.paragraphTop === 2.25;
    assert.equal(ok(simModel({ lift: 2 }, "whole")), false);
    assert.equal(ok(simModel({ lift: 2 }, "nopicture")), true);
  });
});
