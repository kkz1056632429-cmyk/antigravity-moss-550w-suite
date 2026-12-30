# 参考项目、创作灵感与许可致谢（Credits & Acknowledgments）

本项目整合、适配并二次创作了以下优秀开源项目与 B 站创作者的视觉/交互灵感。我们向所有原作者致以诚挚感谢，并严格保留其版权声明与许可证条款。

---

## 一、开源项目参考与适配

### 1. `yannicksong0106/dsh-550c-boot`
- **仓库地址**：https://github.com/yannicksong0106/dsh-550c-boot
- **作者**：Ziyang Song (`@yannicksong0106`)
- **相关 B 站视频**：[《合作完成的的550C开机动画DSH插件：550C实在是太快了！》(`BV1jDaz6WExP`)](https://www.bilibili.com/video/BV1jDaz6WExP/)
- **许可协议**：MIT（早期版本与第三方贡献）及 MITNC-1.0（0.6.2+ Ziyang Song 原创部分，允许个人及非 Anthropic 独立使用）
- **本仓库中涉及文件**：`boot-pack/550c/`、`boot-pack/ueg/`（在其基础上扩展了 Antigravity 原生独立 `WebContentsView` 首屏抢占引擎、统一 `550W (MOSS)` 视觉、卷积混响 SFX 及离线合成 MOSS 近场语音联动；已移除上游原始语音文件，全部替换为本仓库离线 DSP 合成音频；`ueg-land.js` 陆地点云数据源自 Natural Earth Public Domain）。

### 2. `6shenhonghong9/dsh-startup-screen`
- **仓库地址**：https://github.com/6shenhonghong9/dsh-startup-screen
- **作者**：沈宏宏 (`@6shenhonghong9`)
- **相关 B 站视频**：[《deepseek那些豪气冲天的启动动画》(`BV1T7nM6xEqo`)](https://www.bilibili.com/video/BV1T7nM6xEqo/)
- **许可协议**：MIT License (© 沈宏宏)
- **本仓库中涉及文件**：`boot-pack/startup/`（保留 `splash.css` 与 `splash.js` 核心序列框架，扩展品牌矢量标与 `CinemaSfx` 联动；已移除上游人声片段，仅保留微触动音效并接入本仓库合成 MOSS 语音）。

### 3. `550C-source.html` 原作 — Voidpocket
- **作者**：Voidpocket (`@Voidpocket`)
- **说明**：`boot-pack/550c/` 经典 47 节点无人机接管 HUD 动画源自 Voidpocket 的 `550C-source.html` 创意与前端实现。

### 4. `agy-beautify`（交互设计灵感）
- **仓库地址**：https://github.com/hongyanmo/agy-beautify
- **说明**：左侧输入框星光液态玻璃模型与思考强度拖动滑块（低/中/高/极高），以及左侧额度卡内的上下文占用进度条、可拖动阈值圆点（40%–95%）、一键/预约 `/compact` 与防重复压缩门控的交互体验均参考了社区 `agy-beautify` 方案，并针对双模式主题变量、本地守护进程精确窗口接口与磁盘 `prefs.json` 持久化做了独立实现。

### 5. `gemini-neko-cockpit`（猫娘观察窗）
- **说明**：`setup.cjs` 的 `AG_SIDEBAR_QUOTA_BEGIN ~ END` 无损标记块机制专门针对与 `gemini-neko-cockpit` 及 `AG_ZH` 汉化补丁和平共存而设计。

---

## 二、视觉与声学设计参考（B 站创作者灵感）

1. **《流浪地球2》瑞士极简红白动态 Logo 风格参考**
   - B 站视频：[《流浪地球2动态logo素材》(`BV1bmNYemEX7`)](https://www.bilibili.com/video/BV1bmNYemEX7/)
   - 用途：启发了 `wandering-earth-2-theme` v3.x 的纯黑/画廊白 + MOSS 光学正红连笔 `550W` 矢量视觉体系与瑞士制图极简边框。
2. **MOSS 声学特征离线对标参考（不含任何原片音频）**
   - B 站视频：[《【流浪地球②】MOSS/550W 语录/语音集（自存）》(`BV1mh4y1W7Bo`)](https://www.bilibili.com/video/BV1mh4y1W7Bo/)
   - 用途：仅用于离线频段能量分布与语速/停顿特征测量（发现近场 MOSS 质感的核心是衰减 `<240 Hz` 胸腔低频并突出清冷中高频与精准微停顿）。**本仓库不包含任何电影或视频原声切片**，所有 `.wav` 语音均由开源工具 `edge-tts` (`zh-CN-YunyangNeural`) 搭配本仓库原创 NumPy FFT DSP 脚本离线合成。

---

## 三、音频与工具链致谢

- [`edge-tts`](https://github.com/rany2/edge-tts)：轻量中文神经网络底声合成
- [`miniaudio`](https://github.com/irmen/pyminiaudio) & [`NumPy`](https://numpy.org/)：48 kHz 立体声解码、频域均衡（FFT EQ）、去齿音、软压缩与卷积房间微反射 DSP 处理

---

## 四、免责声明（Disclaimer）

- “UEG / 地球联合政府”、“550C”、“550W”、“MOSS”、“移山计划”及《流浪地球》相关标识与设定版权归原版权方所有；
- 本仓库为纯个人非商用开源学习与桌面美化项目，与《流浪地球》版权方及 Google Antigravity 均无任何官方关联或背书；
- 如有任何版权或署名疑虑，欢迎通过 GitHub Issue 联系，我们将在第一时间配合修改或下架。
