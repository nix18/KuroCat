<div align="center">
  <img src="website/public/assets/kurocat-icon.png" alt="KuroCat" width="76" height="76" />
  <h1>KuroCat — Multi-Character Derivative Edition</h1>
  <p>
    <strong>Cross-platform transparent desktop typing pet &amp; AI coding companion forked from <a href="https://github.com/qianyiai/KuroCat">qianyiai/KuroCat</a> (synced to upstream <code>v5.1.7</code>)</strong><br />
    <sub>Rust + Tauri v2 · Official 3D/2D Cats + 4 HD Chibi Big-Head Companions with Third-Hand Tails · Windows / macOS / Linux / Kylin V10 · Built-in MCP</sub>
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

Includes all upstream **3D/2D cats & parametric MCP custom cats**, upgrades **BigFish to a 4× AI Super-Resolved HD edition (`896×1112`)**, and reimagines **Rosewatch, Mad Hatter Nailong & Classic Nailong** on the unified BigFish-style chibi big-head + animated "third hand" tail template:

<table>
  <tr>
    <td align="center" width="50%" valign="top">
      <img src="docs/wake-pet-demo-en.webp" alt="KuroCat 3D Black Cat demo" width="320" />
      <br />
      <strong>🐈‍⬛ Official 3D / 2D Cats (Name Tags, Headset &amp; Nap Interactions)</strong>
    </td>
    <td align="center" width="50%" valign="top">
      <img src="docs/whale-demo-en.webp" alt="KuroCat 4x HD BigFish demo" width="320" />
      <br />
      <strong>🐳 BigFish (4× AI HD Remaster &amp; Whale-Tail Third Hand)</strong>
    </td>
  </tr>
</table>

<table>
  <tr>
    <td align="center" width="33%" valign="top">
      <img src="docs/rosewatch-demo.webp" alt="HD Chibi demo: Rosewatch with fluffy plush tail third hand and Codex status bubble" width="240" />
      <br />
      <strong>🌸 Rosewatch (HD Chibi &amp; Fluffy Cat-Fox Plush Tail Third Hand)</strong>
    </td>
    <td align="center" width="33%" valign="top">
      <img src="docs/nailong-demo.webp" alt="HD Chibi demo: Mad Hatter Nailong with bouncy dino tail third hand and Codex status bubble" width="240" />
      <br />
      <strong>🎩 Mad Hatter Nailong (HD Chibi &amp; Bouncy Dino Tail Third Hand)</strong>
    </td>
    <td align="center" width="33%" valign="top">
      <img src="docs/nailong-classic-demo.webp" alt="HD Chibi demo: Classic Nailong with bare paws, bouncy dino tail third hand and Claude status bubble" width="240" />
      <br />
      <strong>💛 Classic Nailong (HD Chibi &amp; Bare Plush Paws + Dino Tail Third Hand)</strong>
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

- **🎨 Unified Multi-Skin HD Chibi Template & 4× AI Super-Resolved BigFish**: Remastered all 4 BigFish sprites to crisp `896×1112` RGBA (repairing the original edge notch) and unified Rosewatch, Mad Hatter Nailong, and Classic Nailong onto the same lightweight native 2D big-head chibi template (removing the legacy 2.5D standing pipeline), complete with Live2D eye gaze tracking, custom sleeves/plush paws, 3-limb mouse+keyboard+tail concurrency, privacy eye-cover, and edge peeking.
- **🐾 Signature Character "Third Hand" Tails**: BigFish keeps her ocean-blue whale tail & water ripples; Rosewatch swings a fluffy chestnut-to-cream cat-fox plush tail with golden-pink ripples & `💛/✨` sparkles; both Nailongs swing a bouncy golden dinosaur tail (cream underbelly + amber dorsal ridges) with sunny ripples & `💛/⭐` sparkles.
- **💬 Head-Centered AI Status Bubbles**: Calibrated vertical headroom above all 4 chibi companions (including extra top-hat clearance for Mad Hatter Nailong) across normal scale and OBS mode.
- **⚡ Upstream Multi-Platform CI**: Unified GitHub Actions pipeline building Windows, macOS Universal, Linux (`amd64` / `arm64`), and KylinOS V10 with automated Rust & Node unit tests.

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
