//! QR 码扫描模块
//!
//! 从图片二进制数据中检测并解码 QR 码。
//! 支持 PNG、JPEG、WebP 格式。先定位 QR 候选，再逐个解码候选；低对比度、
//! 反色和异常场景只做有限次候选重试，不再对整图反复执行多策略解码。

use image::{DynamicImage, GrayImage, Luma, Pixel, Rgb};
use rxing::multi::qrcode::{detector::MultiDetector, QRCodeMultiReader};
use rxing::qrcode::decoder::{qrcode_decoder::decode_bitmatrix_with_hints, QRCodeDecoderMetaData};
use rxing::qrcode::QRCodeReader;
use rxing::{
    common::{DetectorRXingResult, HybridBinarizer},
    multi::MultipleBarcodeReader,
    BinaryBitmap, DecodeHints, Luma8LuminanceSource, Point, Reader,
};
use serde::Serialize;

#[cfg(test)]
use std::cell::Cell;

#[cfg(test)]
#[derive(Clone, Copy, Default, Debug)]
pub(crate) struct ScanWork {
    pub candidate_passes: usize,
    pub decode_passes: usize,
    pub region_passes: usize,
}

#[cfg(test)]
thread_local! {
    static SCAN_WORK: Cell<ScanWork> = const { Cell::new(ScanWork {
        candidate_passes: 0,
        decode_passes: 0,
        region_passes: 0,
    }) };
}

#[cfg(test)]
pub(crate) fn reset_scan_work() {
    SCAN_WORK.with(|work| {
        work.set(ScanWork::default());
    });
}

#[cfg(test)]
pub(crate) fn scan_work() -> ScanWork {
    SCAN_WORK.with(Cell::get)
}

#[cfg(test)]
fn note_candidate_pass() {
    SCAN_WORK.with(|work| {
        let mut value = work.get();
        value.candidate_passes += 1;
        work.set(value);
    });
}
#[cfg(test)]
fn note_decode_pass() {
    SCAN_WORK.with(|work| {
        let mut value = work.get();
        value.decode_passes += 1;
        work.set(value);
    });
}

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
}

/// 扫描图片中的所有 QR 码，返回文本与原图坐标下的位置。
fn qr_exclusion_bounds(found: &[LocatedText]) -> Vec<(f64, f64, f64, f64)> {
    found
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
        .collect()
}

fn append_douyin_results(gray: &GrayImage, found: &mut Vec<LocatedText>) {
    let excluded = qr_exclusion_bounds(found);
    found.extend(
        crate::dy::decode_gray_all_detailed_excluding(gray, &excluded)
            .into_iter()
            .map(LocatedText::from_dy),
    );
}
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

struct CandidateDecode {
    found: Vec<LocatedText>,
    candidates: usize,
}

/// 用 rxing 的多码定位器先找候选，再逐个解码候选的 bit matrix。
///
/// 这是快路径的核心：定位只做一次，失败候选不会触发整图重复解码。
fn decode_candidates(gray: &GrayImage) -> CandidateDecode {
    #[cfg(test)]
    note_candidate_pass();
    let (width, height) = gray.dimensions();
    let Ok(source) = Luma8LuminanceSource::new(gray.as_raw().clone(), width, height) else {
        return CandidateDecode {
            found: Vec::new(),
            candidates: 0,
        };
    };
    let bitmap = BinaryBitmap::new(HybridBinarizer::new(source));
    let mut hints = DecodeHints::default();
    hints.TryHarder = Some(true);
    hints.CharacterSet = Some("UTF-8".to_owned());

    let candidates = MultiDetector::new(bitmap.get_black_matrix())
        .detectMulti(&hints)
        .unwrap_or_default();
    let mut found = Vec::new();

    for candidate in &candidates {
        let Ok(result) = decode_bitmatrix_with_hints(candidate.getBits(), &hints) else {
            continue;
        };

        let mut text = result.getText().to_string();
        if text.contains('\u{FFFD}') {
            let mut fallback_hints = DecodeHints::default();
            fallback_hints.TryHarder = Some(true);
            if let Ok(fallback) = decode_bitmatrix_with_hints(candidate.getBits(), &fallback_hints)
            {
                let fallback_text = fallback.getText().to_string();
                if !fallback_text.contains('\u{FFFD}') {
                    text = fallback_text;
                }
            }
        }
        if text.is_empty() {
            continue;
        }

        let mut points = candidate.getPoints().to_vec();
        if let Some(other) = result.getOther() {
            if let Some(meta) = other.downcast_ref::<QRCodeDecoderMetaData>() {
                meta.applyMirroredCorrection(&mut points);
            }
        }
        found.push(LocatedText::from_points(text, &points));
    }

    CandidateDecode {
        found,
        candidates: candidates.len(),
    }
}

fn is_uniform(gray: &GrayImage) -> bool {
    let Some(first) = gray.as_raw().first() else {
        return true;
    };
    gray.as_raw().iter().all(|pixel| pixel == first)
}

fn scan_gray_detailed(gray: &GrayImage) -> Vec<LocatedText> {
    if is_uniform(gray) {
        return Vec::new();
    }

    let (width, height) = gray.dimensions();
    let area = width as u64 * height as u64;
    let mut found = Vec::new();
    let mut candidates_seen = 0usize;

    // 原图：绝大多数清晰码和艺术码在这里命中。
    let original = decode_candidates(gray);
    candidates_seen += original.candidates;
    found.extend(original.found);

    // 已确认 QR 框占满画面时，剩余边缘不足以容纳另一个可采样的 QR；
    // 不必再对整张图做增强/反色扫描，仍执行一次抖音原图检查。
    if crate::dy::exclusion_leaves_only_narrow_borders(gray, &qr_exclusion_bounds(&found)) {
        append_douyin_results(gray, &mut found);
        return sort_and_deduplicate(found);
    }

    // 对比度增强：覆盖低对比度码，尤其是同图里清晰码旁边的淡码。
    let enhanced = enhance_contrast(gray);
    let enhanced_result = decode_candidates(&enhanced);
    candidates_seen += enhanced_result.candidates;
    found.extend(enhanced_result.found);

    // 反色：覆盖浅色码、深色背景和倒置码。
    let inverted = invert(gray);
    let inverted_result = decode_candidates(&inverted);
    candidates_seen += inverted_result.candidates;
    found.extend(inverted_result.found);

    // 只有前三次都没有结果时才继续尝试更昂贵的变体。
    // 大空白图在这里直接跳过，不再进入旧的分块扫描。
    if found.is_empty() && (candidates_seen > 0 || area <= 1_048_576) {
        let sharp = sharpen(gray);
        let sharp_result = decode_candidates(&sharp);
        candidates_seen += sharp_result.candidates;
        found.extend(sharp_result.found);

        let inverted_enhanced = enhance_contrast(&inverted);
        let inverted_enhanced_result = decode_candidates(&inverted_enhanced);
        candidates_seen += inverted_enhanced_result.candidates;
        found.extend(inverted_enhanced_result.found);
    }

    // 小图或“看到候选但候选解码失败”时，再保留一次旧的单图兜底。
    // 这条路径不会进入分块扫描。
    if found.is_empty() && (candidates_seen > 0 || area <= 1_048_576) {
        found.extend(try_decode(gray));
    }

    // 标准 QR 的定位图案也会形成暗色连通域。先把已确认 QR 的近似码区
    // 从抖音候选搜索中排除，避免对这些方形定位图案执行高成本环采样。
    append_douyin_results(gray, &mut found);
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
    #[cfg(test)]
    note_decode_pass();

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
/// 反色处理，用于检测白底黑码被反转的情况（如深色背景上的浅色 QR 码）
fn invert(gray: &GrayImage) -> GrayImage {
    GrayImage::from_fn(gray.width(), gray.height(), |x, y| {
        Luma([255 - gray.get_pixel(x, y).0[0]])
    })
}

/// 直方图均衡化增强对比度
///
/// 通过累积分布函数重新映射像素值，使灰度分布更均匀，
/// 提升低对比度图像中 QR 码与背景的区分度。
fn enhance_contrast(gray: &GrayImage) -> GrayImage {
    let mut histogram = [0u32; 256];
    for p in gray.pixels() {
        histogram[p.0[0] as usize] += 1;
    }
    let total = (gray.width() * gray.height()) as f64;
    let mut cdf = [0f64; 256];
    cdf[0] = histogram[0] as f64;
    for i in 1..256 {
        cdf[i] = cdf[i - 1] + histogram[i] as f64;
    }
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
                s += gray
                    .get_pixel((x as i32 + kx - 1) as u32, (y as i32 + ky - 1) as u32)
                    .0[0] as i32
                    * k[(ky * 3 + kx) as usize];
            }
        }
        Luma([s.clamp(0, 255) as u8])
    })
}
