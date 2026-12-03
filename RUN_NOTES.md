# nshsnap 本地运行记录

日期：2026-12-01 · 环境：Windows · Node v26.13.1 · Bun 1.4.2 · nsh CLI 0.7.2

## 结论

仓库本体（Vite + React 的网页版 nshsnap）已在本机跑起来：<http://localhost:3000/>，HTTP 200，页面渲染出「nshsnap / 看图 / 标注 / Rust / nsh 源码 / 截图 / 打开图片」等界面文本。

仓库里**没有**可直接编译运行的 NSH 工程：`nsh.json`、`Cargo.toml`、`src/main.rs`、`ui/App.tsx` 等 Rust + NSH 源码只以字符串形式存在于 `src/utils/nshProjectGenerator.ts`，由页面「Rust / nsh 源码」面板展示并以 `nshsnap-rust-nsh.zip` 下载。

## 已执行的操作

| 步骤 | 命令 | 结果 |
| --- | --- | --- |
| 安装依赖 | `bun install`（仓库自带 `bun.lock`） | 205 个包，47.7 s |
| 启动开发服务器 | `bun run dev` | Vite 8.4.0 就绪，监听 0.0.0.0:3000 |
| 页面验收 | 内置浏览器打开 `http://localhost:3000/` | 标题 `nshsnap`，正文 197 字符已渲染 |
| 抽取演示源码 | 用 Bun 导入 `NSH_PROJECT_FILES` 写入临时目录 | 8 个文件：`nsh.json`、`Cargo.toml`、`src/main.rs`、`src/lib.rs`、`ext/capture_ocr/Cargo.toml`、`ext/capture_ocr/src/lib.rs`、`ui/App.tsx`、`README.md` |
| NSH 工程校验 | 在临时目录执行 `nsh check` | 失败，首条报错见下 |

`nsh check` 原始报错：

```
error nsh.json: "extensions" is now "dependencies", an object by package name:
{ "acme-ui": "^1.2", "acme-chart": { "github": "acme/chart" } }
```

## 演示源码与当前 nsh 0.7.2 的差距（未修改）

- `nsh.json`：`"extensions": ["ext/capture_ocr"]` 字段在 0.7.2 已改为 `"dependencies"` 对象；`"rust": "."`、`"root": "ui/App.tsx"`、`"window"` 等键需按现版清单核对。
- `ui/App.tsx`：写法是 React 习惯（`export default function App`、`createSignal`、`nsh/reactive`、`nsh/bridge`、`<view>/<button>` 小写标签）；nsh.dev 文档给出的形式是 `import { mount, signal, Text, View } from "nsh"` + `mount(App)`。
- Rust 侧：`nsh-core`/`nsh-base` 标为 0.6，与本机 0.7.2 存在版本差；`ext/capture_ocr` 依赖 `xcap 0.0.14`、`ocrs 0.10`、`rten 0.15`，且 `run_local_region_ocr` 需要 `ext/capture_ocr/models/` 下的 `text-detection.rten`、`text-recognition.rten` 模型文件（仓库未包含）。
- 以上均未验证可编译性：仅执行了清单校验，未做 `cargo check` / `nsh build`。

## 日常操作

```bash
cd C:/Users/servi/Documents/GitHub/nshsnap
bun run dev          # 启动，访问 http://localhost:3000/
```

停止开发服务器（占用 3000 端口的 PID）：

```powershell
netstat -ano | findstr :3000
taskkill /PID <PID> /T /F
```

开发服务器日志写在 `%TEMP%\nshsnap-dev.log`（不落在仓库目录内）。

## 其他观察

- 仓库不是 Git 仓库（无 `.git`），因此无法用 diff 追踪改动。
- `package.json` 的 `name` 仍是模板值 `react-example`，`clean` 脚本用的 `rm -rf` 在 Windows 下不可直接执行。
- 页面 OCR 走 `tesseract.js`，首次识别会从 CDN 取模型语言包；离线环境下的可用性未验证。

## 补充：2026-12-02 · 原生版 OCR 换成内嵌 PP-OCRv6

`native/` 那侧的 OCR 原本是 `oar-ocr` + `auto-download`：第一次识别从 ModelScope 拉模型，落在 `~/.oar`，
而且 `native/README.md` 里写的「ocrs 两个 `.rten` 模型 `include_bytes!` 编进二进制」早已不成立
（`models/` 目录在磁盘上根本不存在，代码里也没有任何 `include_bytes!`）。现已改成真正内嵌：

| 项 | 改动 |
| --- | --- |
| 模型 | `native/ext/nshsnap-native/models/` 新增 `pp-ocrv6_small_det.onnx`（9.88 MB）、`pp-ocrv6_small_rec.onnx`（21.2 MB）、`ppocrv6_dict.txt`（74.9 KB），sha256 与 `oar-ocr-core` 的注册表一致 |
| `Cargo.toml` | `oar-ocr = { version = "0.11" }`，去掉 `auto-download`（运行期联网路径） |
| `src/lib.rs` | `include_bytes!` / `include_str!` + `OAROCRBuilder::new(ModelSource::from(&'static [u8]), …)` + `character_dict_content`；检测阈值手抄官方预设（`pp_ocrv6_detection_config` 是 `pub(crate)`） |
| 许可 | `models/NOTICE.md` + `models/LICENSE-APACHE-2.0.txt` |

验证：`cd native/ext/nshsnap-native && cargo check --offline` 通过（2m01s，只剩一个与本次无关的
`unused dependency nsh-base` 警告）。

### 又补：引擎真的能离线跑出字了

`cargo test --offline --lib` 现在有一个自包含用例 `tests::embedded_models_run_offline`
（白色图跑一次推理，确认模型能从内存加载、ORT 能出结果）。一次性验证时把
`generated/chinese-ocr-test.png` 喂给同一个 `recognize_inner`，返回：

```json
{"text":"中文OCR测试：你好，世界！","x":47.0,"y":64.0,"width":529.0,"height":47.0},
{"text":"项目 Alpha 2026 验收","x":44.0,"y":151.0,"width":413.0,"height":54.0}
```

即内嵌模型 + 手抄的检测阈值 + 字表内容这条链路在**完全离线**（`--offline`、无 `~/.oar` 依赖）的
情况下是通的。仍然**没做的**：真实窗口里的整图 / 框选识别、release 体积实测、`nsh run` 端到端
（仍卡在 `nsh-engine` 宿主编译，与本次改动无关）。

顺带清掉了两处无用产物：`native/.nsh/rust/target-std/`（691 MB，用 rustup 的 cargo 试编宿主
时的失败缓存）与 POSIX 路径误建的 `C:\c\Users\...`（706 MB）。

## 补充：2026-12-02 · 复制图像修好了，截图覆层换成跟随选区的工具条

### 1. 「截图之后复制图像无效」的根因

不是 Canvas / PNG 编码的问题，是剪贴板格式：nsh 0.7.2 的 `Clipboard.writeImage` 在 Windows 上
只写一个注册格式 `PNG`（`nsh-platform-windows` 里 `Command::SetClipboardImage` →
`set_clipboard_bytes(png_format(), …)`）。浏览器、截图工具、nsh 自己认这个格式，所以应用内回读
一直“成功”；但微信 / QQ / Office / 画图只读 `CF_DIB` 系，粘出来就是空的。

修法：`native/ext/nshsnap-native/src/clipboard_image.rs` 新增 `ClipboardImage` 模块，
一次写入 `CF_DIBV5` + `CF_DIB` + 注册格式 `PNG`，TS 侧 `copyPngToClipboard` 先走它、
失败再回退 `Clipboard.writeImage`。

**踩到并修掉的第二个坑**：一开始也写了 `CF_BITMAP`（`CreateDIBSection` → `HBITMAP`）。
实测发现进程退出后这个句柄就废了，可剪贴板仍然对外宣告该格式，于是
`System.Windows.Forms.Clipboard.GetImage()`（以及所有先要 “Bitmap” 的 .NET 程序）返回 null；
去掉 `CF_BITMAP` 后同一调用能解出正确像素——系统本来就会按需从 `CF_DIB` 生成位图。

验证（三条独立证据）：

| 做法 | 结果 |
| --- | --- |
| `cargo test --offline --lib -- --ignored` 的 `clipboard_image::tests::writes_the_formats_windows_apps_paste_from` | 通过：`CF_DIB` 头 40/4/3/32/BI_RGB、首像素 BGRA 正确，`CF_DIBV5` 头 124 且掩码正确，`PNG` 魔数正确 |
| 独立 PowerShell 进程 `EnumClipboardFormats` | `CF_17`(DIBV5)、`CF_8`(DIB)、`PNG` |
| 独立 PowerShell 进程 `System.Windows.Forms.Clipboard.GetImage()` | 解出图像、像素与源图一致；覆层里 `Enter` 复制 1488×1004 的真实窗口后同样解出 |

### 2. 截图覆层的工具条

原来的底部确认条（完成截图 / 截图并标注 / 重选 / 取消）换成贴着选区的工具条
（`src/components/CaptureToolbar.tsx`，锚点计算在 `CaptureOverlay.tsx` 的 `placeToolbar`）：

- **位置**：默认选区下方 10px、左边缘与选区对齐；下方放不下就翻到上方；上下都不够才钉在屏幕底边；
  左右都夹在屏幕内。工具条尺寸由自己的 `onLayout` 量出来，所以带「文字内容」输入框、状态条、
  或工具换行变高时锚点会跟着重算。
- **内容**：第一行是完整标注菜单（箭头 / 矩形 / 椭圆 / 画笔 / 高亮 / 序号 / 文字、六色、线宽、
  序号重置、撤销 / 重做 / 清空），第二行是 `框选 OCR` / `复制` / `保存` / `去标注` / `重选` / `取消`。
- **标注**：直接在覆层里画，坐标是整屏截图像素；绘制时 `clip` 到选区，`复制`/`保存` 时按
  `translate(-x,-y)` 合成，所以 1:1 分辨率、笔画宽度不变。撤销/重做/清空是覆层自己的栈。
- **动作**：`复制` = 合成后进剪贴板 + 记入「截图」分组；`保存` = 同上并写
  `~/Pictures/nshsnap/`；`框选 OCR` = 对选区跑内嵌 PP-OCRv6 并把文字写回剪贴板（状态显示在工具条上）；
  `去标注` = 把选区与已画标注一起送进主窗口标注器（`finishCapture(rect, "annotate", annotations)`）。
- 鼠标在选区内按下 = 画标注；在选区外按下 = 重新框选（只是点一下则保留原选区）。
  单选一个窗口不再立刻截取，而是先选中它、让工具条出来，再决定复制/标注/保存。
  快捷键：`Enter`/`Ctrl+C` 复制，`Ctrl+S` 保存，`Ctrl+Z`/`Ctrl+Y` 撤销重做，`Esc` 取消。

验证：`nsh check` 通过、`nsh test` 5 个用例（4 过 1 跳过）、实机 2560×1440/150% 下拖框后工具条
出现在选区下方且跟随、标注绘制与复制入库走通。**还没逐个点过**：翻到上方的分支、`框选 OCR`、
`保存`（逻辑与复制/主窗口 OCR/保存 PNG 共用）。

### 又补：工具条全换成图标，颜色/线宽落到工具下面一行

原来工具条是文字 Chip 两行（工具栏 + 属性 + 动作混在一起）。现在：

- 第一行全是图标按钮，一行放完：七个标注工具、撤销 / 重做 / 清空、`框选 OCR` / `复制` /
  `保存` / `去标注` / `重选` / `取消`。
- 第二行是**当前工具的颜色与线宽**（`− 4px +`），跟着工具行左边缘对齐；序号工具再多一个
  序号重置；文字工具在最下面补一行文字输入框。
- 图标不是图片：`native/src/components/icons.ts` 用 Canvas 画并随按钮尺寸缩放，按状态换墨色
  （选中：浅蓝底 + 深色图标；禁用：灰 + 40% 透明度；危险：红），所以没有图标资源集要维护，
  也不用为深/浅色各出一套。
- **按钮 40×36、图标 24**（原来 30×28 / 18），第一版图标太小看不清。
- 最初做了一版「悬停显示按钮名字」的提示条，结果它在工具条上方多出一行、把工具条量得更高，
  而工具条是按自身高度决定贴在选区哪一侧的：悬停 → 变高 → 翻到另一侧 → 指针离开按钮 →
  变矮 → 翻回来，来回跳没法用。现在悬停不产生任何布局变化，名字只给 `accessibilityLabel`。

验证：`nsh check` 通过，实机 2560×1440/150% 截图确认一行图标 + 下方颜色线宽，选中箭头时
图标在蓝底上转深色，`复制`/`保存` 用主色底，撤销/重做/清空在无标注时正确置灰；
把指针移到按钮上、移开、再移回去，连拍 4 张截图逐字节相同（悬停不再引起任何位移）。

### 又补：文字输入并进属性行，箭头加了 5 种常用样式

- 属性行（工具行下面那一行）改成**跟着当前工具走、并且都在同一行**：
  文字工具 = `文字内容输入框 → 色板 → − 4px +`；箭头工具 = `直线 / 箭头 / 双向箭头 / 虚线 /
  虚线箭头 → 色板 → − 4px +`；其它工具只有色板和线宽，序号工具多一个序号重置。
  文字输入框原来单独占一行，现在并进属性行，工具条高度不随工具切换变化。
- 箭头样式按标注存（`Annotation.head`：`line` / `arrow` / `double`，`Annotation.dashed`），
  `draw.ts` 的 `drawHead` 按它画单头、双头或虚线；预设到标注的映射在 `state.ts` 的 `arrowOf`。
  `arrowStyle` 是全局信号，截图覆层和主窗口「标注」停靠条共用，两边都能选（停靠条上是文字 Chip）。
- 验证：`nsh check`、`nsh test` 通过；实机截图确认文字工具时属性行就是
  「标注（输入框）→ 色板 → − 4px +」同一行，且选文字工具不再让工具条变高。
  箭头那五个样式按钮的图标没有单独截到图（当时的实机点击把工具切成了椭圆，属性行因此没显示预设）。

### 又补：每种工具都有常用预设；右键不再退出覆层

| 工具 | 预设 | 怎么画 |
| --- | --- | --- |
| 箭头 | 直线 / 箭头 / 双向箭头 / 虚线 / 虚线箭头 | `drawHead` 画单头、双头或虚线 |
| 矩形 | 空心 / 实心 / 虚线 | `fill()` 或 `setLineDash` |
| 椭圆 | 空心 / 实心 | `fill()` 或描边 |
| 画笔 | 实色 / 半透明 | 半透明走 `globalAlpha 0.5` |
| 高亮 | 笔刷 / 色块 | 色块按起止点填一个 28% 的矩形 |
| 文字 | 小 / 中 / 大字 | 18 / 24 / 34 图像像素；文字不再用线宽当字号 |

- 状态：`state.ts` 的 `toolPresets` 一个信号存各工具的预设（每个工具各记自己的），
  `presetFor(tool)` / `setPreset(tool, id)` 读写；预设清单在 `src/components/presets.ts`，
  图标在 `icons.ts`（新增实心/虚线矩形、实心椭圆、半透明笔、色块高亮、三种字号）。
- 截图覆层属性行：`预设 → 颜色 → 线宽`；文字工具是 `输入框 → 字号 → 颜色`（没有线宽）。
  主窗口「标注」停靠条用同一份预设清单，标签形式。
- 右键：`onContextMenu` 改成空操作。原来右键直接取消，误触会丢掉已经画好的标注；
  现在退出只走 `Esc` 和工具条上的「取消」。顶部提示也去掉了右键。

验证：`nsh check`、`nsh test` 通过；实机分别以矩形、文字为当前工具截了覆层（临时把默认工具改成
矩形/文字再改回来），确认矩形是「空心/实心/虚线 → 色板 → 4px」、文字是「标注输入框 → 小/中/大 → 色板」。

### 又补：「框选 OCR」改成模式，选它时工具全部取消选中

之前覆层里的「框选 OCR」是点一下就把整个选区识别掉，工具高亮还停在箭头上——想只识别选区里某一小块
文字时，一拖反而画出一个箭头。现在：

- 点「框选 OCR」进入识别模式：**所有标注工具取消选中**（工具条上没有任何一个是高亮），
  OCR 按钮自己变成高亮；状态条提示「在选区里拖一个框识别文字 · 点任一工具退出」。
- 模式里在选区内拖出一个虚线小框（`ocrRect`，画在选区里、裁剪到选区），松手就对这块跑本地 OCR
  并把文字写进剪贴板，状态显示「已识别 N 行，文字已复制 · 可继续拖框识别」——模式保持，可以接着框。
- 点任一标注工具、再点一次 OCR、或者重新框选一个区域，都会退出该模式。
- 拖得太小（< 4px）不算一次识别，只提示「拖一个框再识别 · 点任一工具退出」，不会误触发。

验证：`nsh check`、`nsh test` 通过（交互本身没在实机上截到稳定图——这轮合成鼠标事件在
2560×1440/150% 下时快时慢，框出来的尺寸每次都不一样，先用代码路径与主窗口同款 OCR 模式对齐）。

### 又补：OCR / 复制 / 保存 挪到「重选」和「取消」之间

工具条动作行原来把 `框选 OCR`、`复制`、`保存` 放在最前面，`去标注`、`重选`、`取消` 跟在后面：
收尾的「重选 / 取消」被夹在中间，想退出时先看到的是识别和复制。现在顺序改成
`去标注`、`重选`、`框选 OCR`、`复制`、`保存`、`取消`——连续截几张时 OCR / 复制 / 保存
就在拇指最后停的地方，`取消` 仍然在最右端。

只改了 `CaptureToolbar.tsx` 里按钮的排列顺序：按钮总数、尺寸、与选区的测量/贴边逻辑都没动，
工具条高度不变。`复制` / `保存` 仍是主色底，`取消` 仍是危险色。

验证：`nsh check`、`nsh test` 通过；`native\build.cmd` 重打了交付包（`dist\nshsnap-win64`，exe 112 MB，
zip 56.7 MB）。实机 2560×1440/150% 下用 `Alt+A` 拉起覆层、拖出选区后抓屏，裁出的工具条顺序为
`… 撤销 重做 清空 ｜ 去标注 重选 框选 OCR 复制 保存 ｜ 取消`，OCR 的虚线 T、复制的双框、
保存的下载箭头与取消的叉都在预期位置。
