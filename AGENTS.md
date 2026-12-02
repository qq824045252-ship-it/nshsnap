# AGENTS.md

给在本仓库（nshsnap）里干活的 agent / 人的硬性约定。

## 1. nsh 工程一律用原生 cargo，不要 fork 的那个

本机 `PATH` 上的 `cargo` 不是官方 cargo，而是 fork：

```console
$ cargo --version
cargo 1.102.0 (b5c018a28 2026-12-01) (huacnlee/cargo 0.103.0-2, https://huacnlee.github.io/cargo/)
```

**所有 nsh / Rust 构建（`check`、`build`、`test`、`clippy`，以及 `nsh run` / `nsh build`
背后的那次编译）都必须用 rustup 工具链里的官方 cargo**：

```console
$ rustup run 1.97.1-x86_64-pc-windows-msvc cargo --version
cargo 1.97.1 (c980f4866 2026-06-30)

# 等价写法（同一个 exe）：
$ "$(rustup which cargo)" --version
```

所以构建这样写：

```bash
rustup run 1.97.1-x86_64-pc-windows-msvc cargo check --offline \
  --manifest-path native/ext/nshsnap-native/Cargo.toml
```

上面这条已在本机实测通过（`native/ext/nshsnap-native`，独立 `CARGO_TARGET_DIR`，离线，首建约 1 分钟）。

**不行的写法**（都会落到 fork 上，别用）：

- `cargo ...` —— 就是 fork。
- `cargo +1.97.1 ...` —— fork 不认 `+toolchain`，仍然跑 fork 本体。
- 把 `cargo.rustup.exe` 复制/改名成 `cargo-native.exe` 之类的代理 —— rustup 会拒绝对不上名字的代理。

## 2. 两套 cargo 不要共用 target 目录

- 官方 cargo 用 crate 自己的 `target/`，或另设 `CARGO_TARGET_DIR`；不要指到 fork 用的
  `~/.cargo/targets/...`，两套 rustc 版本不同会直接 `E0514`（incompatible rustc/rustdoc）。
- `CARGO_TARGET_DIR` 必须写 **Windows 风格**路径（`C:\tmp\nsh-target`）。写 POSIX 风格
  （`/c/tmp/nsh-target`）会被当成相对路径，在盘符根下建出 `C:\c\Users\...` 这种垃圾目录，
  验证完记得删掉。

## 3. 宿主 exe 用官方 cargo 直接建，别指望 `nsh run`

`nsh run --target windows`（以及 `nsh build`）在这台机器上会连续报 `E0463 can't find crate`，
根因是 nsh CLI 调 fork 时的 `--target-dir` 处理。要宿主二进制就直接用官方 cargo 编
`native/.nsh/rust/windows-host`，别在 `nsh run` 上耗时间。
