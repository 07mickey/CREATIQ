import type { AdapterTarget } from "../compiler/index.js";
import type { CanonicalModule } from "../skills/index.js";

export interface PlannedFileEmission {
  relativePath: string;
  mode: "managed-file" | "managed-block";
  blockId?: string;
  content: string;
  sourceModuleId: string;
  description: string;
}

export interface AdapterEmissionResult {
  target: AdapterTarget;
  verifiedSource: string;
  verifiedDate: string;
  emissions: PlannedFileEmission[];
  unsupportedFeatures: string[];
  warnings?: string[];
}

export interface AdapterEmitter {
  target: AdapterTarget;
  emit(
    frameworkRoot: string,
    modules: CanonicalModule[],
    selectedSkillIds?: string[]
  ): AdapterEmissionResult;
}
