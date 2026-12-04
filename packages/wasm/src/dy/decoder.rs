//! 抖音码（`BEF_CODE_TYPE_DY_CODE`）的纯 Rust 解码器。
//!
//! 处理流程
//! --------
//! 1. 找到码的几何锚点，推导模块尺度；
//! 2. 采样五条各 120 个模块的数据环（四环版式忽略多出的第五条）；
//! 3. 搜索 120 种旋转角和两种遍历方向；
//! 4. 读取环 0 的 15 位格式字段，按格式码确定环数，再读环 1 的 18 位参数字段；
//! 5. 解扰数据模块，得到字节流；
//! 6. 按格式码选择 RS 布局并纠错（格式码 6 的部分布局含两个块组）；
//! 7. 解析 QR 风格的位流（模式 / 长度 / 载荷）得到文本。

use image::GrayImage;

#[cfg(test)]
use std::cell::Cell;
#[cfg(test)]
#[derive(Clone, Copy, Debug, Default)]
pub(crate) struct DySearchWork {
    pub locator_candidates: usize,
    pub scale_samples: usize,
    pub orientation_hypotheses: usize,
    pub format_matches: usize,
    pub field_matches: usize,
    pub payload_candidates: usize,
    pub upscaled_pixels: usize,
    pub full_frame_upscales: usize,
}

#[cfg(test)]
thread_local! {
    static DY_DECODE_PASSES: Cell<usize> = const { Cell::new(0) };
    static REINDEXED_MODULES: Cell<usize> = const { Cell::new(0) };
    static DECODE_RINGS_CALLS: Cell<usize> = const { Cell::new(0) };
    static DY_SEARCH_WORK: Cell<DySearchWork> = const { Cell::new(DySearchWork {
        locator_candidates: 0,
        scale_samples: 0,
        orientation_hypotheses: 0,
        format_matches: 0,
        field_matches: 0,
        payload_candidates: 0,
        upscaled_pixels: 0,
        full_frame_upscales: 0,
    }) };
}

#[cfg(test)]
fn reset_reindexed_modules() {
    REINDEXED_MODULES.with(|count| count.set(0));
}

#[cfg(test)]
fn reindexed_modules() -> usize {
    REINDEXED_MODULES.with(Cell::get)
}

#[cfg(test)]
fn reset_decode_rings_calls() {
    DECODE_RINGS_CALLS.with(|count| count.set(0));
}

#[cfg(test)]
fn decode_rings_calls() -> usize {
    DECODE_RINGS_CALLS.with(Cell::get)
}

#[cfg(test)]
pub(crate) fn reset_dy_search_work() {
    DY_SEARCH_WORK.with(|work| work.set(DySearchWork::default()));
}

#[cfg(test)]
pub(crate) fn dy_search_work() -> DySearchWork {
    DY_SEARCH_WORK.with(Cell::get)
}

#[cfg(test)]
pub(crate) fn reset_dy_decode_passes() {
    DY_DECODE_PASSES.with(|passes| passes.set(0));
}

#[cfg(test)]
pub(crate) fn dy_decode_passes() -> usize {
    DY_DECODE_PASSES.with(Cell::get)
}

use super::detect::{locator_candidates, sample_rings, scale_grid, Locator};
use super::gf256::rs_correct;
#[cfg(test)]
use super::layout::{decode_field18, decode_format};
use super::layout::{
    decode_field18_oriented, decode_format_oriented, descriptor_total, layout_for_format,
    mask_predicate, rs_layouts, scrambled_positions, DataLayout, RSDescriptor, RSGroup, MAX_RINGS,
    RING_MODULES, RING_RADII_5,
};

/// 把采样得到的环旋转/翻转到解码方向。
fn reindex_ring(ring: &[u8; RING_MODULES], rotation: usize, reverse: bool) -> [u8; RING_MODULES] {
    #[cfg(test)]
    REINDEXED_MODULES.with(|count| count.set(count.get() + RING_MODULES));

    let mut out = [0u8; RING_MODULES];
    for (i, value) in out.iter_mut().enumerate() {
        let index = if reverse {
            (rotation + RING_MODULES - i) % RING_MODULES
        } else {
            (i + rotation) % RING_MODULES
        };
        *value = ring[index];
    }
    out
}

#[cfg(test)]
fn reindex_rings(
    rings: &[[u8; RING_MODULES]],
    rotation: usize,
    reverse: bool,
) -> Vec<[u8; RING_MODULES]> {
    rings
        .iter()
        .map(|ring| reindex_ring(ring, rotation, reverse))
        .collect()
}

/// 解扰数据模块，得到传输字节流。
fn unpack_payload(rings: &[[u8; RING_MODULES]], mask_id: usize, layout: &DataLayout) -> Vec<u8> {
    let mut out = Vec::with_capacity(layout.capacity);
    let mut current = 0u16;
    let mut nbits = 0usize;

    for (ring, w) in scrambled_positions(mask_id, layout.ring_count, layout.modules_per_ring) {
        if ring >= rings.len() || layout.masks[ring][w] == 0 {
            continue;
        }
        let mut bit = rings[ring][w] & 1;
        if mask_predicate(mask_id, w) == 0 {
            bit ^= 1;
        }
        current = (current << 1) | bit as u16;
        nbits += 1;
        if nbits == 8 {
            out.push(current as u8);
            current = 0;
            nbits = 0;
        }
    }
    out
}

/// 返回一个块组的可能分块方式（连续存放或字节交织）。
fn group_arrangements(segment: &[u8], group: RSGroup) -> Vec<Vec<Vec<u8>>> {
    let size = group.data + group.ecc;
    if group.blocks == 1 {
        return vec![vec![segment[..size].to_vec()]];
    }

    // 方式 A：每个完整码字连续存放。
    let contiguous = (0..group.blocks)
        .map(|block| segment[block * size..(block + 1) * size].to_vec())
        .collect();
    // 方式 B：字节在多个块之间交织。
    let mut interleaved = vec![vec![0u8; size]; group.blocks];
    for i in 0..size {
        for block in 0..group.blocks {
            interleaved[block][i] = segment[i * group.blocks + block];
        }
    }
    vec![contiguous, interleaved]
}

/// 返回描述符对应的所有可能分块方式。
///
/// 一个描述符可能包含多个块组（格式码 6 的后两种布局）。
/// 每个块组内部再尝试连续存放和字节交织两种排列。
fn split_blocks(payload: &[u8], descriptor: &RSDescriptor) -> Vec<Vec<Vec<u8>>> {
    let groups: Vec<RSGroup> = descriptor.groups().collect();
    let mut segments: Vec<&[u8]> = Vec::with_capacity(groups.len());
    let mut offset = 0usize;
    for group in &groups {
        let total = group.blocks * (group.data + group.ecc);
        if offset + total > payload.len() {
            return Vec::new();
        }
        segments.push(&payload[offset..offset + total]);
        offset += total;
    }

    let mut combinations: Vec<Vec<Vec<Vec<u8>>>> = vec![Vec::new()];
    for (group, segment) in groups.iter().zip(segments) {
        let arrangements = group_arrangements(segment, *group);
        let mut next = Vec::new();
        for combination in &combinations {
            for arrangement in &arrangements {
                let mut merged = combination.clone();
                merged.push(arrangement.clone());
                next.push(merged);
            }
        }
        combinations = next;
    }

    combinations
        .into_iter()
        .map(|combination| combination.into_iter().flatten().collect())
        .collect()
}

/// 按给定描述符对载荷做 RS 纠错，成功时返回 `(message, errors)`。
fn correct_payload(payload: &[u8], descriptor: &RSDescriptor) -> Option<(Vec<u8>, usize)> {
    let groups: Vec<RSGroup> = descriptor.groups().collect();

    for blocks in split_blocks(payload, descriptor) {
        let mut parts: Vec<u8> = Vec::new();
        let mut total_errors = 0usize;
        let mut ok = true;
        let mut block_index = 0usize;

        for group in &groups {
            for _ in 0..group.blocks {
                let block = &blocks[block_index];
                block_index += 1;
                match rs_correct(block, group.ecc, 0) {
                    Ok((corrected, errors)) => {
                        parts.extend_from_slice(&corrected[..group.data]);
                        total_errors += errors;
                    }
                    Err(()) => {
                        ok = false;
                        break;
                    }
                }
            }
            if !ok {
                break;
            }
        }

        if ok {
            return Some((parts, total_errors));
        }
    }
    None
}

// ---------------------------------------------------------------------------
// QR 风格位流
// ---------------------------------------------------------------------------

const ALPHANUMERIC: &[u8] = b"0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:";

/// 从位流中读取 `count` 位，返回数值并推进读取位置。
fn read_bits(data: &[u8], pos: &mut usize, count: usize) -> Result<u32, ()> {
    if *pos + count > data.len() * 8 {
        return Err(());
    }
    let mut value = 0u32;
    for _ in 0..count {
        let byte = data[*pos / 8];
        let bit = (byte >> (7 - (*pos % 8))) & 1;
        value = (value << 1) | bit as u32;
        *pos += 1;
    }
    Ok(value)
}

/// 解析抖音码内部的 QR 风格段流。
///
/// 字节模式使用 8 位字符计数；载荷不是完整 QR 符号，
/// 因此不采用版本相关的计数宽度。
fn parse_qr_bitstream(data: &[u8]) -> Result<String, ()> {
    let mut pos = 0usize;
    let total_bits = data.len() * 8;
    let mut chunks: Vec<String> = Vec::new();

    while pos + 4 <= total_bits {
        let mode = read_bits(data, &mut pos, 4)?;
        if mode == 0 {
            break;
        }
        match mode {
            // 数字模式
            1 => {
                let mut length = read_bits(data, &mut pos, 10)? as usize;
                let mut digits = String::new();
                while length >= 3 {
                    let value = read_bits(data, &mut pos, 10)?;
                    digits.push_str(&format!("{value:03}"));
                    length -= 3;
                }
                if length == 2 {
                    let value = read_bits(data, &mut pos, 7)?;
                    digits.push_str(&format!("{value:02}"));
                } else if length == 1 {
                    let value = read_bits(data, &mut pos, 4)?;
                    digits.push_str(&format!("{value}"));
                }
                chunks.push(digits);
            }
            // 字母数字模式
            2 => {
                let mut length = read_bits(data, &mut pos, 9)? as usize;
                let mut chars = String::new();
                while length >= 2 {
                    let value = read_bits(data, &mut pos, 11)? as usize;
                    let high = value / 45;
                    let low = value % 45;
                    if high >= ALPHANUMERIC.len() || low >= ALPHANUMERIC.len() {
                        return Err(());
                    }
                    chars.push(ALPHANUMERIC[high] as char);
                    chars.push(ALPHANUMERIC[low] as char);
                    length -= 2;
                }
                if length == 1 {
                    let value = read_bits(data, &mut pos, 6)? as usize;
                    if value >= ALPHANUMERIC.len() {
                        return Err(());
                    }
                    chars.push(ALPHANUMERIC[value] as char);
                }
                chunks.push(chars);
            }
            // 字节模式
            4 => {
                let length = read_bits(data, &mut pos, 8)? as usize;
                let mut raw = Vec::with_capacity(length);
                for _ in 0..length {
                    raw.push(read_bits(data, &mut pos, 8)? as u8);
                }
                let text = std::str::from_utf8(&raw).map_err(|_| ())?;
                chunks.push(text.to_string());
            }
            // ECI 指示符，不属于文本内容
            7 => {
                read_bits(data, &mut pos, 8)?;
            }
            _ => return Err(()),
        }
    }

    Ok(chunks.concat())
}

// ---------------------------------------------------------------------------
// 候选解码
// ---------------------------------------------------------------------------

/// 一组已定向的环解码出的元数据与载荷。
struct RingCandidate {
    format_code: usize,
    #[allow(dead_code)] // 供测试断言
    mask_id: usize,
    payload: Vec<u8>,
}

/// 解码一组已经定向的环（格式字段 + 载荷）。
#[cfg(test)]
fn decode_rings(rings: &[[u8; RING_MODULES]]) -> Option<RingCandidate> {
    #[cfg(test)]
    DECODE_RINGS_CALLS.with(|count| count.set(count.get() + 1));
    if rings.len() < 2 {
        return None;
    }
    let (format_code, _) = decode_format(&rings[0])?;
    // 版本 5 的版式尚未实现；先跳过，避免误判。
    let layout = layout_for_format(format_code)?;
    if rings.len() < layout.ring_count {
        return None;
    }
    let (_, mask_id, _) = decode_field18(&rings[1])?;
    Some(build_ring_candidate(rings, format_code, mask_id, layout))
}

fn build_ring_candidate(
    rings: &[[u8; RING_MODULES]],
    format_code: usize,
    mask_id: usize,
    layout: &DataLayout,
) -> RingCandidate {
    RingCandidate {
        format_code,
        mask_id,
        payload: unpack_payload(rings, mask_id, layout),
    }
}

/// 先虚拟读取方向相关的格式/参数字段；只有校验通过后才复制数据环。
fn decode_oriented_rings(
    rings: &[[u8; RING_MODULES]],
    rotation: usize,
    reverse: bool,
) -> Option<RingCandidate> {
    if rings.len() < 2 {
        return None;
    }

    let (format_code, _) = decode_format_oriented(&rings[0], rotation, reverse)?;
    #[cfg(test)]
    DY_SEARCH_WORK.with(|cell| {
        let mut work = cell.get();
        work.format_matches += 1;
        cell.set(work);
    });
    let layout = layout_for_format(format_code)?;
    if rings.len() < layout.ring_count {
        return None;
    }

    let (_, mask_id, _) = decode_field18_oriented(&rings[1], rotation, reverse)?;
    #[cfg(test)]
    DY_SEARCH_WORK.with(|cell| {
        let mut work = cell.get();
        work.field_matches += 1;
        cell.set(work);
    });

    let mut oriented = [[0u8; RING_MODULES]; MAX_RINGS];
    for index in 0..layout.ring_count {
        oriented[index] = reindex_ring(&rings[index], rotation, reverse);
    }
    #[cfg(test)]
    DY_SEARCH_WORK.with(|cell| {
        let mut work = cell.get();
        work.payload_candidates += 1;
        cell.set(work);
    });
    Some(build_ring_candidate(
        &oriented[..layout.ring_count],
        format_code,
        mask_id,
        layout,
    ))
}
struct CandidateDecode {
    text: String,
    errors: usize,
}

/// 按格式码尝试所有 RS 布局，并解析 QR 位流。
fn decode_candidate(candidate: &RingCandidate) -> Option<CandidateDecode> {
    for descriptor in rs_layouts(candidate.format_code) {
        if descriptor_total(descriptor) > candidate.payload.len() {
            continue;
        }
        let Some((message, errors)) = correct_payload(&candidate.payload, descriptor) else {
            continue;
        };
        let Ok(text) = parse_qr_bitstream(&message) else {
            continue;
        };
        if text.is_empty() {
            continue;
        }
        return Some(CandidateDecode { text, errors });
    }
    None
}

/// 确认的 QR 框若只在每条边留下窄于最小实测可解码尺寸的区域，
/// 全图放大既无法补回源图细节，也不会有完整抖音码可供定位；保留一次原图检查即可。
pub(crate) fn exclusion_leaves_only_narrow_borders(
    gray: &GrayImage,
    excluded: &[(f64, f64, f64, f64)],
) -> bool {
    // 外环有 120 个模块；一像素/模块对应的圆直径约 38px，向上取整留 40px。
    const MIN_DOUYIN_SOURCE_SIDE: f64 = 40.0;
    let (width, height) = gray.dimensions();

    excluded.iter().any(|&(left, top, right, bottom)| {
        left.max(0.0) < MIN_DOUYIN_SOURCE_SIDE
            && top.max(0.0) < MIN_DOUYIN_SOURCE_SIDE
            && (width as f64 - right).max(0.0) < MIN_DOUYIN_SOURCE_SIDE
            && (height as f64 - bottom).max(0.0) < MIN_DOUYIN_SOURCE_SIDE
    })
}
/// 抖音码的解码结果与位置。
pub struct DyDecode {
    pub text: String,
    /// 码心在原图中的坐标。
    pub center: (f64, f64),
    /// 覆盖数据环的半径（含少量留白）。
    pub radius: f64,
    /// 定位点（原图坐标）。
    ///
    /// 作品分享码是中心圆盘的圆心；名片码是三个圆形定位标记的中心。
    pub points: Vec<(f64, f64)>,
}

/// 解码时排除已确认的标准二维码区域，避免把标准码的定位图案当作圆码候选。
pub fn decode_gray_all_detailed_excluding(
    gray: &GrayImage,
    excluded: &[(f64, f64, f64, f64)],
) -> Vec<DyDecode> {
    let min_side = gray.width().min(gray.height());
    if exclusion_leaves_only_narrow_borders(gray, excluded) {
        return decode_gray_impl_all(gray, excluded);
    }

    if min_side < 320 {
        let decoded = decode_gray_upscaled_all(gray, 2, excluded);
        if !decoded.is_empty() {
            return decoded;
        }
        let decoded = decode_gray_upscaled_all(gray, 4, excluded);
        if !decoded.is_empty() {
            return decoded;
        }
    }

    let decoded = decode_gray_impl_all(gray, excluded);
    if !decoded.is_empty() {
        return decoded;
    }

    if min_side < 640 {
        let decoded = decode_gray_upscaled_all(gray, 2, excluded);
        if !decoded.is_empty() {
            return decoded;
        }
        return decode_gray_upscaled_all(gray, 4, excluded);
    }

    Vec::new()
}
/// 保留测试中的单结果调用，返回定位器顺序中的首个抖音码。
#[cfg(test)]
pub fn decode_gray_detailed(gray: &GrayImage) -> Option<DyDecode> {
    decode_gray_all_detailed_excluding(gray, &[])
        .into_iter()
        .next()
}

/// 放大图片后解码，并把所有圆心/半径换算回原图坐标。
fn decode_gray_upscaled_all(
    gray: &GrayImage,
    factor: u32,
    excluded: &[(f64, f64, f64, f64)],
) -> Vec<DyDecode> {
    let upscaled = image::imageops::resize(
        gray,
        gray.width() * factor,
        gray.height() * factor,
        image::imageops::FilterType::Lanczos3,
    );
    #[cfg(test)]
    DY_SEARCH_WORK.with(|cell| {
        let mut work = cell.get();
        work.full_frame_upscales += 1;
        work.upscaled_pixels += (upscaled.width() * upscaled.height()) as usize;
        cell.set(work);
    });
    let factor_f64 = factor as f64;
    let scaled_excluded = excluded
        .iter()
        .map(|&(left, top, right, bottom)| {
            (
                left * factor_f64,
                top * factor_f64,
                right * factor_f64,
                bottom * factor_f64,
            )
        })
        .collect::<Vec<_>>();

    decode_gray_impl_all(&upscaled, &scaled_excluded)
        .into_iter()
        .map(|mut decoded| {
            decoded.center = (decoded.center.0 / factor_f64, decoded.center.1 / factor_f64);
            decoded.radius /= factor_f64;
            decoded.points = decoded
                .points
                .iter()
                .map(|&(x, y)| (x / factor_f64, y / factor_f64))
                .collect();
            decoded
        })
        .collect()
}

fn mask_excluded_regions(gray: &GrayImage, excluded: &[(f64, f64, f64, f64)]) -> GrayImage {
    let (width, height) = gray.dimensions();
    let mut masked = gray.clone();
    let pixels = masked.as_mut();

    for &(left, top, right, bottom) in excluded {
        let left = left.floor().clamp(0.0, width as f64) as u32;
        let top = top.floor().clamp(0.0, height as f64) as u32;
        let right = right.ceil().clamp(0.0, width as f64) as u32;
        let bottom = bottom.ceil().clamp(0.0, height as f64) as u32;

        for y in top..bottom {
            let start = (y * width + left) as usize;
            let end = (y * width + right) as usize;
            pixels[start..end].fill(128);
        }
    }

    masked
}
fn decode_gray_impl_all(gray: &GrayImage, excluded: &[(f64, f64, f64, f64)]) -> Vec<DyDecode> {
    #[cfg(test)]
    DY_DECODE_PASSES.with(|passes| passes.set(passes.get() + 1));
    let masked;
    let search_gray = if excluded.is_empty() {
        gray
    } else {
        masked = mask_excluded_regions(gray, excluded);
        &masked
    };
    let candidates = locator_candidates(search_gray);
    #[cfg(test)]
    DY_SEARCH_WORK.with(|cell| {
        let mut work = cell.get();
        work.locator_candidates += candidates.len();
        cell.set(work);
    });
    let locators = candidates.into_iter().filter(|locator| {
        !excluded.iter().any(|&(left, top, right, bottom)| {
            locator.center.0 >= left
                && locator.center.0 <= right
                && locator.center.1 >= top
                && locator.center.1 <= bottom
        })
    });
    let mut decoded = Vec::new();

    for locator in locators {
        let scales = scale_grid(locator.scale_base, locator.steps, locator.span);
        let (hit, best) = search_scales(gray, locator.center, &scales);

        if let Some((text, scale)) = hit {
            decoded.push(DyDecode {
                text,
                center: locator.center,
                radius: RING_RADII_5[0] * scale * 1.08,
                points: locator.points.clone(),
            });
            continue;
        }

        if let Some((text, scale)) = search_locator_upscaled(gray, &locator) {
            decoded.push(DyDecode {
                text,
                center: locator.center,
                radius: RING_RADII_5[0] * scale * 1.08,
                points: locator.points.clone(),
            });
            continue;
        }

        if let Some((_, text, scale)) = best {
            decoded.push(DyDecode {
                text,
                center: locator.center,
                radius: RING_RADII_5[0] * scale * 1.08,
                points: locator.points.clone(),
            });
        }
    }

    decoded
}
/// 在一组尺度上搜索：返回零错误命中，以及纠错数最少的候选。
fn search_scales(
    gray: &GrayImage,
    center: (f64, f64),
    scales: &[f64],
) -> (Option<(String, f64)>, Option<(usize, String, f64)>) {
    let mut best: Option<(usize, String, f64)> = None;

    for &scale in scales {
        #[cfg(test)]
        DY_SEARCH_WORK.with(|cell| {
            let mut work = cell.get();
            work.scale_samples += 1;
            cell.set(work);
        });
        let rings = sample_rings(gray, center.0, center.1, scale);
        for reverse in [false, true] {
            for rotation in 0..RING_MODULES {
                #[cfg(test)]
                DY_SEARCH_WORK.with(|cell| {
                    let mut work = cell.get();
                    work.orientation_hypotheses += 1;
                    cell.set(work);
                });
                let Some(candidate) = decode_oriented_rings(&rings, rotation, reverse) else {
                    continue;
                };
                let Some(decoded) = decode_candidate(&candidate) else {
                    continue;
                };
                if decoded.errors == 0 {
                    return (Some((decoded.text, scale)), best);
                }
                if best
                    .as_ref()
                    .is_none_or(|(errors, _, _)| decoded.errors < *errors)
                {
                    best = Some((decoded.errors, decoded.text, scale));
                }
            }
        }
    }

    (None, best)
}

/// 放大码心附近的区域后重新搜索。
///
/// 只截取环覆盖范围（含留白），因此即使整张截图很大，代价也只跟码的
/// 像素尺寸有关。估计尺寸已经很大的码不需要放大，直接跳过。
fn search_locator_upscaled(gray: &GrayImage, locator: &Locator) -> Option<(String, f64)> {
    const MAX_REGION_SIDE: f64 = 640.0;

    let margin = RING_RADII_5[0] * locator.scale_base * (1.0 + locator.span) * 1.2;
    let side = margin * 2.0;
    if !(32.0..=MAX_REGION_SIDE).contains(&side) {
        return None;
    }

    let (width, height) = gray.dimensions();
    let left = (locator.center.0 - margin).floor().max(0.0);
    let top = (locator.center.1 - margin).floor().max(0.0);
    let right = (locator.center.0 + margin).ceil().min(width as f64);
    let bottom = (locator.center.1 + margin).ceil().min(height as f64);
    if right - left < 24.0 || bottom - top < 24.0 {
        return None;
    }

    let crop = image::imageops::crop_imm(
        gray,
        left as u32,
        top as u32,
        (right - left) as u32,
        (bottom - top) as u32,
    )
    .to_image();

    for factor in [2u32, 4u32] {
        let upscaled = image::imageops::resize(
            &crop,
            crop.width() * factor,
            crop.height() * factor,
            image::imageops::FilterType::Lanczos3,
        );
        #[cfg(test)]
        DY_SEARCH_WORK.with(|cell| {
            let mut work = cell.get();
            work.upscaled_pixels += (upscaled.width() * upscaled.height()) as usize;
            cell.set(work);
        });
        let center = (
            (locator.center.0 - left) * factor as f64,
            (locator.center.1 - top) * factor as f64,
        );
        // 放大后模块更清晰，用更细的尺度网格提高命中率。
        let steps = locator.steps.max(17);
        let scales = scale_grid(locator.scale_base * factor as f64, steps, locator.span);
        let (hit, _) = search_scales(&upscaled, center, &scales);
        if let Some((text, scale)) = hit {
            return Some((text, scale / factor as f64));
        }
    }

    None
}
#[cfg(test)]
mod tests {
    use super::*;
    use crate::dy::encoder::{encode_text, EncodeOptions};
    use crate::dy::layout::{
        bits_to_int, data_valid_masks, layout_for_format, mask_predicate, scrambled_positions,
        CW18, FIELD18_FALLBACK_XOR, FORMAT_CODEWORDS, FORMAT_XOR, RING_MODULES, STRUCT_BITS,
    };

    /// 按编码器的规则手工搭出一组环，验证解码链路本身。
    fn synthetic_rings(text: &str, format_code: usize, param: usize) -> Vec<[u8; RING_MODULES]> {
        let encoded = encode_text(
            text,
            EncodeOptions {
                format_code: Some(format_code),
                param,
                field_xor: true,
            },
        )
        .expect("encodable");
        let layout = layout_for_format(format_code).expect("layout");
        let mask_id = param & 0x0f;

        let mut rings = STRUCT_BITS[..layout.ring_count].to_vec();
        let value15 = FORMAT_CODEWORDS[format_code - 1] ^ FORMAT_XOR;
        for (i, &pos) in layout.format_positions.iter().enumerate() {
            rings[0][pos] = ((value15 >> (layout.format_positions.len() - 1 - i)) & 1) as u8;
        }
        let value18 = CW18[param] ^ FIELD18_FALLBACK_XOR;
        for (i, &pos) in layout.field_positions.iter().enumerate() {
            rings[1][pos] = ((value18 >> (layout.field_positions.len() - 1 - i)) & 1) as u8;
        }

        let payload = &encoded.payload;
        let mut index = 0usize;
        for (ring, w) in scrambled_positions(mask_id, layout.ring_count, layout.modules_per_ring) {
            if layout.masks[ring][w] == 0 {
                continue;
            }
            let bit = if index < payload.len() * 8 {
                (payload[index / 8] >> (7 - index % 8)) & 1
            } else {
                0
            };
            index += 1;
            rings[ring][w] = if mask_predicate(mask_id, w) == 0 {
                bit ^ 1
            } else {
                bit
            };
        }
        rings
    }

    #[test]
    fn rejects_bad_orientation_before_reindexing_all_data_rings() {
        let image = GrayImage::from_pixel(320, 320, image::Luma([255]));
        reset_reindexed_modules();

        let _ = search_scales(&image, (160.0, 160.0), &[1.0]);

        assert_eq!(
            reindexed_modules(),
            0,
            "invalid orientations must be rejected before copying ring modules"
        );
    }

    #[test]
    fn oriented_decode_reuses_the_format_and_field_prefilter_result() {
        let rings = synthetic_rings("https://bing.com", 5, 20);
        reset_decode_rings_calls();

        let candidate = decode_oriented_rings(&rings, 0, false).expect("valid orientation");

        assert_eq!(candidate.format_code, 5);
        assert_eq!(
            decode_rings_calls(),
            0,
            "prefiltered fields should not be decoded again"
        );
    }

    #[test]
    fn orientation_prefilter_matches_exhaustive_reindex_for_all_rotations() {
        let five_ring_text = "x".repeat(51);
        let cases = [
            ("hello", 4usize),
            ("https://bing.com", 5usize),
            (five_ring_text.as_str(), 6usize),
        ];

        for (text, format_code) in cases {
            let rings = synthetic_rings(text, format_code, 20);
            for reverse in [false, true] {
                for rotation in 0..RING_MODULES {
                    let exhaustive =
                        decode_rings(&reindex_rings(&rings, rotation, reverse)).map(|candidate| {
                            (candidate.format_code, candidate.mask_id, candidate.payload)
                        });
                    let prefiltered =
                        decode_oriented_rings(&rings, rotation, reverse).map(|candidate| {
                            (candidate.format_code, candidate.mask_id, candidate.payload)
                        });
                    assert_eq!(
                        prefiltered, exhaustive,
                        "rotation={rotation}, reverse={reverse}, format={format_code}"
                    );
                }
            }
        }
    }
    #[test]
    fn decodes_synthetic_four_ring_code() {
        let rings = synthetic_rings("https://bing.com", 5, 20);
        let candidate = decode_rings(&rings).expect("rings decode");
        assert_eq!(candidate.format_code, 5);
        assert_eq!(candidate.mask_id, 4);
        let decoded = decode_candidate(&candidate).expect("candidate decode");
        assert_eq!(decoded.text, "https://bing.com");
        assert_eq!(decoded.errors, 0);
        let layout = data_valid_masks();
        let value18 = CW18[20] ^ FIELD18_FALLBACK_XOR;
        assert_eq!(bits_to_int(&rings[1], &layout.field_positions), value18);
    }

    #[test]
    fn decodes_synthetic_five_ring_code() {
        let text = "x".repeat(51);
        let rings = synthetic_rings(&text, 6, 20);
        assert_eq!(rings.len(), 5);
        let candidate = decode_rings(&rings).expect("rings decode");
        assert_eq!(candidate.format_code, 6);
        assert_eq!(candidate.payload.len(), 67);
        let decoded = decode_candidate(&candidate).expect("candidate decode");
        assert_eq!(decoded.text, text);
        assert_eq!(decoded.errors, 0);
    }
}
