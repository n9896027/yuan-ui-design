# Yuan 组件库与宿主适配

2.7 的组件层把滚动、CTA、页脚和 shader 规则落成无框架 Web Components。它适合先复制到一个页面验证任务，再迁移到项目的 React、Vue 或原生 App 宿主。组件代码是可运行的参考实现，接口和状态要与目标项目的真实数据、路由和持久化契约对齐。

## 组件清单

| 元素 | 必需内容 | 状态或事件 | 回退与验证 |
| --- | --- | --- | --- |
| `yuan-scroll-steps` | `data-yuan-step` 章节和 `data-yuan-step-link` 导航 | `aria-current="step"`、IntersectionObserver、Reduced Motion | 导航仍可直接聚焦和滚动，深链目标需由宿主路由处理 |
| `yuan-cta` | 一个按钮和 `[data-yuan-cta-status]` live region | `idle`、`loading`、`success`、`error`、`disabled`，`setState()`，`yuan-cta-request` | 失败时保留输入和上下文，不能用计时器代替真实提交 |
| `yuan-footer` | 身份、分组链接和来源/法律区块 | 链接目的地由宿主提供 | 手机堆叠、焦点、对比度和链接回链 |
| `yuan-shader-surface` | `canvas` 和 `.yuan-shader-surface__fallback` | `data-state="webgl"` 或 `fallback`，离屏/后台暂停，DPR 上限 | Reduced Motion、WebGL2/编译失败、媒体失败都显示静态内容 |

## 最小接入

```html
<link rel="stylesheet" href="components.css">
<yuan-cta data-license-ref="own">
  <button type="button">提交检修记录</button>
  <p data-yuan-cta-status aria-live="polite"></p>
</yuan-cta>
<script src="components.js"></script>
<script>
  const cta = document.querySelector('yuan-cta');
  cta.addEventListener('yuan-cta-request', async event => {
    try {
      await saveRecord();
      event.detail.cta.setState('success', '检修记录已保存。');
    } catch (error) {
      event.detail.cta.setState('error', '保存失败，草稿仍在当前表单中。');
    }
  });
</script>
```

`data-demo-delay` 只用于离线示例。生产接入要由真实动作决定成功或失败，不能让成功状态先于服务回执。`data-license-ref` 记录动效、字体、图片或第三方 shader 的来源，不代表它自动获得授权。

## 输入与宿主边界

网页阅读页可以使用 `yuan-scroll-steps` 和页脚回链，滚动位置、深链和前进后退由路由或页面宿主决定。Web App 需要把 CTA 状态接到真实提交、重试、权限和离线队列，不能把组件的 `loading` 当成持久化成功。原生移动 App 只复用语义字段、状态命名和内容顺序，导航栈、后台恢复、系统相机和触觉反馈由原生宿主实现。

3D 查看器或配置器把 `yuan-shader-surface` 当成视觉层，把接口名称、数值、兼容性和保存结果放在可读 DOM 中。无 WebGL、纹理加载失败或 Reduced Motion 时，标注图、照片、列表或数值控件必须仍能完成可表达的任务。需要空间定位的部分要在目标设备另验。

## 验收钩子

组件样例通过 `examples/yuan-ui-components/index.html` 运行。每次接入至少检查桌面与 390px 视口、键盘焦点、触控点击、Reduced Motion、forced colors、无 WebGL 或 shader 编译失败、离屏/隐藏标签页暂停、无横向溢出和无外部请求。样例的 `local-runtime` 结果不能代替真实 API、原生生命周期、生产性能或屏读器现场验证。
