# Getting Started with CREATIQ

Welcome to **CREATIQ** — an open-source, agent-independent **Design and Creation Intelligence Framework**.

---

## 1. What CREATIQ Is (and Is Not)

- **What CREATIQ is:** Structured design intelligence, specialist skills, workflows, resource governance, project inspection, and native adapters that plug into your existing coding agent.
- **What CREATIQ is not:** It is **not** an AI model, an LLM wrapper, a chatbot, a fully automatic website builder, or a 3D rendering engine.
- **What Agent-as-Runtime means:** Your coding agent (Antigravity, Claude Code, Codex, Copilot, etc.) remains the execution runtime. CREATIQ gives that agent the rules, skills, and safety boundaries to design and build responsibly.

### Core Concepts at a Glance
| Concept | Purpose | Where it lives |
| :--- | :--- | :--- |
| **Rules** | Always-on or scoped guardrails (e.g., preserve API contracts, avoid generic AI slop). | `core/rules/` |
| **Skills** | On-demand specialist guidance loaded when relevant to your task or stack. | `core/skills/` |
| **Workflows** | Step-by-step procedures (`discover-context`, `create-interface`, `audit-website`, `redesign-preserve`). | `workflows/` |
| **Resource Governance** | Evaluates external libraries/assets across 4 independent gates and 8 actions before use. | `catalog/resources/` |
| **Adapters** | Translates canonical CREATIQ knowledge into native agent files without duplicating knowledge. | `adapters/`, `src/adapters/` |

---

## 2. First-Time Setup (Local Development)

**Prerequisites:** Node.js `>= 20.0.0` and `npm`.

```bash
git clone https://github.com/07mickey/CREATIQ.git
cd CREATIQ
npm install
npm run build
node dist/src/cli/index.js --help
node dist/src/cli/index.js validate
```

Expected `validate` output:
`Checked 51 descriptor/module files and 58 internal links. Validation PASSED: 0 issues.`

---

## 3. Try CREATIQ on a Disposable Example Project

Copy the included starter fixture into `/tmp` so you never modify the repository itself:

```bash
cp -R examples/starter-app /tmp/creatiq-demo
```

### Step A — Inspect the project (read-only)
```bash
node dist/src/cli/index.js inspect /tmp/creatiq-demo
```
Inspect reads `package.json`, lockfiles, and JS/TS AST imports to detect frameworks and whether dependencies are actually installed vs. only declared.

### Step B — Preview an execution plan (read-only)
```bash
node dist/src/cli/index.js plan /tmp/creatiq-demo --task create
```
This outputs recommended skills, active rules, action-specific resource governance (`ALLOWED`, `REQUIRES_REVIEW`, `APPROVAL_REQUIRED`, `DENIED`), and unresolved questions—making **zero filesystem changes**.

### Step C — Browse skills and check external resources
```bash
node dist/src/cli/index.js skills list /tmp/creatiq-demo
node dist/src/cli/index.js resources list
node dist/src/cli/index.js resources search "motion"
node dist/src/cli/index.js resources check shadcn-ui --all-actions
```
Notice that `browse` and `reference` are evaluated independently from `install`, `modify`, or `redistribute`.

### Step D — Preview and apply an adapter installation
```bash
# 1. Preview what files will be created or updated
node dist/src/cli/index.js install /tmp/creatiq-demo --target antigravity --plan

# 2. Apply the installation safely (writes .agents/ and .creatiq/ state)
node dist/src/cli/index.js install /tmp/creatiq-demo --target antigravity --apply

# 3. Verify installation state
node dist/src/cli/index.js install /tmp/creatiq-demo --status
```
Other supported `--target` values: `claude-code` (`.claude/` + `CLAUDE.md`, pass `--confirm-merge` if `CLAUDE.md` already exists) and `agents-md` (portable `AGENTS.md`).

---

## 4. Normal Daily Usage

Once installed in a project:
1. Run your coding agent as usual—it discovers the native rules and skills in `.agents/`, `.claude/`, or `AGENTS.md`.
2. Use `plan <path> --task create|audit|redesign` when starting a new UI feature, audit, or redesign.
3. Use `resources check <id> --all-actions` before adopting an external component library or asset pack.

---

## 5. Advanced Governance, Uninstall & Recovery

### Scoped User Approvals (Level 3 actions)
```bash
# Grant approval scoped to resource, action, and version
node dist/src/cli/index.js approvals grant /tmp/creatiq-demo \
  --resource shadcn-ui --action install --version 1.0.0 --confirm

# List or revoke approvals
node dist/src/cli/index.js approvals list /tmp/creatiq-demo
node dist/src/cli/index.js approvals revoke /tmp/creatiq-demo <approval-id>
```
> **Note:** User approval never overrides a legal prohibition (`DENIED`) or an unverified resource (`REQUIRES_REVIEW`).

### Safe Uninstall
```bash
# Preview what will be removed (refuses to delete user-modified managed files)
node dist/src/cli/index.js uninstall /tmp/creatiq-demo

# Execute uninstall
node dist/src/cli/index.js uninstall /tmp/creatiq-demo --confirm
```

### Crash Recovery & Rollback
If an install or uninstall is interrupted mid-flight:
```bash
node dist/src/cli/index.js install /tmp/creatiq-demo --recover
node dist/src/cli/index.js install /tmp/creatiq-demo --rollback <op-id>
```

Clean up your disposable demo when done:
```bash
rm -rf /tmp/creatiq-demo
```
