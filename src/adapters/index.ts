import type { AdapterTarget } from "../compiler/index.js";
import { agentsMdEmitter } from "./agents-md.js";
import { antigravityEmitter } from "./antigravity.js";
import { claudeCodeEmitter } from "./claude-code.js";
import type { AdapterEmitter } from "./types.js";

export * from "./types.js";
export * from "./agents-md.js";
export * from "./agents-md-validator.js";
export * from "./antigravity.js";
export * from "./antigravity-validator.js";
export * from "./claude-code.js";
export * from "./claude-code-validator.js";

const EMITTERS: Record<AdapterTarget, AdapterEmitter> = {
  "agents-md": agentsMdEmitter,
  antigravity: antigravityEmitter,
  "claude-code": claudeCodeEmitter,
};

export function getAdapterEmitter(target: AdapterTarget): AdapterEmitter {
  const emitter = EMITTERS[target];
  if (!emitter) {
    throw new Error(`Unsupported adapter target: ${String(target)}`);
  }
  return emitter;
}
