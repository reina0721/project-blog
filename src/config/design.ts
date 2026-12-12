import type { DesignSettings } from '../design-system/settings';

// 中英文站共用。颜色可以填写三个或六个十六进制数字，例如 #fff、#365a70。
export default {
  // 全站外观，两种语言和所有页面共用。
  global: {
    // 主题原色。站名、首页姓名和签名、「最近文章」栏目标头、归档年份和栏目图标底块直接使用这个颜色。
    brandColor: '#9bc0c9',
    // 栏目标题旁色块内的图标颜色，例如首页的书本、归档页的归档盒。默认是白色。
    sectionIconColor: '#fff',
    // 站点页面的底色。文章卡片的表面颜色由下一项控制。
    pageBackground: '#fcfdff',
    // 文章卡片等共用表面的背景色，也用于图表背景。
    cardBackground: '#fff',
    // 普通标题、正文的基础文字色；摘要等次要文字会按层级派生。
    textColor: '#202738',
    // 填 'theme' 时自动从品牌色生成较深的颜色。也可填色值，统一调整链接及控件的强调文字。
    interactiveTextColor: 'theme',
    // 单位为毫秒。控件的悬停移入和移出共用；文章标题可在下方单独覆盖。
    hoverDurationMs: 145,
    // 从左至右依次尝试本机字体。用于两种语言的站点文字和 Mermaid 图表。
    fontFamilies: ['Instrument Sans', 'Inter', 'Segoe UI', 'Noto Sans SC', 'Microsoft YaHei', 'PingFang SC', 'sans-serif'],
    // true 显示页面背景上的淡色方格，false 隐藏。只控制网格这一层。
    showBackgroundGrid: true,
  },

  // 首页头像与周围装饰。
  home: {
    // 单位为像素。宽屏首页头像的最大显示宽度，只作用于首页的宽屏布局。
    avatarMaxWidthPx: 455,
    // true 显示首页头像周围的轨迹、星点和光晕，false 只保留头像及其链接。
    showAvatarDecoration: true,
  },

  // 导航栏与手机菜单。
  navigation: {
    // 单位为 CSS 像素。视口宽度小于或等于此值时，切换到手机菜单并启用抽屉手势。
    mobileBreakpointPx: 860,
    // 手机菜单从屏幕侧面滑出时的宽度与速度。
    drawer: {
      // 占屏幕宽度的百分比，填写 1～100；例如 78 表示占 78%。
      viewportWidthPercent: 78,
      // 单位为像素。抽屉达到这个宽度后停止变宽，与上一项取较小值。
      maxWidthPx: 332,
      // 单位为毫秒。调整手机抽屉打开和收回的时长，手势释放后也使用此时长。
      transitionMs: 260,
    },
  },

  // 文章入口、列表、阅读页与文中图表。
  article: {
    // 首页最近文章、博客列表、归档以及上一篇／下一篇共用。鼠标只在标题文字上触发。
    titleHover: {
      // 标题平时用正文色。悬停标题文字或键盘聚焦时，'theme' 使用主题原色，'inherit' 使用全站交互文字色，也可直接填色值。
      color: 'theme',
      // 单位为毫秒。填 'inherit' 时使用全站悬停时长；填 200 就让文章标题用 200 毫秒过渡。
      durationMs: 'inherit',
    },
    // 博客列表页的卡片排版。
    blogList: {
      // 单位为像素。两张文章卡之间的垂直空隙随视口宽度变化，限制在最小值与最大值之间。
      cardGapPx: { min: 12, max: 19 },
      // 单位为像素。紧凑布局中的文章卡内缘到文字的距离；vertical 管上下，horizontal 管左右。
      compactCardPaddingPx: { vertical: 19, horizontal: 16 },
    },
    // 文章详情页的阅读宽度、段落字号与行高。
    body: {
      // 单位为像素。文章详情阅读区的最大宽度。数值越小，长句越早换行。
      maxWidthPx: 704,
      // 单位为像素（按浏览器默认字号 16 像素换算）。两端限制文章段落字号，也尊重读者的字体设置。
      fontSizePx: { min: 16, max: 18 },
      // 无单位，表示正文行高相对于字号的倍数。调大会增加文章段落内的行间距。
      lineHeight: 1.95,
    },
    // Markdown 正文中的 Mermaid 图表。
    diagram: {
      // 单位为像素。Mermaid 图表中标签的字号。修改图表样式后运行 pnpm diagrams:generate 更新 SVG。
      fontSizePx: 15,
      // 填 'theme' 时以站点品牌色给图表配色；填色值时，只有图表的节点和强调线使用这个主色。
      palette: 'theme',
    },
  },

  // 友链页的图片卡片墙宽度与卡片尺寸。
  links: {
    // 单位为像素。友链页桌面内容区的最大宽度；默认 855，与参考站桌面视觉宽度一致。
    maxWidthPx: 855,
    // 单位为像素。桌面端单张卡片的最小边长，用于控制列数与视觉体量；默认 176（855 宽下呈 4 列，单卡约 194px）。
    cardMinWidthPx: 150,
  },

  // 点击文章图片或图表后打开的全屏图廊。
  gallery: {
    // 单位为像素。文章图片全屏预览中的缩略图边长，分别用于常规视口与紧凑视口。
    thumbnailSizePx: { regular: 54, compact: 42 },
    // 单位为毫秒。图片从文章中的缩略图展开到图廊的时长。
    openDurationMs: 240,
    // 单位为毫秒。关闭图廊时，图片缩回文章的时长。
    closeDurationMs: 180,
  },
} satisfies DesignSettings;
