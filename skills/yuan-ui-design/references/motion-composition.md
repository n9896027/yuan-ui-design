# 滚动、动效与 shader 组合

这份参考用于长页面、滚动驱动叙事、3D 场景过渡、WebGL/CSS 背景和 shader。它把视觉参考库里的“可浏览配方”转换成 Yuan 可执行、可回退、可验收的设计契约。不要复制参考站点的 prompt、源码、截图、品牌素材或营销文案。

## 先写语义断点

滚动进度是输入，不是产品目标。实现前先写出用户任务和断点表，每个断点至少包含：

| 字段 | 要回答的问题 |
| --- | --- |
| `id` / `label` | 用户此刻看到的是哪个有意义的阶段？ |
| `purpose` | 这一段帮助用户理解、比较、决定还是执行什么？ |
| `content` | 哪些真实对象、数字、说明或状态必须可见？ |
| `action` | 是否有按钮、链接、输入或可撤回动作？它的结果是什么？ |
| `evidence` | 哪个可观察结果证明用户已经完成这一段任务？ |
| `escape` | 如何跳过、返回、键盘移动或直接到达目标段落？ |

固定、吸附或视差效果必须服务这些断点。进度指示器要能读出当前段落，且不能遮住正文、焦点或关闭/返回路径。深链接、浏览器前进后退和滚动恢复有意义时，必须保持内容与进度一致。

## 单组件与单 section 配方

当需求来自组件或 section 参考库时，先把范围收窄到一个可以放回现有页面的单元。配方应写清：

1. 它解决的单一任务，以及放入哪个页面上下文。
2. 输入槽位、真实数据形状、加载/空/错误/部分结果状态。
3. DOM 语义、键盘顺序、焦点回收、触控目标和响应式折叠。
4. 输出契约：文件边界、CSS/token 依赖、事件、可测试的 `data-*` 钩子和已知限制。
5. 连接真实数据时的权限、来源、缓存和失败行为。没有数据就显示明确的空状态，不编造指标。

“可插入现有页面”不等于可以跳过宿主验证。至少在一个桌面和一个窄视口验证横向溢出、长文本、焦点可见性和主要动作。

## Motion recipe

高视觉动效先记录如下字段，再选择 CSS、Canvas、WebGL、视频或静态图片：

```yaml
renderer: css | canvas-2d | webgl2 | video | static
dependencies: []
durationSeconds: 12
fps: 30
frameCount: 360
seamless: true
maxDpr: 2
pauseWhenOffscreen: true
pauseWhenHidden: true
reducedMotion: static-frame
fallback: static-gradient-or-poster
failure: keep-content-readable-and-expose-retry
licenseRef: own | project-license | authorized-third-party
```

这些字段是规划契约，不是性能保证。若实际实现不是无缝循环、没有视频或静态海报，照实改写，不用示例值掩盖缺口。`dependencies` 要列出会增加加载或授权边界的库；本机能跑不代表目标宿主支持 WebGL2。

## 运行时硬门

- `prefers-reduced-motion: reduce` 仍提供完整信息和操作路径。可以停在静态帧、关闭视差或改成明确的步骤切换。
- 元素离开视口或浏览器标签页隐藏时暂停昂贵的 Canvas/WebGL/视频循环；恢复时不能丢失当前语义断点。
- 限制 device pixel ratio，避免用高分辨率屏幕把 GPU 工作量无意放大。没有测量就不要声称帧率或 Web Vitals 达标。
- WebGL、视频、字体或纹理失败时，保留标题、正文、数据和动作；提供静态图、CSS 形状、列表或数值替代。错误不要被空白画布吞掉。
- 动效层不能截获滚轮、触摸、键盘或焦点，也不能把 CTA 变成只在某一帧可点的目标。
- 移动端直接编排成更少的同时运动层，保持可读的段落顺序；不要把桌面时间轴压缩到手机上。

## 验收记录

至少记录：桌面和移动视口、正常动效、`prefers-reduced-motion`、无 WebGL/媒体失败、隐藏标签页或离开视口后的暂停、键盘路径、横向溢出、控制台错误和一张静态回退截图。性能数字需注明设备、浏览器、构建和采样方法。静态截图只证明画面，不证明滚动状态或运行时性能。

## 来源与许可边界

ScrollTide 的公开页面展示按组件、section、UI 和 shader 分类的单元化提示与代码入口；ScrollShaders 展示带时长、帧率、无缝循环、WebGL2、MP4/PNG 回退和 customizer 信息的动画配方。这里吸收的是范围切分、字段和验收思路。使用任何付费或第三方配方前，必须取得适用许可；不要再分发其 prompt、模板、源码或资产，也不要把授权内容用于训练、微调或评测 AI。具体链接与核对日期见 [source-manifest.md](source-manifest.md)。
