# 银幕之前 · 早期电影选映

[打开节目页](output/programme.html) · [打印版 PDF](output/programme.pdf) · [可编辑演示稿](output/programme.pptx) · [看片单短片](output/social.mp4)

这是一份虚构放映活动的节目单。三张剧照来自有作者、文件页及授权记录的历史照片。影片信息、场次和引导文共享[同一份源文件](programme.json)。可以单独打开[社交封面](output/social-cover.png)及[园丁](output/social-garden.png)、[月球](output/social-moon.png)、[火车](output/social-train.png)三张内页。微信版本见[工程与运行说明](wechat/README.md)。

[月球剧照裁切前后](moon-comparison.jpg)展示同一张竖版内页，左侧是旧稿，右侧是按原片画幅重新导出的成品。

## 只改排片，无需安装 Python 依赖

复制 [programme.json](programme.json)，修改一部影片的 `time`、`end` 和 `venue`。单片未指定影厅时沿用顶层 `venue`。以下命令从仓库根目录读取副本，输出目录需尚不存在。

```sh
python3 -I -S examples/silent-programme/edition.py --data revised.json --out revised-edition
python3 -I -S examples/silent-programme/edition.py --data revised.json --out revised-edition --check
python3 -S examples/silent-programme/test_edition.py
node examples/silent-programme/check-edition.cjs
```

打开 `programme.html`、紧凑版 `mobile.html`、`programme.pptx` 和三张自包含的 `social-*.svg`。小程序数据 `wechat/data/programme.js` 可放入同版微信工程副本。校验模式只读，逐字节比较这七个文件，漏项、多余文件、旧场次或保护框越界都会返回非零。

该命令复用本目录三部影片的顺序、已核对的剧照和现有 PPTX 模板，只更新排片。竖框为 4∶5，图像居中放大到框宽的 104%，上下保留衬底。编译器按原图比例投影保护区，裁掉保护区内任一点都拒绝出稿。最后一条命令需要本机 Playwright 和 Chromium，在 375×812 和 1440×900 明暗态复核真实视口。它还检查原版页面，原版保持整图展示。

## 重建完整媒体包

按[出稿工具的环境说明](../../skills/yuan-ui-design/references/media-delivery.md)安装依赖，在仓库根目录修改 `examples/silent-programme/programme.json` 的场次。用独立的输出目录保存改稿，便于与原稿并排审阅。

```sh
python3 skills/yuan-ui-design/scripts/render-silent-programme.py \
  --data examples/silent-programme/programme.json \
  --timeline examples/silent-programme/output/timeline.json \
  --out revised-programme
python3 examples/silent-programme/wechat/scripts/sync_programme.py
```

打开新的 HTML、PDF 和 PPTX 核对该片的开场时间。演示稿中的标题、时间、说明和照片可单独移动或编辑。竖图与短片用于最终展示，各张图另有 HTML 源稿；改动[分镜顺序与时长](output/timeline.json)可重新出片。影片原片与音轨均未包含在宣传短片中。
