# 雾境 · DeepSeek Harness 液态玻璃主题

当前版本为 **3.4.0**。插件为 Harness 的会话、侧栏、设置页和弹出菜单添加可调液态玻璃材质，并提供本地壁纸与自动字色。

## 调节思考强度

点击输入框右下方的模型名。推理等级下方的滑杆可直接点击或拖动，拖动时显示预览，松手后保存到当前会话。拖动中按 Esc 可取消。聚焦推理等级行后，用左右键逐档切换，Home 和 End 选择两端。

点击「推理等级」文字仍能打开原生列表，可在这里选择模型支持的 Auto 或默认值。模型只提供一个手动档位或没有推理能力时，雾境会隐藏滑杆。是否提供 Off 与 Harness 原生列表一致。

12 像素的渐变轨道直接铺在菜单玻璃上，配色跟随可见壁纸。滑块、菜单数值和模型名称旁的档位共用色相，文字亮度按各自背景调整。高档位带流光粒子，系统打开「减少动态效果」时保留静态高光。

颜色沿模型提供的档位顺序展开。以冷色壁纸为例，High、XHigh、Max、Ultra 分别对应紫罗兰、玫粉、珊瑚和琥珀。出现额外档位时，雾境会在色带中为它们留出位置。实际可选档位由模型决定，Off 和默认状态保持中性色。

滑杆由雾境内置，通过 Harness 的模型菜单插槽和当前会话的模型目录读写档位。交互思路参考 [Microqian2th 的 dsh-codex-effort-slider](https://github.com/Microqian2th/dsh-codex-effort-slider)，无需额外安装。检测到该独立插件已经接管推理等级行时，雾境让出滑杆位置。

## 功能

- 内置深海、流沙、晴川、青岚、冰绡、绯缎、暮霞和潮汐八张壁纸，也可导入本地图片。
- 在 Harness 的「设置 → 雾境」中调整主题。主题面板和导航项支持悬停反馈，`Alt+Shift+G` 可快速打开面板。
- 自动模式按壁纸在不同界面区域的明暗分别选择深色或浅色文字。也可锁定文字色，并打开增强对比度。
- 调整背景压暗、模糊半径、饱和度、白色透光、折射边缘、折射位移和色散程度。
- 单独启用或停用边缘折射、玻璃菜单和整个主题。设置保存在本机浏览器存储中。
- 可导入 32 MB 以内的 JPG、PNG、WebP、AVIF 或 BMP 图片。插件会转换为 WebP 并保存在本机 IndexedDB 中。
- 模型菜单沿用 Harness 的定位和滚动，修复旧版推理等级列表显示到窗口外的问题。

## 安装

下载仓库中的 `dsh-mist-glass-3.4.0.tgz`，使用 Harness 的本地插件安装功能加载并启用。也可以在项目根目录运行 `npm pack --ignore-scripts` 生成安装包。

之前安装过 Glass UI 的用户请先在 Harness 插件管理中停用并卸载 `@dsh-desktop/glass-ui`，再安装 `dsh-mist-glass`，重启 Harness。

3.4.0 支持面板通透度、视频壁纸、本地 Wallpaper Engine 项目浏览，以及未打包 Web 项目的导入。Wallpaper Engine 的 Scene 项目显示静态预览。

## 构建

在项目根目录运行：

```powershell
node build.mjs
npm pack --ignore-scripts
```

打包文件为 `dsh-mist-glass-3.4.0.tgz`。

## 升级已有安装

`install.mjs` 用于升级已安装并启用的雾境插件。先在项目根目录预演：

```powershell
node install.mjs --dry-run
```

确认输出中的 Harness 配置目录和待更新文件无误后，执行：

```powershell
node install.mjs
```

安装器会把原文件备份到 Harness 的 `.dsh/dsh-mist-glass/before-时间戳` 目录，并校验替换后的文件。升级后重启 Harness 才会加载新版本。若需回滚，将命令中的备份名替换为实际目录名：

```powershell
node install.mjs --restore before-时间戳
```

此安装器不负责首次安装。首次安装请使用 Harness 已有的本地插件安装流程加载打包生成的 `.tgz`，并启用 `dsh-mist-glass`。

## 验证

浏览器回归测试需要 Python、Playwright、Pillow、NumPy 和 Chromium，测试使用项目内的隔离页面：

```powershell
python tests/browser.py
python tests/effort.py
python tests/surfaces.py
python optics.py
node tests/upgrade.mjs
```

本机还可以用 `./test-app.ps1 -Effort` 启动带离线模型目录的隔离 Harness。待示例会话加载后运行下列命令，验证原生列表、不同档位数量、拖动、取消、切换模型和重新加载后的选择。该脚本使用项目中已有的示例工作区和会话，测试服务指向本机回环地址，不发起推理请求。

```powershell
python check.py "exec(open('tests/effort-app.py',encoding='utf8').read())"
```

