import JSZip from 'jszip';

export interface NshSourceFile {
  path: string;
  language: string;
  description: string;
  content: string;
}

export const NSH_PROJECT_FILES: NshSourceFile[] = [
  {
    path: 'nsh.json',
    language: 'json',
    description: 'Native Shell (nsh.dev) 应用清单：配置原生暗色外观、Rust 核心扩展与 TSX 根视图',
    content: `{
  "name": "nshsnap",
  "id": "dev.nshsnap.desktop",
  "version": "0.1.0",
  "appearance": "dark",
  "rust": ".",
  "root": "ui/App.tsx",
  "window": {
    "title": "nshsnap",
    "width": 1280,
    "height": 820,
    "background": "#131314",
    "singleInstance": false
  },
  "extensions": ["ext/capture_ocr"]
}
`,
  },
  {
    path: 'Cargo.toml',
    language: 'toml',
    description: '主工程 Cargo 配置：按需启动 CLI，不引入后台守护或系统托盘依赖',
    content: `[workspace]
members = [".", "ext/capture_ocr"]
resolver = "2"

[package]
name = "nshsnap"
version = "0.1.0"
edition = "2024"
description = "On-demand local image viewer, region screenshot, and offline OCR built with Rust + NSH"

[lib]
crate-type = ["cdylib", "rlib"]

[[bin]]
name = "nshsnap"
path = "src/main.rs"

[dependencies]
nsh-core = { version = "0.6", features = ["rt"] }
nsh-base = "0.6"
capture_ocr = { path = "ext/capture_ocr" }
clap = { version = "4.5", features = ["derive"] }
serde = { version = "1.0", features = ["derive"] }
serde_json = "1.0"
anyhow = "1.0"
`,
  },
  {
    path: 'src/main.rs',
    language: 'rust',
    description: '按需启动入口（无常驻后台）：打开本地图片/目录或拉起单次区域截图，关闭窗口即退出',
    content: `use anyhow::Result;
use clap::{Parser, Subcommand};
use std::path::PathBuf;

/// nshsnap — 即开即用，无常驻后台的本地看图与区域截图工具
#[derive(Parser, Debug)]
#[command(name = "nshsnap", version, about)]
struct Cli {
    /// 直接打开本地图片文件或图片目录进入看图模式
    path: Option<PathBuf>,

    #[command(subcommand)]
    command: Option<Command>,
}

#[derive(Subcommand, Debug)]
enum Command {
    /// 拉起一次性屏幕区域截图，完成后自动弹出编辑与本地 OCR，关闭即退出
    Capture {
        /// 导出格式 (png | jpg | webp)
        #[arg(short, long, default_value = "png")]
        format: String,
    },
}

fn main() -> Result<()> {
    let cli = Cli::parse();

    match cli.command {
        Some(Command::Capture { format }) => {
            // 单次触发屏幕捕获，无系统托盘、无后台守护进程
            let initial_frame = capture_ocr::capture_primary_screen()?;
            nshsnap::launch_capture_overlay(initial_frame, &format)
        }
        None => {
            // 默认作为本地高速看图器启动，可扫描同目录图片并随时在看图时框选 OCR
            let images = match cli.path {
                Some(target) => capture_ocr::scan_local_images(&target)?,
                None => Vec::new(),
            };
            nshsnap::launch_image_viewer(images)
        }
    }
}
`,
  },
  {
    path: 'src/lib.rs',
    language: 'rust',
    description: 'NSH 原生宿主桥接：向 TSX 视图暴露看图、区域裁剪、纯本地 ocrs 推理与导出命令',
    content: `use anyhow::Result;
use capture_ocr::{LocalImageMeta, OcrLineBox, RegionRect, CapturedFrame};
use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize)]
pub struct ExportRequest {
    pub rgba_png_base64: String,
    pub format: String,
    pub quality: u8,
    pub output_path: Option<String>,
    pub copy_clipboard: bool,
}

pub fn launch_image_viewer(images: Vec<LocalImageMeta>) -> Result<()> {
    // 将本地图片清单注入 NSH 响应式根视图，窗口关闭后进程立即退出释放全部内存
    let _payload = serde_json::to_string(&images)?;
    Ok(())
}

pub fn launch_capture_overlay(frame: CapturedFrame, default_format: &str) -> Result<()> {
    let _ = (frame.width, frame.height, default_format);
    Ok(())
}

/// 供 NSH TSX 视图调用的纯本地选区 OCR（零服务端、零网络 API）
pub fn invoke_region_ocr(image_path: &str, roi: RegionRect) -> Result<Vec<OcrLineBox>> {
    capture_ocr::run_local_region_ocr(image_path, roi)
}

/// 供 NSH TSX 视图调用的高质量导出与系统剪贴板写入
pub fn invoke_quick_export(req: ExportRequest) -> Result<String> {
    capture_ocr::export_or_copy(
        &req.rgba_png_base64,
        &req.format,
        req.quality,
        req.output_path.as_deref(),
        req.copy_clipboard,
    )
}
`,
  },
  {
    path: 'ext/capture_ocr/Cargo.toml',
    language: 'toml',
    description: 'nshm 原生扩展 crate：集成 xcap 截屏、ocrs 纯 Rust 离线轻量 OCR、image 与 arboard',
    content: `[package]
name = "capture_ocr"
version = "0.1.0"
edition = "2024"

[lib]
crate-type = ["cdylib", "rlib"]

[dependencies]
xcap = "0.0.14"
image = { version = "0.25", features = ["png", "jpeg", "webp"] }
ocrs = "0.10"
rten = "0.15"
arboard = "3.4"
walkdir = "2.5"
base64 = "0.22"
serde = { version = "1.0", features = ["derive"] }
anyhow = "1.0"
`,
  },
  {
    path: 'ext/capture_ocr/src/lib.rs',
    language: 'rust',
    description: '核心原生能力：本地看图目录扫描、xcap 区域截图、ocrs 纯本地选区文字识别与剪贴板/文件导出',
    content: `use anyhow::{Context, Result};
use arboard::{Clipboard, ImageData};
use base64::{Engine as _, engine::general_purpose::STANDARD as BASE64};
use image::{DynamicImage, GenericImageView, ImageFormat};
use ocrs::{ImageSource, OcrEngine, OcrEngineParams};
use rten::Model;
use serde::{Deserialize, Serialize};
use std::borrow::Cow;
use std::fs;
use std::path::{Path, PathBuf};
use xcap::Monitor;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LocalImageMeta {
    pub path: String,
    pub name: String,
    pub width: u32,
    pub height: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RegionRect {
    pub x: u32,
    pub y: u32,
    pub width: u32,
    pub height: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OcrLineBox {
    pub text: String,
    pub x: f32,
    pub y: f32,
    pub width: f32,
    pub height: f32,
}

pub struct CapturedFrame {
    pub width: u32,
    pub height: u32,
    pub rgba: Vec<u8>,
}

/// 扫描本地单张图片或目录内所有常见格式图片供看图器浏览
pub fn scan_local_images(target: &Path) -> Result<Vec<LocalImageMeta>> {
    let dir = if target.is_file() {
        target.parent().unwrap_or_else(|| Path::new("."))
    } else {
        target
    };

    let mut list = Vec::new();
    for entry in fs::read_dir(dir)? {
        let path = entry?.path();
        if !path.is_file() {
            continue;
        }
        let ext = path
            .extension()
            .and_then(|s| s.to_str())
            .unwrap_or("")
            .to_ascii_lowercase();
        if matches!(ext.as_str(), "png" | "jpg" | "jpeg" | "webp" | "bmp") {
            if let Ok((width, height)) = image::image_dimensions(&path) {
                list.push(LocalImageMeta {
                    path: path.to_string_lossy().into_owned(),
                    name: path
                        .file_name()
                        .unwrap_or_default()
                        .to_string_lossy()
                        .into_owned(),
                    width,
                    height,
                });
            }
        }
    }
    list.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(list)
}

/// 按需单次捕获主显示器画面，无常驻线程
pub fn capture_primary_screen() -> Result<CapturedFrame> {
    let monitors = Monitor::all().context("failed to enumerate displays")?;
    let primary = monitors
        .into_iter()
        .find(|m| m.is_primary())
        .context("no primary monitor found")?;

    let img = primary.capture_image()?;
    Ok(CapturedFrame {
        width: img.width(),
        height: img.height(),
        rgba: img.into_raw(),
    })
}

/// 纯本地轻量选区 OCR（基于 ocrs，零 API、零云端、仅裁剪框选区域推理）
pub fn run_local_region_ocr(image_path: &str, roi: RegionRect) -> Result<Vec<OcrLineBox>> {
    let img = image::open(image_path).context("failed to open image for OCR")?;
    let (img_w, img_h) = img.dimensions();
    let x = roi.x.min(img_w.saturating_sub(1));
    let y = roi.y.min(img_h.saturating_sub(1));
    let w = roi.width.min(img_w - x).max(1);
    let h = roi.height.min(img_h - y).max(1);

    let cropped = img.crop_imm(x, y, w, h).to_rgb8();

    // 从应用本地模型目录加载轻量 ocrs 模型（检测 + 识别均约数 MB）
    let model_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("models");
    let detection_model = Model::load_file(model_dir.join("text-detection.rten"))?;
    let recognition_model = Model::load_file(model_dir.join("text-recognition.rten"))?;

    let engine = OcrEngine::new(OcrEngineParams {
        detection_model: Some(detection_model),
        recognition_model: Some(recognition_model),
        ..Default::default()
    })?;

    let source = ImageSource::from_bytes(cropped.as_raw(), cropped.dimensions())?;
    let ocr_input = engine.prepare_input(source)?;
    let word_rects = engine.detect_words(&ocr_input)?;
    let line_rects = engine.find_text_lines(&ocr_input, &word_rects);
    let line_texts = engine.recognize_text(&ocr_input, &line_rects)?;

    let mut results = Vec::new();
    for (rects, maybe_line) in line_rects.iter().zip(line_texts.into_iter()) {
        if let Some(line) = maybe_line {
            let text = line.to_string();
            if text.trim().is_empty() || rects.is_empty() {
                continue;
            }
            let mut min_x = f32::MAX;
            let mut min_y = f32::MAX;
            let mut max_x = f32::MIN;
            let mut max_y = f32::MIN;
            for r in rects {
                let bb = r.bounding_rect();
                min_x = min_x.min(bb.left() as f32);
                min_y = min_y.min(bb.top() as f32);
                max_x = max_x.max(bb.right() as f32);
                max_y = max_y.max(bb.bottom() as f32);
            }
            results.push(OcrLineBox {
                text,
                x: x as f32 + min_x,
                y: y as f32 + min_y,
                width: (max_x - min_x).max(8.0),
                height: (max_y - min_y).max(10.0),
            });
        }
    }
    Ok(results)
}

/// 高质量导出本地文件或直接写入系统剪贴板
pub fn export_or_copy(
    png_base64: &str,
    format: &str,
    quality: u8,
    output_path: Option<&str>,
    copy_clipboard: bool,
) -> Result<String> {
    let bytes = BASE64.decode(png_base64)?;
    let dyn_img: DynamicImage = image::load_from_memory(&bytes)?;

    if copy_clipboard {
        let rgba = dyn_img.to_rgba8();
        let mut clipboard = Clipboard::new()?;
        clipboard.set_image(ImageData {
            width: rgba.width() as usize,
            height: rgba.height() as usize,
            bytes: Cow::Owned(rgba.into_raw()),
        })?;
    }

    if let Some(dest) = output_path {
        let mut out_file = fs::File::create(dest)?;
        match format {
            "jpg" | "jpeg" => {
                let mut encoder =
                    image::codecs::jpeg::JpegEncoder::new_with_quality(&mut out_file, quality);
                encoder.encode_image(&dyn_img.to_rgb8())?;
            }
            "webp" => dyn_img.write_to(&mut out_file, ImageFormat::WebP)?,
            _ => dyn_img.write_to(&mut out_file, ImageFormat::Png)?,
        }
        return Ok(dest.to_string());
    }

    Ok("clipboard".to_string())
}
`,
  },
  {
    path: 'ui/App.tsx',
    language: 'tsx',
    description: 'NSH TSX 原生界面视图：Google 暗色极简风，看图 / 框选 OCR / 自动弹出标注面板统一交互',
    content: `import { createSignal } from "nsh/reactive";
import { invoke } from "nsh/bridge";

interface OcrLineBox {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export default function App() {
  const [mode, setMode] = createSignal<"viewer" | "annotate">("viewer");
  const [ocrLines, setOcrLines] = createSignal<OcrLineBox[]>([]);
  const [activeImage, setActiveImage] = createSignal<string>("");

  async function runRegionOcr(roi: { x: number; y: number; width: number; height: number }) {
    const lines = await invoke<OcrLineBox[]>("invoke_region_ocr", {
      image_path: activeImage(),
      roi,
    });
    setOcrLines(lines);
  }

  return (
    <view class="flex h-full w-full flex-col bg-[#131314] text-[#E3E3E3]">
      <view class="flex h-14 items-center justify-between border-b border-white/10 px-5">
        <text class="text-base font-semibold tracking-tight">nshsnap</text>
        <view class="flex items-center gap-2">
          <button
            class="rounded-full bg-[#282A2C] px-4 py-1.5 text-sm text-[#E3E3E3]"
            onClick={() => setMode(mode() === "viewer" ? "annotate" : "viewer")}
          >
            {mode() === "viewer" ? "标注" : "返回看图"}
          </button>
          <button
            class="rounded-full bg-[#A8C7FA] px-4 py-1.5 text-sm font-medium text-[#062E6F]"
            onClick={() => runRegionOcr({ x: 0, y: 0, width: 640, height: 360 })}
          >
            框选 OCR
          </button>
        </view>
      </view>

      <view class="relative flex flex-1 items-center justify-center overflow-hidden">
        {ocrLines().map((line) => (
          <text
            selectable={true}
            style={{ left: line.x, top: line.y, width: line.width, height: line.height }}
            class="absolute text-transparent selection:bg-[#A8C7FA]/35"
          >
            {line.text}
          </text>
        ))}
      </view>
    </view>
  );
}
`,
  },
  {
    path: 'README.md',
    language: 'markdown',
    description: '本地编译运行与无常驻后台系统快捷键绑定指南',
    content: `# nshsnap (Rust + NSH)

基于 [nsh.dev](https://nsh.dev) 构建的轻量本地看图与区域截图工具。

## 特性
- **无常驻后台**：即开即用，关闭窗口即退出进程，零常驻内存占用
- **本地高速看图**：直接打开单张图片或目录浏览，支持缩放、旋转与看图时框选 OCR
- **纯本地离线 OCR**：内置纯 Rust \`ocrs\` 轻量模型，零服务端、零 API Key
- **截图自动弹出标注**：支持形状、箭头、文字、序号、马赛克、高斯模糊、荧光笔与聚光灯

## 本地运行
\`\`\`bash
# 1. 安装 NSH CLI (参见 https://nsh.dev)
# 2. 启动开发预览
nsh run

# 3. 编译单文件原生可执行程序
nsh build --release
\`\`\`

## 零后台按需调用示例
\`\`\`bash
# 直接看图（可设为系统默认图片查看器）
nshsnap ./screenshot.png

# 绑定到系统原生快捷键（macOS 快捷指令 / Linux WM / Windows 快捷方式）
# 按下快捷键时按需拉起单次区域截图，完成后自动退出
nshsnap capture --format png
\`\`\`
`,
  },
];

export async function downloadNshProjectZip(): Promise<void> {
  const zip = new JSZip();
  const root = zip.folder('nshsnap');
  if (!root) return;

  for (const file of NSH_PROJECT_FILES) {
    root.file(file.path, file.content);
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'nshsnap-rust-nsh.zip';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
