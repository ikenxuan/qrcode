//! 抖音码（`BEF_CODE_TYPE_DY_CODE`）编解码。
//!
//! 该模块是对抖音平台下发的抖音码的纯 Rust 移植。它不依赖标准 QR 的
//! 定位图案，而是通过中心圆盘/白色圆盘/三个定位圆环推导几何锚点，再采样
//! 数据环、解扰并做 Reed-Solomon 纠错。版本 3 的格式码 4/5/6 分别对应
//! 三/四/五条数据环。解码失败时静默返回 `None`，作为常规 QR 扫描失败后的
//! 兜底路径。
//!
//! 编码与渲染是解码的严格逆过程，默认参数与官方作品分享码一致。

mod decoder;
mod detect;
mod encoder;
mod gf256;
mod layout;
mod render;

#[cfg(test)]
pub(crate) use decoder::{dy_decode_passes, reset_dy_decode_passes};
#[cfg(test)]
pub(crate) use decoder::{dy_search_work, reset_dy_search_work};
#[cfg(test)]
pub(crate) use detect::{component_pixels_visited, reset_component_pixels_visited};

#[cfg(test)]
pub use decoder::decode_gray_detailed;
pub(crate) use decoder::exclusion_leaves_only_narrow_borders;
pub use decoder::{decode_gray_all_detailed_excluding, DyDecode};
pub use encoder::{encode_text, EncodeOptions};
pub use render::{render_raster, render_svg, RenderOptions};
