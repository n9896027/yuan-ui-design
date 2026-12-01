# Yuan UI Components 2.7

这是 2.7 的无框架组件层，完全离线。复制 `components.js` 与 `components.css`，在页面中保留对应自定义元素即可。

`components.js` 提供四个自定义元素。

脚本加载后也会把四个构造器放在 `window.YuanUI`，便于宿主做类型检查或扩展。页面只需要使用自定义元素时，不必调用构造器。

- `yuan-scroll-steps` 接收带 `data-yuan-step` 的语义断点和带 `data-yuan-step-link` 的导航，自动同步 `aria-current="step"`。它支持滚动观察、深色宿主 token 和 Reduced Motion。
- `yuan-cta` 负责 idle、loading、success、error 和 disabled 状态。调用 `element.setState('loading')` 或 `element.setState('error', '失败原因')` 接入真实动作，`yuan-cta-request` 事件可作为提交边界。
- `yuan-footer` 是结构标记，CSS 提供身份、分组链接、来源和移动堆叠。链接需要替换为真实目的地。
- `yuan-shader-surface` 尝试 WebGL2 动效，`max-dpr` 默认上限为 2。它监听 IntersectionObserver 和 `visibilitychange`，离屏、后台标签页、Reduced Motion、shader 编译失败或 WebGL2 不可用时暂停并显示静态回退。

组件的最小组合契约是 `renderer`、`fallback`、`reducedMotion`、`pauseWhenOffscreen`、`pauseWhenHidden`、`maxDpr` 和 `licenseRef`。示例的 shader 只生成抽象颜色场，不包含第三方资产或代码。

打开[组件演示](../../examples/yuan-ui-components/index.html)即可查看。组件的输入契约、回退和状态边界见 [component-library.md](../../skills/yuan-ui-design/references/component-library.md)、[motion-composition.md](../../skills/yuan-ui-design/references/motion-composition.md) 与 [footer-cta-style.md](../../skills/yuan-ui-design/references/footer-cta-style.md)。

这是本地 `local-runtime` 示例。它不代表真实数据服务、生产性能或完整屏读器覆盖。
