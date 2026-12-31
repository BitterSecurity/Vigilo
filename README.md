<!-- One drawing in adjoining slices, made by art/projects.js in BitterSecurity/.github. Keep the tags touching: whitespace between slices shows up as gaps. -->
<p align="center"
><a href="#installation"><picture><source media="(max-width: 760px)" srcset="assets/readme/vigilo-hero-compact.webp"><img align="top" src="assets/readme/vigilo-hero.webp" width="100%" alt="Vigilo by Bitter Security. Source only. An auditing agent for Web3 smart contracts. From Latin: I watch, I guard."></picture></a
><a href="#installation"><picture><source media="(max-width: 760px)" srcset="assets/readme/vigilo-nav-install-compact.webp"><img align="top" src="assets/readme/vigilo-nav-install.webp" width="20%" alt="Install"></picture></a
><a href="findings/cantina-rounding-accumulation.md"><picture><source media="(max-width: 760px)" srcset="assets/readme/vigilo-nav-finding-compact.webp"><img align="top" src="assets/readme/vigilo-nav-finding.webp" width="20%" alt="Finding"></picture></a
><a href="#usage"><picture><source media="(max-width: 760px)" srcset="assets/readme/vigilo-nav-usage-compact.webp"><img align="top" src="assets/readme/vigilo-nav-usage.webp" width="20%" alt="Usage"></picture></a
><a href="packages/bench"><picture><source media="(max-width: 760px)" srcset="assets/readme/vigilo-nav-benchmark-compact.webp"><img align="top" src="assets/readme/vigilo-nav-benchmark.webp" width="20%" alt="Benchmark"></picture></a
><a href="https://discord.gg/TZUYsZgrRG"><picture><source media="(max-width: 760px)" srcset="assets/readme/vigilo-nav-discord-compact.webp"><img align="top" src="assets/readme/vigilo-nav-discord.webp" width="20%" alt="Discord"></picture></a
><a href="#what-is-vigilo"><picture><source media="(max-width: 760px)" srcset="assets/readme/vigilo-about-compact.webp"><img align="top" src="assets/readme/vigilo-about.webp" width="100%" alt="Find the vulnerability before the attacker does. Vigilo runs inside OpenCode or Claude Code, sends specialist agents over a codebase in parallel and backs its findings with proofs of concept."></picture></a
><a href="#the-legion"><picture><source media="(max-width: 760px)" srcset="assets/readme/vigilo-legion-compact.webp"><img align="top" src="assets/readme/vigilo-legion.webp" width="100%" alt="The legion: Vigilo runs the audit, Quaestor plans the scope, Explorator maps the code, Speculator reads the docs, and eight Centuriones specialize by protocol type"></picture></a
><a href="#usage"><picture><source media="(max-width: 760px)" srcset="assets/readme/vigilo-audit-compact.webp"><img align="top" src="assets/readme/vigilo-audit.webp" width="100%" alt="One audit: scope, recon, deep analysis, proof of concept, report"></picture></a
><a href="findings/cantina-rounding-accumulation.md"><picture><source media="(max-width: 760px)" srcset="assets/readme/vigilo-finding-compact.webp"><img align="top" src="assets/readme/vigilo-finding.webp" width="100%" alt="From a live contest: a High severity rounding bug, reported on Cantina as #690 and closed as a duplicate of a confirmed finding. Read the report."></picture></a
><a href="#features"><picture><source media="(max-width: 760px)" srcset="assets/readme/vigilo-classes-compact.webp"><img align="top" src="assets/readme/vigilo-classes.webp" width="100%" alt="Looks for reentrancy, oracle, access control, flash loan, logic, DeFi, token and cross-chain issues in Solidity, Vyper, Cairo and Rust"></picture></a
><a href="#installation"><picture><source media="(max-width: 760px)" srcset="assets/readme/vigilo-start-compact.webp"><img align="top" src="assets/readme/vigilo-start.webp" width="100%" alt="Run from source with Claude Code or OpenCode. Source only for now, not a supported product. The commands can be copied from the text below."></picture></a
><a href="#development"><picture><source media="(max-width: 760px)" srcset="assets/readme/vigilo-contribute-compact.webp"><img align="top" src="assets/readme/vigilo-contribute.webp" width="33.333%" alt="Contribute"></picture></a
><a href="https://github.com/BitterSecurity/Vigilo/issues"><picture><source media="(max-width: 760px)" srcset="assets/readme/vigilo-report-compact.webp"><img align="top" src="assets/readme/vigilo-report.webp" width="33.333%" alt="Report a bug"></picture></a
><a href="mailto:catower917@gmail.com"><picture><source media="(max-width: 760px)" srcset="assets/readme/vigilo-license-compact.webp"><img align="top" src="assets/readme/vigilo-license.webp" width="33.333%" alt="Commercial license"></picture></a
><a href="LICENSE"><picture><source media="(max-width: 760px)" srcset="assets/readme/vigilo-legal-compact.webp"><img align="top" src="assets/readme/vigilo-legal.webp" width="100%" alt="Free for non-production use. Becomes Apache-2.0 on 21 January 2029. BSL 1.1."></picture></a
></p>

## Installation

Vigilo is available as source only for now. It is not a supported product. The `vigilo` package on npm is an older build, so run Vigilo from a clone:

```bash
git clone https://github.com/BitterSecurity/Vigilo.git
```

### Claude Code

From the project you want to audit, start Claude Code with the plugin folder. It is loaded for that session only:

```bash
claude --plugin-dir /path/to/Vigilo/packages/claude
```

### OpenCode

Build the plugin with [Bun](https://bun.sh):

```bash
cd Vigilo/packages/opencode
bun install
bun run build
```

Then add the folder to `~/.config/opencode/opencode.json`, or to `opencode.json` in your project:

```json
{
  "plugins": ["/path/to/Vigilo/packages/opencode"]
}
```

Vigilo then becomes the default agent. Its agents use the model you select in OpenCode, unless one of their preferred models is available.

On OpenCode 1.18.29 or newer, name the list `plugin` and set a default `model`. Without one, Vigilo's agents and commands do not appear:

```json
{
  "model": "anthropic/claude-sonnet-4-5",
  "plugin": ["/path/to/Vigilo/packages/opencode"]
}
```

See the [Installation Guide](./docs/installation.md) for per-project settings and language servers.

## Usage

```bash
cd my-solidity-project

# Start OpenCode, or Claude Code with the plugin folder
opencode

# Start an audit with the full team
/audit

# Or a quick solo audit, without the specialist agents
/audit --quick

# Generate PoC
/poc .vigilo/findings/high/H-01-reentrancy.md
```

<details open>
<summary><b>What is Vigilo?</b></summary>
<br>

From Latin <em>vigilo</em> — "I watch, I guard." An autonomous security legion inspired by the command structure of the Roman army, watching over your smart contracts to find vulnerabilities before attackers do.

### What is Vigilo?

Vigilo is an autonomous security legion for smart contract auditing, inspired by the command structure of the Roman army. It runs inside [OpenCode](https://github.com/anomalyco/opencode), deploying specialized agents in parallel to find vulnerabilities and generate validated PoCs.

#### The Legion

| Agent | Mission |
|-------|---------|
| **Vigilo** | Orchestrates the full audit pipeline |
| **Quaestor** | Pre-audit interview & scope planning |
| **Explorator** | Code reconnaissance — maps structure and flows |
| **Speculator** | Documentation intel — extracts design and invariants |
| **Faber** | Builds the project so findings can be tested |
| **Centuriones** | 8 specialist auditors deployed by protocol type |

<p align="center">
  <img src=".github/assets/opencode.png" alt="Vigilo running in OpenCode" width="720">
</p>

</details>

<details>
<summary><b>Proven in the wild</b></summary>
<br>

### Proven in the Wild

Real vulnerabilities found by Vigilo in live audit contests.

> **All I did was specify the target project and submit the report. Vigilo did the rest.**

<p align="center">
  <a href="./findings/cantina-rounding-accumulation.md">
    <img src=".github/assets/findings/cantina-rounding-accumulation.png" alt="Cantina High Severity Finding" width="600">
  </a>
</p>

<p align="center">
  <em>Cantina — Ceiling Rounding Accumulation (High, duplicate of confirmed finding #71)</em>
  <br>
  <a href="./findings/cantina-rounding-accumulation.md">View full report</a>
</p>

</details>

<details open>
<summary><b>Features, platforms and output</b></summary>
<br>

### Features

- **Automated Audit Workflow**: Scope → Recon (*Exploratores*) → Deep Analysis (*Centuriones*) → PoC → Report
- **Specialized Auditors**: Reentrancy, Oracle, Access Control, Flashloan, Logic, DeFi, Token, Cross-Chain
- **Multi-Language Support**: Solidity, Vyper, Cairo, Rust
- **Foundry Integration**: `forge build`, `forge test`, `forge coverage`
- **LSP Integration**: Goto-definition, references, diagnostics
- **Parallel Analysis**: Multiple auditors running concurrently
- **PoC Validation**: Auto-generate and validate Foundry tests

### Platforms

| Platform | Package | Status |
|----------|---------|--------|
| [OpenCode](https://github.com/anomalyco/opencode) | [`packages/opencode`](./packages/opencode) | Source only, OpenCode 2 or 1.18.29 and newer |
| [Claude Code](https://claude.ai/code) | [`packages/claude`](./packages/claude) | Source only |

> **Why OpenCode?** More flexibility with model selection, better plugin extensibility, and cost-effective auditing with configurable models per auditor.

### Directory Structure

```
.vigilo/
├── recon/           # Explorator & Speculator outputs
├── findings/        # Vulnerability findings
│   ├── high/
│   └── medium/
├── poc/             # PoC validation logs
└── reports/         # Final reports
```

</details>

<details>
<summary><b>Benchmarking</b></summary>
<br>

### Benchmarking

Measure Vigilo's audit accuracy against verified security reports from Code4rena, Sherlock, and Cantina.

```bash
cd packages/bench
bun install

# Run full benchmark pipeline
bun src/cli.ts sherlock_cork-protocol_2025_01 -w -v
```

**Pipeline:** checkout → audit → score → report

See [`packages/bench`](./packages/bench) for full documentation.

</details>

<details>
<summary><b>Troubleshooting and uninstalling</b></summary>
<br>

### Troubleshooting

```bash
cd packages/opencode
bun src/cli/index.ts doctor --verbose
```

| Issue | Solution |
|-------|----------|
| OpenCode not found | Install from https://github.com/anomalyco/opencode |
| Foundry not found | `curl -L https://foundry.paradigm.xyz \| bash && foundryup` |
| Vigilo not registered | Check the plugin path in `opencode.json`. On OpenCode 1, also set a default `model` |

#### Uninstallation

1. Remove the plugin from your OpenCode config:

```bash
# Edit ~/.config/opencode/opencode.json and remove the Vigilo path from the plugin array
```

2. Remove configuration files:

```bash
rm -f ~/.config/opencode/vigilo.json
```

3. Verify removal:

```bash
opencode --version
```

</details>

<details open>
<summary><b>Development</b></summary>
<br>

### Development

For contributors working on Vigilo itself.

#### Setup

```bash
git clone https://github.com/BitterSecurity/Vigilo.git
cd Vigilo/packages/opencode
bun install
bun link
```

#### Development Mode

1. **Configure local plugin path** in `~/.config/opencode/opencode.json`:

```json
{
  "plugins": ["/path/to/Vigilo/packages/opencode"]
}
```

2. **Run watch mode**:

```bash
bun run dev
```

3. **Restart OpenCode** to load changes.

#### Quick Commands

| Task | Command |
|------|---------|
| Build | `bun run build` |
| Watch mode | `bun run dev` |
| Run doctor | `bun src/cli/index.ts doctor --verbose` |

</details>

## License

[Business Source License 1.1](LICENSE)

- **Non-production use**: Free
- **Production use**: Requires commercial license
- **Change Date**: 2029-01-21 (converts to Apache-2.0)

Commercial licensing: catower917@gmail.com

[![GitHub Stars](https://img.shields.io/github/stars/BitterSecurity/Vigilo?color=ffcb47&labelColor=black&style=flat-square)](https://github.com/BitterSecurity/Vigilo/stargazers)
[![GitHub Issues](https://img.shields.io/github/issues/BitterSecurity/Vigilo?color=ff80eb&labelColor=black&style=flat-square)](https://github.com/BitterSecurity/Vigilo/issues)
[![License](https://img.shields.io/badge/license-BSL--1.1-white?labelColor=black&style=flat-square)](https://github.com/BitterSecurity/Vigilo/blob/main/LICENSE)
