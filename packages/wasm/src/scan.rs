//! QR 码扫描模块
//!
//! 从图片二进制数据中检测并解码 QR 码。
//! 支持 PNG、JPEG、WebP 格式，内部使用多区域分块扫描与多种图像预处理策略
//! 来提高在复杂场景（暗色背景、低对比度、小尺寸二维码等）下的识别率。

use image::{DynamicImage, GrayImage, Luma, Pixel, Rgb};
use rxing::multi::qrcode::QRCodeMultiReader;
use rxing::qrcode::QRCodeReader;
use rxing::{
    common::HybridBinarizer, multi::MultipleBarcodeReader, BinaryBitmap, DecodeHints,
    Luma8LuminanceSource, Point, Reader,
};
use serde::Serialize;

/// 图片坐标系中的一个定位点。
#[derive(Serialize, Clone, Copy)]
#[serde(rename_all = "camelCase")]
pub struct ScanPoint {
    pub x: f32,
    pub y: f32,
}

/// 抖音码等圆形码的位置。
#[derive(Serialize, Clone, Copy)]
#[serde(rename_all = "camelCase")]
pub struct ScanCircle {
    pub cx: f32,
    pub cy: f32,
    pub r: f32,
}

/// 一次成功扫描的结果，包含文本和原图坐标下的位置。
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanOutcome {
    pub text: String,
    pub width: u32,
    pub height: u32,
    /// 定位点（原图坐标）。标准二维码是三个定位图案中心，可能附带对齐图案
    /// 中心；抖音码作品分享码是中心圆盘圆心，名片码是三个圆形定位标记中心。
    pub points: Vec<ScanPoint>,
    /// 抖音码的圆形范围；标准二维码为空。
    pub circle: Option<ScanCircle>,
}

/// 用于候选合并和阅读顺序的近似码区；不暴露给 JS API。
#[derive(Clone, Copy)]
struct ScanBounds {
    left: f32,
    top: f32,
    right: f32,
    bottom: f32,
}

impl ScanBounds {
    fn from_qr_points(points: &[ScanPoint]) -> Option<Self> {
        if points.is_empty() {
            return None;
        }

        // RXing 返回的前三点是三个定位图案中心。其跨度接近二维码边长，
        // 按固定比例外扩以近似真实符号边界；排序和去重只依赖相对位置。
        let finder_points = &points[..points.len().min(3)];
        let min_x = finder_points
            .iter()
            .map(|point| point.x)
            .fold(f32::INFINITY, f32::min);
        let max_x = finder_points
            .iter()
            .map(|point| point.x)
            .fold(f32::NEG_INFINITY, f32::max);
        let min_y = finder_points
            .iter()
            .map(|point| point.y)
            .fold(f32::INFINITY, f32::min);
        let max_y = finder_points
            .iter()
            .map(|point| point.y)
            .fold(f32::NEG_INFINITY, f32::max);
        let span = (max_x - min_x).max(max_y - min_y).max(16.0);
        let side = span * 1.4;
        let center_x = (min_x + max_x) * 0.5;
        let center_y = (min_y + max_y) * 0.5;

        Some(Self {
            left: center_x - side * 0.5,
            top: center_y - side * 0.5,
            right: center_x + side * 0.5,
            bottom: center_y + side * 0.5,
        })
    }

    fn from_circle(circle: ScanCircle) -> Self {
        Self {
            left: circle.cx - circle.r,
            top: circle.cy - circle.r,
            right: circle.cx + circle.r,
            bottom: circle.cy + circle.r,
        }
    }

    fn width(self) -> f32 {
        (self.right - self.left).max(1.0)
    }
    fn height(self) -> f32 {
        (self.bottom - self.top).max(1.0)
    }
    fn center(self) -> (f32, f32) {
        (
            (self.left + self.right) * 0.5,
            (self.top + self.bottom) * 0.5,
        )
    }
    fn diagonal(self) -> f32 {
        self.width().hypot(self.height())
    }

    fn offset(&mut self, dx: u32, dy: u32) {
        self.left += dx as f32;
        self.right += dx as f32;
        self.top += dy as f32;
        self.bottom += dy as f32;
    }

    fn intersection_over_union(self, other: Self) -> f32 {
        let width = (self.right.min(other.right) - self.left.max(other.left)).max(0.0);
        let height = (self.bottom.min(other.bottom) - self.top.max(other.top)).max(0.0);
        let intersection = width * height;
        let union = self.width() * self.height() + other.width() * other.height() - intersection;
        if union <= 0.0 {
            0.0
        } else {
            intersection / union
        }
    }

    fn overlaps_same_row(self, other: Self) -> bool {
        let overlap = (self.bottom.min(other.bottom) - self.top.max(other.top)).max(0.0);
        overlap >= self.height().min(other.height()) * 0.5
    }
}

/// 内部解码结果，位置信息可能来自 rxing 定位点或抖音码检测器。
struct LocatedText {
    text: String,
    points: Vec<ScanPoint>,
    circle: Option<ScanCircle>,
    bounds: Option<ScanBounds>,
}

impl LocatedText {
    fn from_points(text: String, points: &[Point]) -> Self {
        let points = points
            .iter()
            .map(|point| ScanPoint {
                x: point.x,
                y: point.y,
            })
            .collect::<Vec<_>>();
        let bounds = ScanBounds::from_qr_points(&points);
        Self {
            text,
            points,
            circle: None,
            bounds,
        }
    }

    fn from_dy(result: crate::dy::DyDecode) -> Self {
        let points = result
            .points
            .iter()
            .map(|&(x, y)| ScanPoint {
                x: x as f32,
                y: y as f32,
            })
            .collect();
        let circle = ScanCircle {
            cx: result.center.0 as f32,
            cy: result.center.1 as f32,
            r: result.radius as f32,
        };
        Self {
            text: result.text,
            points,
            circle: Some(circle),
            bounds: Some(ScanBounds::from_circle(circle)),
        }
    }

    fn offset(&mut self, dx: u32, dy: u32) {
        for point in &mut self.points {
            point.x += dx as f32;
            point.y += dy as f32;
        }
        if let Some(circle) = &mut self.circle {
            circle.cx += dx as f32;
            circle.cy += dy as f32;
        }
        if let Some(bounds) = &mut self.bounds {
            bounds.offset(dx, dy);
        }
    }
}

/// 扫描图片中的所有 QR 码，返回文本与原图坐标下的位置。
pub fn scan_qr_all_detailed(image_bytes: &[u8]) -> Vec<ScanOutcome> {
    let Ok(img) = image::load_from_memory(image_bytes) else {
        return Vec::new();
    };
    let gray = to_gray_with_white_bg(&img);
    let (width, height) = gray.dimensions();
    scan_gray_detailed(&gray)
        .into_iter()
        .map(|found| ScanOutcome {
            text: found.text,
            width,
            height,
            points: found.points,
            circle: found.circle,
        })
        .collect()
}

/// 扫描图片中的所有 QR 码文本。
pub fn scan_qr_all(image_bytes: &[u8]) -> Vec<String> {
    scan_qr_all_detailed(image_bytes)
        .into_iter()
        .map(|item| item.text)
        .collect()
}

fn scan_gray_detailed(gray: &GrayImage) -> Vec<LocatedText> {
    let (width, height) = gray.dimensions();
    let mut found = try_decode(gray);

    // 命中多个清晰码后仍补扫一次对比度增强版本，避免漏掉同图中的低对比度码。
    // 只有一个或没有命中时，完整预处理集合本身已包含该增强版本。
    if found.len() >= 2 {
        found.extend(try_decode(&enhance_contrast(gray)));
    } else {
        found.extend(try_all_strategies(gray));
    }
    if found.len() < 2 && (width > 1024 || height > 1024) {
        found.extend(scan_regions(gray, width, height));
    }

    // 标准 QR 的定位图案也会形成暗色连通域。先把已确认 QR 的近似码区
    // 从抖音候选搜索中排除，避免对这些方形定位图案执行高成本环采样。
    let excluded = found
        .iter()
        .filter_map(|item| item.bounds)
        .map(|bounds| {
            (
                bounds.left as f64,
                bounds.top as f64,
                bounds.right as f64,
                bounds.bottom as f64,
            )
        })
        .collect::<Vec<_>>();
    let dy = crate::dy::decode_gray_all_detailed_excluding(gray, &excluded)
        .into_iter()
        .map(LocatedText::from_dy)
        .collect::<Vec<_>>();
    found.extend(dy);
    sort_and_deduplicate(found)
}
/// 将图片转为灰度，透明像素合成到白色背景上。
pub(crate) fn to_gray_with_white_bg(img: &DynamicImage) -> GrayImage {
    let rgba = img.to_rgba8();
    let (w, h) = rgba.dimensions();
    GrayImage::from_fn(w, h, |x, y| {
        let pixel = rgba.get_pixel(x, y);
        let alpha = pixel[3] as u32;
        let composite = |channel: u8| ((channel as u32 * alpha + 255 * (255 - alpha)) / 255) as u8;
        let rgb = Rgb([
            composite(pixel[0]),
            composite(pixel[1]),
            composite(pixel[2]),
        ]);
        Luma([rgb.to_luma().0[0]])
    })
}

fn try_decode(gray: &GrayImage) -> Vec<LocatedText> {
    let mut found = decode_multiple_with(gray, Some("UTF-8"));
    if found.iter().any(|item| item.text.contains('\u{FFFD}')) {
        let fallback = decode_multiple_with(gray, None);
        for (item, fallback_item) in found.iter_mut().zip(fallback) {
            if item.text.contains('\u{FFFD}') {
                item.text = fallback_item.text;
            }
        }
    }

    // PURE_BARCODE 只适用于整张图基本就是一个二维码；仅在多码检测器
    // 没有识别任何内容时回退，避免把图内每个候选都错误地当成纯码图。
    if found.is_empty() {
        if let Some(found) = decode_with(gray, Some("UTF-8"), false) {
            return vec![if found.text.contains('\u{FFFD}') {
                decode_with(gray, None, false).unwrap_or(found)
            } else {
                found
            }];
        }
        if let Some(found) = decode_with(gray, Some("UTF-8"), true) {
            return vec![if found.text.contains('\u{FFFD}') {
                decode_with(gray, None, true).unwrap_or(found)
            } else {
                found
            }];
        }
    }
    found
}

fn decode_multiple_with(gray: &GrayImage, charset: Option<&str>) -> Vec<LocatedText> {
    let (width, height) = gray.dimensions();
    let Ok(source) = Luma8LuminanceSource::new(gray.as_raw().clone(), width, height) else {
        return Vec::new();
    };
    let mut bitmap = BinaryBitmap::new(HybridBinarizer::new(source));
    let mut hints = DecodeHints::default();
    hints.TryHarder = Some(true);
    if let Some(name) = charset {
        hints.CharacterSet = Some(name.to_owned());
    }
    let mut reader = QRCodeMultiReader::new();
    reader
        .decode_multiple_with_hints(&mut bitmap, &hints)
        .map(|results| {
            results
                .into_iter()
                .filter_map(|result| {
                    let text = result.getText().to_string();
                    (!text.is_empty()).then(|| LocatedText::from_points(text, result.getPoints()))
                })
                .collect()
        })
        .unwrap_or_default()
}

/// rxing 的常规检测器与 PURE_BARCODE 兜底。
fn decode_with(gray: &GrayImage, charset: Option<&str>, pure: bool) -> Option<LocatedText> {
    let (w, h) = gray.dimensions();
    let source = Luma8LuminanceSource::new(gray.as_raw().clone(), w, h).ok()?;
    let mut bitmap = BinaryBitmap::new(HybridBinarizer::new(source));
    let mut hints = DecodeHints::default();
    hints.TryHarder = Some(true);
    hints.PureBarcode = Some(pure);
    if let Some(name) = charset {
        hints.CharacterSet = Some(name.to_owned());
    }
    let mut reader = QRCodeReader;
    let result = reader.decode_with_hints(&mut bitmap, &hints).ok()?;
    let text = result.getText().to_string();
    (!text.is_empty()).then(|| LocatedText::from_points(text, result.getPoints()))
}

fn try_all_strategies(gray: &GrayImage) -> Vec<LocatedText> {
    let bin = binarize_otsu(gray);
    let sharp = sharpen(gray);
    let contrast = enhance_contrast(gray);
    let con_bin = binarize_otsu(&contrast);
    let sharp_bin = binarize_otsu(&sharp);
    let inv = invert(gray);
    let bin_inv = invert(&bin);
    [
        &bin, &sharp, &contrast, &con_bin, &sharp_bin, &inv, &bin_inv,
    ]
    .into_iter()
    .flat_map(try_decode)
    .collect()
}

/// 多区域分块扫描；每个区域的结果最终与整图结果统一去重。
fn scan_regions(gray: &GrayImage, width: u32, height: u32) -> Vec<LocatedText> {
    let small = 400.min((width.min(height) as f64 * 0.3) as u32);
    let medium = 600.min((width.min(height) as f64 * 0.5) as u32);
    let large = 800.min((width.max(height) as f64 * 0.6) as u32);
    let mut found = Vec::new();

    for (x, y, w, h) in build_regions(width, height, small, medium, large) {
        let region = extract_region(gray, x, y, w, h);
        let mut region_found = try_decode(&region);
        if region_found.is_empty() {
            region_found = try_all_strategies(&region);
        }
        for item in &mut region_found {
            item.offset(x, y);
        }
        found.extend(region_found);
    }
    found
}

fn same_location(a: &LocatedText, b: &LocatedText) -> bool {
    let (Some(a), Some(b)) = (a.bounds, b.bounds) else {
        return false;
    };
    if a.intersection_over_union(b) >= 0.5 {
        return true;
    }
    let (ax, ay) = a.center();
    let (bx, by) = b.center();
    (ax - bx).hypot(ay - by) <= a.diagonal().min(b.diagonal()) * 0.15
}

fn sort_and_deduplicate(found: Vec<LocatedText>) -> Vec<LocatedText> {
    let mut unique: Vec<LocatedText> = Vec::with_capacity(found.len());
    for candidate in found {
        if !unique
            .iter()
            .any(|existing| same_location(existing, &candidate))
        {
            unique.push(candidate);
        }
    }

    let mut located: Vec<(usize, LocatedText)> = Vec::new();
    let mut unlocated = Vec::new();
    for (index, candidate) in unique.into_iter().enumerate() {
        if candidate.bounds.is_some() {
            located.push((index, candidate));
        } else {
            unlocated.push((index, candidate));
        }
    }
    located.sort_by(|(index_a, a), (index_b, b)| {
        let a_bounds = a.bounds.unwrap();
        let b_bounds = b.bounds.unwrap();
        a_bounds
            .top
            .total_cmp(&b_bounds.top)
            .then_with(|| a_bounds.left.total_cmp(&b_bounds.left))
            .then_with(|| index_a.cmp(index_b))
    });

    let mut rows: Vec<Vec<(usize, LocatedText)>> = Vec::new();
    for candidate in located {
        let bounds = candidate.1.bounds.unwrap();
        let row = rows
            .iter()
            .enumerate()
            .filter_map(|(row_index, items)| {
                let overlap = items
                    .iter()
                    .filter_map(|(_, item)| item.bounds)
                    .filter(|other| bounds.overlaps_same_row(*other))
                    .count();
                (overlap > 0).then_some((row_index, overlap))
            })
            .max_by_key(|(_, overlap)| *overlap)
            .map(|(row_index, _)| row_index);
        if let Some(row_index) = row {
            rows[row_index].push(candidate);
        } else {
            rows.push(vec![candidate]);
        }
    }

    rows.sort_by(|a, b| {
        let top_a = a
            .iter()
            .filter_map(|(_, item)| item.bounds)
            .map(|bounds| bounds.top)
            .fold(f32::INFINITY, f32::min);
        let top_b = b
            .iter()
            .filter_map(|(_, item)| item.bounds)
            .map(|bounds| bounds.top)
            .fold(f32::INFINITY, f32::min);
        top_a.total_cmp(&top_b)
    });
    let mut output = Vec::with_capacity(rows.iter().map(Vec::len).sum::<usize>() + unlocated.len());
    for row in rows {
        let mut row = row;
        row.sort_by(|(index_a, a), (index_b, b)| {
            a.bounds
                .unwrap()
                .left
                .total_cmp(&b.bounds.unwrap().left)
                .then_with(|| index_a.cmp(index_b))
        });
        output.extend(row.into_iter().map(|(_, item)| item));
    }
    unlocated.sort_by_key(|(index, _)| *index);
    output.extend(unlocated.into_iter().map(|(_, item)| item));
    output
}
/// 构建扫描区域列表
///
/// 返回 (x, y, width, height) 元组的列表，覆盖：
/// - 四角（小/中/大三种尺寸）
/// - 顶部/底部中间
/// - 左右中间
/// - 图片中心
fn build_regions(w: u32, h: u32, s: u32, m: u32, l: u32) -> Vec<(u32, u32, u32, u32)> {
    let mut r = Vec::new();
    let (sw, sh) = (s.min(w), s.min(h));
    let (mw, mh) = (m.min(w), m.min(h));
    let (bw, bh) = (l.min(w), l.min(h));

    // 四角 - 小块
    r.push((0, 0, sw, sh));
    r.push((w.saturating_sub(sw), 0, sw, sh));
    r.push((0, h.saturating_sub(sh), sw, sh));
    r.push((w.saturating_sub(sw), h.saturating_sub(sh), sw, sh));
    // 四角 - 中块
    r.push((0, 0, mw, mh));
    r.push((w.saturating_sub(mw), 0, mw, mh));
    r.push((0, h.saturating_sub(mh), mw, mh));
    r.push((w.saturating_sub(mw), h.saturating_sub(mh), mw, mh));
    // 四角 - 大块
    r.push((0, 0, bw, bh));
    r.push((w.saturating_sub(bw), 0, bw, bh));
    r.push((0, h.saturating_sub(bh), bw, bh));
    r.push((w.saturating_sub(bw), h.saturating_sub(bh), bw, bh));
    // 顶部/底部中间
    if w > mw + mw / 2 {
        r.push(((w - sw) / 2, 0, sw, sh));
        if h > mh + mh / 2 {
            r.push(((w - sw) / 2, h.saturating_sub(sh), sw, sh));
        }
    }
    // 左右中间
    if h > mh + mh / 2 {
        let mid_y = (h - sh) / 2;
        r.push((0, mid_y, sw, sh));
        if w > mw + mw / 2 {
            r.push((w.saturating_sub(sw), mid_y, sw, sh));
        }
    }
    // 中心
    if w > mw && h > mh {
        r.push(((w - sw) / 2, (h - sh) / 2, sw, sh));
    }
    r
}

/// 从灰度图中提取指定矩形区域
fn extract_region(gray: &GrayImage, x: u32, y: u32, w: u32, h: u32) -> GrayImage {
    let mut region = GrayImage::new(w, h);
    for dy in 0..h {
        for dx in 0..w {
            let sx = x + dx;
            let sy = y + dy;
            if sx < gray.width() && sy < gray.height() {
                region.put_pixel(dx, dy, *gray.get_pixel(sx, sy));
            }
        }
    }
    region
}

/// 反色处理，用于检测白底黑码被反转的情况（如深色背景上的浅色 QR 码）
fn invert(gray: &GrayImage) -> GrayImage {
    GrayImage::from_fn(gray.width(), gray.height(), |x, y| {
        Luma([255 - gray.get_pixel(x, y).0[0]])
    })
}

/// Otsu 自适应阈值二值化
///
/// 通过最大化类间方差自动计算最佳阈值，将灰度图转为纯黑白图像。
/// 适用于光照不均匀或对比度不足的场景。
fn binarize_otsu(gray: &GrayImage) -> GrayImage {
    let mut histogram = [0u32; 256];
    for p in gray.pixels() { histogram[p.0[0] as usize] += 1; }
    let total = gray.width() * gray.height();
    let mut sum: f64 = 0.0;
    for (i, &c) in histogram.iter().enumerate() { sum += i as f64 * c as f64; }

    let (mut sum_b, mut w_b, mut max_var, mut threshold) = (0.0f64, 0u32, 0.0f64, 0u8);
    for (t, &c) in histogram.iter().enumerate() {
        w_b += c;
        if w_b == 0 { continue; }
        let w_f = total - w_b;
        if w_f == 0 { break; }
        sum_b += t as f64 * c as f64;
        let diff = sum_b / w_b as f64 - (sum - sum_b) / w_f as f64;
        let var = w_b as f64 * w_f as f64 * diff * diff;
        if var > max_var { max_var = var; threshold = t as u8; }
    }

    GrayImage::from_fn(gray.width(), gray.height(), |x, y| {
        Luma([if gray.get_pixel(x, y).0[0] > threshold { 255 } else { 0 }])
    })
}

/// 直方图均衡化增强对比度
///
/// 通过累积分布函数重新映射像素值，使灰度分布更均匀，
/// 提升低对比度图像中 QR 码与背景的区分度。
fn enhance_contrast(gray: &GrayImage) -> GrayImage {
    let mut histogram = [0u32; 256];
    for p in gray.pixels() { histogram[p.0[0] as usize] += 1; }
    let total = (gray.width() * gray.height()) as f64;
    let mut cdf = [0f64; 256];
    cdf[0] = histogram[0] as f64;
    for i in 1..256 { cdf[i] = cdf[i - 1] + histogram[i] as f64; }
    let cdf_min = cdf.iter().copied().find(|&v| v > 0.0).unwrap_or(0.0);

    GrayImage::from_fn(gray.width(), gray.height(), |x, y| {
        let v = gray.get_pixel(x, y).0[0] as usize;
        Luma([((cdf[v] - cdf_min) / (total - cdf_min) * 255.0) as u8])
    })
}

/// 3x3 拉普拉斯锐化
///
/// 使用卷积核 [0,-1,0; -1,5,-1; 0,-1,0] 增强边缘，
/// 使模糊的 QR 码边界更加清晰。
fn sharpen(gray: &GrayImage) -> GrayImage {
    let (w, h) = gray.dimensions();
    let k: [i32; 9] = [0, -1, 0, -1, 5, -1, 0, -1, 0];
    GrayImage::from_fn(w, h, |x, y| {
        // 边缘像素直接保留原值
        if x == 0 || y == 0 || x >= w - 1 || y >= h - 1 {
            return *gray.get_pixel(x, y);
        }
        let mut s: i32 = 0;
        for ky in 0..3i32 {
            for kx in 0..3i32 {
                s += gray.get_pixel(
                    (x as i32 + kx - 1) as u32,
                    (y as i32 + ky - 1) as u32,
                ).0[0] as i32 * k[(ky * 3 + kx) as usize];
            }
        }
        Luma([s.clamp(0, 255) as u8])
    })
}
