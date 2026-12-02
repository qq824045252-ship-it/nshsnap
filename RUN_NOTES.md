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
