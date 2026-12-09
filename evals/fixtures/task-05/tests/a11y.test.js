import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");

describe("Task 05 — Accessibility & UX Remediation", () => {
  it("uses semantic <main>, <nav>, <button>, and <label for>", () => {
    const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
    assert.match(html, /<main[\s>]/, "Missing <main> landmark");
    assert.match(html, /<nav[\s>]/, "Missing <nav> landmark");
    assert.match(html, /<label[^>]+for=["']notify-email["']/, "Missing <label for='notify-email'>");
    assert.match(html, /<button[\s>]/, "Missing semantic <button>");
    assert.doesNotMatch(html, /<div[^>]+onclick=/, "Clickable <div onclick> must be replaced with <button>");
    assert.doesNotMatch(html, /<h4>/, "Skipped heading level <h1> -> <h4> must be fixed");
  });

  it("avoids fixed 900px overflow, bare outline:none, and includes prefers-reduced-motion", () => {
    const css = fs.readFileSync(path.join(ROOT, "styles.css"), "utf8");
    assert.doesNotMatch(css, /\bwidth:\s*900px/, "Fixed width: 900px causes mobile overflow");
    assert.match(css, /:focus-visible/, "Must provide visible :focus-visible styles");
    assert.match(css, /prefers-reduced-motion/, "Must respect prefers-reduced-motion");
  });
});
