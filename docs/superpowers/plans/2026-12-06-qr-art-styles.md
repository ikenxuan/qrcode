# 普通二维码艺术样式 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为普通二维码增加可组合的几何艺术样式、细节控制和 12 套新预设，实际生成并扫码验证。

**Architecture:** 保留 qr-code-styling 的编码、布局、背景、渐变和 Logo 渲染；独立 Rust 模块在生成器自身的 SVG 几何层替换码点和定位图案。读取生成器实际绘出的方形模块，继承圆形外轮廓和 Logo 避让，不另外复制编码或布局算法。Node、浏览器、同步和异步入口共用 WASM 实现。工作台预览与复制代码共用配置构造器。

**Tech Stack:** Rust / qr-code-styling / resvg / WASM / TypeScript / Vitest / Next.js / React / HeroUI。

**Spec:** 用户请求：给普通二维码添加更多自定义艺术样式，需要放开思想进行设计。

## Global Constraints

- 保留 6 种已有点阵、3 种定位外框和 2 种定位内点，以及默认生成行为。
- 新点阵：diamond、mosaic、stripe、woven、circuit、petal、cross、hexagon、beads、star、leaf、sparkle。
- 新定位外框：rounded、classy、leaf、cut、stitched；新定位内点：rounded、diamond、leaf、star、cross、classy。
- 点阵新增 scale（0.65～1，默认 1）、roundness（0～1，默认 0.5）、rotation（有限度数，默认 0）；艺术几何保持暗模块中心及原采样坐标。
- 12 套艺术预设：菱钻切面、包豪斯拼贴、黑胶节拍、靛蓝编织、青铜电路、梅影花瓣、十字织绣、蜂巢琥珀、珍珠星轨、星芒海报、竹叶青、雪花银蓝。
- 现场生成图片及扫码报告写入忽略的 artifacts/qr-art；README 图库只使用扫码成功的实际输出。

## Review Focus

- 新几何不能静默回退为 square；相同输入的 SVG 几何必须有所变化。
- Logo 避让、透明背景、圆形外轮廓和中文内容在艺术样式下仍可解码。
- 所有新外框与新内点组合、不同分辨率和较长载荷仍可解码。
- scale / roundness / rotation 的范围、非有限值必须明确拒绝。
- 预设、重置、实时生成和四种复制代码的参数保持一致。

## Task 1: Rust 几何及公共类型

**Files:** packages/wasm/src/{lib,qr_art}.rs、packages/core/src/types.ts、packages/core/test/qr-art.test.ts。

**Interfaces:** DotsOptions 新增可选 scale / roundness / rotation；扩充 DotType / CornerSquareType / CornerDotType；生成入口共用艺术渲染器。

- [x] 添加真实生成扫码、几何差异、参数校验测试，先确认失败（旧实现 67 项失败）。
- [x] 实现几何和严格生成器 SVG 适配，保留未修改图层与颜色。
- [x] 重建 WASM 和 core，运行扫码矩阵及 Rust 单元测试。

## Task 2: 工作台及预设

**Files:** packages/docs/components/qrcode-playground/{types,constants,options,code-samples,playground-controls,preset-picker}.ts(x)、新建 qr-art-presets.ts。

**Interfaces:** 工作台状态增加 dotScale / dotRoundness / dotRotation；12 套新预设；buildQRCodeOptions 是预览与复制代码的唯一参数来源。

- [x] 增加预设实际扫码和复制代码还原测试，先确认新预设缺失。
- [x] 接入可组合控件、中文形状名称和艺术预设；风格卡片使用实际生成的缩略图。
- [x] 运行文档站测试、类型检查、lint 与生产构建。

## Task 3: 图库及验证

**Files:** README.md、packages/core/README.md、packages/docs/content/docs/{generate,api}.mdx、assets/readme/qr-art-*.png。

- [x] 现场生成 12 套艺术预设及扫码报告，图库采用同一输出。
- [x] 补充自定义参数与可运行示例。
- [x] 运行完整 core / Rust / docs 检查，审查最终 diff 并记录结果。

## Execution decisions

- 用户已授权实施，直接在当前工作区完成可审阅的改动，不额外要求计划审批或提交发布。
- 不引入位图生成服务；二维码几何由确定性的 SVG 路径实现，输出支持现有四种格式。
- 首轮 30 种定位框组合中，缝线外缘收缩造成 stitched + diamond 识别失败；缩小针脚造成的边缘偏移，保留接近完整的暗环宽度后，同一回归测试通过。
- 竹叶点阵交错旋转由 180° 改为 90°，使中心对称的叶片产生实际可见的方向变化；新增像素回归测试并重新生成图库。
- 独立代码审查发现预设缩略图命中缓存时的新挂载实例可能没有更新状态；缓存命中与新生成结果统一经过异步状态更新，修复后再次通过文档站检查和生产构建。

## 验证记录（2026-12-06）

- `pnpm build:wasm` 通过；`pnpm build:core` 构建、类型检查和 373 项测试通过。
- 艺术样式专项 101 项测试通过，现场生成并扫描 150 张图片，全部扫回原文；报告为 `artifacts/qr-art/scan-report.json`。
- `cargo test --manifest-path packages/wasm/Cargo.toml`：100 项通过，包括保留已有几何、SVG 适配契约、旋转后不进入白模块、叶片交错方向、透明背景与 Logo 像素测试。
- 文档站 40 项测试、`types:check`、`lint`、`build` 通过，23 个页面静态导出成功。
- README 40 个图片引用全部存在；12 张艺术码的 SHA256 与成功扫码的测试输出逐张相同。
- 图库拼图为 `artifacts/qr-art/art-gallery.png`，用于检查真实几何效果。

## 背景预览修复（2026-12-06）

- 用户截图暴露出背景渐变缺陷：WASM 仅在提供 `backgroundOptions.color` 时应用渐变和圆角，工作台只传渐变时会错误退回白底；缩略图容器额外铺设预设纯色后，出现中间白、两侧深色的拼接。
- 背景纯色、渐变和圆角改为独立应用，透明设置仍优先；缩略图只展示实际输出，不额外铺设外围纯色。保留午夜霓虹、暗夜鎏金、电光青和赛博紫的深色视觉方案。
- 修复前回归测试确认 8 项 API 用例与 2 项 Rust 像素用例失败；修复后 9 项背景专项测试全部通过，7 套渐变预设均真实生成 PNG 并解码回原文。
- 重建 WASM 与 core 后，Core 全部 382 项、Rust 全部 103 项和文档站 40 项测试通过；文档类型检查、lint、23 页生产构建与 `git diff --check` 通过。
- 浏览器核对 32 张缩略图加载正常；午夜霓虹主预览左右背景像素为 `[11,16,32,255]` 与 `[30,27,75,255]`，与预设渐变端点一致，缩略图外围底色为透明。
