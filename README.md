# AgentDock（代理坞）

**One dock for all your coding agents.**
一个码头，管理你的所有 AI 编程智能体。

当前版本：**1.0.0**  
仓库：<https://github.com/mnimoli/agent-dock>

AgentDock 是跨平台（Linux / macOS / Windows / WSL）的编码智能体启动器。它在本机检测 Codex、Claude Code、OpenCode，按你选择的方式安装或更新，再用同一套 CLI 或 TUI 启动。

它**不替代**这些 Agent，而是成为它们共同的「码头」：统一检测、统一安装、统一卸载、统一启动。

```
agentdock                 # 交互 TUI（非 TTY 时退化为 list）
agentdock list            # 离线状态表
agentdock install <id>    # 安装 codex | claude | opencode
agentdock update [id]     # 更新一个或全部已安装 Agent
agentdock uninstall <id>  # 卸载（打印命令并确认）
agentdock launch <id> [-- <args...>]
agentdock doctor          # Node / PATH / 权限诊断
```

---

## Features

- **内置三种 Agent**：`codex`、`claude`、`opencode`，用同一套命令管理。
- **双通道安装**：`npm` 全局包，或厂商官方脚本（curl / PowerShell）。交互环境下可选择；失败时自动回退到另一种方式。
- **地区友好**：Codex / Claude Code 默认优先 npm，避免 `curl` 官方站点被墙或返回网页。官方脚本若下载到 HTML（含 “unavailable in region”）会拒绝执行。
- **交互 TUI**：无参数启动 Ink 界面；斜杠命令面板、选择智能体、安装方式确认、诊断卡片。非 TTY 自动退化为 `list`。
- **离线检测**：`list` 只查本机 PATH 与常见安装目录，不访问网络。`update` 才会向 npm registry 查最新版本。
- **记住安装方式**：成功安装后写入 `config.toml` 的 `agents.<id>.via`，后续更新/卸载沿用同一通道。
- **安全默认值**：远程脚本先下载再校验再执行；每次安装/更新/卸载都打印命令并确认；默认不用 sudo；拒绝删除系统路径上的二进制。
- **中英界面**：`AGENTDOCK_LANG` > 配置 `lang` > 系统 locale。CLI 文案、TUI、确认提示随语言切换。
- **可编程 API**：`src/core` 与 `src/adapters` 通过包入口导出，可供后续桌面 GUI 复用。

---

## Requirements

- **Node.js 20+**（`package.json` `engines.node` 为 `>=20`）
- **pnpm 10.15.0**（`packageManager` 字段；也可用其他包管理器，文档以 pnpm 为准）
- **npm**（`npm` 安装通道与回退需要；仅用官方脚本时可不装，但 Codex / Claude 会优先走 npm）
- **curl**（Unix / WSL 上跑官方安装脚本需要；Windows 原生用 PowerShell `irm`）
- 交互安装/卸载需要 **TTY**。非交互环境会拒绝执行远程安装器。

---

## Install

```bash
npm install -g @asunachen/agent-dock
agentdock list

# 国内镜像（npmjs 同步后可用）
npm install -g @asunachen/agent-dock --registry=https://registry.npmmirror.com
```

若镜像尚未同步，可到 <https://npmmirror.com/sync/@asunachen/agent-dock> 手动触发。包名是 `@asunachen/agent-dock`，命令是 `agentdock`。若 `agentdock` 指向别的产品，用 `which agentdock` 排查，或 `npx @asunachen/agent-dock`。

从仓库克隆构建（开发 / 备用）：

```bash
git clone git@github.com:mnimoli/agent-dock.git
cd agent-dock
pnpm install
pnpm build
node dist/cli.js list
```

HTTPS 克隆：

```bash
git clone https://github.com/mnimoli/agent-dock.git
```

构建产物在 `dist/`。二进制入口是 `dist/cli.js`（`package.json` 的 `bin.agentdock`）。可选：把仓库目录加进 PATH，或 `pnpm link --global` 后直接用 `agentdock`。

本地开发（不经过 `tsc` 构建）：

```bash
pnpm install
pnpm dev list
pnpm dev doctor
pnpm dev launch claude -- --resume
```

`pnpm dev` 等价于 `tsx src/cli.ts`。`pnpm start` 运行已构建的 `node dist/cli.js`。

---

## Commands

所有命令的 Agent `id` 为：`codex` | `claude` | `opencode`。未知 id 会报错并列出可用值。

### `agentdock`（无参数）

启动 TUI。`stdin` 或 `stdout` 不是 TTY 时，自动执行 `list` 并退出。

退出码：TUI 正常退出为 `0`；退化为 `list` 时为 `0`。

### `agentdock list`

扫描已注册 Adapter，打印状态表（不联网）：

| 列 | 含义 |
| --- | --- |
| Agent | 显示名（Codex / Claude Code / OpenCode） |
| Status | `ready` / `missing` / `outdated` / `error`（中文：就绪 / 未安装 / 可更新 / 错误） |
| Version | 对二进制执行 `--version` 解析出的 semver |
| Channel | 已安装时显示记住的 `npm`/`official`，否则为推断通道；未安装为 `-` |
| Path | 解析到的二进制路径 |

退出码恒为 `0`。

### `agentdock install <id> [--via npm|official]`

安装指定 Agent。

- 交互 TTY 且同时存在 npm / 官方两种方式、又未传 `--via` 时，会列出命令让你选 `1` 或 `2`。
- `--via npm` 或 `--via official` 跳过选择，直接用该通道。非法值报错。
- 已安装时仍会继续（刷新当前安装），并提示 “Already installed”。
- 首选通道失败时自动尝试另一种（用户取消除外）。
- 成功后把 `via` 写入配置。

退出码：成功 `0`，失败或取消 `1`。

### `agentdock update [id]`

- 带 `id`：只更新该 Agent；未安装则失败。
- 省略 `id`：更新所有**已安装**的 Agent；未安装的会跳过并打印提示。
- 若本机版本与 npm latest 相同，打印 “already at {version}” 并跳过实际命令。
- 沿用配置里记住的 `via`，或按检测通道推断。官方更新失败且未锁定 `via` 时，可回退到 `npm install -g <pkg>@latest`。

退出码：全部成功 `0`，任一失败或取消 `1`。

### `agentdock uninstall <id>`

打印卸载命令并确认后执行。通道优先级：记住的 `via` → 检测结果 → 通道推断。

- npm 安装：`npm uninstall -g <package>`
- Homebrew：`brew uninstall <binary>`
- Scoop：`scoop uninstall <binary>`
- 其他非系统路径：删除该二进制文件（Unix `rm -f`，Windows `del /f /q`）
- 系统路径（`/usr/bin`、`/bin`、`Program Files`、`System32` 等）**拒绝删除**，提示用原包管理器卸载。

成功后清除配置中的 `agents.<id>.via`。

### `agentdock launch <id> [-- <args...>]`

在当前工作目录前台启动该 Agent，参数原样转发。`--` 之后的参数全部传给目标二进制。

```bash
node dist/cli.js launch claude -- --resume
pnpm dev launch opencode -- --help
```

未安装或找不到二进制时失败。退出码为被启动进程的退出码（或 AgentDock 自身错误码 `1`）。

### `agentdock doctor`

诊断运行环境，打印：

1. **Runtime**：Node 版本（需 ≥20）、npm 路径、curl 路径、OS / arch（WSL 会标注）
2. **Search directories**：实际搜索过的目录（不存在的会标 missing）
3. **Agents**：每个内置 Agent 的状态、版本、路径
4. **Permissions**：`~/.local/bin`、`~/bin`、`~/.opencode/bin` 是否存在且可写

Node / npm / curl 任一项不通过时退出码为 `1`，否则 `0`。

### `agentdock -V` / `--version`

打印 `1.0.0`（来自 `src/version.ts` 的 `VERSION`，不是只读 `package.json`）。

---

## TUI

在交互终端运行无参数的 `agentdock`（或 `node dist/cli.js` / `pnpm dev`）。

### 布局

- 顶部 ASCII logo（窄终端或高度 &lt; 18 行时压缩）
- 中央卡片：当前选中的 Agent（名称、版本、路径）+ 斜杠输入框
- 底部状态栏：当前工作目录（`~` 缩写）与版本号
- 卡片下方提示条：随模式变化

未选中 Agent 时显示「未选择智能体」。`missing` / `error` 的 Agent 不可作为当前启动目标；在选择器里选中它们会进入安装流程。

### 主界面快捷键

| 按键 | 作用 |
| --- | --- |
| `tab` | 在输入框与 Agent 栏之间切换焦点 |
| `/` | 打开命令面板 |
| `↑` `↓` | 在命令面板中选择 |
| `enter` | 执行高亮命令；焦点在 Agent 栏时打开选择器 |
| `esc` | 关闭面板 / 清空输入；空输入时询问是否退出 |
| `y` / `n` | 确认或取消安装、更新、卸载、退出 |

### 斜杠命令

输入 `/` 后过滤命令。面板里出现的是 `/launch`、`/update`、`/uninstall`、`/doctor`。前三者需要已选中可用 Agent。`/install` 与 `/agent` 不出现在面板：未安装的 Agent 在选择器里回车即安装；换 Agent 用 `tab` 聚焦 Agent 栏再 `enter`。

| 命令 | 说明 |
| --- | --- |
| `/launch [args...]` | 退出 TUI，启动当前 Agent，并把额外参数转发过去。启动结束后回到 TUI（仍记住该 Agent） |
| `/update` | 预览更新命令并确认 |
| `/uninstall` | 预览卸载命令并确认 |
| `/doctor` | 在卡片内显示诊断摘要；`esc` 或 `q` 返回 |

命令可用英文前缀或中文关键词过滤，例如 `/upd`、`/启动`、`/诊断`。

### 选择 Agent

焦点在 Agent 栏按 `enter` 打开选择器：可搜索 id/名称，第一项为「未选择智能体」。选中未安装项会进入安装方式列表。

安装有多种方式时：`↑` `↓`（或 `j`/`k`）选择 npm 或官方脚本，`enter` 进入确认。确认后再执行，避免直接跑远程脚本。

---

## Built-in agents

| id | 显示名 | 二进制 | npm 包 | 默认优先 | 官方脚本 |
| --- | --- | --- | --- | --- | --- |
| `codex` | Codex | `codex` | `@openai/codex` | npm | Unix: `https://chatgpt.com/codex/install.sh`；Windows: `install.ps1` |
| `claude` | Claude Code | `claude` | `@anthropic-ai/claude-code` | npm | Unix: `https://claude.ai/install.sh`（bash）；Windows: `install.ps1` |
| `opencode` | OpenCode | `opencode` | `opencode-ai` | 官方脚本 | Unix/Windows: `https://opencode.ai/install` |

Codex 与 Claude Code 优先 npm，以便在需要代理才能访问厂商站点的地区使用。官方 curl/PowerShell 脚本仅在 npm 不可用或失败时使用。

OpenCode 额外搜索：

- 环境变量 `OPENCODE_INSTALL_DIR`、`XDG_BIN_DIR`
- `~/bin`
- `~/.opencode/bin`

远程安装脚本会先打印完整命令，必须确认后才执行。AgentDock **默认从不使用 sudo**。

---

## Detection

检测顺序：`PATH` → 配置 `extraPaths` → 平台默认搜索目录 → Adapter 自定义目录。Windows 会按 `PATHEXT` 尝试 `.exe` / `.cmd` 等。

默认搜索目录包括：

- `~/.local/bin`、`~/bin`、`~/.opencode/bin`、`~/.npm-global/bin`
- `/opt/homebrew/bin`、`/usr/local/bin`、`/home/linuxbrew/.linuxbrew/bin`
- `OPENCODE_INSTALL_DIR`、`XDG_BIN_DIR`
- Windows：`%APPDATA%\npm`、`%LOCALAPPDATA%\Programs`、`~/scoop/shims`
- 非 Windows：`~/.nvm/current/bin`

找到二进制后执行 `<bin> --version`，用正则取出 `x.y.z`（允许 pre-release 后缀）。

**状态**

| status | 条件 |
| --- | --- |
| `missing` | PATH / 搜索目录中找不到二进制 |
| `ready` | 找到且 `--version` 可用 |
| `outdated` | `update` 联网查到 npm latest，且本机版本更低 |
| `error` | 二进制存在但 `--version` 失败且解析不出版本 |

**安装通道（由路径推断）**

| channel | 路径特征 |
| --- | --- |
| `npm` | `node_modules`、`npm`、`.nvm`、`.fnm`、`.volta` |
| `brew` | Homebrew / Linuxbrew / Cellar / `/opt/homebrew` |
| `scoop` | 路径含 `scoop` |
| `native` | `~/.local/bin`、`~/.opencode/bin` 等 |
| `unknown` | 其余 |

`list` 在已安装时优先显示配置里记住的 `installVia`（`npm` / `official`），而不是原始 channel。

---

## Install, update, uninstall behavior

1. **预览**：列出将要执行的命令（npm 或官方脚本原文）。
2. **确认**：TTY 下 `Proceed? [y/N]`；回答需为 `y` / `yes`。非 TTY 拒绝跑远程安装器。
3. **官方脚本**：用 `curl -fsSL`（Windows 原生为 `curl.exe`）下载到临时文件，检查：
   - 空内容 → 失败
   - 开头像 HTML、或含 `unavailable in region` → 失败（不当脚本执行）
   - 通过后用 `sh`/`bash` 或 `powershell -ExecutionPolicy Bypass` 执行，完成后删除临时目录
4. **npm**：`npm install -g <pkg>`；更新为 `<pkg>@latest`。
5. **回退**：安装时按 Adapter 优先级依次尝试；一种失败则换另一种。用户取消立即停止。
6. **记录**：成功安装/更新写入 `agents.<id>.via`；卸载清除该项。

---

## Config

可选 TOML。文件不存在时使用空配置（全部默认值）。格式错误会抛出 `Invalid config at <path>`。

路径：

- Linux / macOS / WSL：`$XDG_CONFIG_HOME/agentdock/config.toml`，默认 `~/.config/agentdock/config.toml`
- Windows：`%APPDATA%\agentdock\config.toml`

```toml
lang = "zh"                          # en | zh
extraPaths = ["/opt/my-bins"]        # 额外二进制搜索目录
[agents.codex]
via = "npm"                          # npm | official；由 install/update 自动写入
[agents.claude]
via = "official"
```

| 字段 | 作用 |
| --- | --- |
| `lang` | UI 语言，可被环境变量覆盖 |
| `extraPaths` | 拼到 PATH 搜索之前 |
| `agents.<id>.via` | 记住该 Agent 的安装通道，影响 update / uninstall / list 显示 |

不要手改 `via` 除非你确实换过安装方式，否则更新可能走错通道。

---

## Language

解析顺序：

1. 环境变量 `AGENTDOCK_LANG`
2. 配置 `lang`
3. `LC_ALL` / `LC_MESSAGES` / `LANG`

值为 `zh` 开头（如 `zh`、`zh-CN`、`zh_CN.UTF-8`）时用中文，否则英文。影响 CLI 表格表头、确认文案、TUI 提示与 doctor 输出。命令名与 Agent id 始终为英文。

```bash
AGENTDOCK_LANG=en node dist/cli.js list
AGENTDOCK_LANG=zh pnpm dev
```

---

## Doctor 与 PATH

`doctor` 用于排查「明明装了却 list 看不到」：

- Node 是否 ≥ 20
- `npm` / `curl` 是否在 PATH 上
- 搜索目录是否存在
- `~/.local/bin` 等是否可写（官方脚本常装到这里；目录不可写会导致安装失败）
- 是否在 WSL 中（Windows 原生与 WSL 使用不同的官方脚本通道）

把自定义安装目录写进 `extraPaths` 或加入 shell `PATH` 后重新 `list`。

---

## Architecture

```
src/
  cli.ts                 # commander 入口
  index.ts               # 库导出
  version.ts             # VERSION，供 -V 与 TUI 状态栏使用
  adapters/              # 内置 Agent 定义
    define.ts            # defineAdapter + 官方脚本辅助
    codex.ts / claude.ts / opencode.ts
    index.ts             # createDefaultRegistry()
  core/                  # 与 UI 无关的领域逻辑
    commands.ts          # list / install / update / uninstall / launch / doctor
    detector.ts          # which + --version + channel + npm latest
    installer.ts         # 确认、下载校验、回退、卸载保护
    launcher.ts          # 前台 exec
    config.ts            # TOML load/save、via 记忆
    doctor.ts
    registry.ts
    types.ts             # AgentAdapter 等类型
  tui/                   # Ink + React 界面
  i18n/                  # en.ts / zh.ts
  platform/              # exec、which、paths、tty
```

CLI 与 TUI 都调用同一套 `core/commands.ts`，不重复实现安装逻辑。

### 添加一种 Agent

1. 在 `src/adapters/` 新增文件，用 `defineAdapter` 描述：

```ts
import { defineAdapter, officialOrNull } from "./define.js";

export const myAdapter = defineAdapter({
  id: "myagent",
  name: "My Agent",
  binaries: ["myagent"],
  npmPackage: "myagent-cli",       // 可选
  preferNpm: true,                 // 可选；默认官方脚本优先
  extraSearchDirs: (ctx) => [],    // 可选
  officialCommand: (ctx) =>
    officialOrNull(
      ctx,
      "https://example.com/install.sh",
      "sh",
      "https://example.com/install.ps1",
    ),
});
```

2. 在 `src/adapters/index.ts` 把它加入 `builtinAdapters`。

`detect` / `install` / `update` / `uninstall` / `launch` 由 `defineAdapter` 接到 `core` 实现。CLI 与 TUI 会自动出现新 id。

`AgentAdapter` 的完整字段见 `src/core/types.ts`。

### 库入口

构建后可 `import` 包名 `@asunachen/agent-dock`（`exports["."]` → `dist/index.js`）。主要导出：

- `createDefaultRegistry`、`builtinAdapters`、`defineAdapter`、`AdapterRegistry`
- `createAppContext`、`loadConfig`、`detectAllAgents`
- `installAdapter`、`updateAdapter`、`uninstallAdapter`、`launchAdapter`
- `detectAdapter`、`resolveBinary`、`parseVersion`、`compareVersions`

同一套 API 留给后续桌面 GUI 使用。

---

## Scripts

| 脚本 | 命令 | 说明 |
| --- | --- | --- |
| `pnpm build` | `tsc` | 编译到 `dist/`，生成 `.js` / `.d.ts` / source map |
| `pnpm dev` | `tsx src/cli.ts` | 开发运行 CLI |
| `pnpm start` | `node dist/cli.js` | 运行构建产物 |
| `pnpm test` | `vitest run` | 跑完全部测试 |
| `pnpm test:watch` | `vitest` | 监听模式 |
| `pnpm lint` | `tsc --noEmit` | 类型检查 |

测试覆盖 Adapter、命令、检测、配置、doctor、启动参数、TUI 格式/面板/输入、i18n 等（`test/`）。`node_modules/` 与 `dist/` 不提交；克隆后需要 `pnpm install` 与 `pnpm build`。

---

## Repository

| | |
| --- | --- |
| Git | `git@github.com:mnimoli/agent-dock.git` |
| HTTPS | <https://github.com/mnimoli/agent-dock> |
| License | MIT，Copyright 2026 mnimoli（见根目录 `LICENSE`） |
| Node | ≥ 20 |
| 包管理器 | pnpm 10.15.0 |

版本以 git tag 为准（如 `v1.0.0`）。npm 包名 `@asunachen/agent-dock`，版本以 `package.json` 为准。
