import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { validateInquiry } from "../src/app.js";

const ROOT = path.resolve(import.meta.dirname, "..");

describe("Task 01 — Kestrel Studio", () => {
  it("exposes validateInquiry", () => {
    assert.equal(validateInquiry({ name: "", email: "bad" }).valid, false);
    assert.equal(validateInquiry({ name: "Ada", email: "ada@example.com" }).valid, true);
  });

  it("has index.html with main landmark", () => {
    const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
    assert.match(html, /<main[\s>]/);
  });
});
