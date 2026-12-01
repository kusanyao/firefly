import { create } from "zustand";

export type Locale = "en" | "zh";

type Dict = Record<string, string>;

const en: Dict = {
  "app.splash": "Starting…",
  "app.tab.changes": "Changes",
  "app.tab.dirty": "{count} uncommitted file(s)",
  "app.tab.history": "History",
  "app.empty.title": "Firefly",
  "app.empty.tagline": "A local Git client focused on review → stage → commit",
  "app.empty.hint": "Click “Open repo” at the top left to choose a Git project",
  "app.error.details": "Details",

  "error.unknown": "Unknown error",
  "common.cancel": "Cancel",
  "common.close": "Close",
  "common.loading": "Loading…",

  "repo.open": "Open repo",
  "repo.recent": "Recent…",
  "repo.recentTitle": "Recent repositories",
  "repo.none": "No repository",
  "repo.pickTitle": "Select a Git repository",

  "branch.title": "Branches",
  "branch.detached": "detached HEAD",
  "branch.switch": "Switch branch",
  "branch.fetch": "Fetch remotes (git fetch --all --prune)",
  "branch.search": "Search local / remote branches…",
  "branch.local": "Local branches {count}",
  "branch.remote": "Remote branches",
  "branch.remoteCount": "Remote branches {count}",
  "branch.noLocal": "No local branches",
  "branch.noMatchLocal": "No matching local branch",
  "branch.noMatch": "No matching branches",
  "branch.mergeTo": "Merge into {branch}",
  "branch.rebaseOnto": "Rebase onto {branch}",
  "branch.delete": "Delete branch {name}",
  "branch.copy": "Copy branch name",
  "branch.copied": "Copied {name}",
  "branch.upstreamTitle": "Upstream: {upstream}",
  "branch.checkoutRemote": "Check out as local branch {branch}",
  "branch.pickCommits": "Cherry-pick commits…",
  "branch.forcePush": "Force push current branch…",
  "forcePush.title": "Push rejected — force push?",
  "forcePush.body":
    "The remote branch has commits that you don't have locally — usually because the history was rewritten by amend, reset or rebase. Force push overwrites the remote with your branch using --force-with-lease: it only succeeds if the remote is still at the point you last fetched, so commits pushed by others in the meantime are not silently lost.",
  "forcePush.confirm": "Force push",
  "branch.newBranch": "New branch",
  "branch.newName": "New branch name, press Enter",
  "branch.merging": "Merging",
  "branch.rebasing": "Rebasing",
  "branch.cherryPicking": "Cherry-picking",
  "branch.abort": "Abort",

  "sync.pull": "Pull {upstream}",
  "sync.pullNone": "Current branch has no upstream",
  "sync.push": "Push {upstream}",
  "sync.pushNew": "Push the current branch and create it on the remote",
  "sync.pushDetached": "Detached HEAD cannot be pushed; switch to a branch first",
  "sync.refresh": "Refresh (F5)",

  "modal.switch.title": "Switch to {name}",
  "modal.checkout.title": "Check out remote branch {remote}/{branch}",
  "modal.switch.body":
    "The working tree still has uncommitted changes. Git will refuse to switch if they conflict; otherwise the changes come along to the target branch.",
  "modal.checkout.append": " Checking out creates a local tracking branch with the same name.",
  "modal.switch.confirm": "Switch anyway",
  "modal.checkout.confirm": "Check out anyway",

  "modal.merge.title": "Merge {name} into {branch}",
  "modal.merge.body":
    "Fast-forwards when possible, otherwise creates a merge commit.",
  "modal.merge.dirty":
    " The working tree has uncommitted changes; git may refuse or pull them into the merge.",
  "modal.merge.append": " Conflicts leave the repository in a merging state that can be aborted.",
  "modal.merge.confirm": "Merge",

  "modal.rebase.title": "Rebase the current branch onto {name}",
  "modal.rebase.body":
    "Rebasing rewrites the commit history of the current branch; avoid it on branches that were already pushed. The working tree must be clean. Conflicts leave the repository in a rebasing state that can be aborted.",
  "modal.rebase.confirm": "Rebase",

  "modal.abort.title": "Abort {action}?",
  "modal.abort.merge": "merge",
  "modal.abort.rebase": "rebase",
  "modal.abort.cherry": "cherry-pick",
  "modal.abort.body": "Everything will be restored to the state before the operation started.",
  "modal.abort.confirm": "Abort",

  "modal.delete.title": "Delete branch {name}?",
  "modal.delete.p1Strong": "Delete",
  "modal.delete.p1": " only removes branches that are already merged into the current branch; git refuses if there are unmerged commits.",
  "modal.delete.p2Strong": "Force delete",
  "modal.delete.p2": " also removes unmerged commits. They can only be recovered from the reflog.",
  "modal.delete.confirm": "Delete",
  "modal.delete.force": "Force delete",

  "changes.unstaged": "Unstaged",
  "changes.staged": "Staged",
  "changes.stageAll": "Stage all",
  "changes.unstageAll": "Unstage all",
  "changes.none": "No changes",
  "changes.stage": "Stage",
  "changes.unstage": "Unstage",
  "changes.discard": "Discard unstaged changes",
  "changes.deleteUntracked": "Delete untracked file",
  "changes.resizeSplit": "Resize the unstaged / staged panes",

  "discard.title.untracked": "Delete untracked file?",
  "discard.title.tracked": "Discard unstaged changes?",
  "discard.body.untracked": "This file is not tracked by Git yet. Deleting it cannot be undone.",
  "discard.body.tracked":
    "Unstaged changes will be restored to the staged version. This cannot be undone.",
  "discard.body.keepsStaged": " Staged changes are kept.",
  "discard.confirm.untracked": "Delete file",
  "discard.confirm.tracked": "Discard changes",

  "commit.placeholder": "Commit message (Ctrl+Enter to commit)",
  "commit.placeholderPrepared": "Commit message (leave empty to use the message git prepared)",
  "commit.amend": "Amend last commit",
  "commit.fillLast": "Fill in the last commit message",
  "commit.stagedCount": "{count} file(s) staged",
  "commit.submit": "Commit",
  "commit.committing": "Committing…",
  "commit.resizePanel": "Resize the commit message box",
  "commit.resizeWidth": "Resize the left pane",

  "history.title": "Commits",
  "history.empty": "No commits yet",
  "history.noMessage": "(no commit message)",
  "history.resizeWidth": "Resize the commit list",
  "history.actions.cherry": "Cherry-pick",
  "history.actions.reset": "Reset",
  "history.actions.cherryTitle": "Cherry-pick the selected commit onto the current branch",
  "history.actions.resetTitle": "Reset the current branch to the selected commit",
  "history.actions.resetAtHead": "Already at this commit",

  "cherry.title": "Cherry-pick {hash} onto the current branch?",
  "cherry.body":
    "Creates a new commit with the same content on the current branch. Git may refuse if the working tree has uncommitted changes; conflicts leave the repository in a cherry-picking state that can be aborted.",
  "cherry.confirm": "Cherry-pick",

  "reset.title": "Reset to {hash}",
  "reset.body":
    "Moves the current branch pointer to “{subject}”. Commits after it disappear from the history but can still be recovered from git reflog. Choose what to do with the changes:",
  "reset.soft.title": "Soft",
  "reset.soft.desc": "Changes stay staged; working tree untouched",
  "reset.mixed.title": "Mixed",
  "reset.mixed.desc": "Changes stay in the working tree, unstaged",
  "reset.hard.title": "Hard",
  "reset.hard.desc": "Discard staged and working tree changes; untracked files are kept",
  "reset.hard.dirty": " ({count} files with changes would be lost)",

  "detail.selectCommit": "Select a commit to view its content",
  "detail.noFiles": "No file changes in this commit (maybe a merge commit)",
  "detail.selectFile": "Select a file to view changes",
  "detail.tooLarge": "The diff is larger than 2 MB and was not rendered.",
  "detail.binary": "Binary file; cannot show a text diff.",
  "detail.noHunks": "No line changes (maybe a merge commit or a mode-only change).",

  "diff.selectFile": "Select a file on the left to view changes",
  "diff.none": "No changes to display",
  "diff.stagedTag": "Staged",
  "diff.unstagedTag": "Unstaged",
  "diff.selectedCount": "{count} line(s) selected",
  "diff.clear": "Clear",
  "diff.stageSelected": "Stage selected lines",
  "diff.unstageSelected": "Unstage selected lines",
  "diff.stageHunk": "Stage this hunk",
  "diff.unstageHunk": "Unstage this hunk",
  "diff.tooLarge": "The diff is larger than 2 MB and was not rendered. You can still stage the whole file from the left.",
  "diff.binary": "Binary file; cannot show a text diff.",
  "diff.noHunks": "No line changes (maybe a mode-only change).",

  "conflict.tag": "Conflict",
  "conflict.remaining": "{count} conflict(s) left",
  "conflict.cleared": "No conflict markers left",
  "conflict.takeOursAll": "Take all ours",
  "conflict.takeTheirsAll": "Take all theirs",
  "conflict.markResolved": "Mark resolved",
  "conflict.ours": "Ours",
  "conflict.theirs": "Theirs",
  "conflict.takeOurs": "Take ours",
  "conflict.takeTheirs": "Take theirs",
  "conflict.keepBoth": "Keep both",
  "conflict.missing":
    "This is a modify/delete conflict and the file does not exist in the working tree. Use “Take all ours / Take all theirs” above to keep one version.",
  "conflict.binary":
    "Binary conflict; it cannot be merged inside the app. Use the buttons above to keep one side.",
  "conflict.tooLarge":
    "The file is larger than 2 MB, so conflict blocks were not parsed. Resolve it in an external editor, then click “Mark resolved”.",
  "conflict.none": "No conflict to display",

  "picker.title": "Cherry-pick a commit onto {branch}",
  "picker.currentBranch": "the current branch",
  "picker.search": "Search subject / hash / author…",
  "picker.failed": "Failed to load commits",
  "picker.noMatch": "No matching commits",
  "picker.confirm": "Cherry-pick",

  "theme.button": "Appearance (background / text / brightness)",
  "theme.title": "Appearance",
  "theme.presets": "Presets",
  "theme.bg": "Background",
  "theme.fg": "Text",
  "theme.brightness": "Brightness",
  "theme.reset": "Reset to default",
  "theme.dragWidth": "Drag to resize, double-click to reset",
  "theme.dragHeight": "Drag to resize, double-click to reset",
  "preset.pure-black": "Pure black",
  "preset.charcoal": "Charcoal",
  "preset.navy": "Navy",
  "preset.light-gray": "Light gray",
  "preset.warm-white": "Warm white",

  "terminal.button": "Terminal",
  "terminal.title": "Terminal",
  "terminal.close": "Close terminal",
  "terminal.resize": "Resize the terminal",

  "about.button": "Help / About",
  "about.name": "Firefly",
  "about.title": "About Firefly",
  "about.version": "Version {version}",
  "about.desc":
    "A local-first Git client that only does review → stage → commit. No sign-in, no cloud sync — all operations are local git commands.",
  "about.tech": "Tauri 2 · React · WebView2 · local git CLI",
  "about.repo": "Repository",
  "about.license": "License: MIT",
  "about.language": "Language",

  "notice.committed": "Committed {hash} · {subject}",
  "notice.conflictResolved": "All conflicts resolved; file staged",
  "notice.tookOurs": "Took our version and marked it resolved",
  "notice.tookTheirs": "Took their version and marked it resolved",
  "notice.markedResolved": "Marked as resolved",
  "notice.fetched": "Remotes updated",
  "notice.pullConflict": "Pull resulted in conflicts; resolve or abort the merge",
  "notice.pulled": "Pulled remote updates",
  "notice.pushed": "Pushed to remote",
  "notice.forcePushed": "Force pushed (--force-with-lease)",
  "notice.pushedNew": "Created the remote branch and set upstream",
  "notice.checkedOut": "Checked out {branch}",
  "notice.switched": "Switched to {branch}",
  "notice.created": "Created and switched to {name}",
  "notice.deletedBranch": "Deleted branch {branch}",
  "notice.mergedConflict": "Merge of {branch} has conflicts; resolve or abort",
  "notice.merged": "Merged {branch}",
  "notice.mergeAborted": "Merge aborted",
  "notice.rebasedConflict": "Rebase onto {branch} has conflicts; resolve or abort",
  "notice.rebased": "Rebased onto {branch}",
  "notice.rebaseAborted": "Rebase aborted",
  "notice.cherryConflict": "Cherry-pick has conflicts; resolve or abort",
  "notice.cherryPicked": "Commit cherry-picked",
  "notice.cherryAborted": "Cherry-pick aborted",
  "notice.reset.soft": "Soft reset to {hash}",
  "notice.reset.mixed": "Mixed reset to {hash}",
  "notice.reset.hard": "Hard reset to {hash}",
  "notice.noRepo": "No repository configured",
};

const zh: Dict = {
  "app.splash": "正在启动…",
  "app.tab.changes": "改动",
  "app.tab.dirty": "{count} 个文件有未提交改动",
  "app.tab.history": "历史",
  "app.empty.title": "萤火虫",
  "app.empty.tagline": "只做「看改动 → 暂存 → 提交」的本地 Git 客户端",
  "app.empty.hint": "点击左上角「打开仓库」选择一个 Git 项目",
  "app.error.details": "技术细节",

  "error.unknown": "发生未知错误",
  "common.cancel": "取消",
  "common.close": "关闭",
  "common.loading": "加载中…",

  "repo.open": "打开仓库",
  "repo.recent": "最近…",
  "repo.recentTitle": "最近打开",
  "repo.none": "未打开仓库",
  "repo.pickTitle": "选择 Git 仓库",

  "branch.title": "分支",
  "branch.detached": "游离 HEAD",
  "branch.switch": "切换分支",
  "branch.fetch": "抓取远程更新（git fetch --all --prune）",
  "branch.search": "搜索本地 / 远程分支…",
  "branch.local": "本地分支 {count}",
  "branch.remote": "远程分支",
  "branch.remoteCount": "远程分支 {count}",
  "branch.noLocal": "没有本地分支",
  "branch.noMatchLocal": "没有匹配的本地分支",
  "branch.noMatch": "没有匹配的分支",
  "branch.mergeTo": "合并到 {branch}",
  "branch.rebaseOnto": "变基到 {branch}",
  "branch.delete": "删除分支 {name}",
  "branch.copy": "复制分支名",
  "branch.copied": "已复制 {name}",
  "branch.upstreamTitle": "上游：{upstream}",
  "branch.checkoutRemote": "检出为本地分支 {branch}",
  "branch.pickCommits": "遴选提交…",
  "branch.forcePush": "强制推送当前分支…",
  "forcePush.title": "推送被拒绝，强制推送？",
  "forcePush.body":
    "远程分支上有你本地没有的提交——通常是 amend、reset 或 rebase 改写了历史导致的。强制推送会用 --force-with-lease 把远程覆盖成你本地的版本：只有远程仍停在你上次抓取的位置时才会成功，别人期间推上来的提交不会被悄悄冲掉。",
  "forcePush.confirm": "强制推送",
  "branch.newBranch": "新建分支",
  "branch.newName": "新分支名，回车创建",
  "branch.merging": "合并中",
  "branch.rebasing": "变基中",
  "branch.cherryPicking": "遴选中",
  "branch.abort": "中止",

  "sync.pull": "拉取 {upstream}",
  "sync.pullNone": "当前分支没有上游分支",
  "sync.push": "推送 {upstream}",
  "sync.pushNew": "推送当前分支，并在远程创建同名分支",
  "sync.pushDetached": "游离 HEAD 无法推送，先切到一个分支",
  "sync.refresh": "刷新 (F5)",

  "modal.switch.title": "切换到 {name}",
  "modal.checkout.title": "检出远程分支 {remote}/{branch}",
  "modal.switch.body":
    "当前工作区还有未提交的改动。出现冲突时 git 会拒绝切换；不冲突的话，改动会被带到目标分支。",
  "modal.checkout.append": " 检出会创建同名的本地跟踪分支。",
  "modal.switch.confirm": "仍然切换",
  "modal.checkout.confirm": "仍然检出",

  "modal.merge.title": "将 {name} 合并到 {branch}",
  "modal.merge.body": "能快进时会直接快进，否则创建合并提交。",
  "modal.merge.dirty": " 当前工作区有未提交改动，git 可能拒绝合并，或把改动带入合并结果。",
  "modal.merge.append": " 出现冲突时会停在合并状态，之后可以中止。",
  "modal.merge.confirm": "合并",

  "modal.rebase.title": "将当前分支变基到 {name}",
  "modal.rebase.body":
    "变基会重写当前分支的提交历史，已经推送过的分支不建议这样做。工作区需要是干净的；出现冲突时会停在变基状态，之后可以中止。",
  "modal.rebase.confirm": "变基",

  "modal.abort.title": "中止{action}？",
  "modal.abort.merge": "合并",
  "modal.abort.rebase": "变基",
  "modal.abort.cherry": "遴选",
  "modal.abort.body": "会恢复到操作开始前的状态。",
  "modal.abort.confirm": "中止",

  "modal.delete.title": "删除分支 {name}？",
  "modal.delete.p1Strong": "删除",
  "modal.delete.p1": "只删已经合并进当前分支的分支；还有未合并的提交时 git 会拒绝。",
  "modal.delete.p2Strong": "强制删除",
  "modal.delete.p2": "会连同未合并的提交一起删掉，之后只能从 reflog 找回。",
  "modal.delete.confirm": "删除",
  "modal.delete.force": "强制删除",

  "changes.unstaged": "未暂存",
  "changes.staged": "已暂存",
  "changes.stageAll": "全部暂存",
  "changes.unstageAll": "全部取消",
  "changes.none": "没有改动",
  "changes.stage": "暂存",
  "changes.unstage": "取消暂存",
  "changes.discard": "丢弃未暂存改动",
  "changes.deleteUntracked": "删除未跟踪文件",
  "changes.resizeSplit": "调整未暂存与已暂存的高度",

  "discard.title.untracked": "删除未跟踪文件？",
  "discard.title.tracked": "丢弃未暂存改动？",
  "discard.body.untracked": "这个文件还没有被 Git 跟踪，删除后无法恢复。",
  "discard.body.tracked": "未暂存的改动会恢复到暂存区版本，无法撤销。",
  "discard.body.keepsStaged": " 已暂存的改动会保留。",
  "discard.confirm.untracked": "删除文件",
  "discard.confirm.tracked": "丢弃改动",

  "commit.placeholder": "提交信息（Ctrl+Enter 提交）",
  "commit.placeholderPrepared": "提交信息（留空使用 git 已准备好的信息）",
  "commit.amend": "修正上次提交",
  "commit.fillLast": "填入上次提交信息",
  "commit.stagedCount": "已暂存 {count} 个文件",
  "commit.submit": "提交",
  "commit.committing": "提交中…",
  "commit.resizePanel": "调整提交信息高度",
  "commit.resizeWidth": "调整改动列表宽度",

  "history.title": "提交",
  "history.empty": "还没有提交",
  "history.noMessage": "(无提交信息)",
  "history.resizeWidth": "调整提交列表宽度",
  "history.actions.cherry": "遴选",
  "history.actions.reset": "重置",
  "history.actions.cherryTitle": "把选中的提交遴选到当前分支",
  "history.actions.resetTitle": "把当前分支重置到选中的提交",
  "history.actions.resetAtHead": "已经是当前提交",

  "cherry.title": "遴选 {hash} 到当前分支？",
  "cherry.body":
    "会在当前分支创建一个内容相同的新提交。工作区有未提交改动时 git 可能拒绝；出现冲突时会停在遴选状态，可中止。",
  "cherry.confirm": "遴选",

  "reset.title": "重置到 {hash}",
  "reset.body":
    "把当前分支指针移动到「{subject}」。这条提交之后的提交会从历史里消失，但仍可以在 git reflog 里找回。选择如何处理之后的改动：",
  "reset.soft.title": "软重置",
  "reset.soft.desc": "改动全部留在暂存区，工作区不变",
  "reset.mixed.title": "混合重置",
  "reset.mixed.desc": "改动留在工作区，但不再暂存",
  "reset.hard.title": "硬重置",
  "reset.hard.desc": "丢弃暂存区和工作区的改动，未跟踪文件不受影响",
  "reset.hard.dirty": "（当前 {count} 个文件的改动会丢失）",

  "detail.selectCommit": "选择一条提交查看内容",
  "detail.noFiles": "这次提交没有文件改动（可能是合并提交）",
  "detail.selectFile": "选择一个文件查看改动",
  "detail.tooLarge": "文件改动超过 2 MB，未渲染。",
  "detail.binary": "二进制文件，无法显示文本 diff。",
  "detail.noHunks": "没有行级改动（可能是合并提交或仅模式变化）。",

  "diff.selectFile": "选择左侧文件查看改动",
  "diff.none": "没有可显示的改动",
  "diff.stagedTag": "已暂存",
  "diff.unstagedTag": "未暂存",
  "diff.selectedCount": "已选 {count} 行",
  "diff.clear": "清除",
  "diff.stageSelected": "暂存选中行",
  "diff.unstageSelected": "取消暂存选中行",
  "diff.stageHunk": "暂存此块",
  "diff.unstageHunk": "取消暂存此块",
  "diff.tooLarge": "文件改动超过 2 MB，未渲染 diff。可以在左侧整文件暂存或取消暂存。",
  "diff.binary": "二进制文件，无法显示文本 diff。",
  "diff.noHunks": "没有行级改动（可能是文件权限或模式变化）。",

  "conflict.tag": "冲突",
  "conflict.remaining": "剩余 {count} 处",
  "conflict.cleared": "冲突标记已清除",
  "conflict.takeOursAll": "全部采用我方",
  "conflict.takeTheirsAll": "全部采用对方",
  "conflict.markResolved": "标记已解决",
  "conflict.ours": "我方",
  "conflict.theirs": "对方",
  "conflict.takeOurs": "采用我方",
  "conflict.takeTheirs": "采用对方",
  "conflict.keepBoth": "两边都保留",
  "conflict.missing":
    "这是修改/删除类冲突，工作区里没有该文件的内容。可以在上方用「全部采用我方 / 全部采用对方」保留对应版本。",
  "conflict.binary": "二进制文件冲突，无法在应用内合并。请用上方按钮整文件选择保留哪一侧。",
  "conflict.tooLarge": "文件超过 2 MB，未解析冲突块。请在外部编辑器里处理，回来后点「标记已解决」。",
  "conflict.none": "没有可显示的冲突",

  "picker.title": "遴选提交到 {branch}",
  "picker.currentBranch": "当前分支",
  "picker.search": "搜索标题 / 哈希 / 作者…",
  "picker.failed": "加载提交列表失败",
  "picker.noMatch": "没有匹配的提交",
  "picker.confirm": "遴选",

  "theme.button": "外观（底色 / 文字颜色 / 亮度）",
  "theme.title": "外观",
  "theme.presets": "预设",
  "theme.bg": "底色",
  "theme.fg": "文字",
  "theme.brightness": "亮度",
  "theme.reset": "恢复默认",
  "theme.dragWidth": "拖动调整宽度，双击恢复默认",
  "theme.dragHeight": "拖动调整高度，双击恢复默认",
  "preset.pure-black": "纯黑",
  "preset.charcoal": "深灰",
  "preset.navy": "蓝黑",
  "preset.light-gray": "浅灰",
  "preset.warm-white": "暖白",

  "terminal.button": "终端",
  "terminal.title": "终端",
  "terminal.close": "关闭终端",
  "terminal.resize": "调整终端高度",

  "about.button": "帮助 / 关于",
  "about.name": "萤火虫 Firefly",
  "about.title": "关于萤火虫",
  "about.version": "版本 {version}",
  "about.desc":
    "本地优先的 Git 客户端，只做「看改动 → 暂存 → 提交」。不登录、不同步，所有操作都是本机 git 命令。",
  "about.tech": "Tauri 2 · React · WebView2 · 本机 git 命令行",
  "about.repo": "仓库地址",
  "about.license": "许可证：MIT",
  "about.language": "语言",

  "notice.committed": "已提交 {hash} · {subject}",
  "notice.conflictResolved": "冲突已全部解决，文件已暂存",
  "notice.tookOurs": "已采用我方版本并标记已解决",
  "notice.tookTheirs": "已采用对方版本并标记已解决",
  "notice.markedResolved": "已标记为已解决",
  "notice.fetched": "已抓取远程更新",
  "notice.pullConflict": "拉取出现冲突，请解决或中止合并",
  "notice.pulled": "已拉取远程更新",
  "notice.pushed": "已推送到远程",
  "notice.forcePushed": "已强制推送（--force-with-lease）",
  "notice.pushedNew": "已创建远程分支并建立跟踪",
  "notice.checkedOut": "已检出 {branch}",
  "notice.switched": "已切换到 {branch}",
  "notice.created": "已创建并切换到 {name}",
  "notice.deletedBranch": "已删除分支 {branch}",
  "notice.mergedConflict": "合并 {branch} 出现冲突，请解决或中止合并",
  "notice.merged": "已合并 {branch}",
  "notice.mergeAborted": "已中止合并",
  "notice.rebasedConflict": "变基到 {branch} 出现冲突，请解决或中止变基",
  "notice.rebased": "已变基到 {branch}",
  "notice.rebaseAborted": "已中止变基",
  "notice.cherryConflict": "遴选出现冲突，请解决或中止",
  "notice.cherryPicked": "已遴选该提交",
  "notice.cherryAborted": "已中止遴选",
  "notice.reset.soft": "已软重置到 {hash}",
  "notice.reset.mixed": "已混合重置到 {hash}",
  "notice.reset.hard": "已硬重置到 {hash}",
  "notice.noRepo": "没有配置远程仓库",
};

const LOCALE_KEY = "firefly.locale";

const dictionaries: Record<Locale, Dict> = { en, zh };

function loadLocale(): Locale {
  try {
    const stored = localStorage.getItem(LOCALE_KEY);
    if (stored === "en" || stored === "zh") return stored;
  } catch {
    // 读不到就用默认值
  }
  return "en";
}

export const useLocale = create<{
  locale: Locale;
  setLocale: (locale: Locale) => void;
}>((set) => ({
  locale: loadLocale(),
  setLocale: (locale) => {
    try {
      localStorage.setItem(LOCALE_KEY, locale);
    } catch {
      // 存不下就只在本会话生效
    }
    document.documentElement.lang = locale === "zh" ? "zh-CN" : "en";
    set({ locale });
  },
}));

// 让 WebView 的语言设置和界面语言一致（影响原生控件、拼写检查等）
document.documentElement.lang = loadLocale() === "zh" ? "zh-CN" : "en";

export function translate(
  locale: Locale,
  key: string,
  vars?: Record<string, string | number>,
): string {
  const text = dictionaries[locale][key] ?? dictionaries.en[key] ?? key;
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match,
  );
}

/** 非组件代码（store 动作）里用，读取当前语言。 */
export function t(key: string, vars?: Record<string, string | number>): string {
  return translate(useLocale.getState().locale, key, vars);
}

/** 组件里用：语言切换时会重新渲染。 */
export function useT() {
  const locale = useLocale((s) => s.locale);
  return (key: string, vars?: Record<string, string | number>) =>
    translate(locale, key, vars);
}
