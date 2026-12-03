<div align="center">
  <img src="website/public/assets/kurocat-icon.png" alt="KuroCat" width="76" height="76" />
  <h1>KuroCat — 多角色扩展衍生版</h1>
  <p>
    <strong>基于 <a href="https://github.com/qianyiai/KuroCat">qianyiai/KuroCat</a>（同步至上游 <code>v5.1.7</code>）的跨平台桌面打字宠物 &amp; AI 编程伴侣衍生版</strong><br />
    <sub>Rust + Tauri v2 · 3D/2D 官方猫宠 + 大肥鱼 + 可扩展 2.5D 角色框架 · Windows / macOS / Linux / 麒麟 V10 · 内置 MCP 与角色适配 Skill</sub>
  </p>

  <p>
    <strong>🇨🇳 简体中文</strong> &nbsp;·&nbsp;
    <a href="./README.en.md">🇺🇸 English</a> &nbsp;·&nbsp;
    <a href="https://github.com/nix18/KuroCat/releases/latest">📥 最新下载</a> &nbsp;·&nbsp;
    <a href="./skills/kurocat-character-adapter/SKILL.md">🧩 新角色适配 Skill</a> &nbsp;·&nbsp;
    <a href="https://github.com/qianyiai/KuroCat">🐱 上游仓库</a>
  </p>

  <p>
    <a href="https://github.com/nix18/KuroCat/releases/latest"><img src="https://img.shields.io/github/v/release/nix18/KuroCat?style=flat-square&color=38bdf8" alt="Latest Release" /></a>
    <a href="https://github.com/nix18/KuroCat/actions/workflows/release.yml"><img src="https://img.shields.io/github/actions/workflow/status/nix18/KuroCat/release.yml?style=flat-square&label=Cross-Platform%20CI" alt="CI Status" /></a>
    <a href="./LICENSE"><img src="https://img.shields.io/github/license/nix18/KuroCat?style=flat-square&color=22c55e" alt="MIT License" /></a>
    <img src="https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux%20%7C%20Kylin%20V10-818cf8?style=flat-square" alt="Cross Platform" />
  </p>
</div>

## 🎬 实机演示

完整保留上游 **6 款 3D/2D 官方猫咪 + 大肥鱼鲸鱼娘 + MCP 参数化自定义猫咪**，并新增可扩展的 **2.5D 单图 2D 双四元数（DQ）测地蒙皮角色框架**（内置「铃兰」、「奶龙·疯帽子」与无衣「奶龙·经典原版」三款实机动态示例）：

<table>
  <tr>
    <td align="center" width="50%" valign="top">
      <img src="docs/wake-pet-demo.webp" alt="KuroCat 3D 小黑猫实机演示" width="320" />
      <br />
      <strong>🐈‍⬛ 3D / 2D 官方猫咪（含名牌、耳机与午睡互动）</strong>
    </td>
    <td align="center" width="50%" valign="top">
      <img src="docs/whale-demo.webp" alt="KuroCat 大肥鱼鲸鱼娘实机演示" width="320" />
      <br />
      <strong>🐳 大肥鱼（鲸鱼娘）与多形态键鼠联动</strong>
    </td>
  </tr>
</table>

<table>
  <tr>
    <td align="center" width="33%" valign="top">
      <img src="docs/rosewatch-demo.webp" alt="2.5D 角色动态演示：铃兰 + 3D 键鼠打字 + Codex 状态气泡 + 流行舞" width="240" />
      <br />
      <strong>🌸 铃兰·时光花园（双骨无缝 DQ 雪纺袖 + 流行卡点编舞）</strong>
    </td>
    <td align="center" width="33%" valign="top">
      <img src="docs/nailong-demo.webp" alt="2.5D 角色动态演示：奶龙疯帽子 + 3D 键鼠打字 + Codex 状态气泡 + 流行舞" width="240" />
      <br />
      <strong>🎩 奶龙·疯帽子（10 骨骼测地蒙皮 + 礼帽/怀表联动）</strong>
    </td>
    <td align="center" width="33%" valign="top">
      <img src="docs/nailong-classic-demo.webp" alt="2.5D 角色动态演示：奶龙经典原版 + 3D 键鼠打字 + Claude 状态气泡 + 流行舞" width="240" />
      <br />
      <strong>💛 奶龙·经典原版（无衣圆润单图 DQ 蒙皮 + 灵动尾摆）</strong>
    </td>
  </tr>
</table>

## 📥 快速下载

前往 [**Releases 最新版本**](https://github.com/nix18/KuroCat/releases/latest) 或 [**Actions 构建产物**](https://github.com/nix18/KuroCat/actions/workflows/release.yml) 获取全平台安装包：

| 平台 | 说明 | 产物格式 |
| --- | --- | --- |
| **🪟 Windows (x64)** | Windows 10 / 11（65% / 98% / 108% / MacBook 布局） | `*-x64-setup.exe` · `*-win-x64-*.zip` 便携版 |
| **🍎 macOS (Universal)** | Apple Silicon + Intel 双架构（原生支持白/黑 MacBook 键盘与触控板） | `*-macos-universal.dmg` · `*.app.tar.gz` |
| **🐧 Linux (AMD64 / ARM64)** | Ubuntu / Debian / 树莓派 / 飞腾 / 鲲鹏 | `*-linux-amd64.deb` / `.AppImage` · `arm64` |
| **🐉 银河麒麟 V10 SP1** | 原生 GTK3 + WebKitGTK-4.0 专版（GLIBC 2.31） | `*-kylin-v10-amd64.deb` · `arm64.deb` |

<details>
<summary>🍎 <b>macOS 首次启动与权限提示</b></summary>

- 未购 Apple Developer 商业签名前，首次安装 `.dmg` 后在终端执行一次解除隔离属性即可：
  ```bash
  xattr -cr /Applications/KuroCat.app && open /Applications/KuroCat.app
  ```
- 在「系统设置 → 隐私与安全性」中同时开启 **辅助功能** 与 **输入监控** 中的 `KuroCat`，即可响应全局键鼠。

</details>

## ✨ 衍生版优化与核心特性

在完整继承上游 KuroCat `v5.1.7`（3D/2D 猫咪、大肥鱼、输密码自动闭眼、OBS 透明源 & Chroma Live 采集、多会话 AI 状态气泡、双语鱼形名牌、全屏避让、低内存运行时、跨平台原生优化）的基础上，本衍生版重点增强：

- **🧩 可扩展 2.5D 角色框架与 2D DQ 测地蒙皮**：内置共享二阶弹簧物理（`Spring1D`）、扁平空间约束（`FLAT`）、12 骨骼 2D 双四元数（DQ）保体积测地蒙皮与无抽搐刚体连续袖管解算，融合流行卡点/偶像编舞及「开场 1 次随机动作 + 键鼠活跃停手触发」克制陪伴调度，支持快速扩展任意二次元/毛绒/IP 角色。
- **💬 贴头居中 AI 状态气泡**：修复自定义角色（含小缩放与 OBS 场景）的 `Codex` / `Claude` / `MCP` 状态提示框定位，气泡水平精准居中于角色头部上方约 0.5 cm，并自动向屏幕上缘安全约束，避免偏远或截断。
- **🍎 macOS 深度桌面适配**：支持 2.5D 角色无缝搭配黑/白 MacBook 键盘与 Magic Trackpad，完善站立角色轮廓点击穿透与 Universal 构建打包。
- **⚡ 多平台流水线同步**：完整继承上游 Windows / macOS Universal / Linux (`amd64` + `arm64`) / 银河麒麟 V10 多平台 GitHub Actions 自动构建与单元测试。

## 🤖 AI 编程伴侣、MCP 与新角色快速适配 Skill

KuroCat 内置零依赖 Stdio MCP 服务（`KuroCat --mcp`）与 HTTP Streamable MCP，可直接接入 **Antigravity、Claude Code、Codex、Cursor、Windsurf** 等 AI 客户端：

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
> Windows 下将 `command` 替换为 `KuroCat.exe` 的实际路径。

### 🧩 内置「新角色快速适配方法论」Skill

本衍生版将从零适配高灵动度 2.5D 自定义角色的完整方法论（无眼分层图集切图、去溢色打包、统一骨架防分离、袖口包覆手臂、`Spring1D` 物理、3D 桌面构图、状态气泡锚点与全栈集成清单）沉淀为标准 Skill，并**直接内嵌到 MCP 服务中**：

- **仓库 Skill 文件**：[`skills/kurocat-character-adapter/SKILL.md`](./skills/kurocat-character-adapter/SKILL.md)（可直接供支持 Agent Skills 的 AI 工具加载）
- **MCP Tool**：调用 `get_character_adapter_skill` 即可获取完整方法论与关键文件索引
- **MCP Prompt**：调用 `adapt-kurocat-character`（支持传入 `characterName`、`style`）一键开启新角色适配流程
- **MCP Resource**：读取 `kurocat://skills/character-adapter`（`text/markdown`）

同时继续支持上游全部 MCP 工具：`list_cats`、`get_cat_schema`、`upsert_cat`、`patch_cat`、`switch_cat`、`set_agent_status`、`trigger_action` 等。

## 🛠️ 本地构建

安装 Node.js 22+、Rust 与 [Tauri v2 构建依赖](https://v2.tauri.app/start/prerequisites/)后执行：

```bash
npm ci
npm run build                        # 仅编译前端静态资源与类型检查
npm run tauri -- build               # 构建当前平台原生应用
```

推送 `vX.Y.Z` 标签或手动触发 [`.github/workflows/release.yml`](.github/workflows/release.yml) 即可自动产出 Windows、macOS Universal、Linux 与银河麒麟 V10 全平台包。

## 📄 上游来源与开源协议

- **上游项目**：[qianyiai/KuroCat](https://github.com/qianyiai/KuroCat)（本仓库直接 Fork 自上游并保持提交历史兼容，便于持续同步与向上游提 PR）。
- **开源协议**：源代码沿用 [MIT License](./LICENSE)；内置示例素材归属见 [`docs/rosewatch-assets.md`](./docs/rosewatch-assets.md) 与 [`src/assets/dafeiyu/LICENSE-MIT.txt`](./src/assets/dafeiyu/LICENSE-MIT.txt)。
