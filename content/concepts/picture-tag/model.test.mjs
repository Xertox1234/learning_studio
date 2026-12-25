import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { simModel } from "./model.mjs";

// The years come from the documents pinned in evidence.json.

describe("picture-tag model", () => {
  const of = (year, variant = "whole") => simModel({ year }, variant);
  it("has no picture tag before the email of 1993, and an official one from 1995", () => {
    assert.deepEqual([1992, 1993, 1994, 1995].map((y) => of(y).pictureTag), ["none", "asked for", "asked for", "official"]);
  });
  it("makes the sound tag official in 2014, not earlier", () => {
    assert.deepEqual([1993, 2013, 2014].map((y) => of(y).soundTag), ["none", "none", "official"]);
  });
  it("shows a picture only when the page has the tag", () => {
    assert.equal(of(2026).showsPicture, false);
    assert.equal(of(2026, "with").showsPicture, true);
    assert.equal(of(2026, "with").pageTags, "h1, img, p");
  });
  it("adds an opening tag but no closing tag", () => {
    const a = of(2026), b = of(2026, "with");
    assert.equal(b.openingTags, a.openingTags + 1);
    assert.equal(b.closingTags, a.closingTags);
  });
  it("is deterministic and clamps bad input", () => {
    assert.deepEqual(of(1993, "with"), of(1993, "with"));
    assert.equal(of(3000).year, 2026);
    assert.equal(of("x").year, 1993);
    assert.equal(simModel(undefined, undefined).variant, "whole");
  });
});
