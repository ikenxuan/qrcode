# Changelog

## [1.9.0](https://github.com/ikenxuan/qrcode/compare/v1.8.1...v1.9.0) (2026-12-06)


### ✨ 新功能

* **docs:** add full-screen live QR scanner ([4b700f6](https://github.com/ikenxuan/qrcode/commit/4b700f66a7a780bff2077e4243964221b40cb832))
* **dy:** expand style customization and presets ([#18](https://github.com/ikenxuan/qrcode/issues/18)) ([f00a7ff](https://github.com/ikenxuan/qrcode/commit/f00a7ffa9bd68f7618a8eeb5d029d9342cc8de26))
* **qr:** add geometric art styles and presets ([a763b52](https://github.com/ikenxuan/qrcode/commit/a763b5241b56c42ef462a6362a1c6dc325c9aeef))
* 破坏性更新: scan API 结果始终返回数组，扫描为空则返回空数组 ([#16](https://github.com/ikenxuan/qrcode/issues/16)) ([cbe2d45](https://github.com/ikenxuan/qrcode/commit/cbe2d455971bad558e3458276f0bd8b08809cdce))


### ⚡️ 性能优化

* **core:** add reusable worker and scan benchmarks ([5efd237](https://github.com/ikenxuan/qrcode/commit/5efd23781ac868234bef85b9dc4585e376db46d6))
* **core:** reuse worker for async QR tasks ([2d6c97b](https://github.com/ikenxuan/qrcode/commit/2d6c97bd5cb6dd1d0afe4ef786f639b2848f9241))

## [1.8.1](https://github.com/ikenxuan/qrcode/compare/v1.8.0...v1.8.1) (2026-10-27)


### 🎡 持续集成

* 修复 GPR 镜像脚本取包方式 ([c96631f](https://github.com/ikenxuan/qrcode/commit/c96631f29359a9595416fbeafdecdb7e2c3b696d))
* 修正 GPR 镜像下载源 ([6211995](https://github.com/ikenxuan/qrcode/commit/62119959fe8e61c32f90b38415095646bf035b43))
* 发布镜像到 GitHub Packages ([43ab817](https://github.com/ikenxuan/qrcode/commit/43ab81758d51a376e48b146e575f1dcd5fff94c4))

## [1.8.0](https://github.com/ikenxuan/qrcode/compare/v1.7.0...v1.8.0) (2026-10-20)


### ✨ 新功能

* **dy:** 支持格式码 6 五环版式 ([7dfcb2f](https://github.com/ikenxuan/qrcode/commit/7dfcb2f1c2098824a5cf3bc815dbd9ffb05857d6))


### 🐛 错误修复

* **dy:** 提升抖音码在截图与小尺寸下的识别率 ([c663157](https://github.com/ikenxuan/qrcode/commit/c663157382b4a7210fb755f05511cb35a345457b))


### ⚡️ 性能优化

* **wasm:** 统一位图渲染路径并更新依赖 ([84d21a0](https://github.com/ikenxuan/qrcode/commit/84d21a0a452fef2e3ddc415a2db728b682406b30))


### 📝 文档更新

* 重写 README 与文档站文案 ([7d4c13c](https://github.com/ikenxuan/qrcode/commit/7d4c13c656db19f17fdca6682eb9bb636379e592))

## [1.7.0](https://github.com/ikenxuan/qrcode/compare/v1.6.0...v1.7.0) (2026-10-20)


### ✨ 新功能

* 增强抖音码识别并优化文档工作台 ([7c3615e](https://github.com/ikenxuan/qrcode/commit/7c3615ebf2497658b0afd9a7651417208bf8c1ec))
* 支持抖音码生成与样式化 ([cd4564a](https://github.com/ikenxuan/qrcode/commit/cd4564a05e1c60953c9979b8cf6d39e1f6d13f1f))
* 支持抖音码解码并迁移文档站到 GitHub Pages ([78686cd](https://github.com/ikenxuan/qrcode/commit/78686cd065030a6e458cd45fa9bfb385e772310b))

## [1.6.0](https://github.com/ikenxuan/qrcode/compare/v1.5.0...v1.6.0) (2026-10-17)


### ✨ 新功能

* 更新相关项目依赖 ([8e523a2](https://github.com/ikenxuan/qrcode/commit/8e523a2804ee1846b54adf1c8cfef76c0b58a436))

## [1.5.0](https://github.com/ikenxuan/qrcode/compare/v1.4.0...v1.5.0) (2026-07-10)


### ✨ 新功能

* 添加 Logo 圆角裁剪功能，更新相关文档和示例 ([8ad8c2a](https://github.com/ikenxuan/qrcode/commit/8ad8c2a8a9520bbfb765405232cd2e8aa8c5d6d1))

## [1.4.0](https://github.com/ikenxuan/qrcode/compare/v1.3.0...v1.4.0) (2026-07-06)


### ✨ 新功能

* **core:** 将API改为异步并添加浏览器入口支持 ([9fde5cf](https://github.com/ikenxuan/qrcode/commit/9fde5cf7f6c2b1a26fa3135585d313f2d8924a7f))
* first commit ([3b1e156](https://github.com/ikenxuan/qrcode/commit/3b1e156b3550b6967bd0ac0a80c15093aad019d4))
* scan ([#7](https://github.com/ikenxuan/qrcode/issues/7)) ([18ffd9f](https://github.com/ikenxuan/qrcode/commit/18ffd9f244ec18ea58b1976f63796f0fa492d17c))
* 增加 Logo 嵌入功能及相关配置选项 ([006a3e5](https://github.com/ikenxuan/qrcode/commit/006a3e50e11f9a3f3c289599ab71d4a13d1bf2e3))
* 支持更多颜色函数 ([557f099](https://github.com/ikenxuan/qrcode/commit/557f0991240fad43f7ce2909ed33a41480a36ab9))


### 🐛 错误修复

* ci ([e3279b5](https://github.com/ikenxuan/qrcode/commit/e3279b58efda8adf6680e6a3b393b2dd5ccf325c))
* ci ([9704625](https://github.com/ikenxuan/qrcode/commit/970462557df1dff6e6ca762929f54fcfef1912aa))
* ci ([9fc539c](https://github.com/ikenxuan/qrcode/commit/9fc539c074af168c78bea755d35844c05730bcc4))
* ci ([8331729](https://github.com/ikenxuan/qrcode/commit/83317291aa4d8f0aeaff82c70f45c230bf8791f5))
* ci ([2c79439](https://github.com/ikenxuan/qrcode/commit/2c79439a729d1c9fb4e4fcd9b15dd383cfe592a7))
* ci ([8a6e1ff](https://github.com/ikenxuan/qrcode/commit/8a6e1ffb76bd9235509e604057e48853b07c1615))
* ci ([f53c3b6](https://github.com/ikenxuan/qrcode/commit/f53c3b60631646f0160eaed9e7fa1f67562a32b6))
* pkg description ([dd1533e](https://github.com/ikenxuan/qrcode/commit/dd1533e7c426f2974713db72f0c9fbc91c776fac))
* version ([c300569](https://github.com/ikenxuan/qrcode/commit/c30056927a707daed09b28c4933b17df55d5417c))
* 更新 wasm 包版本至 1.3.0，添加 GitHub 发布和 npm 发布选项 ([5c1d500](https://github.com/ikenxuan/qrcode/commit/5c1d50000e75302c9489a64df0e151a6ba0caeaa))


### 📝 文档更新

* add docs ([2988339](https://github.com/ikenxuan/qrcode/commit/29883393c0111a574842c50e4c0df01c45430e57))
* **qrcode-playground:** implement QR code generation and scanning playground ([4b42154](https://github.com/ikenxuan/qrcode/commit/4b42154817df092308f43c5d9066a471443f0ba5))


### 🔧 其他更新

* **main:** release 1.0.0 ([6ba2bee](https://github.com/ikenxuan/qrcode/commit/6ba2bee2b63d1a6090ebc09b87743dffa80e9e5f))
* **main:** release 1.0.0 ([c5bf1c4](https://github.com/ikenxuan/qrcode/commit/c5bf1c48f18f0ce65c1ae71ac3211db2edfbed15))
* **main:** release 1.0.1 ([#2](https://github.com/ikenxuan/qrcode/issues/2)) ([f52bc43](https://github.com/ikenxuan/qrcode/commit/f52bc4355e7e85a09e4e11429f350828cca5c194))
* **main:** release 1.0.2 ([#3](https://github.com/ikenxuan/qrcode/issues/3)) ([701b9cb](https://github.com/ikenxuan/qrcode/commit/701b9cb738f0dbd293faceeae1c86e2e80d2f38d))
* release main ([#5](https://github.com/ikenxuan/qrcode/issues/5)) ([7a55286](https://github.com/ikenxuan/qrcode/commit/7a552868bfca0c601c2028fc323853f7bb53bf73))
* release main ([#6](https://github.com/ikenxuan/qrcode/issues/6)) ([e5cb385](https://github.com/ikenxuan/qrcode/commit/e5cb38566fbf6f7dd307bb3cebede99fd23e2105))
* release main ([#8](https://github.com/ikenxuan/qrcode/issues/8)) ([0f271e1](https://github.com/ikenxuan/qrcode/commit/0f271e1d3cdfd10e826230e03f42ee3abfdb258c))
* release main ([#9](https://github.com/ikenxuan/qrcode/issues/9)) ([dcb8d8d](https://github.com/ikenxuan/qrcode/commit/dcb8d8de8f6193cc394795d69be9c6b43ab0ff86))

## [1.3.0](https://github.com/ikenxuan/qrcode/compare/v1.2.0...v1.3.0) (2026-07-06)


### ✨ 新功能

* **core:** 将API改为异步并添加浏览器入口支持 ([9fde5cf](https://github.com/ikenxuan/qrcode/commit/9fde5cf7f6c2b1a26fa3135585d313f2d8924a7f))
* 增加 Logo 嵌入功能及相关配置选项 ([006a3e5](https://github.com/ikenxuan/qrcode/commit/006a3e50e11f9a3f3c289599ab71d4a13d1bf2e3))


### 🐛 错误修复

* pkg description ([dd1533e](https://github.com/ikenxuan/qrcode/commit/dd1533e7c426f2974713db72f0c9fbc91c776fac))


### 📝 文档更新

* add docs ([2988339](https://github.com/ikenxuan/qrcode/commit/29883393c0111a574842c50e4c0df01c45430e57))
* **qrcode-playground:** implement QR code generation and scanning playground ([4b42154](https://github.com/ikenxuan/qrcode/commit/4b42154817df092308f43c5d9066a471443f0ba5))

## [1.2.0](https://github.com/ikenxuan/qrcode/compare/v1.1.0...v1.2.0) (2026-05-27)


### ✨ 新功能

* scan ([#7](https://github.com/ikenxuan/qrcode/issues/7)) ([18ffd9f](https://github.com/ikenxuan/qrcode/commit/18ffd9f244ec18ea58b1976f63796f0fa492d17c))

## [1.1.0](https://github.com/ikenxuan/qrcode/compare/v1.0.3...v1.1.0) (2026-05-26)


### ✨ 新功能

* 支持更多颜色函数 ([557f099](https://github.com/ikenxuan/qrcode/commit/557f0991240fad43f7ce2909ed33a41480a36ab9))

## [1.0.3](https://github.com/ikenxuan/qrcode/compare/v1.0.2...v1.0.3) (2026-05-26)


### 🐛 错误修复

* ci ([9704625](https://github.com/ikenxuan/qrcode/commit/970462557df1dff6e6ca762929f54fcfef1912aa))
* ci ([9fc539c](https://github.com/ikenxuan/qrcode/commit/9fc539c074af168c78bea755d35844c05730bcc4))
* ci ([8331729](https://github.com/ikenxuan/qrcode/commit/83317291aa4d8f0aeaff82c70f45c230bf8791f5))
* version ([c300569](https://github.com/ikenxuan/qrcode/commit/c30056927a707daed09b28c4933b17df55d5417c))

## [1.0.2](https://github.com/ikenxuan/qrcode/compare/v1.0.1...v1.0.2) (2026-05-26)


### 🐛 错误修复

* ci ([2c79439](https://github.com/ikenxuan/qrcode/commit/2c79439a729d1c9fb4e4fcd9b15dd383cfe592a7))
* ci ([8a6e1ff](https://github.com/ikenxuan/qrcode/commit/8a6e1ffb76bd9235509e604057e48853b07c1615))

## [1.0.1](https://github.com/ikenxuan/qrcode/compare/v1.0.0...v1.0.1) (2026-05-26)


### 🐛 错误修复

* ci ([f53c3b6](https://github.com/ikenxuan/qrcode/commit/f53c3b60631646f0160eaed9e7fa1f67562a32b6))

## 1.0.0 (2026-05-26)


### ✨ 新功能

* first commit ([3b1e156](https://github.com/ikenxuan/qrcode/commit/3b1e156b3550b6967bd0ac0a80c15093aad019d4))
