# Nexbr

[简体中文](README.zh-CN.md)

Nexbr is the desktop successor to the WebAgent browser extension: a multi-account web-AI desktop app with the full WebAgent capability set built in. Every window/slot is isolated (its own login state), so you can run many platforms and many accounts side by side.

- **GPT / Gemini**: connect to local tools via MCP
- **DeepSeek, Google AI Studio, Kimi, Qwen, Doubao, Z.ai, Duck.ai, Claude** and other web AIs: connect via the WebAgent injection protocol — the AI outputs a `nexus` code block to call local tools (run commands, read/write files, …) and results are refilled into the chat automatically
- Right-side WebAgent panel: prompt injection, auto-execute, silent memory, data masking, safety polish, rate-limit cooldown, refill buffer, consecutive-call limit (up to 100 rounds), per-message protocol reminder, execution log panel
- Custom sites auto-resolve their favicon; shortcuts work at any focus; minimalist black/white/gray UI
- **Interface language**: follows your system locale by default (Chinese on zh locales, English everywhere else); switchable in Settings (System / 简体中文 / English). The injected protocol prompt and reminders follow the interface language too.

## Platform support

| OS | Status | Notes |
|---|---|---|
| Windows | ✅ Full | Embedded real Chrome, all features |
| macOS | ⚠️ Usable | GitHub Actions builds dmg/zip (x64 + arm64); real Chrome opens as a separate window (no embedding); **unsigned** — first launch needs right-click → Open, or allow it in System Settings |
| Linux | ⚠️ Usable | GitHub Actions builds AppImage/deb; real Chrome opens as a separate window (needs Chrome/Chromium/Edge installed) |

Local tool execution requires the Nexus local bridge running on your machine (`127.0.0.1:8787` / bridge port `47890`). Without Nexus, Nexbr still works as a multi-account browser, but tool calls cannot execute.

## Safe defaults

- **Auto-execute is off by default**: when the AI requests a tool, a card waits for your confirmation in the right panel; click Run to execute. Turn auto-execute on once you are comfortable.
- **Data masking is on by default**: keys/tokens/paths in refilled results are masked.
- Dangerous actions (delete/push, etc.) require confirmation by default.

## Download

Grab the installer for your OS from [Releases](../../releases). You can also trigger a build manually on the Actions page and download the artifacts.

## Build from source

Requires Node 20+ and pnpm 9:

```bash
pnpm install
pnpm run build
pnpm run pack        # package for current OS
pnpm run pack:win    # Windows
pnpm run pack:mac    # macOS
pnpm run pack:linux  # Linux
```

Release builds for all three OSes are produced by GitHub Actions (`.github/workflows/build.yml`) whenever a `v*` tag is pushed, and can also be triggered manually.

## Legacy browser extension

The original WebAgent browser extension (2.0.7) is no longer maintained. Its code is archived at tag `extension-v2.0.7` and branch `legacy-extension`.

## Acknowledgements

Thanks to the LINUX DO community for its welcoming space for technical discussion and support for open-source sharing.

Thanks to AtomGit for hosting a mirror of WebCodex in China, making it easier for users in mainland China to access the project and find its releases.

## License

GPL-3.0, see [LICENSE](LICENSE).
