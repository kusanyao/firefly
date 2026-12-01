# 萤火虫 Firefly

<p align="center">
  <img src="design/logo-square.svg" width="96" alt="Firefly" />
</p>

<p align="center">
  一个专注「看改动 → 暂存 → 提交」的本地 Git 客户端。免登录，日常操作全部在本机完成，
  只有你主动抓取 / 拉取 / 推送时才会联网。
</p>

<p align="center">
  <a href="https://github.com/kusanyao/firefly/releases"><img src="https://img.shields.io/github/v/release/kusanyao/firefly" alt="Release" /></a>
  <img src="https://img.shields.io/badge/license-MIT-blue" alt="License" />
  <img src="https://img.shields.io/badge/platform-Windows%2010%2F11-0078D6" alt="Platform" />
</p>

<p align="center">
  <a href="https://github.com/kusanyao/firefly/releases">下载</a> ·
  <a href="#从源码运行">从源码运行</a> ·
  <a href="#已知限制">已知限制</a>
</p>

---

## 为什么做这个

SmartGit 之后没找到顺手的免费 Git 客户端：要么太重，要么把登录、云同步、AI 订阅塞进来。萤火虫只解决日常最高频的几件事，刻意不做的比做的多。

- **本地优先**：不登录，代码与配置只留在本机；只有你主动执行远程操作时才会联网，配置存在 `%APPDATA%\dev.firefly.app`
- **轻量**：Tauri 2 + 系统 WebView2，安装包只有几 MB
- **行为可预期**：所有操作直接调用本机 `git` 命令行，规则、钩子、`.gitattributes`、CRLF 都和你终端里完全一致

## 功能

### 改动与暂存

- 未暂存 / 已暂存两个列表，支持整文件、hunk、行三种粒度
- **行级暂存**：在 diff 里点选新增/删除行，`Ctrl` 多选、`Shift` 连选，只暂存选中的行
- **选中复制**：diff 的代码文字可以直接拖选复制（行号和 `+/-` 符号不可选，复制出来更干净）；在代码上拖选不会误触发行级暂存
- 丢弃未暂存改动 / 删除未跟踪文件（均有二次确认）
- **冲突解决**：合并/变基/遴选冲突时，冲突文件按「我方 / 对方」双栏展示，可逐块采用某一侧或两边都保留；全部解决后自动暂存。也支持整文件采用我方/对方，以及在外部编辑后「标记已解决」
- 提交与 `--amend`，`Ctrl+Enter` 快速提交；提交信息框在左栏底部
- 可以一键「填入上次提交信息」（标题 + 正文），勾选「修正上次提交」且输入框为空时会自动填入
- 合并 / 遴选冲突解决后提交信息可以留空，直接用 git 准备好的信息（`git commit --no-edit`）
- 左栏尺寸可调：拖右边缘改宽；未暂存/已暂存之间、列表与提交信息之间可上下拖动改高（双击恢复默认，尺寸都会记住）
- 文件变化自动刷新（300ms 防抖），`F5` 手动刷新，`↑/↓` 切换文件
- 「改动」页签带未提交改动的数量角标，在历史页也能一眼看到有待提交的代码

### 历史与分支

- 当前分支的提交历史列表：分支/远程/标签徽标、作者与时间；列表宽度可拖动调整
- 点击提交查看该次提交的文件列表与单文件 diff；详情头部显示完整提交信息（多行正文原样展示，可选中复制）
- 分支切换、新建（`git switch -c`）、合并（`git merge`）、变基（`git rebase`）、删除（菜单里每个分支的垃圾桶按钮：普通删除只删已合并分支，未合并需强制删除）
- 远程分支：分支菜单里一键 `git fetch --all --prune`，抓取后点击远程分支即可检出为本地跟踪分支
- 分支菜单：本地分支当前分支置顶、其余按最后提交时间倒序，每行显示最后提交的时间与标题，悬停可一键复制分支名
- 分支搜索：菜单顶部输入关键字即可实时过滤本地和远程分支，搜索时两组分别显示命中数量
- 遴选（cherry-pick）：分支菜单「遴选提交…」可从所有分支的近期提交中挑选，也可在历史页的提交上**右键 → 遴选**；冲突时进入遴选状态，可中止
- 重置（reset）：历史页的提交上**右键 → 重置**，可选软重置 `--soft`（改动留在暂存区）、混合重置 `--mixed`（改动留在工作区）、硬重置 `--hard`（丢弃改动并提示影响文件数）；之后的提交仍可从 reflog 找回
- 拉取 / 推送：顶栏按钮，针对当前分支的上游（`git pull --no-edit` / `git push`）；新分支首次推送会自动 `push -u` 并在远程创建同名分支；拉取冲突会进入「合并中」状态，可中止
- 强制推送：普通推送因历史被改写（amend / reset / rebase）被拒时会弹窗询问，确认后用 `--force-with-lease` 覆盖；分支菜单里也有「强制推送当前分支…」入口
- 工作区不干净时切换/合并会二次确认；合并/变基冲突进入对应状态，顶栏可中止

### 界面与外观

- **中英文切换**：默认英文，可在「关于」对话框里切换中文，选择会记住
- **关于**：顶栏问号按钮，显示版本号、项目地址和许可证
- 默认纯黑底、高对比文字，diff 新增/删除整行绿红着色
- 顶栏「外观」按钮：可调**底色**、**文字颜色**和**亮度**，内置纯黑 / 深灰 / 蓝黑 / 浅灰 / 暖白五套预设
- 只选这三个量，面板、边框、次要文字、悬停色都由它们推导，深浅主题自动切换强调色
- 设置保存在本机 `localStorage`，下次启动直接生效

### 内嵌终端

- 顶栏终端按钮：在窗口底部展开一个 PowerShell 终端，工作目录就是当前仓库
- 面板高度可拖动，尺寸会记住；关闭面板或切换仓库时结束会话
- 基于 Windows ConPTY，输出按原始字节传给 xterm.js，中文和 ANSI 配色都正常

### 明确不做

冲突的三方自由编辑（应用内只做逐块采用我方/对方，细粒度手工合并请在编辑器中完成后点「标记已解决」）、交互式 rebase（squash / reword / 重排）、`--force`（只支持 `--force-with-lease`）、多远程管理、删除远程分支、分支树的图形化（历史页是平铺列表）。这些请交给终端或你现有的工具。

## 下载

前往 [Releases](https://github.com/kusanyao/firefly/releases)：

| 形式 | 说明 |
| --- | --- |
| `Firefly_*_x64-setup.exe` | NSIS 安装包，安装后出现在开始菜单 |
| `Firefly_*_portable_x64.zip` | 便携版，解压后直接运行 `firefly.exe` |

**环境要求**

- Windows 10 / 11 x64
- 已安装 [Git for Windows](https://git-scm.com/download/win)（2.23+），且 `git` 在 `PATH` 中
- WebView2 运行时（Windows 10/11 一般已自带）
- 抓取远程使用本机 Git 的凭据配置：HTTPS 会调用 Git Credential Manager，SSH 需要已配置好密钥

> 程序目前没有代码签名，SmartScreen 可能提示「未知发布者」，选择「仍要运行」即可。

## 从源码运行

```powershell
npm install
npm run tauri dev
```

> Windows 上请在 **PowerShell** 中执行 `cargo` / `npm run tauri` 命令。
> Git Bash 自带的 `link.exe` 可能干扰 MSVC 工具链。

构建安装包：

```powershell
npm run tauri build
```

产物在 `src-tauri/target/release/bundle/nsis/`。

测试：

```powershell
cd src-tauri
cargo test
```

环境要求：Node.js 18+、Rust MSVC 工具链（`rust-toolchain.toml` 已固定）、Visual Studio Build Tools 2022「使用 C++ 的桌面开发」。

`.cargo/config.toml` 配置了 rsproxy 镜像以加速国内下载；在海外可以删除该文件改用 crates.io。

## 技术实现

```
src-tauri/src/
  git/mod.rs      进程调用 + 输出解码（UTF-8 / GB18030 逐行兜底）
  git/status.rs   porcelain v2 解析
  git/diff.rs     diff 解析、单 hunk 补丁、按行补丁重建
  git/log.rs      提交历史 / 单提交文件列表
  git/branch.rs   分支切换、新建、删除、合并、变基与远程操作（fetch / pull / push -u）
  git/conflict.rs 冲突标记解析、逐块解决、整文件采用某一侧
  git/ops.rs      stage / unstage / commit / reset
  terminal.rs     内嵌终端：ConPTY 会话、输出按字节推给前端
  commands.rs     Tauri 命令
  watcher.rs      仓库文件监视
  storage.rs      最近仓库持久化

src/
  stores/repo.ts  单一 Zustand store，编排所有 IPC 调用与刷新时序
  lib/i18n.ts     中英文词典（默认英文）与语言状态
  lib/theme.ts    配色推导：底色 + 文字色 + 亮度 → 面板 / 边框 / 次要文字
  components/ResizeHandle.tsx  侧栏拖拽宽度 / 上下分隔条（改动页 / 历史页共用）
  components/TerminalPanel.tsx 内嵌终端面板（xterm.js，按需懒加载）
```

几个关键点：

- **不用 libgit2**，全部通过 `git` 命令行（plumbing 输出），结果和终端完全一致
- diff 解析保留**原始字节**，只在展示层解码，GBK 文件重建补丁才不会和 index 字节错位
- 行级暂存会重建一个合法补丁：补丁旧侧永远是当前 index，未选中的删除行转上下文、未选中的新增行丢弃；取消暂存是镜像逻辑

## 已知限制

- 冲突只能逐块选择我方/对方或两边都保留，不能在应用内自由编辑冲突行
- 二进制冲突与修改/删除类冲突只能整文件选择保留哪一侧
- 未跟踪文件只支持整文件暂存，不能按行
- 历史列表只加载当前分支最近的 100 条提交
- 界面文案支持中英文，但后端返回的校验错误（如「不能删除当前分支」）目前仍是中文
- 内嵌终端固定用 PowerShell，且依赖 Windows ConPTY（Windows 10 1809+）；配色取打开面板时的当前主题
- 超过 2 MB 的 diff 不渲染
- 没有语法高亮和字符级 diff
- 远程操作依赖本机 Git 凭据；强制推送只用 `--force-with-lease`，不支持 `pull --rebase`
- 仅测试了 Windows；Tauri 理论上可跨平台，但未验证

## 许可证

[MIT](LICENSE)
