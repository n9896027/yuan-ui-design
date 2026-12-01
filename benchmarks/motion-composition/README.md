# 语义滚动构成

这是 Yuan-UI-design 2.6 的离线回归样例。它把滚动当作阅读顺序和状态导航：每个断点都有明确的标题、证据与动作，进度轨道只提示当前位置。页面不依赖 WebGL 或网络资源，动效失效时仍保留完整内容。

打开 `index.html` 可查看。用锁定依赖和 Playwright Chromium 运行：

```sh
node benchmarks/motion-composition/check.cjs output/playwright/motion-composition
```

检查覆盖：

- 1280 × 800 与 390 × 844 无横向溢出
- 三个章节滚动断点同步 `aria-current` 与进度文本
- 键盘聚焦并触发主 CTA，结果进入 live region
- reduced motion 仍保留章节和操作路径
- 无页面错误与外部请求

这是本地 `local-runtime` 的行为证据。它不证明真实产品数据、生产性能或屏读器覆盖。
