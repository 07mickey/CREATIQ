import { describe, it } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { evaluateResourceGovernance, loadResourceCatalog } from "../src/resources/index.js";

const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");

describe("Final Legal-Safety Review — Enforcement & Governance Invariants", () => {
  const catalog = loadResourceCatalog(REPO_ROOT);
  const byId = new Map(catalog.map((r) => [r.id, r]));

  it("denies install, reuse, download, and modify on visual-reference-only galleries", () => {
    for (const id of ["mobbin", "httpster", "land-book", "refero", "component-gallery", "get-design-md"]) {
      const res = byId.get(id)!;
      for (const action of ["install", "reuse", "download", "modify"] as const) {
        const evalRes = evaluateResourceGovernance(res, action, {
          compatibleWithProject: true,
          securityRisk: "NONE",
        });
        assert.equal(evalRes.gates.legalPermission, "DENIED", `${id} should deny legalPermission for ${action}`);
        assert.equal(evalRes.finalVerdict, "DENIED", `${id} should return DENIED for ${action}`);
      }
    }
  });

  it("denies automated install/redistribute on Haikei and surfaces manual-export condition on download without Pro warning", () => {
    const haikei = byId.get("haikei")!;
    const installEval = evaluateResourceGovernance(haikei, "install", {
      compatibleWithProject: true,
      securityRisk: "NONE",
    });
    assert.equal(installEval.gates.legalPermission, "DENIED");
    assert.equal(installEval.finalVerdict, "DENIED");

    const dlEval = evaluateResourceGovernance(haikei, "download", {
      compatibleWithProject: true,
      securityRisk: "NONE",
    });
    assert.equal(dlEval.gates.legalPermission, "ALLOWED");
    assert.equal(dlEval.finalVerdict, "ALLOWED");
    assert.ok(dlEval.conditions.some((c) => c.includes("automated website scraping")));
    assert.equal(dlEval.conditions.some((c) => c.includes("paid/Pro tier")), false);
  });

  it("preserves legitimate npm install workflow even when access_methods.cli is false", () => {
    const animejs = byId.get("animejs")!;
    const installEval = evaluateResourceGovernance(animejs, "install", {
      compatibleWithProject: true,
      securityRisk: "NONE",
    });
    assert.equal(installEval.gates.legalPermission, "ALLOWED");
    assert.equal(installEval.finalVerdict, "APPROVAL_REQUIRED");
  });

  it("surfaces anti-scraping condition on unDraw download and paid/Pro condition on Motion and React Bits", () => {
    const undraw = byId.get("undraw")!;
    const undrawDl = evaluateResourceGovernance(undraw, "download", {
      compatibleWithProject: true,
      securityRisk: "NONE",
    });
    assert.equal(undrawDl.finalVerdict, "ALLOWED");
    assert.ok(undrawDl.conditions.some((c) => c.includes("automated website scraping")));

    const motion = byId.get("motion")!;
    const motionReuse = evaluateResourceGovernance(motion, "reuse", {
      compatibleWithProject: true,
      securityRisk: "NONE",
    });
    assert.ok(motionReuse.conditions.some((c) => c.includes("paid/Pro tier")));

    const reactBits = byId.get("react-bits")!;
    const rbRedist = evaluateResourceGovernance(reactBits, "redistribute", {
      compatibleWithProject: true,
      securityRisk: "NONE",
    });
    assert.equal(rbRedist.finalVerdict, "DENIED");
  });

  it("prevents user approval from overriding unverified resources", () => {
    for (const id of ["magic-ui", "21st-dev", "3dicons"]) {
      const res = byId.get(id)!;
      const evalRes = evaluateResourceGovernance(res, "install", {
        version: "1.0.0",
        targetProject: "/tmp/proj",
        environment: "local-dev",
        compatibleWithProject: true,
        securityRisk: "NONE",
        approvals: [
          {
            id: "apr_test",
            resourceId: id,
            action: "install",
            version: "1.0.0",
            targetProject: "/tmp/proj",
            environment: "local-dev",
            decision: "approved",
            decidedAt: new Date().toISOString(),
            conditions: [],
          },
        ],
      });
      assert.equal(evalRes.gates.legalPermission, "REQUIRES_REVIEW");
      assert.equal(evalRes.finalVerdict, "REQUIRES_REVIEW");
    }
  });
});
