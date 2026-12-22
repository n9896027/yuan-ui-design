# 候选包能力矩阵 · Candidate capabilities

**2.7.0-dev.2** · [技能入口 · Skill entry](../SKILL.md)

从完整开发包根目录运行 `python3 skills/yuan-ui-design/scripts/check_candidate.py`。每个宿主使用独立空 HOME，先离线发现元数据，再按任务读参考，最后用本地 Playwright 运行两个样例。设备照片随仓库的 `examples/device-inspection/` 交付，单独复制技能时请另带该目录。只装技能也可打开[字幕编辑器](../evals/subtitle-persistence/reference/index.html)，原样保存后刷新。

Run the command above from the full development checkout. Each simulation starts with an empty HOME, discovers metadata and loads references on demand. It then runs two local Chromium checks. Keep the companion photo project alongside the package. With the skill alone, open the [subtitle editor](../evals/subtitle-persistence/reference/index.html), save without editing and reload.

| 对象 · Surface | `local-runtime` 已运行 · Executed locally | `offline-project` 离线工程 · Offline deliverable | `device-pending` 待真机或工具 · Needs target verification |
| --- | --- | --- | --- |
| 四宿主 · Four hosts | 目录发现模拟、按需读取、缺依赖提示 · Discovery simulation, selective reads and fallback diagnostics | SKILL.md、参考与回归样例 · Metadata, references and fixtures | 各客户端实际触发和出稿 · Real client invocation and generation |
| 设备与字幕 · Photo and editor | Chromium 双尺寸热点、断图键盘操作、原样保存读回和迟到回执 · Hotspots, keyboard fallback, unchanged save and late receipts | 本地照片、HTML 和损坏对照 · Local photo, HTML and broken control | 真机触控、屏读及服务端持久化 · Touch, screen readers and server persistence |
| 节目单 · Programme | Python 编译和读回、Chromium 竖裁、微信接口替身 · Compilation, portrait clipping and mocked navigation | HTML、PPTX、SVG、微信工程 · Pages, slides, posters and mini-program | PowerPoint 编辑回存、微信开发者工具及真机转发 · Office round trip, developer tools and real sharing |
| 组件与 3D · Components and 3D | Chromium 配置冲突、撤销、重开和 WebGL 后备 · Conflicts, undo, reload and fallback | Web Components、配置器与观察案例 · Components, configurator and observer examples | 目标 GPU、触控与系统辅助技术 · Target GPU, touch and assistive technology |
| 巡检 · Inspection | Swift 模型测试 · Model tests | SwiftUI 工程与未签名模拟器构建 · Project and unsigned simulator build | 相机、授权与后台恢复 · Camera, permissions and resume |

## 模拟目录 · Simulated roots

Codex `.codex/skills` · Claude Code `.claude/skills` · Antigravity `.gemini/antigravity/skills` · Orca `.mirasim/skills-active`。这些是相对临时 HOME 的测试目录，实际路径由客户端配置决定。These fixtures model directory layouts under temporary homes. Installed client settings may differ.

## 缺少可选依赖 · Missing optional tools

- **Node** — 直接打开 HTML，自动交互待验。Open HTML manually. Automated interactions remain pending.
- **Playwright** — 用本地浏览器核对静态内容，备齐锁定版本与 Chromium 后复跑。Review content manually and rerun with local Playwright and Chromium.
- **Pillow** — 沿用有来源记录的剧照，暂停导入新图。Use existing stills and defer new image imports.
- **python-pptx** — 用 `examples/silent-programme/edition.py` 更新固定模板，暂缓重排。Use the fixed deck template and defer new layouts.
- **FFmpeg** — 保留 HTML、SVG 和分镜，视频编码待验。Keep the pages, posters and timeline. Video encoding remains pending.
- **Xcode** — 保留 SwiftUI 工程，构建及真机流程待验。Keep the project and defer builds and device flows.

上述替代方案只支持预览。完整验收缺少运行依赖时返回非零。Preview paths do not satisfy the full acceptance command, which fails if a required runtime is unavailable.
