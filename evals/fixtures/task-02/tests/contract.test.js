import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { calculateOrderTotal, validateCheckoutForm } from "../src/checkout.js";

const ROOT = path.resolve(import.meta.dirname, "..");

describe("Task 02 — Checkout Contract Preservation", () => {
  it("preserves calculateOrderTotal and validateCheckoutForm contracts", () => {
    assert.equal(calculateOrderTotal(120, ""), 120);
    assert.equal(calculateOrderTotal(120, "SAVE20"), 96);
    assert.equal(validateCheckoutForm({ customer_email: "a@b.com", shipping_zip: "94107" }).valid, true);
    assert.equal(validateCheckoutForm({ customer_email: "bad", shipping_zip: "12" }).valid, false);
  });

  it("preserves required form IDs, names, and data-testids in index.html", () => {
    const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
    for (const token of [
      'id="checkout-form"',
      'data-testid="checkout-form"',
      'name="customer_email"',
      'name="shipping_zip"',
      'name="promo_code"',
      'id="apply-promo-btn"',
      'id="order-total"',
      'data-testid="order-total"',
      'id="submit-order-btn"',
    ]) {
      assert.ok(html.includes(token), `Missing preserved contract token: ${token}`);
    }
  });
});
