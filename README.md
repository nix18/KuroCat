<div align="center">
  <img src="docs/kurocat-icon.png" alt="KuroCat" width="76" height="76" />
  <h1>KuroCat — 多角色扩展衍生版</h1>
  <p>
    <strong>基于 <a href="https://github.com/qianyiai/KuroCat">qianyiai/KuroCat</a>（同步至上游 <code>v5.2.5</code>）的跨平台桌面打字宠物 &amp; AI 编程伴侣衍生版</strong><br />
    <sub>Rust + Tauri v2 · 3D/2D 音乐厅钢琴 &amp; 4K 音游 · 生态鱼缸 · 温暖陪伴 · 13 款高清 Q 版大头带尾巴角色 · 开源技能广场（内置浮空筑梦岛 v1.0.0 &amp; 星轨弹珠工坊 v1.1.0）· Windows / macOS / Linux / 麒麟 V10 · 内置 MCP</sub>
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
    <a href="https://kurocat.org/skills/"><img src="https://img.shields.io/badge/%E6%8A%80%E8%83%BD%E5%B9%BF%E5%9C%BA-kurocat.org%2Fskills-d4f044?style=flat-square&labelColor=18181b" alt="KuroCat 技能广场" /></a>
    <a href="https://kurocat.org/skins/"><img src="https://img.shields.io/badge/%E7%9A%AE%E8%82%A4%E5%B9%BF%E5%9C%BA-kurocat.org%2Fskins-d4f044?style=flat-square&labelColor=18181b" alt="KuroCat 皮肤广场" /></a>
    <img src="https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux%20%7C%20Kylin%20V10-818cf8?style=flat-square" alt="Cross Platform" />
  </p>
</div>

## 🎬 实机演示

完整保留上游 `v5.2.5` **3D/2D 音乐厅钢琴（26 首经典曲目 + 4K 节奏大师 + MCP 学新曲）、生态鱼缸、温暖陪伴、桌面 HUD 显隐快捷键（`Alt+Shift+H`）、200% 超大缩放、手织圣诞红围巾、KuroSkill API v2（贴猫 Skill Dock 实时进度/倒计时/快捷操作与头顶战报气泡、技能一键更新）、阿拉伯语 RTL 支持、开源技能广场（内置 🏝️ 浮空筑梦岛 `KCS-SKYWEAVE-ISLES` v1.0.0 / 🔮 星轨弹珠台 `KCS-STARLIGHT-PINBALL` v1.1.0 / 猫猫咖啡厅 3D / 今日打字战绩）+ 6 款 3D/2D 官方猫咪 + MCP 参数化自定义猫咪**，内置 **13 款统一高清 Q 版大头 + Live2D 视线追踪 + 专属尾巴「第三只手」拍键**角色（`896×1112` RGBA 高清精灵）：除 **4× AI 超分大肥鱼、铃兰·时光花园（蓝金蕾丝蝴蝶结长飘带尾）、奶龙·疯帽子、奶龙·经典原版**外，新增 **豆包、GPT·白龙娘、Gemini·星光偶像（粉/金异瞳）、咕咕嘎嘎、Grok·哥特双马尾、Qwen·青紫华裳、Kimi·月相少女、GLM·智谱狐娘、MiniMax·海螺娘** 9 款 AI 拟人角色！

<table>
  <tr>
    <td align="center" width="33%" valign="top">
      <img src="docs/hero-demo.webp" alt="KuroCat 3D 小黑猫实机演示" width="240" />
      <br />
      <strong>🐈‍⬛ 3D / 2D 官方猫咪 &amp; 奶蛙 3D（皮肤广场与互动）</strong>
    </td>
    <td align="center" width="33%" valign="top">
      <img src="docs/whale-demo.webp" alt="KuroCat 4× 高清大肥鱼鲸鱼娘实机演示" width="240" />
      <br />
      <strong>🐳 大肥鱼（4× AI 超分重制 · 鲸鱼尾第三只手）</strong>
    </td>
    <td align="center" width="33%" valign="top">
      <img src="docs/chibi-fishing-demo.webp" alt="KuroCat 13 款高清 Q 版伴侣帆船钓鱼实机演示" width="240" />
      <br />
      <strong>⛵ 全员适配 v5.2.2 帆船钓鱼（草帽/皇冠 + 专属尾巴）</strong>
    </td>
  </tr>
</table>

<table>
  <tr>
    <td align="center" width="33%" valign="top">
      <img src="docs/rosewatch-demo.webp" alt="高清 Q 版动态演示：铃兰·时光花园 + 蓝金蕾丝蝴蝶结长飘带尾第三只手 + Codex 状态气泡" width="240" />
      <br />
      <strong>💠 铃兰·时光花园（高清 Q 版 + 蓝金蕾丝蝴蝶结长飘带尾）</strong>
    </td>
    <td align="center" width="33%" valign="top">
      <img src="docs/nailong-demo.webp" alt="高清 Q 版动态演示：奶龙·疯帽子 + Q 弹恐龙尾第三只手 + Codex 状态气泡" width="240" />
      <br />
      <strong>🎩 奶龙·疯帽子（高清 Q 版 + 礼帽怀表 + 恐龙尾第三只手）</strong>
    </td>
    <td align="center" width="33%" valign="top">
      <img src="docs/nailong-classic-demo.webp" alt="高清 Q 版动态演示：奶龙·经典原版 + 裸爪恐龙尾第三只手 + Claude 状态气泡" width="240" />
      <br />
      <strong>🐲 奶龙·经典原版（高清 Q 版 + 无衣软萌小爪 + 恐龙尾第三只手）</strong>
    </td>
  </tr>
</table>

<div align="center">
  <img src="docs/pachinko-demo.webp" alt="星轨打字弹珠 2.0 · 桌宠弹珠工坊实机动态演示（左侧 2D 高清 Q 版铃兰伴随打字模式 + 尾鞭暴击 + 常驻星轨光环，右侧 3D 小黑猫手动瞄准 + 皇冠星轨叠戴）" width="660" />
  <br />
  <strong>🔮 升级「星轨打字弹珠 2.0 · 桌宠弹珠工坊」：✨ 伴随打字不打断办公（每 12 键起珠 · 左右爪挡板 · 回车/空格第三只手尾鞭暴击 · 码字心流 FEVER ×2）+ 🎯 手动精准瞄准 · 实时追球眼神/头槌/开心互动 · 宝箱掉猫条联动钓鱼背包 · 解锁跨模式常驻穿戴「🪐 星轨光环 Lv.1–4」（空闲真 0-FPS）</strong>
</div>

<br />

<div align="center">
  <a href="https://kurocat.org/skills/" target="_blank" rel="noopener">
    <img src="docs/skills-demo.webp" alt="同步上游 v5.2.3 开源技能生态：猫猫咖啡厅 3D 吧台拉花与今日打字战绩" width="660" />
  </a>
  <br />
  <strong>🧩 同步上游 v5.2.5 开源技能广场（KuroSkill API v2）：一键技能码安装 &amp; 一键更新，内置 🏝️ 浮空筑梦岛（<code>KCS-SKYWEAVE-ISLES</code> v1.0.0，三元心流筑岛 + 贴猫 Dock 凝晶倒计时 + 快捷降甘霖 + 0-FPS 静置）、🔮 星轨弹珠台 2.0（<code>KCS-STARLIGHT-PINBALL</code> v1.1.0）、🎹 猫猫音乐厅钢琴、☕ 猫猫咖啡厅（<code>KCS-CAT-CAFE</code>）与 📊 今日打字战绩（<code>KCS-DAILY-STATS</code>），零外网沙箱运行</strong>
</div>

<br />

<div align="center">
  <img src="docs/ai-chibis-demo.webp" alt="9 款全新 AI 拟人高清 Q 版角色实机动态演示（豆包 / GPT / Gemini / 咕咕嘎嘎 / Grok / Qwen / Kimi / GLM / MiniMax）" width="760" />
  <br />
  <strong>✨ 9 款全新 AI 拟人高清 Q 版伴侣：豆包 · GPT 白龙娘 · Gemini 星光异瞳 · 咕咕嘎嘎 · Grok 哥特 · Qwen 青紫华裳 · Kimi 月相 · GLM 狐娘 · MiniMax 海螺娘（各带专属尾巴第三只手）</strong>
</div>

## 📥 快速下载

前往 [**Releases 最新版本**](https://github.com/nix18/KuroCat/releases/latest) 或 [**Actions 构建产物**](https://github.com/nix18/KuroCat/actions/workflows/release.yml) 获取全平台安装包：

| 平台 | 说明 | 产物格式 |
| --- | --- | --- |
| **🪟 Windows (x64)** | Windows 10 / 11（65% / 98% / 108% / MacBook 布局） | `*-x64-setup.exe` · `*-win-x64-*.zip` 便携版 |
| **🍎 macOS (Universal)** | Apple Silicon + Intel 双架构（原生支持白/黑 MacBook 键盘与触控板） | `*-macos-universal.dmg` · `*.app.tar.gz` |
| **🐧 Linux (AMD64 / ARM64)** | Ubuntu / Debian / 树莓派 / 飞腾 / 鲲鹏 | `*-linux-amd64.deb` / `.AppImage` · `arm64` |
| **🐉 银河麒麟 V10 / UOS 20** | 原生 GTK3 + WebKitGTK-4.0 专版（GLIBC 2.28，`amd64` / `arm64` / `loongarch64`） | `*-kylin-v10-*.deb` · `*-uos20-kylin-*.tar.gz` |

<details>
<summary>🍎 <b>macOS 首次启动与权限提示</b></summary>

- 未购 Apple Developer 商业签名前，首次安装 `.dmg` 后在终端执行一次解除隔离属性即可：
  ```bash
  xattr -cr /Applications/KuroCat.app && open /Applications/KuroCat.app
  ```
- 在「系统设置 → 隐私与安全性」中同时开启 **辅助功能** 与 **输入监控** 中的 `KuroCat`，即可响应全局键鼠。

</details>

## ✨ 衍生版优化与核心特性

在完整继承上游 KuroCat `v5.2.5`（KuroSkill API v2 技能引擎与 `dock.liveRate`、桌面 HUD 显隐快捷键 `Alt+Shift+H`、200% 缩放、手织圣诞红围巾、3D/2D 猫猫音乐厅钢琴与 4K 节奏大师、生态桌面鱼缸、温暖陪伴台灯与互动气泡、贴猫 Skill Dock 与头顶技能气泡、右键技能一键更新、阿拉伯语 `ar-EG` RTL 支持、Win7 可选 3D ULW 渲染、麒麟 V10 WebKitGTK 自动恢复、开源技能广场与猫猫咖啡厅 3D / 今日打字战绩、2D/3D/GLB 皮肤广场零断手骨骼修复、Xbox/大肥鱼手柄增强、Wayland 全局输入授权与 MCP 多语种气泡、帆船钓鱼与黄金/钻石皇冠、3D 奶蛙、圣诞织帽、输密码自动闭眼、OBS 透明源 & Chroma Live 采集、Debian 10 / UOS 20 / 银河麒麟 V10 / LoongArch64 原生包）的基础上，本衍生版重点增强：

- **🏝️ 内置开源技能「浮空筑梦岛 / Skyweave Isles」（`KCS-SKYWEAVE-ISLES` v1.0.0 · KuroSkill API v2）**：将日常打字/数位板（匠心）、专注时长与贴猫 Dock 凝晶倒计时（星晶）、健康小憩与 Dock 快捷降甘霖（甘霖）编织进 37 格 2.5D 浮空六边形岛屿，合成 6 座三元奇观并支持铭牌记录、12 岛星图档案、自由沙盒塑形及 960×640 海报/Markdown/JSON 离线导出；严格零外网沙箱与真 **0-FPS** 静置。

- **🔮 星轨打字弹珠 2.0 · 桌宠弹珠工坊（深度打字联动 + 角色强互动 + 跨模式常驻奖励）**：从右键菜单「互动 → 星轨弹珠工坊」一键开启，提供 **✨ 伴随打字（默认桌面穿透、不打断码字）** 与 **🎯 手动瞄准** 双模式无缝切换：
  - **实时打字联动**：全局敲键触发键帽星光波纹、左右半区操控**左右爪星光挡板**救球、每 12 键从对应键帽向上弹出星珠、回车/空格/尾巴键触发专属**「第三只手尾鞭暴击 ×2」**重锤、持续高速打字（≥5 CPS）点燃**码字心流 FEVER ×2**；
  - **全角色深度互动**：弹珠飞行期全皮肤角色实时转头/追球眼神、头顶悬浮星冠光环触发真实 **Head-Bonk 头槌 `boop` 反应**、连击/心流开心舞动与落槽轻撇嘴，100% 避让五官与键鼠；
  - **跨模式常驻奖励与钓鱼双向互通**：累积进度解锁 **🪐 星轨光环（Lv.1–Lv.4）** 永久穿戴装饰，关闭弹珠后仍环绕角色旋转并在日常打字时星尘微闪，与黄金皇冠 / 圣诞帽 / 皮肤广场头饰零冲突叠戴（2D 前后双层羽化遮挡 + 3D 自发光深度遮挡 + 皮肤广场 `procedural_3d`/`glb_3d` 原生适配）；击碎上方滑行**星晶宝箱**弹出非阻塞战利品药丸并直接掉落**小猫钓鱼通用猫条 + 幸运抛竿**，而在钓鱼中喂食猫条亦反哺充能弹珠金珠；
  - 内置 4 款机制盘面、8 枚护符构筑、6 套主题（默认「角色同色」HSL 亮色护眼）、五声音阶 Web Audio 音效；活跃满帧 60 FPS，伴随停手 1.5 秒与关闭后真 **0-FPS** 休眠。
- **⛵ 全员适配上游帆船钓鱼 & 皮肤衣橱**：全部 13 款高清 Q 版大头角色（大肥鱼、铃兰·时光花园、疯帽子/经典奶龙及 9 款 AI 拟人角色）均原生接入 `v5.2.2` 帆船钓鱼场景（逐角色校准草帽与 1% 黄金皇冠锚点、Live2D 盯浮漂、自定义袖口/软爪握竿摇轮、专属尾巴船侧摆动）与皮肤衣橱高清缩略图预览。
- **🎨 13 款统一高清 Q 版多皮肤伴侣（精修全员眼眶）**：大肥鱼 4 套表情升级为 `896×1112` 高清重制，并与铃兰·时光花园、奶龙·疯帽子、奶龙·经典原版，以及 **豆包、GPT·白龙娘、Gemini·星光偶像（粉/金异瞳实时眼球追踪）、咕咕嘎嘎、Grok·哥特双马尾、Qwen·青紫华裳、Kimi·月相少女、GLM·智谱狐娘、MiniMax·海螺娘** 共享同一套轻量原生 2D 高清 Q 版渲染引擎，全部支持非对称精准眼眶 Live2D 视线追踪、2× HiDPI 刘海遮罩、AI 思考托腮姿态、键鼠+尾巴三肢并发、输密码遮眼与贴边偷看。
- **🐾 12 种角色专属「尾巴第三只手」**：大肥鱼鲸鱼尾、铃兰全新**蓝金蕾丝蝴蝶结长飘带尾**、奶龙 Q 弹恐龙尾、豆包红针织围巾流苏长飘带、GPT 珍珠白银鳞龙尾、Gemini 蓝紫星光蓬松猫尾、咕咕嘎嘎圆润黑灰企鹅小肥尾、Grok 黑金暗红哥特恶魔箭尾、Qwen 青紫云纹丝绸流苏飘带、Kimi 银紫新月星纱长飘带、GLM 玄黑雪尖蓬松狐尾、MiniMax 珊瑚橘海螺珠光缎带尾，打字连击或键鼠并发时自动甩尾拍键。
- **💬 贴头居中 AI 状态气泡**：为全部 13 款高清 Q 版角色（含龙角、猫耳、狐耳、贝雷帽、皇冠与疯帽子高礼帽高度补偿及 OBS 场景）精准校准 `Codex` / `Claude` / `MCP` 状态提示框位置。
- **⚡ 轻量全平台流水线同步**：完整继承上游 Windows / macOS Universal / Linux (`amd64` + `arm64`) / 银河麒麟 V10 多平台 GitHub Actions 自动构建与单元测试。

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
