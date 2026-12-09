import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { METRICS_DATA, filterServices } from "../src/dashboard.js";

describe("Task 03 — Analytics Dashboard", () => {
  it("filters services by env, status, and query", () => {
    assert.equal(filterServices(METRICS_DATA, { env: "production" }).length, 3);
    assert.equal(filterServices(METRICS_DATA, { status: "down" }).length, 1);
    assert.equal(filterServices(METRICS_DATA, { query: "nonexistent" }).length, 0);
  });
});
