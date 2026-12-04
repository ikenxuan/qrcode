# docs

`@ikenxuan/qrcode` 的文档站，基于 Next.js + Fumadocs，静态导出后部署到 GitHub Pages。

## 本地开发

文档站通过 workspace 直接引用本仓库的 `@ikenxuan/qrcode`，因此首次启动前需要先构建 wasm 与 core：

```bash
# 在仓库根目录执行
pnpm install
pnpm build:wasm
pnpm build:core

# 启动文档开发服务器
pnpm --filter docs dev
```

### 手机局域网 HTTPS 摄像头测试（Windows，需安装证书）

在仓库根目录运行：

```powershell
pnpm docs:dev:https
```

首次运行会从 mkcert 官方 GitHub Release 下载工具并校验 SHA-256，在当前 Windows 用户的受信任根证书存储中安装仅供本地开发的 CA，然后为电脑局域网地址生成忽略提交的证书。终端会显示 HTTPS 主页和手机证书安装页地址；手机与电脑先连接同一 Wi-Fi，再打开安装页下载 `qrcode-dev-ca.cer`，按系统提示安装并显式信任该开发 CA，最后打开 HTTPS 主页并允许浏览器使用相机。

- iPhone / iPad：安装描述文件后，还需在“设置 → 通用 → 关于本机 → 证书信任设置”中开启该 CA 的完全信任。
- Android：在系统设置搜索“安装证书”，以 CA 证书安装；不同厂商设置位置可能不同。
- 安装前请核对手机证书页显示的 SHA-256 指纹与开发电脑终端中的指纹完全一致。
- 浏览器忽略证书警告并不等同于信任 CA；摄像头仍需要安全的 HTTPS 页面。
- 此开发 CA 仅用于可信任的个人局域网测试。证书私钥和 mkcert CA 私钥保存在本机并由 Git 忽略；不要把它们发送给测试设备，也不要把证书/私钥用于生产环境。
- 可通过 `pnpm docs:dev:https -- --port 3443 --cert-port 3444` 修改主页和证书页端口。若更换 Wi-Fi 后地址变化，停止并重启命令会按新地址重新签发证书。

若 Windows 防火墙询问 `node.exe` 是否允许网络访问，仅在确认是可信的家庭/测试网络时允许；该脚本不自动修改防火墙规则。按 `Ctrl+C` 停止服务器。

之后修改 `packages/core` 或 `packages/wasm` 的代码时，需要重新执行 `pnpm build:core`
（或根目录的 `pnpm build`），文档站的 playground 才会使用最新构建。

## 静态构建

```bash
pnpm --filter docs build
```

产物位于 `packages/docs/out/`。本地预览：

```bash
pnpm --filter docs preview
```

## GitHub Pages 部署

`.github/workflows/docs.yml` 会在以下情况自动构建并部署：

- `main` 分支上 `packages/docs`、`packages/core`、`packages/wasm` 或锁文件发生变化；
- 手动触发 `Docs` workflow。

仓库需要在 **Settings → Pages → Build and deployment** 中把 Source 设为
**GitHub Actions**。

项目站点的部署子路径由 `actions/configure-pages` 自动注入：

- `NEXT_PUBLIC_BASE_PATH`：例如 `/qrcode`，对应 `next.config.mjs` 的 `basePath`；
- `NEXT_PUBLIC_SITE_URL`：例如 `https://ikenxuan.github.io/qrcode`，用于 `metadataBase`。

自定义域名或用户站点（`<user>.github.io`）时，`base_path` 为空，无需额外配置。
本地构建若要模拟项目站点，可显式设置：

```bash
NEXT_PUBLIC_BASE_PATH=/qrcode \
NEXT_PUBLIC_SITE_URL=https://ikenxuan.github.io/qrcode \
pnpm --filter docs build
```

## 路由说明

静态导出不支持 middleware，因此已移除 `proxy.ts` 的 Markdown 内容协商。
文档仍可通过 `/llms.mdx/docs/<slug>/content.md` 获取 Markdown 源文，
搜索使用构建期导出的静态索引 `/api/search`。
