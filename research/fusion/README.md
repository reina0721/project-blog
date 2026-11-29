# 页面交融转场

在仓库根目录运行以下命令。

```sh
pnpm build
node research/fusion/sample-work-plates.mjs
node research/fusion/preview.mjs
```

第二条命令用 Playwright 的 Chromium 访问参考站，并用 FFmpeg 将采样帧打成图集。研究素材保存在系统临时目录 `fusion-work-plates`。独立服务从这里读取对照素材，从 `dist` 读取博客。只评估博客效果时可跳过采集。原空间实验保存在[空间研究目录](../backdrop/)。

## 作品详情进入 About

打开[作品转场对照](http://127.0.0.1:4328/work/m-lettre-infinie)，点「前往 About」，或[直接播放这段转场](http://127.0.0.1:4328/about?study=work)。先看黑色详情栏撤下的瞬间，再用半速看人物面部和右下边缘。开口很小时，右下几道分离的弧线里已经能看到新图。开口扩展时，人物和橙色字由扭曲逐渐回正。这个镜头最接近影视里的虹膜划变，弧线的形状与画面内部的扭转来自两次不同的坐标变换。[原作品页](https://justinesoulie.fr/work/m-lettre-infinie) · [原 About](https://justinesoulie.fr/about) · [Adobe 对虹膜划变的说明](https://helpx.adobe.com/after-effects/desktop/apply-effects-and-animation-presets/list-of-effects/transition-effects.html)

原站渲染器分别绘制作品和 About，将两张纹理送入同一次合成。每个像素先根据带噪声的径向边界确定可见场景，再按逐渐解除的扭曲取样 About。作品说明、页头和 About 的联系文字有各自的时序。主揭示使用 1.1 秒的指数减速。顶部文字逐字弹出，两侧按行展开，底部从中间向两端显现。[场景合成](https://justinesoulie.fr/_nuxt/WDeHuJHb.js) · [About 文字](https://justinesoulie.fr/_nuxt/Dfio20Ot.js)

对照入口按一次实际点击取样。退场按采样帧播放；进入揭示后，根据动画进度在相邻的作品、About 底片间插值，再由本地着色器计算每个像素的归属和变形。这样，开口很小时，封面还在移动，橙色标题也在长大。桌面取样为 1000 × 680，手机为 390 × 844。原站会根据视口、指针和运行时帧率调整场景，评估入口复现这两种采样构图。缺少 WebGL 时用 Canvas 2D 计算同一组取样坐标。

## 博客模板如何使用

打开[博客 About 的原速预览](http://127.0.0.1:4328/about/?speed=1)，先点 Blog，再点「你好，世界。」，最后点左上角返回。第一次切换看导航短线从 About 滑向 Blog。进入文章和返回列表时，看站标和返回箭头上下交接，以及标题在列表行与正文之间移动。整屏共用同一条卷边，短线和站标的动作随各自位置露出而开始。两段录像取自同一次原速操作。[顶栏近景](header-motion.mp4) · [完整画面](center-reveal.mp4)

参考站切页时，顶栏文字留在原位，About 的 SVG 下划线随路由变化描画。博客默认在目标页底纹准备好后，用 110 毫秒收起旧页的正文。随后新页的真实元素在底纹下方就位，卷边从画心逐段露出这些元素。每次切换的纹理只取自目标页底纹，页头和正文都排除在截图外。最后一帧的前景完全透明，此时移除画布不会改变画面。[参考站顶栏](https://justinesoulie.fr/about) · [顶栏组件](https://justinesoulie.fr/_nuxt/YyJzDct3.js)

要看之前的双段底纸转场，在切页前点亮右下角的「退场旋涡」。这种模式下，旧页先退到装饰底纹，旋涡铺满后，同一条曲线的后缘逐段露出新导航。开关在当前标签页的站内切换中有效，刷新会恢复关闭。[开启退场后的半速实录](demo.mp4)

所有模板共用同一开口。默认模式下，跨模板切换用 0.9 秒，同模板连读用 0.56 秒。头像、标题和列表在窗口下播放页面自身的入场动画，减少动态时直接抵达目标页。截图暂时不可用时沿用博客自身的导航和入场行为。

运行 `node --test research/fusion/*.test.mjs` 检查横竖屏的采样坐标和覆盖面积。对运行中的预览执行 `node research/fusion/check-navigation.mjs`，检查真实导航的中间帧、连续点击、浏览器后退、中英模板和减少动态。浏览器捕获仅在本地研究服务运行。
