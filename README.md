# 雾境 · DeepSeek Harness 液态玻璃主题

[在线预览](https://aivos-xie.github.io/dsh-mist-glass/) · [插件市场](https://awesome-dsh-plugin.com/p/aivos-xie/dsh-mist-glass/) · [下载雾境 3.9.1 安装包](https://github.com/aivos-xie/dsh-mist-glass/releases/download/v3.9.1/dsh-mist-glass-3.9.1.tgz)

## 构建与升级

复制下面这句话发给 **DeepSeek Hermes**。

```text
请在我当前使用的 DeepSeek Harness 配置中安装并启用雾境主题（https://github.com/aivos-xie/dsh-mist-glass），如果已安装就升级到最新版，完成后确认插件版本和启用状态。
```

首次安装也可以直接下载上方的 `.tgz` 安装包，在 Harness 的「插件 → 添加插件」中加载并启用 `dsh-mist-glass`。

<details>
<summary>手动构建、升级与回退</summary>

在项目根目录运行以下命令生成 `dsh-mist-glass-3.9.1.tgz` 并检查压缩包。

```powershell
node build.mjs
node --check lib/client.js
node --check host.js
npm pack ./checks/package --ignore-scripts
node tests/notice.mjs
```

已通过本地 `.tgz` 安装并启用雾境的用户，可以在项目根目录运行以下命令升级。

```powershell
node install.mjs --dry-run
node install.mjs
```

安装器把改动前的文件保存在 `~/.dsh/dsh-mist-glass/before-时间戳`，并校验替换结果。完全退出并重新启动 Harness 后加载新版。需要回退时，使用安装器输出的实际备份名。若发现升级后文件已被修改，安装器会停止覆盖。

```powershell
node install.mjs --restore before-时间戳 --dry-run
node install.mjs --restore before-时间戳
```

</details>

## 实机截图

![海边朝霞壁纸下的模型菜单与 Max 彩色粒子滑杆](docs/assets/screenshots/mist-dawn.webp)

| 暮霞 · 彩色字体 | 晴川 · 110% 通透度 |
| --- | --- |
| ![暮霞壁纸下，正文和侧栏逐字着色](docs/assets/screenshots/mist-sunset.webp) | ![晴川壁纸下的深色文字和透明面板](docs/assets/screenshots/mist-mountains.webp) |
| **潮汐 · 深色背景的彩色字体** | **玻璃设置 · 渐变粒子滑杆** |
| ![潮汐壁纸上的多彩文字](docs/assets/screenshots/mist-ocean.webp) | ![控制面板上的彩色滑杆与 120% 通透度](docs/assets/screenshots/mist-panel.webp) |

## 版本更新

**3.9.1** 「玻璃」里的 12 根滑杆沿用思考强度的玻璃滑块和闪烁星点。拖动时，填充色从金橙过渡到粉紫，滑块跟着变色。开启系统的「减少动态效果」后，星点保持静止。修复浅色背景上「对话」选中项的黑边，减少视频壁纸局部明暗变化引起的整片泛白。面板通透度上限提高到 120%。

**3.9.0** 打开「设置 → 雾境 → 玻璃」，点「随壁纸」即可解除旧的深浅锁定。点旁边的「彩色字体」可让同一行文字呈现多种颜色。两种模式都会根据背景自动选择明暗。面板通透度调到 100% 时，侧栏、会话和插件市场仍会按需校正底色。

**3.8.5** 修复主题市场顶部与搜索栏被整块涂黑的问题，按 `dsh-market` 的稳定主题接口提供吸顶玻璃层；全屏主题浏览保持壁纸透出，不再发黑。补齐插件市场使用的状态、按钮、警示与 Toast 设计令牌，并新增在线预览网站和市场展示图。

**3.8.4** 修复桌面端市场把应用自带的 `@deepseek-ai/*` 插件误列为可更新项的问题：过滤托管插件的更新状态与旧待更新队列，并对残留更新请求安全跳过，不再出现「这个插件由桌面端自己管理，市场不能移除它」。同时把市场操作错误提示改为玻璃语义提示条，保留社区插件、未安装插件、缺失条目和失败状态的适配。

**3.8.3** 修复插件市场卡片与发现页的玻璃层冲突，补充已安装、未安装、缺失和失败状态的适配，并覆盖 Purge、Qwen Studio（含 H3 视频页）与 DS Bot 的更多页面。插件自身的交互、状态颜色和可访问性属性保持不变。没有安装对应插件时，市场入口仍按市场组件的稳定挂载点呈现兼容样式。补充官方 Discover 编译 CSS 回归和市场弹窗入口测试。

**3.8.1** 在「文字配色」里新增「彩色字体」。按 `Alt+Shift+G` 或打开「设置 → 雾境」，在「壁纸」里选背景，在「玻璃」里选「彩色字体」。切换壁纸时，整页文字会一起换色。按住右上角「按住预览」可临时查看会话，松开回到原来的设置位置。键盘聚焦此按钮后也可以按住空格或回车。

「玻璃 → 文字强调」默认选择「醒目」，正文与输入区在 Harness 当前字号基础上增加 1 像素，字重为 500。「加粗」增加 2 像素，字重为 600。「标准」保留原本的正文字号与字重。表格正文随对应档位调整，代码和公式保持常规字重。三档都取消主题额外的文字光晕和图标投影。该设置对所有壁纸生效。

窗口两侧的常驻玻璃底板已移除，菜单与窗口按钮保留原位。输入框只在自身圆角范围内折射，外层不再模糊整行。连续拖动压暗、通透度等滑杆时，先预览相关区域的效果，松手或停顿约 110 毫秒后再计算整页配色。静态壁纸复用已经缩小的可见区域，滚动和编辑不会触发重新取色。

## 透明胶囊和插件页面

设置侧栏的玻璃会跟随鼠标，划过多行时沿移动方向轻微拉伸，移开后回到当前页面。圆点标记正在使用的页面，经过其他行不会切换设置。按上下方向键可以切换页面。开启系统的「减少动态效果」后，胶囊直接定位到选中项。关闭「边缘折射」时保留轻微模糊和边缘高光。对话与轨迹标签共用同一套材质。

右侧文件和终端的选中标签会跟随文字配色。雾境还为插件市场、发现页、Purge、Qwen Studio 和 DS Bot 的部分界面提供样式。只有对应界面存在时才生效，不会安装或启用其他插件。

## 让整页文字跟随壁纸

第一次使用可保留「随壁纸」和「自动」。切换背景时，雾境根据可见画面的主要色相和亮度，为会话、侧栏、编辑框、标题及菜单一起选择色系和深浅。「随壁纸」模式下，正文、次要说明、辅助文字、标注和弱提示分五级，链接单独调色。代码语法、错误提示和模型档位保留各自的语义颜色。

| 想要的效果 | 在「玻璃」中的操作 |
| --- | --- |
| 自动选色，字色柔和 | 选「随壁纸」，字色明暗选「自动」。这是默认设置。 |
| 同一行显示多种颜色 | 点「随壁纸」旁的「彩色字体」。正文、侧栏、设置和插件市场的普通文字会逐字循环使用八种颜色。壁纸主色决定起始颜色。 |
| 从壁纸上指定颜色 | 选「彩色字体」或「随壁纸」，展开「取色点」，点选一处。方向键每次移动 5%，按住 Shift 微调 1%。色相取自选点附近，明暗仍按全图判断。点「全图取色」可恢复。 |
| 喜欢一种颜色，但希望自动适应深浅 | 可在 14 个色系中任选一个，字色明暗保留「自动」。新增碧湾、青柠、橘光、靛蓝、紫棠和绯红。 |
| 只给某一张壁纸设色 | 先打开「仅此壁纸」，再选文字配色、深浅、采样精度、保护范围或取色点。切回这张壁纸时会恢复。关闭「仅此壁纸」会删除该项单独设置。 |
| 指定一对颜色 | 点「深色字」和「浅色字」旁的颜色圆点。自动明暗会按背景选用其中一个，并视需要调整亮度。 |
| 固定正文的准确色值 | 选择自定义色，同时锁定深色字或浅色字。增强对比度会优先调整可读性。 |
| 按动态壁纸的某一帧配色 | 在「壁纸」里点「重新取色」。视频和 Scene 可以暂停后取色，Web 需要在运行时取色。 |

「彩色字体」和「随壁纸」是并列选项。点任意一个都会把「字色明暗」恢复为「自动」，之后仍可手动锁定深色字或浅色字。开启「仅此壁纸」时，修改只对当前壁纸生效。增强对比度会暂时停用彩色效果。配色和对比度参数集中在 [src/model.json](src/model.json)，构建时嵌入客户端，离线即可使用。

「彩色字体」使用浏览器的自定义高亮功能，按完整字符着色，不改写原文。超长段落会按多个字符一组着色，原生输入框和窗口菜单使用多色渐变。图片、图标、独立网页、终端和专用代码编辑器保留原有显示。若需要按颜色辨认语法或错误状态，可切回「随壁纸」。

「采样精度」可选轻量、均衡（默认）或精细，旁边会显示当前采样点数。「保护范围」设置阅读区和侧栏希望达到文字对比度要求的采样点比例，默认 95%。觉得壁纸偏暗时可以试试 85%，亮部会保留更多细节，部分位置的文字对比度也会下降。调到 0% 会关闭这些区域的局部保护和视频转场保护。此比例是调节目标，实际效果受背景和通透度影响。

图片按可见裁切区域取色。动态背景先显示预览，画面就绪后取一次代表帧。取不到可用画面时保留预览图或原有配色。雾境根据各类文字和八种彩色字中最难看清的颜色，在已有玻璃面板内校正局部明暗。标题栏两端会单独判断背景。取色只用壁纸，彩色文字在本机排版，不上传会话内容。

视频播放期间，每隔约 300 毫秒检查一次缩至 32 × 20 的视频画面。短暂转场或局部明暗突变时，先加强面板底色。自动模式下，大部分画面亮度反转、文字对比度不足并持续约 3 秒时，会重新取色。手动锁定时保留所选深浅。暂停、窗口不可见、开启增强对比度或保护范围设为 0% 时停止检查。Web 和 Scene 仍采用代表帧配色。

默认面板通透度为 88%，背景压暗为 10%，模糊半径为 28 px，色彩饱和度为 170%，白色透光为 10%。通透度调高可看清壁纸，调低可增强磨砂。手动锁定与背景同样明暗的字色时，保护层会更明显。系统要求更高对比度时会暂时接管该设置。开启系统强制颜色或减少透明效果时，雾境让出界面样式。

面板通透度在 100% 时仍保留局部保护。101% 至 120% 是额外的调节范围，逐渐减淡侧栏与主面板的保护层，同时为文字增加细微的对比边缘。110% 保留一半保护层，120% 让壁纸完全透出。明暗交错的壁纸上，文字仍可能难以辨认，建议回调至 100%。输入框、菜单和设置页保持各自的底色。

## 选择和管理壁纸

| 来源 | 操作与限制 |
| --- | --- |
| 本机 Wallpaper Engine | 展开「Wallpaper Engine」后扫描 Steam 库中的创意工坊、个人项目和默认项目。可按类型筛选和多关键词搜索，按 Esc 可先清空关键词。新增项目后点「刷新」。本机库直接读取原文件。 |
| 图片 | 点「＋ 图片 / 视频」，选择不超过 32 MiB 的 JPG、PNG、WebP、BMP 或 AVIF。按比例缩放到长边最多 3200 像素，转为 WebP 保存在本机。 |
| 视频 | 选择 MP4、M4V、WebM 或 OGV 文件。兼容性取决于当前 Harness 的视频解码器。视频静音循环，支持暂停和继续。 |
| 项目目录 | 选择直接含有 `project.json` 的单个 WE 目录。支持未打包的 Web、Scene 目录或场景包，以及视频和图片项目。 |
| 精选壁纸 | 深海、流沙、晴川、青岚、冰绡、绯缎、暮霞和潮汐均可离线使用。切回精选壁纸时会停止动态播放器。 |

直接上传的图片和手动导入的视频或 WE 项目各保留一份，存放在本机 IndexedDB。再次导入同一栏位会替换原内容并清除旧文件的单独配色。「移除导入」和「移除本地图片」只清理插件保存的副本。手动导入的 Web 或 Scene 最多保留 10,000 个资源，合计不超过 1 GiB。Web 的入口和单个样式表上限各为 8 MiB。大项目优先用本机库，避免额外占用存储空间。

「恢复默认」会重置主题、通用配色和所有壁纸的单独配色，保留已导入文件。主题偏好同时写入本机浏览器缓存和 IndexedDB，重启时采用较新的有效记录。升级时沿用已有选择和锁定的字色。旧版本仅保存预览的手动 Scene 项目需要重新导入一次。

## 实时渲染与兼容范围

- **Scene** 用 WebWallGL 加载 `scene.json` 或 `scene.pkg`，首帧就绪后切入。可选 15、30、60 帧上限，默认 30 帧。实际帧率受场景和设备影响。关闭「隔离运行场景脚本」会重载该场景并停用 SceneScript。
- **Web** 支持本地 HTML、脚本、样式、图片、字体、基本项目属性及相对路径的资源请求。等窗口具有实际宽高后再启动项目，以免旧版粒子和频谱在 0 × 0 的画布上初始化。Perfect Wallpaper 支持本地背景、粒子、时钟和模拟频谱。在线天气、系统媒体、原生插件及需要任意动态脚本的功能受限。Customizable Module Visualizer 的默认图层全关时会启用一层频谱。
- **交互** 「壁纸跟随鼠标」默认关闭。启用后，仅向当前 Web 或 Scene 传递窗口内的相对坐标，不传递按键和会话内容。部分背景主要响应鼠标，例如 CORSAIR Collection。Web 频谱使用合成的数值变化，Scene 音频缓冲为静音，不采集麦克风或系统声音。
- **暂停与恢复** 窗口不可见时自动暂停，恢复后尊重手动暂停状态。视频和 Scene 保留当前画面。Web 暂停时卸载页面，显示可用的静态背景，继续时重新载入。刷新本机库时，未变化的当前项目继续沿用原播放器和配色。
- **本机库重连** Harness 重新启动本机壁纸服务后，如果原地址失效，雾境会自动刷新一次目录。地址更新后重新加载当前项目。切换到其他壁纸后，旧请求不会抢回选择。
- **限制** 只运行自己信任的项目。Web 和 Scene 在独立的脚本沙箱中运行，本机资源由回环服务按项目提供。Scene 脚本使用隔离模式，部分动态建层、跨图层动画、视频纹理、材质和原生插件效果可能与 Wallpaper Engine 不同。无法渲染时保留预览图或静态背景，可点「重新加载」。独立应用程序壁纸不受支持。

### 悬浮输入框

在「玻璃」中单独调节输入框通透度、输入框磨砂和悬浮阴影，默认分别为 92%、3 px 和 45%。磨砂设为 0 px 可看清背景细节，阴影设为 0% 可去掉外部投影，保留边缘高光和键盘焦点提示。增强对比度开启时，输入框底色会加深，关闭后恢复原通透度。输入框外整栏保持透明。

## 鸣谢与开源许可

- 感谢 [elysia395 与 dsh-wallpaper-engine 贡献者](https://github.com/elysia395/dsh-wallpaper-engine/graphs/contributors)。本机项目发现、视频分段直读、Web 沙箱、项目导入、Scene 集成方式和五级文字角色参考了 [dsh-wallpaper-engine](https://github.com/elysia395/dsh-wallpaper-engine)。[MIT 许可及原始版权声明](NOTICE-MIT.txt)保留在宿主和客户端中。
- 场景渲染采用 [oneincase / WebWallGL 3.5.1](https://github.com/oneincase/webwallgl/tree/faf6a29b4b2cbdb5d95b03ff13e225314f426806)，包括 AMD FidelityFX 的相关部分。[MIT 许可](vendor/webwallgl/LICENSE)和[组件说明](vendor/webwallgl/NOTICE.txt)随客户端提供。[构建适配](scene-engine.mjs)在核对上游文件摘要后，补充隔离脚本的属性、向量、插值、颜色转换、播放状态与音频缓冲支持，保留原始分发文件。
- WebWallGL 内含 [Vanilagy 与贡献者的 Mediabunny 1.56.0 源码对应版本](https://github.com/Vanilagy/mediabunny/tree/533c857a313b15f98af24ad916eeda27204c38ce)。该部分沿用 [Mozilla Public License 2.0](vendor/webwallgl/MPL-2.0.txt)，未改动其源码。许可全文、源码地址与版权声明均随客户端提供。
- 本机 WE 项目和用户导入的资源不随插件打包。

## 调节思考强度

点击输入框右下方的模型名。推理等级下方的滑杆可直接点击或拖动，拖动时显示预览，松手后保存到当前会话。拖动中按 Esc 可取消。聚焦推理等级行后，用左右键逐档切换，Home 和 End 选择两端。

点击「推理等级」文字仍能打开原生列表，可在这里选择模型支持的 Auto 或默认值。模型只提供一个手动档位或没有推理能力时，雾境会隐藏滑杆。是否提供 Off 与 Harness 原生列表一致。

12 像素的渐变轨道直接铺在菜单玻璃上，配色跟随可见壁纸。滑块、菜单数值和模型名称旁的档位共用色相，文字亮度按各自背景调整。高档位带流光粒子，系统打开「减少动态效果」时保留静态高光。

颜色沿模型提供的档位顺序展开。以冷色壁纸为例，High、XHigh、Max、Ultra 分别对应紫罗兰、玫粉、珊瑚和琥珀。出现额外档位时，雾境会在色带中为它们留出位置。实际可选档位由模型决定，Off 和默认状态保持中性色。

滑杆由雾境内置，通过 Harness 的模型菜单插槽和当前会话的模型目录读写档位。交互思路参考 [Microqian2th 的 dsh-codex-effort-slider](https://github.com/Microqian2th/dsh-codex-effort-slider)，无需额外安装。检测到该独立插件已经接管推理等级行时，雾境让出滑杆位置。

## 验证

先完成构建与打包。浏览器测试需要 Python、Playwright Chromium、Pillow、NumPy 和 ffmpeg。升级演练还需旧版安装包。

```powershell
python tests/browser.py
python tests/card.py
python tests/capsule.py
python tests/capsule-ink.py
python tests/panel-clarity.py
python tests/panel-sliders.py
python tests/file-tabs.py
python tests/plugin-surfaces.py
python tests/market-compat.py
python tests/market-ink.py
python tests/preview-site.py
python tests/discover.py
python tests/discover.py --installed
python tests/effort.py
python tests/surfaces.py
python tests/ink.py
python tests/colour-mode.py
python tests/colour-vivid.py
python tests/rainbow.py
python tests/sampling.py
python tests/colour-perf.py
python tests/ink-coverage.py
python tests/video-guard.py
python tests/video-guard.py --colorful
python tests/video-adapt.py
python tests/ink-perf.py
python tests/interaction-perf.py
python tests/preferences.py
python tests/library.py
python tests/library-recovery.py
python tests/scene.py
node tests/library-host.mjs
python optics.py
node tests/upgrade.mjs 3.8.5
```

上述测试覆盖玻璃边缘、菜单、推理滑杆、透明和磨砂两种模式、字形一致性、复制、长会话滚动、配色记忆、视频循环、Web 资源、Scene 目录与场景包、暂停、异常回退及升级还原。本机库测试只读访问 Steam 项目，缺少相应类型时会跳过对应媒体检查。

`tests/wallpaper-app.py` 另用于带有示例会话和本地 WE 库的隔离 Harness 实例。脚本默认连接测试端口 49764，会重置测试配置并清空测试导入，请勿将该端口指向日常使用的实例。可用 `--port` 和 `--output` 指定测试端口和报告目录。`--media-readback` 直接比较视频帧及 Scene 渲染帧，Web 仍比较窗口截图。`--scene-readback` 仅检查 Scene。加 `--only` 和从 0 开始的项目序号可单独复查指定项目。帧间差异用于确认画面发生变化，无法据此推断实际帧率。
