# Antigravity × 流浪地球2 · 550W (MOSS) 电影级桌面改装套件

> 为 **Google Antigravity** 打造的《流浪地球2》瑞士极简工业风全套桌面体验：**官方原生双模式 UI 主题 + 独立进程 60fps 首屏抢占式开机动画 + 10 条电影卷积混响音效 + 离线合成近场冷感 MOSS 语音（支持一键定制你的专属称呼）+ 左侧边栏实时额度卡与星光液态玻璃模型选择器**。

---

## 核心亮点

### 1. 官方原生双模式 UI 主题（v3.1.0，零补丁即装即用）
位于 [`theme/wandering-earth-2-theme/`](theme/wandering-earth-2-theme/)：
- **深色模式（纯黑底板 `#050506` + 矢量纯白 + MOSS 光学正红 `#DC1825`）** 与 **浅色模式（极简画廊白 `#F7F7F8` + 墨黑扁平矢量 + 警戒红 `#D60012`）** 自动随系统/预设切换；
- 首页内置 **动态连笔 `550W (MOSS)` 主视觉**、**移山计划同心轨道徽记** 与 **UEG 联合政府扁平机构徽记**；
- 聊天页配备 **加宽版瑞士极简侧轨边框**（`1700×1000` 宽幅画布），彻底解决 Markdown 宽表格穿出边框的问题。

### 2. 原生独立首屏 60fps 开机动画（4 种引擎自由切换）
通过 Electron 主进程在主窗口绘制第一帧像素前**同步挂载独立 `WebContentsView`**，做到真正的「先出动画、后出界面」，零界面闪现、零掉帧、一镜溶出真实工作区：
- **`550W + UEG` 一镜到底连播**：连笔红白 `550W` 矢量流光描边 → 无缝切入 UEG 联合政府大徽记光学扫描 → 点云地球飞越 → `550W` 终端员工库流式比对 + 个人证件照许可卡盖章 → `WELCOME BACK` 粒子漩涡消散直露工作区；
- **`550W` 独立完整版 / 极简版**：经典 47 节点无人机集群覆写 HUD 演出；
- **`UEG` 独立三幕版**：完整 UEG 身份核验三幕剧；
- **`Startup` 序列启动版**：双语档案风多步骤启动序列；
- **电影级双翼光学快门退场 + 主界面锁焦动效**：550C 终幕自动触发水平激光光丝 + 上下双翼光学快门滑开、同步点亮主界面四角落瑞士精密定位框与侧栏 HUD 唤醒脉冲，并在零阻断点击的同时平滑收尾音频混响；主进程与渲染层双重冷启动防重守卫，杜绝二次启动；
- 支持 **本地磁盘持久化 `prefs.json`**（彻底告别 `localStorage` 重启丢失设置），随时按 **`Ctrl + Alt + M`** 现场重播，`Esc` 瞬间淡出跳过。

### 3. 电影级混音台（10 条卷积混响 SFX + 离线合成冷感 MOSS 语音）
- 位于 [`boot-pack/sfx/`](boot-pack/sfx/)，全部 48 kHz 16-bit 立体声母带：
  - **10 条原创合成科幻声效**：D 调太空站氛围铺底（`cinema-bed.wav`）、矢量描边、光学扫描、微触动快门、身份核验重低音和声、粒子漩涡与消散尾音；
  - **17 条分动画专属精调 MOSS 近场语音**：为 `550C 完整终端`（47 节点覆写/紧急关车）、`550C+UEG 连播`、`UEG 三幕身份核验` 与 `极简档案 6 步序列` 各配独立贴合画面的台词；通过 `edge-tts` (`zh-CN-YunyangNeural`) + 原创 NumPy FFT EQ/去齿音/压缩/微反射 DSP 处理链（抽干 `<240 Hz` 胸腔暖感、精准校准冷峻中高频与手术刀式停顿），**零大模型、零电影原片版权音频**；
  - **`CinemaSfx` 电影级侧链避让混音（Ducking）**：MOSS 开口时自动将音效总线平滑压低至 72%，话音落定 340ms 自动回弹，且单声道人声防重叠。
- 支持把你自己的 BGM 放到 `boot-pack/custom-audio/bgm.mp3`（或 `.wav/.ogg/.m4a`）热替换底层氛围音。

### 4. 左侧边栏实时额度卡、上下文自动压缩 & 星光液态玻璃模型选择器
- 自动嵌入左侧「设置 / Settings」正上方，实时显示 **5 小时额度 + 周额度**双进度条与重置倒计时，并随主题自动在「MOSS 光学红瞳 (`550W`)」与「哆啦A梦四次元百宝袋」之间切换图标；
- 内置 **实时上下文占用条与自动压缩 (`/compact`)**：直接拖动进度条圆点设置自动压缩阈值（`40%–95%`），支持一键立即压缩 / 回复中预约本轮结束压缩，前后端双重校验防重（检查运行态、排队队列、子代理状态及 `CHECKPOINT` 记录，杜绝重复压缩），阈值与开关持久化写入 `prefs.json`；
- 参照 `agy-beautify` 交互思路打造的星光液态玻璃思考强度滑块（`低 / 中 / 高 / 极高` + 一键 `2x Orchestrator`）；
- 采用独立标记块 `AG_SIDEBAR_QUOTA_BEGIN ~ END` 无损补丁，与 **猫娘观察窗 (`gemini-neko-cockpit`)** 和 **中文汉化补丁 (`AG_ZH`)** 和平共存。

---

## 快速安装

### 环境要求
- Windows 10/11（macOS / Linux 可通过 `node setup.cjs` 手动执行）
- Node.js 18+
- 如需自定义 MOSS 语音称呼：Python 3.9+（`pip install edge-tts miniaudio numpy`）

### 一键安装（推荐）
1. 下载或克隆本仓库：
   ```bash
   git clone https://github.com/kkz1056632429-cmyk/antigravity-moss-550w-suite.git
   cd antigravity-moss-550w-suite
   ```
2. 双击运行 **`一键安装.bat`**（或在终端执行 `node setup.cjs --kill --relaunch`）：
   - 自动将双模式主题安装到 `~/.gemini/config/plugins/wandering-earth-2-theme`；
   - 自动同步开机动画、音效与默认语音到运行时目录；
   - 自动备份并无损写入 `app.asar` 后重启 Antigravity。
3. 重启后在 Antigravity 内前往 **Settings → Appearance → Preset** 选择 **`流浪地球2 · MOSS`** 主题即可生效！

> **只想安装官方原生主题、不打 `app.asar` 补丁？**
> 执行 `node setup.cjs --theme-only`（或手动将 `theme/wandering-earth-2-theme` 复制到 `~/.gemini/config/plugins/`），无需重启即可在设置中启用主题。

---

## 个性化定制（无需重启，即时热生效）

- **让 MOSS 喊你的专属名字**：双击 **`定制我的MOSS称呼.bat`**，输入你的昵称（如 `刘培强` / `图恒宇` / 你的 ID），几秒内重新合成并热同步全部语音，按 `Ctrl + Alt + M` 立刻听效果。
- **更换 UEG 身份许可卡头像**：替换 `~/.gemini/antigravity/scratch/ag-sidebar-quota/boot-pack/ueg/assets/avatar.jpg`。
- **自定义开机背景音乐**：在 `~/.gemini/antigravity/scratch/ag-sidebar-quota/boot-pack/custom-audio/` 放入 `bgm.mp3` / `bgm.wav` / `bgm.ogg` / `bgm.m4a`。
- **切换动画模式 / 配色 / 倍速 / 操作员名称**：点击左侧额度卡上的 `▶` 齿轮面板，所有修改即时落盘到 `prefs.json`。

---

## 卸载与检查

- 检查当前补丁与插件共存状态：`node setup.cjs --check`
- 一键无损卸载：双击 **`一键卸载.bat`**（或执行 `node setup.cjs --uninstall --kill --relaunch`），不会破坏其他已安装补丁。

---

## 参考致谢与许可协议

本项目在开源社区与 B 站创作灵感的基础上二次整合、重构与原创精调，所有参考项目、UP 主视频出处与许可证条款均完整列于 [**`CREDITS.md`**](CREDITS.md)。

- 仓内原创脚本、主题插件、DSP 音频管线与安装器基于 **MIT License** 开源；
- `boot-pack/550c/` 与 `boot-pack/ueg/` 改编自 `yannicksong0106/dsh-550c-boot`，请一并遵守其上游 **MIT / MITNC-1.0** 许可条款；
- 本项目为非商用个人开源爱好者作品，不包含任何电影原声素材，与《流浪地球》系列版权方及 Google Antigravity 无任何官方关联。
