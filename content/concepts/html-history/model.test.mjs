import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { simModel } from "./model.mjs";

// The years come from the documents pinned in evidence.json.

describe("html-history model", () => {
  it("starts in 1990 with a heading and a link, and no picture", () => {
    const s = simModel({ year: 1990 }, "whole");
    assert.equal(s.layerCount, 1);
    assert.equal(s.tags, "h1, a");
    assert.equal(s.hasPicture, false);
  });
  it("adds the picture in 1993, the table in 1997 and video in 2014, not a year earlier", () => {
    const at = (year) => simModel({ year }, "whole");
    assert.deepEqual([1992, 1993].map((y) => at(y).hasPicture), [false, true]);
    assert.deepEqual([1996, 1997].map((y) => at(y).hasTable), [false, true]);
    assert.deepEqual([2013, 2014].map((y) => at(y).hasVideo), [false, true]);
  });
  it("never takes a layer away", () => {
    let before = [];
    for (let year = 1990; year <= 2014; year++) {
      const now = simModel({ year }, "whole").layers.map((l) => l.year);
      assert.deepEqual(now.slice(0, before.length), before);
      assert.equal(now[0], 1990);
      before = now;
    }
  });
  it("works on a replacement from 1998 and gives it up in 2009, while HTML keeps its three layers", () => {
    const of = (year) => simModel({ year }, "whole");
    assert.deepEqual([1997, 1998, 2008, 2009].map((y) => of(y).replacement), ["none", "being made", "being made", "given up"]);
    assert.equal(of(2009).layerCount, 3);
  });
  it("is deterministic and clamps bad input", () => {
    assert.deepEqual(simModel({ year: 1993 }, "oldest"), simModel({ year: 1993 }, "oldest"));
    assert.equal(simModel({ year: 3000 }, "whole").year, 2014);
    assert.equal(simModel({ year: "x" }, "whole").year, 1990);
    assert.equal(simModel(undefined, undefined).variant, "whole");
  });
  it("the challenge passes only when the 1990 page is open", () => {
    assert.equal(simModel({ year: 2014 }, "whole").openPage, 0);
    assert.equal(simModel({ year: 2014 }, "oldest").openPage, 1990);
  });
});
