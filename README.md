# 蓝笺

用 Astro 构建的中英双语静态个人站。简体中文位于根路径，美式英文默认位于 `/us/`。首页介绍站主，博客按发布时间选文，归档按年份找文，友链以站点头像和名字浏览。文章、导航与外部链接可在关闭 JavaScript 时使用。

## 本地运行

使用 Node.js 24.x 和 pnpm 12.9.1。首次进入项目后运行 `pnpm install --frozen-lockfile`。

| 命令 | 用途 |
| --- | --- |
| `pnpm dev` | 访问 `http://127.0.0.1:4320/`，保存源码后自动更新 |
| `pnpm check` | 检查 Astro 和 TypeScript |
| `pnpm build` | 在 `dist/` 生成可以部署的静态文件 |
| `pnpm preview` | 访问 `http://127.0.0.1:4323/`，预览最近一次生产构建 |
| `pnpm research` | 在本机 4322 端口打开研究图册、录屏与转场实验 |
| `pnpm research:backdrop` | 构建后在 4326 端口打开空间背景评估，`/?view=drawing` 可逐面查看图稿 |

开发时打开 `pnpm dev` 终端打印的地址。Astro 和 Vite 会在保存样式、组件或 Markdown 后自动更新预览。`pnpm preview` 读取 `dist/`，改动源码后需要重新运行 `pnpm build` 才能看到变化。Astro 客户端路由在开发预览和部署后的站点都可用，点击站内链接会切换页面内容并更新地址栏，保留当前浏览器文档。文章地址也可直接打开或手动刷新。

## 配置与语言

| 编辑项 | 位置 |
| --- | --- |
| 姓名、品牌、头像、社交账号、示例开关 | [站点身份](src/config/site/identity.ts) |
| 页面模板、栏目顺序、图标、路径和双语导航名称 | [模板目录](src/config/site/page-templates.mjs) |
| 好友、设计参考及其各语言简介 | [站点目录](src/config/site/directory.ts) |
| 默认语言、内容目录、URL 前缀和语言名称 | [语言注册表](src/config/i18n/locales.mjs) |
| 座右铭、计数、无障碍名称 | [界面词典](src/config/i18n/messages/) |
| 各语言的完整日期与归档短日期格式 | [日期格式](src/config/i18n/formats.ts) |
| 主题色、字体、布局、断点、控件状态、动效与图表样式 | [设计配置](src/config/design.ts) |
| 页头、抽屉手势、进度条、阅读返回、图廊参数 | [行为配置](src/config/behavior.ts) |

将头像放在 `public/images/`，在身份配置中填写 `/images/…`。社交账号支持各语言名称和通用名称。将 `identity.sample` 设为 `false` 后，站点使用自己设置的头像和账号。友链按站名、URL、头像及简介填写，缺少头像时显示站名首字。

### 发布译稿

默认语言在 `src/content/posts/` 和 `src/content/pages/` 下写作。英文译稿在 `src/content/us/posts/` 和 `src/content/us/pages/` 下使用相同相对文件名，例如两份 `idea/project-ai.md` 会在文章页互相链接。每种语言的最近文章、列表、归档、上一篇和下一篇均从该语言已发布的稿件中选取。关于页也按此规则编写，当前稿件为[中文](src/content/pages/about.md)和[英文](src/content/us/pages/about.md)。

语言注册表将标准语言标签、`prefix` 和 `contentDirectory` 分开。例如保留英文的 `en-US` 和 `contentDirectory: 'us'`，仅将 `prefix` 改为 `'en'`，重新构建即可从 `/en/` 访问同一批英文 Markdown。默认语言的前缀和目录均为空字符串。新增语言时，在注册表中添加语言，补齐[词典映射](src/config/i18n/messages.mjs)与[日期格式](src/config/i18n/formats.ts)，再创建该语言的关于页和文章。栏目页和有译稿的文章提供静态语言链接，关闭 JavaScript 也能切换。构建时可设置 `SITE_URL` 为生产站点地址，以输出绝对 canonical 和 hreflang 链接。

## 发布一篇文章

在 `src/content/posts/` 新建 Markdown。文件名作为稳定地址，例如 `evening-walk.md` 对应 `/blog/evening-walk/`。内容集合用同一批文章生成主页最近文章、博客列表、正文和按年归档；日期相同时使用文章 ID 确定顺序。如果同一批编辑将一个旧 slug 交给另一篇文章，本地增量构建有可能报告旧缓存中的重复 ID。确认稿件地址唯一后，运行 `pnpm exec astro sync --force` 刷新内容索引再构建。

```markdown
---
title: 傍晚的一条小路
date: 2026-11-25
category: 随笔
summary: 这篇文章写了什么。
---

正文从这里开始。
```

文章里的图表用 `mermaid` 代码围栏编写。正文显示 SVG 缩略图，点击可进入图廊。可以用 `accTitle` 给图命名，作为缩略图的替代文本和图廊标题。

首次编写或修改图表时，在本地运行 `pnpm exec playwright-core install chromium`。编辑图表时，`pnpm dev` 可以即时预览。发布前运行 `pnpm diagrams:generate`，将 `src/generated/mermaid/` 新增的 SVG 和元数据与 Markdown 一起提交。此目录的 SVG 按内容哈希公开，保留已发布的文件可让旧图表直链继续使用。在支持 Playwright 的精简 Linux 环境，可通过 `pnpm exec playwright-core install --with-deps chromium` 同时安装系统依赖。

## 主题和交互

在 [设计配置](src/config/design.ts) 中调整中英站共用的视觉参数。配置是带类型检查的 TypeScript 对象，字段采用英文，中文注释说明单位和影响范围。像素、毫秒及百分比都填写数字，例如 `720` 像素、`200` 毫秒或 `78` 表示 78%。颜色使用 `#fff`、`#365a70` 这样的十六进制值。

站名、首页姓名和签名、「最近文章」栏目标头与归档年份直接使用 `global.brandColor`。栏目图标的底块也用这个主题色，块内图标由 `global.sectionIconColor` 控制，默认白色。文章卡片标题平时使用 `global.textColor`。

首页最近文章、博客列表、归档和相邻文章共用标题样式。鼠标移到标题文字上时，标题过渡到主题原色，移出时恢复正文色。键盘聚焦整卡也会显示强调色。`article.titleHover.color` 默认为 `'theme'`，也可填十六进制颜色，或用 `'inherit'` 采用全站交互文字色。`article.titleHover.durationMs` 默认沿用全站过渡时长，填 `200` 即为 200 毫秒。

[设计系统实现](src/design-system/) 读取这些配置，生成 CSS 变量和断点，并为 Material 控件、动效和 Mermaid 图表提供对应的样式。改动影响图表配色、背景或字体时，运行 `pnpm diagrams:generate` 重新生成 SVG 和元数据。

按下控件时，水波样式取决于入口。

| 按下的位置 | 水波 |
| --- | --- |
| 归档页各年份下的文章行 | Material Web 2.5.0 绘制渐变水波，圆的外缘逐渐变淡。 |
| 首页最近文章、博客文章卡、友链、主导航和各页按钮 | 从触点扩出均匀填色的半透明圆，由 Angular Material 21.2.14 的 `RippleRenderer` 绘制。归档页首的「浏览文章摘要」也使用这种实心水波，宽屏时它位于右上角。 |

- [按钮封装](src/components/ActionLink.astro) 在静态 HTML 中提供链接，加载后交给 `md-filled-tonal-button`、`md-text-button` 或 `md-icon-button` 的链接模式。图标单独响应悬停和按住。
- [文章与友链封装](src/components/MaterialEntry.astro) 使用 `md-list-item type="link"`。博客和首页的每篇文章各有独立的 `md-elevated-card`，归档按年使用 `md-list`。整卡可以点击。指针进入文章标题文字时标题平滑变色，移出后恢复；键盘聚焦时整卡显示焦点提示。友链保留组件自带的悬停反馈。
- [主导航](src/components/SiteNav.astro) 从同一份配置生成五个栏目。桌面显示顶部导航。手机从左侧向右拖动，或点右上角菜单按钮，正文会向右让位，露出抽屉。点露出的页面、向左拖或按 Escape 都能收回。

首页头像宽度、内页正文行宽与博客卡片间距均可通过[设计配置](src/config/design.ts)调整。内页用 `data-enter-group` 标出依次进入的标题、文章卡或年份组。[转场实现](src/lib/motion.ts) 和[动效样式](src/styles/motion.css)负责旧页退场、标题交接与内容载入。

在首页顶部打开或刷新时，左上角的站名与 Logo 从第一帧起就可见。全宽页头在页面顶部保持显示。收起页头的阅读距离与重新显示时的回滚距离可在[行为配置](src/config/behavior.ts)中调整。用 Tab 进入页头时也会立即显示。[页头滚动行为](src/lib/header-scroll.ts)

当出发页和到达页的页头都可见时，从首页、博客或归档点开文章，站标向上退出，返回箭头从下方进入。退出文章时，箭头向下退出，站标从上方归位。连读下一篇时箭头留在原位。从归档连续阅读多篇后，点箭头仍会回到最初选择的那一行，同时恢复当时的滚动位置和页头显隐状态。浏览器的后退键可以逐篇回看。直接打开分享链接时，箭头通往博客列表。[阅读来源与位置恢复](src/lib/reading-origin.ts)

## 研究与验收

[页面交融转场研究](research/fusion/README.md) 提供独立入口，包含首页与 About 的参考分析、不同模板的动态轮廓和半速预览。

空间预览从构建产物的 `body[data-page-template]` 收集实际出现的模板，同一模板的地址和译文共用一个面。要新增栏目，在 `src/views/` 添加 Astro 视图，在模板目录登记稳定的 `id`、`view`、各语言的 `name` 和栏目 `nav`。构建完成后重新访问评估页即可看到新面。正文图片、日期与链接决定新面的图案，材料不足时生成字形版。模板可用 `theme` 指定 `gallery`、`timeline`、`connections` 或 `type`。局部纯装饰节点可加 `data-backdrop-ignore`。

评估入口将面的位置、印刷坐标和镜头停点保存在 `research/backdrop/layout-state.json`。应将这份记录随模板变更一起保留。至少四个不同模板可以闭合成一个实体。原有七面使用首版布局，下一次扩容时，最小面的实际面积必须达到中位面面积的 50%。

独立 Gallery 样例可以在同一个预览服务中经历三次真实构建。在 PowerShell 中先创建七面基线并启动预览，保留终端打印的样例目录。

```powershell
$galleryFixture = Join-Path $env:TEMP ('blog-gallery-' + [guid]::NewGuid())
node research/backdrop/gallery-fixture.mjs $galleryFixture baseline
$env:BACKDROP_PROJECT_ROOT = $galleryFixture
node research/backdrop/preview.mjs 4327
```

在另一个终端设置 `$galleryFixture` 为同一目录。运行 `node research/backdrop/gallery-fixture.mjs $galleryFixture initial`，刷新预览后可进入含 3 张图的双语 Gallery。再运行 `node research/backdrop/gallery-fixture.mjs $galleryFixture expanded`，同一评估地址会显示 103 张图采样出的拼版。样例复用并循环命名站内现有的八张素材。

通过 `node --test research/backdrop/*.test.mjs` 运行布局与素材回归。通过 `node research/backdrop/check-navigation.mjs http://127.0.0.1:4327` 在 Chromium 复验真实导航、阅读面、后退和手机端 2D 回退。

- [首页冷加载、刷新与进出文章的页头实拍对照](research/comparison/brand-back.webp)
- [博客文章卡、归档文章行与归档页首按钮的水波实拍](research/comparison/ripple-modes.webp)
- [三站按下、换页与返回的双端对照](research/comparison/index.html) · [桌面选文与左上返回录像](research/comparison/current-desktop.webm) · [手机抽屉、归档与连续读文返回录像](research/comparison/current-mobile.webm)
- [参考站截图、双端线框、游戏分镜、灰度和原色对照](research/index.html)
- [四种转场的可操作对照实验](research/motion.html)
- [正式站原速导航录屏](research/samples/navigation.webm)
- [生产验收记录](research/qa.md)

`research/` 随项目源码交付；`dist/` 是面向访客的博客。把构建目录部署到域名根路径即可。托管服务可把未匹配路径指向 `404.html` 并返回 HTTP 404。

在阿里云 ESA Pages 中使用 Node.js `24.x`，安装命令 `pnpm install`，构建命令 `pnpm build`，静态资源目录 `dist`。构建直接读取仓库中的 Mermaid SVG。

文章原图的 HTTP 响应应使用对应的图片类型。若 WebP 返回 `application/octet-stream`，Chrome 打开原图直链时会下载文件。在 ESA 站点的「规则 → 转换规则 → 修改响应头 → ESA 到客户端」中，匹配 `/images/` 下以 `.webp` 结尾的图片请求，将 `Content-Type` 设为 `image/webp`。发布后可用浏览器直接打开一张原图验证。[阿里云出站响应头配置](https://help.aliyun.com/zh/edge-security-acceleration/esa/user-guide/modify-outgoing-response-header)

## 素材

头像与文章里的桔梗图版由内置图像生成工具制作。头像提示为「蓝发、中性原创动漫角色、三分之二侧脸、星形发夹、白色与钴蓝衣领、适合圆形头像裁切」；图版提示为「深普鲁士蓝底的桔梗蓝晒植物图、白色叶脉、满版、无文字」。站标是原创几何图形。实心导航与 GitHub 字形来自 [Pictogrammers](public/licenses/material-design-icons.txt)，哔哩哔哩字形来自 [Simple Icons](public/licenses/simple-icons.md)。
