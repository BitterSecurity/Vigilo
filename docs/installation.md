# Installation Guide

Vigilo is available as source only for now. It is not a supported product. The `vigilo` package on npm is an older build, so run Vigilo from a clone:

```bash
git clone https://github.com/BitterSecurity/Vigilo.git
```

## Prerequisites

- **[Bun](https://bun.sh)** (to build the OpenCode plugin)
- **Node.js** v18+ (for the Claude Code language server scripts)
- **Foundry** (for PoC testing) - [Installation](https://book.getfoundry.sh/getting-started/installation)

## Claude Code

From the project you want to audit, start Claude Code with the plugin folder. It is loaded for that session only:

```bash
claude --plugin-dir /path/to/Vigilo/packages/claude
```

## OpenCode

Build the plugin with [Bun](https://bun.sh):

```bash
cd Vigilo/packages/opencode
bun install
bun run build
```

### Configure OpenCode

Add to your OpenCode config (`~/.config/opencode/opencode.json` or project's `opencode.json`):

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

### Per-Project Configuration

Create `.opencode/vigilo.json` in your project:

```json
{
  "auditors": {
    "vigilo": { "model": "anthropic/claude-opus-4-5" },
    "explorator": { "model": "anthropic/claude-sonnet-4-5" },
    "speculator": { "model": "anthropic/claude-sonnet-4-5" },
    "reentrancy-auditor": { "model": "anthropic/claude-sonnet-4-5" }
  }
}
```

## Development Mode

For contributors developing Vigilo locally.

### Setup

```bash
git clone https://github.com/BitterSecurity/Vigilo.git
cd Vigilo/packages/opencode
bun install
bun link
```

### Configure Local Plugin

Edit `~/.config/opencode/opencode.json`:

```json
{
  "plugins": ["/path/to/Vigilo/packages/opencode"]
}
```

Replace with your actual path. On OpenCode 1 the list is named `plugin`.

### Development Workflow

**Terminal 1** - Watch mode (auto-rebuild on changes):
```bash
cd Vigilo/packages/opencode
bun run dev
```

**Terminal 2** - Run OpenCode:
```bash
opencode
```

After modifying source files, restart OpenCode to load the updated plugin.

### Quick Commands

| Task | Command |
|------|---------|
| Build once | `bun run build` |
| Watch mode | `bun run dev` |
| Run diagnostics | `bun src/cli/index.ts doctor --verbose` |

---

## LSP Servers (Optional)

For enhanced code analysis:

| Language | Server | Install |
|----------|--------|---------|
| Solidity | `nomicfoundation-solidity-language-server` | `npm i -g @nomicfoundation/solidity-language-server` |
| Rust | `rust-analyzer` | `rustup component add rust-analyzer` |
| Cairo | `scarb` | [Scarb Installation](https://docs.swmansion.com/scarb/) |

### Quick Install Scripts

**Windows:**
```powershell
cd packages/claude
.\lsp_install.ps1
```

**Linux/macOS:**
```bash
cd packages/claude
./lsp_install.sh
```
