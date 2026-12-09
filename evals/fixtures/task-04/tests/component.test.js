import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { validateInvitePayload } from "../src/invite-modal.js";

describe("Task 04 — Invite Modal", () => {
  it("validates email and role", () => {
    assert.equal(validateInvitePayload({ email: "bad", role: "owner" }).valid, false);
    assert.equal(validateInvitePayload({ email: "ada@team.io", role: "editor" }).valid, true);
  });
});
