# 工具调用分类报告 · nshsnap 任务「A」

统计范围：本任务的全部 agent 会话（含早期自动运行与本轮人工追问），统计口径为会话历史中的
exec / edit / write / read 事件。

| 工具 | 次数 | 成功 | 失败 |
| --- | --- | --- | --- |
| `exec` | 115 | 108 | 7（6 次非零退出 + 1 次无退出码） |
| `edit` | 16 | 16 | 0 |
| `write` | 1 | 1 | 0 |
| `read` | ~35 | ~32 | 3（参数形式错误，见 §2.6） |
| **合计** | **~167** | ~157 | 10 |

> 上表的 `read` 计数是从会话历史反推的（历史只逐条记录 exec / edit / write，read 命中文件时
> 只留 artifact 快照），所以是约数；exec 与 edit 的数字是精确的。

---

## 0. 本报告未包含的运行时指标（重要）

本报告只覆盖**工具调用的成败**，以下四项在 workspace 内**没有数据源**，因此未统计、也没有估算值：

| 指标 | 状态 | 原因 |
| --- | --- | --- |
| 总耗时（wall clock / 各阶段分解） | 未采集 | 工具返回里只带退出码和输出，不带时间戳；`history` 只有事件序号，没有时刻 |
| uncached input tokens | 未采集 | 单次调用的 token 用量不回流到工具结果里 |
| KV-cache 命中率 | 未采集 | 同上；只能由运行时的 usage 记录给出 |
| guard / handoff 是否触发 | 未采集 | 本轨迹没有被中断重放，也没有移交迹象，但「没发生」是从行为反推，不是从日志读出的结论 |

这些数字在运行时的会话日志里（`.sourceharness/` 那类状态文件），本 agent 被明确禁止读取它们，
所以不能自查。要拿到它们有两条路：

1. 由你（或调度侧）把日志里的 usage / latency 字段导出，我再做统计与对账；
2. 或者授权我读取该日志文件的具体路径。

另外 workspace 里现有的 `generated/*.log` 是 nsh 构建 / 测试的输出，不含 agent 侧指标。

---

## 1. 成功

| 类别 | 规模 | 代表调用 | 结果 |
| --- | --- | --- | --- |
| 勘察 / 读文件 | read ~35、exec ~12 | `read(".")`、`read RUN_NOTES.md`、`ls`、`git log`、`sha256sum models/*` | 全部拿到内容；三个模型文件的 sha256 与 `oar-ocr-core` 注册表一致 |
| 实现改动 | edit 16、write 1 | `lib.rs` 加 `include_bytes!`/`ModelSource`/手抄阈值/测试、`Cargo.toml` 去 `auto-download`、新增 `models/NOTICE.md`、`native/README.md`、`RUN_NOTES.md`、`write AGENTS.md` | 全部应用成功，`cargo fmt --check` 干净 |
| 构建 / 测试 | exec ~12 | `cargo check --offline`（fork，15 s）、`cargo test --offline --lib`（1 passed）、`rustup run 1.97.1-x86_64-pc-windows-msvc cargo check --offline`（1 m 06 s）、`cargo metadata --offline` | 全绿，只剩既有的 `unused dependency nsh-base` 警告 |
| 真实数据验证 | exec 2 | 把 `generated/chinese-ocr-test.png` 喂给同一个 `recognize_inner` | 离线返回「中文OCR测试：你好，世界！」「项目 Alpha 2026 验收」两行，坐标合理 |
| 清理 | exec 4 | `rm -rf native/.nsh/rust/target-std`（691 MB）、`rm -rf C:\c`（706 MB）、删临时 `CARGO_TARGET_DIR`（901 MB） | 全部删净，`/c/c` 与临时目录复核为不存在 |
| git | exec 13 | `git add` / `commit` ×2 / `push origin master` / `status -sb` / `log origin/master` | 提交 `dff763e`、`9a26546`；`9c296d0..9a26546 master -> master`，本地与远端同步 |

---

## 2. 失败

### 2.1 目录切换错误导致 git 不在仓库内（本次）

```bash
cd /c/Users/servi; git -C "$OLDPWD" status --porcelain=v1; cat .gitignore; cat native/.gitignore
```

退出码 **1**。`cd` 去了家目录、`$OLDPWD` 推导链断了，于是 `fatal: not a git repository` 加
`cat: native/.gitignore: No such file or directory`。

**修正**：改为在仓库内用相对路径，下一条即成功。

### 2.2 POSIX 绝对路径 `cd` 在该 shell 下无效（本次）

```bash
cd /c/Users/servi/Documents/GitHub/nshsnap && git diff …
```

退出码 **1**，`系统找不到指定的路径 (os error 3)`。这个执行环境是 cmd.exe 语义，`/c/...` 不是
合法绝对路径（`cat`/`ls` 走的是另一套工具，所以之前能用）。

**修正**：去掉 `cd`，直接相对路径重跑，成功。

### 2.3 单元测试里的相对路径多了一级（本次）

`cargo test … scratch_real_image` 退出码 101（panic）。测试进程的 cwd 是 crate 根
`native/ext/nshsnap-native`，而我把仓库内图片写成 `../../../../generated/chinese-ocr-test.png`
（多了一层），报 `Os { code: 2, kind: NotFound }`。

**修正**：改成 `../../../generated/chinese-ocr-test.png`，测试通过并打印真实 OCR 结果。

### 2.4 链式清理命令的退出码被 `rmdir -p` 带偏（本次）

```bash
rm -rf …/target-std && rmdir -p … ; rm -rf …/.mybuddy; rmdir -p …
```

退出码 **1**：前半段删除成功，但第二个 `rmdir -p` 因为父目录已不存在而报错，整条命令的退出码
随之变 1。属于「动作成功、状态码难看」。

### 2.5 删除后的复核命令返回非零（本次）

```bash
du -sh …; rm -rf /c/c; ls -d /c/c
```

退出码 **2**：路径已被删掉，`ls` 找不到 —— 这正是删除成功的证据，但把退出码变成 2。
后续用别的目标复核确认 `/c/c` 不存在。

### 2.6 `read` 的 `pattern` 默认按字面量匹配（本次，3 次）

```text
read lib.rs pattern="include_bytes|include_str|ModelSource|character_dict|…"   → No matches
read native/README.md pattern="ocr|OCR|模型|models"                              → No matches
```

`|` 未被当作正则，结果是「代码看起来没改」的假象。

**修正**：`regex=true` 或直接整文件读取。

### 2.7 nsh 宿主构建这一类（早期会话，环境死胡同）

历史里 3 次非零 / 无退出码的 exec 属于这一类，原因依据 `RUN_NOTES.md` 的 Dead Ends：

| 尝试 | 症状 |
| --- | --- |
| `nsh run --target windows` | 连续 7 次 `E0463 can't find crate`（nsh CLI 调 fork cargo 时的 `--target-dir` 处理 bug） |
| 用 fork 的 cargo 直接编 `windows-host` | 同上 `E0463` |
| 用 rustup 工具链 cargo 编到 fork 共用的 `target/` | `E0514`（incompatible rustc/rustdoc，两套 rustc 版本不同） |
| 把 `cargo.rustup.exe` 改名当代理 | rustup 拒绝对不上名字的代理 |

**处置**：放弃该路径，改用官方 cargo + 独立 `CARGO_TARGET_DIR`（Windows 风格路径）→ 成功；相关
约束已固化进 `AGENTS.md`。宿主 exe 尚未产出，属残留缺口。

---

## 3. 结论

- 工具本身没有一次「不可用」：失败集中在**我给的路径 / shell 语义 / 参数形式**（POSIX 路径、
  相对层级、`pattern` 当正则、链式命令退出码），以及**环境限制**（fork cargo 的 `--target-dir`、
  `E0514`、`E0463`）。
- 唯一有长期影响的失败族是 §2.7（nsh 宿主构建），根因不在本仓库代码，已用 `AGENTS.md` 固化规则避免重犯。
- 每次失败都有对应的纠正动作：4 次为调用方式错误并当场修好，3 次为环境死胡同并记录进 Dead Ends / `AGENTS.md`。
