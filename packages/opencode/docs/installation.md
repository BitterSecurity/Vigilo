# Installation

Vigilo is available as source only for now. It is not a supported product. Do not install the `vigilo` package from npm. It is an older build.

Follow the [Installation Guide](https://github.com/BitterSecurity/Vigilo/blob/main/docs/installation.md) to run Vigilo from a clone, with Claude Code or OpenCode.

## For LLM Agents

1. Read the guide above: https://raw.githubusercontent.com/BitterSecurity/Vigilo/main/docs/installation.md
2. Tell the user that Vigilo is source only. Check `opencode --version`: version 2 lists it under `plugins`, version 1 under `plugin`.
3. Ask before you change their OpenCode configuration, and keep their existing settings.
4. Check the setup from `packages/opencode` with `bun src/cli/index.ts doctor --verbose`.
