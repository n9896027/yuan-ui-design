# 页脚、CTA 与真实产品风格参考

这份参考用于页脚、行动号召、参考库截图和把真实产品风格提炼成自有设计系统。图库是观察入口，不是素材库，也不是原品牌的官方规范。

## Footer contract

页脚是任务的终点节点。先根据产品需要选择模块，再选择视觉方向：

- 身份与价值说明；主要导航或二级导航；联系、订阅或提交入口；帮助、状态或服务时间；法律、隐私与版权；社交、语言和无障碍入口。
- 用标签记录方向，例如 `typographic`、`small-type`、`illustrative`、`grid`、`flat`、`animated`、`cards`、`bright`、`dark`。标签帮助筛选，不替代产品理由。
- 每个链接都要有真实目的地、当前状态或明确的未提供说明。Newsletter、Submit、Status 等动作必须说明提交后发生什么。
- 手机按内容优先级重排分组和折叠，保持链接文字完整、焦点可见、对比足够和触控目标可达。动画背景遵守 [motion-composition.md](motion-composition.md)。

评审页脚时记录：任务终点、导航分组、必需动作、链接回链、响应式顺序、键盘路径、对比度和未实现项。参考页的项目名、截图、Logo、文案和源站仍归各自权利人，不下载或重用它们。

## CTA contract

先给 CTA 标注类型和目的，再写视觉：`button`、`call-to-buy`、`download`、`form`、`modal`、`navigation`、`newsletter`、`pricing/subscription` 或 `template/utility`。每个主 CTA 都要能回答：

```text
谁 -> 用什么动词 -> 对什么对象 -> 得到什么结果 -> 去哪里验证
```

按钮文字优先使用具体动词和对象，例如“查看方案”“下载清单”“提交检修记录”。“Click here”“Learn more”只有在上下文已经明确时才可用。真实的风险说明（可取消、无需信用卡、文件格式、预计耗时）放在动作附近；不要制造倒计时、库存或社会证明。主副 CTA 需要清晰层级，首屏只保留产品真正支持的主动作。

状态契约至少覆盖 default、hover/focus、loading、disabled、success、error/retry，以及适用时的 offline 或权限拒绝。提交失败时保留输入，成功时显示可观察结果。上线前可做两个文案或位置变体，但 A/B 结果必须来自实际事件，不把静态样例当转化证据。

## Style reference extraction

从真实产品或聚合风格库提炼时，建立带来源和日期的记录：

```yaml
source: https://example.com/reference
capturedAt: 2026-12-02
scope: landing-page | app-shell | component | unknown
evidence: screenshot | public-css | rendered-observation
inferred:
  - palette roles and contrast
  - typography roles and measure
  - spacing, radius, depth and density
  - component composition and responsive changes
unknown:
  - private states, source tokens, licensing, runtime performance
adaptation: own-product-tokens-and-content
```

把颜色、字号、间距、圆角、阴影、密度、组件组合、断点和动效写成自有 tokens，并用一段不同的产品内容重排检验“机制”是否成立。条目标注 `observed`、`inferred` 或 `unknown`；聚合站生成的 DESIGN.md、重建 HTML 和测量值都不能称为原品牌官方设计系统。不要复制 Logo、原站图片、受保护文案、源码或像素级身份。

## 来源与许可边界

Footer Design 用视觉标签和真实站点回链组织页脚灵感；CTA.gallery 用 CTA 类型、行业/模式筛选和文案提示整理行动号召；styles.refero.design 把公开产品观察归纳成可供 AI 读取的 DESIGN.md、tokens 和组件建议。这里吸收的是分类、记录和评审方法。具体页面、截图权利、源站品牌和许可仍归各自所有者，来源与核对日期见 [source-manifest.md](source-manifest.md)。
