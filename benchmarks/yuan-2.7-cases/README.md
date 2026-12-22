# Yuan 2.7 真实案例

打开两个离线页面：

- `web-reading/index.html` 验证滚动语义、页脚 CTA 和 Reduced Motion。
- `product-3d/index.html` 仅演示静态回退、配置冲突、写入失败重试、刷新恢复和移动折叠。实际 WebGL 绘制与禁用测试见[接口配置器](../../examples/port-configurator/index.html)。

两个样例把结果写入当前浏览器的本机存储，遇到无法识别的旧记录会停止写入。示例的外壳兼容规则不代表实物规格。两页只使用内联 HTML、CSS 和 JS，没有外部请求或第三方素材。它们是 `local-runtime` 基准，不代表真实后端持久化、WebGL 性能或生产转化数据。
