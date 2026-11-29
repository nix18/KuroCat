<div align="center">
  <img src="website/public/assets/kurocat-icon.png" alt="KuroCat" width="76" height="76" />
  <h1>KuroCat — Multi-Character Derivative Edition</h1>
  <p>
    <strong>Cross-platform transparent desktop typing pet &amp; AI coding companion forked from <a href="https://github.com/qianyiai/KuroCat">qianyiai/KuroCat</a> (synced to upstream <code>v5.1.7</code>)</strong><br />
    <sub>Rust + Tauri v2 · Official 3D/2D Cats + BigFish + Extensible 2.5D Character Framework · Windows / macOS / Linux / Kylin V10 · Built-in MCP &amp; Character Adapter Skill</sub>
  </p>

  <p>
    <a href="./README.md">🇨🇳 简体中文</a> &nbsp;·&nbsp;
    <strong>🇺🇸 English</strong> &nbsp;·&nbsp;
    <a href="https://github.com/nix18/KuroCat/releases/latest">📥 Releases</a> &nbsp;·&nbsp;
    <a href="./skills/kurocat-character-adapter/SKILL.md">🧩 Character Adapter Skill</a> &nbsp;·&nbsp;
    <a href="https://github.com/qianyiai/KuroCat">🐱 Upstream Repo</a>
  </p>

  <p>
    <a href="https://github.com/nix18/KuroCat/releases/latest"><img src="https://img.shields.io/github/v/release/nix18/KuroCat?style=flat-square&color=38bdf8" alt="Latest Release" /></a>
    <a href="https://github.com/nix18/KuroCat/actions/workflows/release.yml"><img src="https://img.shields.io/github/actions/workflow/status/nix18/KuroCat/release.yml?style=flat-square&label=Cross-Platform%20CI" alt="CI Status" /></a>
    <a href="./LICENSE"><img src="https://img.shields.io/github/license/nix18/KuroCat?style=flat-square&color=22c55e" alt="MIT License" /></a>
    <img src="https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux%20%7C%20Kylin%20V10-818cf8?style=flat-square" alt="Cross Platform" />
  </p>
</div>

## 🎬 Live Showcase

Includes all upstream **3D/2D cats, BigFish, and parametric MCP custom cats**, plus an extensible **2.5D layered character engine** (bundled examples: Rosewatch & Mad Hatter Nailong):

<table>
  <tr>
    <td align="center" width="50%" valign="top">
      <img src="docs/wake-pet-demo-en.webp" alt="KuroCat 3D Black Cat demo" width="320" />
      <br />
      <strong>🐈‍⬛ Official 3D / 2D Cats (Name Tags, Headset &amp; Nap Interactions)</strong>
    </td>
    <td align="center" width="50%" valign="top">
      <img src="docs/whale-demo-en.webp" alt="KuroCat BigFish demo" width="320" />
      <br />
      <strong>🐳 BigFish &amp; Multi-Layout 3D Desk Sync</strong>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%" valign="top">
      <img src="docs/rosewatch-preview.png" alt="2.5D character example: Rosewatch with 3D desk and Codex status pill" width="280" />
      <br />
      <strong>🌸 2.5D Example: Rosewatch (2nd-Order Spring Physics &amp; Flowing Hair/Skirt)</strong>
    </td>
    <td align="center" width="50%" valign="top">
      <img src="docs/nailong-preview.png" alt="2.5D character example: Mad Hatter Nailong with 3D desk and Codex status pill" width="280" />
      <br />
      <strong>🎩 2.5D Example: Mad Hatter Nailong (Bouncing Top Hat, Feather &amp; Pocket Watch)</strong>
    </td>
  </tr>
</table>

## 📥 Downloads

Grab prebuilt packages from [**GitHub Releases**](https://github.com/nix18/KuroCat/releases/latest) or [**GitHub Actions Artifacts**](https://github.com/nix18/KuroCat/actions/workflows/release.yml):

| Platform | Target | Packages |
| --- | --- | --- |
| **🪟 Windows (x64)** | Windows 10 / 11 (65% / 98% / 108% / MacBook layouts) | `*-x64-setup.exe` · `*-win-x64-*.zip` portable |
| **🍎 macOS (Universal)** | Apple Silicon + Intel (native MacBook white/black keyboard &amp; Magic Trackpad) | `*-macos-universal.dmg` · `*.app.tar.gz` |
| **🐧 Linux (AMD64 / ARM64)** | Ubuntu / Debian / ARM64 desktops | `*-linux-amd64.deb` / `.AppImage` · `arm64` |
| **🐉 KylinOS V10 SP1** | Native GTK3 + WebKitGTK-4.0 build (GLIBC 2.31) | `*-kylin-v10-amd64.deb` · `arm64.deb` |

<details>
<summary>🍎 <b>macOS First-Launch &amp; Permissions</b></summary>

- Remove quarantine once after dragging `KuroCat.app` to `/Applications`:
  ```bash
  xattr -cr /Applications/KuroCat.app && open /Applications/KuroCat.app
  ```
- Enable **Accessibility** and **Input Monitoring** for `KuroCat` under *System Settings → Privacy & Security* for global key/mouse reactions.

</details>

## ✨ Derivative Highlights

Built on top of upstream KuroCat `v5.1.7` (3D/2D cats, BigFish, password privacy guard, OBS transparent & Live Chroma capture, multi-session AI status bubbles, fish name tags, fullscreen yield, and low-memory runtime):

- **🧩 Extensible 2.5D Character Engine**: Shared 2nd-order damped spring physics (`Spring1D`) and curved strip deformation (`drawFlexVerticalSprite`) with 2.5D cursor parallax, 12 expressive motions, and real 3D keyboard/mouse/trackpad sync — designed to adapt any anime, plush, or mascot character cleanly.
- **💬 Head-Centered AI Status Bubbles**: Calibrated vertical clearance (~0.5 cm above character head/hat) and horizontal head-center tracking for standing custom characters across normal scale, small scale, and OBS mode, with safe screen-edge clamping.
- **🍎 macOS Native Desk Integration**: Full MacBook black/white finish & Magic Trackpad 3D desk support for 2.5D characters, standing silhouette click-through hit-testing, and Universal macOS packaging.
- **⚡ Upstream Multi-Platform CI**: Unified GitHub Actions pipeline building Windows, macOS Universal, Linux (`amd64` / `arm64`), and KylinOS V10 with automated Rust unit tests.

## 🤖 AI Companion, MCP & Built-in Character Adapter Skill

Connect KuroCat's zero-dependency Stdio MCP server (`KuroCat --mcp`) to **Antigravity, Claude Code, Codex, Cursor, or Windsurf**:

```json
{
  "mcpServers": {
    "kurocat": {
      "command": "/Applications/KuroCat.app/Contents/MacOS/KuroCat",
      "args": ["--mcp"]
    }
  }
}
```

### 🧩 Built-in Character Adapter Skill

The end-to-end methodology for adapting new 2.5D custom characters (eyeless modular sprite atlases, chroma despill, unified zero-detachment rig, sleeve-seated limbs, `Spring1D` physics, 3D desk framing, status bubble anchoring, and full-stack checklist) is packaged both as a standalone Agent Skill and directly inside KuroCat's MCP server:

- **Skill File**: [`skills/kurocat-character-adapter/SKILL.md`](./skills/kurocat-character-adapter/SKILL.md)
- **MCP Tool**: `get_character_adapter_skill`
- **MCP Prompt**: `adapt-kurocat-character` (optional `characterName`, `style`)
- **MCP Resource**: `kurocat://skills/character-adapter` (`text/markdown`)

## 🛠️ Build from Source

Install Node.js 22+, Rust, and [Tauri v2 prerequisites](https://v2.tauri.app/start/prerequisites/):

```bash
npm ci
npm run build
npm run tauri -- build
```

Push a `vX.Y.Z` tag or manually dispatch [`.github/workflows/release.yml`](.github/workflows/release.yml) to build all desktop platforms in CI.

## 📄 Upstream & License

- Forked directly from [qianyiai/KuroCat](https://github.com/qianyiai/KuroCat) with preserved commit ancestry for effortless upstream sync and PR contributions.
- Released under the [MIT License](./LICENSE). Character asset attributions are documented in [`docs/rosewatch-assets.md`](./docs/rosewatch-assets.md) and [`src/assets/dafeiyu/LICENSE-MIT.txt`](./src/assets/dafeiyu/LICENSE-MIT.txt).
