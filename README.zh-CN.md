# Nexbr

[English](README.md)

Nexbr 是 WebAgent 的桌面版继任者：一个多开网页 AI 的桌面软件，内置 WebAgent 的全部能力。每个窗口/槽位相互独立（独立登录态），可以同时打开多个平台、多个账号。

- **GPT / Gemini**：通过 MCP 接入本地工具
- **DeepSeek、Google AI Studio、Kimi、通义千问、豆包、Z.ai、Duck.ai、Claude** 等网页 AI：通过 WebAgent 注入协议接入，AI 输出 `nexus` 代码块即可调用本地工具（执行命令、读写文件等），结果自动回填对话
- 右侧 WebAgent 面板：提示词注入、自动执行、静默记忆、数据脱敏、安全润色、限流冷却、回填缓冲、连续调用上限（最高 100 轮）、每条消息协议提醒、执行日志面板
- 自定义站点自动解析 favicon；快捷键任意焦点可用；黑白灰简约界面
- **界面语言**：默认跟随系统语言（中文环境中文、其他环境英文），设置里可切换（跟随系统 / 简体中文 / English）；注入的协议提示词与提醒也跟随界面语言

## 平台支持

| 系统 | 状态 | 说明 |
|---|---|---|
| Windows | ✅ 完整 | 真 Chrome 嵌入、全部功能 |
| macOS | ⚠️ 可用 | GitHub Actions 打包 dmg/zip（x64 + arm64）；真 Chrome 为独立窗口降级（无嵌入）；**未签名**，首次打开需右键「打开」或在系统设置中允许 |
| Linux | ⚠️ 可用 | GitHub Actions 打包 AppImage/deb；真 Chrome 为独立窗口降级（需系统装有 Chrome/Chromium/Edge） |

本地工具执行依赖本机运行的 Nexus 本地桥（`127.0.0.1:8787` / 桥端口 `47890`）。没有 Nexus 时，Nexbr 仍可作为多开浏览器使用，但工具调用无法执行。

## 安全默认

- **自动执行默认关闭**：AI 请求执行工具时先在右栏卡片待确认，点「执行」才运行。熟悉后再自行开启自动执行。
- **数据脱敏默认开启**：回填结果中的 key/token/路径会被遮蔽。
- 危险操作（删除/推送等）默认需要确认。

## 下载

到 [Releases](../../releases) 下载对应系统的安装包。也可以在 Actions 页面手动触发构建下载 artifacts。

## 从源码构建

需要 Node 20+ 与 pnpm 9：

```bash
pnpm install
pnpm run build
pnpm run pack        # 当前系统打包
pnpm run pack:win    # Windows
pnpm run pack:mac    # macOS
pnpm run pack:linux  # Linux
```

三系统正式包由 GitHub Actions（`.github/workflows/build.yml`）在打 `v*` tag 时自动构建并发布到 Release，也可手动触发。

## 旧版浏览器扩展

原 WebAgent 浏览器扩展（2.0.7）已停止维护，代码封存在 tag `extension-v2.0.7` 与分支 `legacy-extension`，可从那里下载旧版。

## 许可证

GPL-3.0，见 [LICENSE](LICENSE)。
