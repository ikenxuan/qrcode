//! 在图片中定位抖音码，并采样四条数据环。
//!
//! 支持两种版式：
//!
//! - 作品分享码：中心实心暗圆盘提供几何锚点；
//! - 个人名片码：中心是白色圆盘和头像，周围有三个圆形定位标记，
//!   分别位于 45/135/225 度方向。三个标记的外心即码心，
//!   它们到码心的平均距离用于计算尺度。

#[cfg(test)]
use std::cell::Cell;
use std::cmp::Ordering;
use std::collections::VecDeque;
use std::sync::OnceLock;

#[cfg(test)]
thread_local! {
    static COMPONENT_PIXELS_VISITED: Cell<usize> = const { Cell::new(0) };
    static RING_ANGLE_CALCULATIONS: Cell<usize> = const { Cell::new(0) };
}

#[cfg(test)]
pub(crate) fn reset_component_pixels_visited() {
    COMPONENT_PIXELS_VISITED.with(|visited| visited.set(0));
}

#[cfg(test)]
pub(crate) fn component_pixels_visited() -> usize {
    COMPONENT_PIXELS_VISITED.with(Cell::get)
}

#[cfg(test)]
fn reset_ring_angle_calculations() {
    RING_ANGLE_CALCULATIONS.with(|count| count.set(0));
}

#[cfg(test)]
fn ring_angle_calculations() -> usize {
    RING_ANGLE_CALCULATIONS.with(Cell::get)
}

use image::GrayImage;

use super::layout::{DISK_RADIUS, DISK_RADIUS_5, MAX_RINGS, RING_MODULES, RING_RADII_5};

/// 码心到定位圆环中心的距离（设计单位）。
pub const FINDER_DISTANCE: f64 = 100.0;

/// 四环与五环中心圆盘半径的中点。
///
/// 解码器在读到格式码之前不知道是四环还是五环，用这个中点做尺度基准、
/// 再把搜索范围放宽到 ±8%，就能同时覆盖两种圆盘半径。
const DISK_SCALE_BASE: f64 = (DISK_RADIUS + DISK_RADIUS_5) / 2.0;

/// 名片码白色圆盘的设计半径（兜底尺度锚点）。
pub const BRIGHT_DISK_RADIUS: f64 = 121.0;

/// 定位器给出的一个中心/尺度假设。
#[derive(Clone, Debug)]
pub struct Locator {
    pub center: (f64, f64),
    pub scale_base: f64,
    pub span: f64,
    pub steps: usize,
    /// 该定位器对应的定位点（原图坐标）。
    ///
    /// 作品分享码只有中心圆盘这一个锚点；名片码是三个圆形定位标记的中心。
    pub points: Vec<(f64, f64)>,
}

#[derive(Clone, Copy, Debug, Default)]
pub struct ComponentStats {
    pub x: i64,
    pub y: i64,
    pub width: i64,
    pub height: i64,
    pub area: u64,
    pub cx: f64,
    pub cy: f64,
}

/// 对二值掩码做 8 连通域标记，返回每个连通域的统计信息。
fn connected_components(binary: &[u8], width: usize, height: usize) -> Vec<ComponentStats> {
    let mut labels = vec![0i32; width * height];
    let mut stats = vec![ComponentStats::default()];
    let mut queue: VecDeque<u32> = VecDeque::new();
    let mut label = 0i32;
    #[cfg(test)]
    let mut visited_pixels = 0usize;

    for start in 0..binary.len() {
        if binary[start] == 0 || labels[start] != 0 {
            continue;
        }
        label += 1;
        queue.clear();
        queue.push_back(start as u32);
        labels[start] = label;

        let mut min_x = width as i64;
        let mut min_y = height as i64;
        let mut max_x = -1i64;
        let mut max_y = -1i64;
        let mut area = 0u64;
        let mut sum_x = 0i128;
        let mut sum_y = 0i128;

        while let Some(index) = queue.pop_front() {
            let index = index as usize;
            let x = (index % width) as i64;
            let y = (index / width) as i64;
            #[cfg(test)]
            {
                visited_pixels += 1;
            }
            area += 1;
            sum_x += x as i128;
            sum_y += y as i128;
            min_x = min_x.min(x);
            max_x = max_x.max(x);
            min_y = min_y.min(y);
            max_y = max_y.max(y);

            for dy in -1i64..=1 {
                let ny = y + dy;
                if ny < 0 || ny >= height as i64 {
                    continue;
                }
                for dx in -1i64..=1 {
                    if dx == 0 && dy == 0 {
                        continue;
                    }
                    let nx = x + dx;
                    if nx < 0 || nx >= width as i64 {
                        continue;
                    }
                    let nindex = ny as usize * width + nx as usize;
                    if binary[nindex] != 0 && labels[nindex] == 0 {
                        labels[nindex] = label;
                        queue.push_back(nindex as u32);
                    }
                }
            }
        }

        stats.push(ComponentStats {
            x: min_x,
            y: min_y,
            width: max_x - min_x + 1,
            height: max_y - min_y + 1,
            area,
            cx: sum_x as f64 / area as f64,
            cy: sum_y as f64 / area as f64,
        });
    }

    #[cfg(test)]
    COMPONENT_PIXELS_VISITED.with(|total| total.set(total.get() + visited_pixels));
    stats
}

/// 按谓词把灰度图转换成 0/1 掩码。
fn threshold_mask(gray: &GrayImage, predicate: impl Fn(u8) -> bool) -> Vec<u8> {
    gray.as_raw()
        .iter()
        .map(|&value| u8::from(predicate(value)))
        .collect()
}

/// 返回不接触图片边界、面积最大的连通域；没有时返回 `None`。
fn largest_non_border_component(
    stats: &[ComponentStats],
    width: usize,
    height: usize,
) -> Option<ComponentStats> {
    let mut best: Option<ComponentStats> = None;
    for stat in stats.iter().skip(1) {
        if stat.x <= 1
            || stat.y <= 1
            || stat.x + stat.width >= width as i64 - 1
            || stat.y + stat.height >= height as i64 - 1
        {
            continue;
        }
        if best.as_ref().is_none_or(|current| stat.area > current.area) {
            best = Some(*stat);
        }
    }
    best
}

/// 收集图中所有近似圆形的名片码白色圆盘，按圆度排序。
fn bright_disk_candidates(
    stats: &[ComponentStats],
    width: u32,
    height: u32,
) -> Vec<ComponentStats> {
    const MIN_SIDE: i64 = 16;
    let mut scored = Vec::new();

    for stat in stats.iter().skip(1) {
        if stat.width < MIN_SIDE || stat.height < MIN_SIDE {
            continue;
        }
        if stat.x <= 1
            || stat.y <= 1
            || stat.x + stat.width >= width as i64 - 1
            || stat.y + stat.height >= height as i64 - 1
        {
            continue;
        }
        let aspect = stat.width as f64 / stat.height as f64;
        if !(0.75..=1.33).contains(&aspect) {
            continue;
        }
        let fill = stat.area as f64 / (stat.width * stat.height) as f64;
        if !(0.55..=0.95).contains(&fill) {
            continue;
        }
        let score = (fill - std::f64::consts::FRAC_PI_4).abs() + (aspect - 1.0).abs() * 0.5;
        scored.push((score, *stat));
    }

    scored.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap_or(Ordering::Equal));
    scored.into_iter().map(|(_, stat)| stat).collect()
}

/// 求三个点的外心；三点共线时返回 `None`。
pub fn circumcenter(points: &[(f64, f64); 3]) -> Option<(f64, f64)> {
    let [(x1, y1), (x2, y2), (x3, y3)] = *points;
    let d = 2.0 * (x1 * (y2 - y3) + x2 * (y3 - y1) + x3 * (y1 - y2));
    if d.abs() < 1e-9 {
        return None;
    }
    let ux = ((x1 * x1 + y1 * y1) * (y2 - y3)
        + (x2 * x2 + y2 * y2) * (y3 - y1)
        + (x3 * x3 + y3 * y3) * (y1 - y2))
        / d;
    let uy = ((x1 * x1 + y1 * y1) * (x3 - x2)
        + (x2 * x2 + y2 * y2) * (x1 - x3)
        + (x3 * x3 + y3 * y3) * (x2 - x1))
        / d;
    Some((ux, uy))
}

#[derive(Clone, Copy, Debug)]
struct FinderCandidate {
    area: u64,
    dist: f64,
    x: f64,
    y: f64,
}

pub struct FinderResult {
    pub center: (f64, f64),
    pub distance: f64,
    /// 三个圆形定位标记的中心（原图坐标）。
    pub points: [(f64, f64); 3],
}

/// 找到名片码的三个圆形定位标记，返回外心与平均距离。
fn find_finders_from_stats(
    stats: &[ComponentStats],
    center: (f64, f64),
    radius: f64,
) -> Option<FinderResult> {
    let (cx, cy) = center;
    let mut candidates: Vec<FinderCandidate> = Vec::new();

    for stat in stats.iter().skip(1) {
        let longest = stat.width.max(stat.height) as f64;
        if !(0.05 * radius <= longest && longest <= 0.32 * radius) {
            continue;
        }
        if stat.height == 0 {
            continue;
        }
        let aspect = stat.width as f64 / stat.height as f64;
        if !(0.6 <= aspect && aspect <= 1.6) {
            continue;
        }
        let fill = stat.area as f64 / (stat.width * stat.height) as f64;
        if !(0.25 <= fill && fill <= 0.8) {
            continue;
        }
        let dist = (stat.cx - cx).hypot(stat.cy - cy);
        if !(0.6 * radius <= dist && dist <= 0.95 * radius) {
            continue;
        }
        candidates.push(FinderCandidate {
            area: stat.area,
            dist,
            x: stat.cx,
            y: stat.cy,
        });
    }

    if candidates.len() < 3 {
        return None;
    }
    candidates.sort_by(|a, b| {
        b.area
            .cmp(&a.area)
            .then_with(|| b.dist.partial_cmp(&a.dist).unwrap_or(Ordering::Equal))
            .then_with(|| b.x.partial_cmp(&a.x).unwrap_or(Ordering::Equal))
            .then_with(|| b.y.partial_cmp(&a.y).unwrap_or(Ordering::Equal))
    });

    let top = &candidates[..candidates.len().min(8)];
    let mut best: Option<(u64, (f64, f64), f64, [(f64, f64); 3])> = None;

    for i in 0..top.len() {
        for j in (i + 1)..top.len() {
            for k in (j + 1)..top.len() {
                let trio = [top[i], top[j], top[k]];
                let max_distance = trio
                    .iter()
                    .map(|item| item.dist)
                    .fold(f64::NEG_INFINITY, f64::max);
                let min_distance = trio
                    .iter()
                    .map(|item| item.dist)
                    .fold(f64::INFINITY, f64::min);
                if max_distance / min_distance > 1.05 {
                    continue;
                }
                let points = [
                    (trio[0].x, trio[0].y),
                    (trio[1].x, trio[1].y),
                    (trio[2].x, trio[2].y),
                ];
                let Some(cc) = circumcenter(&points) else {
                    continue;
                };
                if (cc.0 - cx).hypot(cc.1 - cy) > 0.1 * radius {
                    continue;
                }
                let mut angles = [
                    (points[0].1 - cc.1).atan2(points[0].0 - cc.0),
                    (points[1].1 - cc.1).atan2(points[1].0 - cc.0),
                    (points[2].1 - cc.1).atan2(points[2].0 - cc.0),
                ];
                angles.sort_by(|a, b| a.partial_cmp(b).unwrap_or(Ordering::Equal));
                let tau = std::f64::consts::TAU;
                let gaps = [
                    (angles[1] - angles[0]).rem_euclid(tau),
                    (angles[2] - angles[1]).rem_euclid(tau),
                    (angles[0] + tau - angles[2]).rem_euclid(tau),
                ];
                if gaps.iter().copied().fold(f64::INFINITY, f64::min)
                    < (40.0 * std::f64::consts::PI) / 180.0
                {
                    continue;
                }
                let score = trio.iter().map(|item| item.area).sum::<u64>();
                if best.as_ref().is_none_or(|current| score > current.0) {
                    let distance = trio.iter().map(|item| item.dist).sum::<f64>() / 3.0;
                    best = Some((score, cc, distance, points));
                }
            }
        }
    }

    let (_, center, distance, points) = best?;
    Some(FinderResult {
        center,
        distance,
        points,
    })
}

/// 不依赖中心圆盘，在整张图中枚举多个名片码的定位圆环组合。
///
/// 每轮选取评分最高的有效三点组合并移除其定位点，再继续查找不重叠的
/// 组合。这样多个中心被替换的名片码不会共享一个全局最佳组合。
#[cfg(test)]
pub fn find_finders_global(gray: &GrayImage) -> Vec<FinderResult> {
    let (width, height) = gray.dimensions();
    let dark = threshold_mask(gray, |value| value < 128);
    let stats = connected_components(&dark, width as usize, height as usize);
    find_finders_global_from_stats(gray, &stats)
}

fn find_finders_global_from_stats(gray: &GrayImage, stats: &[ComponentStats]) -> Vec<FinderResult> {
    let (width, height) = gray.dimensions();
    let min_side = width.min(height) as f64;
    let mut candidates: Vec<FinderCandidate> = Vec::new();

    for stat in stats.iter().skip(1) {
        if stat.x <= 1
            || stat.y <= 1
            || stat.x + stat.width >= width as i64 - 1
            || stat.y + stat.height >= height as i64 - 1
        {
            continue;
        }
        let longest = stat.width.max(stat.height) as f64;
        // 定位圆环外径约 22 个设计单位。下限用绝对值，避免大截图里
        // 几十像素的定位环被“整图比例”过滤掉；上限仍按比例排除外框。
        if !(6.0 <= longest && longest <= 0.25 * min_side) {
            continue;
        }
        if stat.height == 0 {
            continue;
        }
        let aspect = stat.width as f64 / stat.height as f64;
        if !(0.75..=1.33).contains(&aspect) {
            continue;
        }
        let fill = stat.area as f64 / (stat.width * stat.height) as f64;
        // 常规圆环维持原来的筛选条件。只有确实带有亮色内孔的候选，
        // 才放行填充率约 0.20 的细菱形框和约 0.66 的粗方框，
        // 避免把数据短弧大量纳入三点组合搜索。
        if !(0.3..=0.62).contains(&fill) {
            if !(0.18..=0.70).contains(&fill) {
                continue;
            }
            let moat_radius = stat.width.min(stat.height) as f64 * 0.26;
            let bright_samples = (0..16)
                .filter(|index| {
                    let angle = *index as f64 * std::f64::consts::TAU / 16.0;
                    sample_bilinear(
                        gray,
                        stat.cx + moat_radius * angle.cos(),
                        stat.cy + moat_radius * angle.sin(),
                    ) > 170.0
                })
                .count();
            if bright_samples < 13 {
                continue;
            }
        }
        candidates.push(FinderCandidate {
            area: stat.area,
            dist: 0.0,
            x: stat.cx,
            y: stat.cy,
        });
    }

    if candidates.len() < 3 {
        return Vec::new();
    }

    candidates.sort_by(|a, b| {
        b.area
            .cmp(&a.area)
            .then_with(|| a.x.partial_cmp(&b.x).unwrap_or(Ordering::Equal))
            .then_with(|| a.y.partial_cmp(&b.y).unwrap_or(Ordering::Equal))
    });

    let mut remaining = candidates;
    let mut results: Vec<FinderResult> = Vec::new();
    loop {
        let top = &remaining[..remaining.len().min(12)];
        let mut best: Option<(u64, [usize; 3], (f64, f64), f64, [(f64, f64); 3])> = None;

        for i in 0..top.len() {
            for j in (i + 1)..top.len() {
                for k in (j + 1)..top.len() {
                    let trio = [top[i], top[j], top[k]];
                    let area_min = trio.iter().map(|item| item.area).min().unwrap_or(0);
                    let area_max = trio.iter().map(|item| item.area).max().unwrap_or(0);
                    if area_min == 0 || area_max > area_min * 2 {
                        continue;
                    }
                    let points = [
                        (trio[0].x, trio[0].y),
                        (trio[1].x, trio[1].y),
                        (trio[2].x, trio[2].y),
                    ];
                    let Some(center) = circumcenter(&points) else {
                        continue;
                    };
                    if center.0 < 0.0
                        || center.1 < 0.0
                        || center.0 > width as f64
                        || center.1 > height as f64
                    {
                        continue;
                    }
                    let distances = [
                        (points[0].0 - center.0).hypot(points[0].1 - center.1),
                        (points[1].0 - center.0).hypot(points[1].1 - center.1),
                        (points[2].0 - center.0).hypot(points[2].1 - center.1),
                    ];
                    let distance_max = distances.iter().copied().fold(f64::NEG_INFINITY, f64::max);
                    let distance_min = distances.iter().copied().fold(f64::INFINITY, f64::min);
                    if distance_min <= 0.0 || distance_max / distance_min > 1.08 {
                        continue;
                    }

                    let mut angles = [
                        (points[0].1 - center.1).atan2(points[0].0 - center.0),
                        (points[1].1 - center.1).atan2(points[1].0 - center.0),
                        (points[2].1 - center.1).atan2(points[2].0 - center.0),
                    ];
                    angles.sort_by(|a, b| a.partial_cmp(b).unwrap_or(Ordering::Equal));
                    let tau = std::f64::consts::TAU;
                    let mut gaps = [
                        (angles[1] - angles[0]).rem_euclid(tau),
                        (angles[2] - angles[1]).rem_euclid(tau),
                        (angles[0] + tau - angles[2]).rem_euclid(tau),
                    ];
                    // 三个定位环在 45° / 135° / 225°，圆周间隔应接近 90°、90°、180°。
                    gaps.sort_by(|a, b| a.partial_cmp(b).unwrap_or(Ordering::Equal));
                    let quarter_turn = std::f64::consts::FRAC_PI_2;
                    let angle_tolerance = 12.0_f64.to_radians();
                    if (gaps[0] - quarter_turn).abs() > angle_tolerance
                        || (gaps[1] - quarter_turn).abs() > angle_tolerance
                        || (gaps[2] - 2.0 * quarter_turn).abs() > 2.0 * angle_tolerance
                    {
                        continue;
                    }

                    let distance = distances.iter().sum::<f64>() / 3.0;
                    let score = trio.iter().map(|item| item.area).sum::<u64>();
                    if best.as_ref().is_none_or(|current| score > current.0) {
                        best = Some((score, [i, j, k], center, distance, points));
                    }
                }
            }
        }

        let Some((_, indices, center, distance, points)) = best else {
            break;
        };
        let duplicate_center = results.iter().any(|existing| {
            (existing.center.0 - center.0).hypot(existing.center.1 - center.1)
                < existing.distance.min(distance) * 0.25
        });
        if !duplicate_center {
            results.push(FinderResult {
                center,
                distance,
                points,
            });
        }
        for index in indices.into_iter().rev() {
            remaining.remove(index);
        }
        if remaining.len() < 3 {
            break;
        }
    }

    results
}
/// 生成以基础尺度为中心的均匀搜索网格。
pub fn scale_grid(base: f64, steps: usize, span: f64) -> Vec<f64> {
    if steps <= 1 {
        return vec![base];
    }
    (0..steps)
        .map(|i| {
            let offset = -span + (2.0 * span * i as f64) / (steps - 1) as f64;
            base * (1.0 + offset)
        })
        .collect()
}
/// 收集图中所有近似实心圆形的暗色连通域，按圆度排序。
fn dark_disk_candidates(stats: &[ComponentStats], width: u32, height: u32) -> Vec<ComponentStats> {
    const MIN_SIDE: i64 = 16;
    let mut scored: Vec<(f64, ComponentStats)> = Vec::new();

    for stat in stats.iter().skip(1) {
        if stat.width < MIN_SIDE || stat.height < MIN_SIDE {
            continue;
        }
        if stat.x <= 1
            || stat.y <= 1
            || stat.x + stat.width >= width as i64 - 1
            || stat.y + stat.height >= height as i64 - 1
        {
            continue;
        }
        let aspect = stat.width as f64 / stat.height as f64;
        if !(0.75..=1.33).contains(&aspect) {
            continue;
        }
        let fill = stat.area as f64 / (stat.width * stat.height) as f64;
        if !(0.55..=0.9).contains(&fill) {
            continue;
        }
        let score = (fill - std::f64::consts::FRAC_PI_4).abs() + (aspect - 1.0).abs() * 0.5;
        scored.push((score, *stat));
    }

    scored.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap_or(Ordering::Equal));
    scored.into_iter().map(|(_, stat)| stat).collect()
}

/// 返回中心/尺度假设，按可信度从高到低排列。
pub fn locator_candidates(gray: &GrayImage) -> Vec<Locator> {
    let (width, height) = gray.dimensions();
    let mut locators = Vec::new();

    // 这些候选策略共享相同的二值化和连通域统计。每种阈值只做一次
    // flood-fill，再把结果复用于中心圆盘、定位图案和全局定位器筛选。
    let dark = threshold_mask(gray, |value| value < 128);
    let dark_stats = connected_components(&dark, width as usize, height as usize);
    drop(dark);
    let largest = largest_non_border_component(&dark_stats, width as usize, height as usize);
    if let Some(found) = largest {
        let radius = (found.width + found.height) as f64 / 4.0;
        locators.push(Locator {
            center: (found.cx, found.cy),
            scale_base: radius / DISK_SCALE_BASE,
            span: 0.08,
            steps: 13,
            points: vec![(found.cx, found.cy)],
        });
    }

    let dark_disks = dark_disk_candidates(&dark_stats, width, height);
    for disk in dark_disks {
        if largest.is_some_and(|found| {
            (found.cx - disk.cx).hypot(found.cy - disk.cy) < 2.0
                && (found.width - disk.width).abs() <= 2
                && (found.height - disk.height).abs() <= 2
        }) {
            continue;
        }
        let radius = (disk.width + disk.height) as f64 / 4.0;
        locators.push(Locator {
            center: (disk.cx, disk.cy),
            scale_base: radius / DISK_SCALE_BASE,
            span: 0.08,
            steps: 13,
            points: vec![(disk.cx, disk.cy)],
        });
    }

    let bright = threshold_mask(gray, |value| value > 200);
    let bright_stats = connected_components(&bright, width as usize, height as usize);
    drop(bright);
    let bright_disks = bright_disk_candidates(&bright_stats, width, height);
    for disk in bright_disks {
        let center = (disk.cx, disk.cy);
        let radius = (disk.width + disk.height) as f64 / 4.0;
        if let Some(finders) = find_finders_from_stats(&dark_stats, center, radius) {
            locators.push(Locator {
                center: finders.center,
                scale_base: finders.distance / FINDER_DISTANCE,
                span: 0.05,
                steps: 21,
                points: finders.points.to_vec(),
            });
        }
        locators.push(Locator {
            center,
            scale_base: radius / BRIGHT_DISK_RADIUS,
            span: 0.05,
            steps: 21,
            points: vec![center],
        });
    }

    let global_finders = find_finders_global_from_stats(gray, &dark_stats);
    for finders in global_finders {
        let scale_base = finders.distance / FINDER_DISTANCE;
        let duplicate = locators.iter().any(|locator| {
            (locator.center.0 - finders.center.0).hypot(locator.center.1 - finders.center.1) < 2.0
                && (locator.scale_base - scale_base).abs() < 0.05 * scale_base
        });
        if !duplicate {
            locators.push(Locator {
                center: finders.center,
                scale_base,
                span: 0.05,
                steps: 21,
                points: finders.points.to_vec(),
            });
        }
    }

    locators
}
/// 带常量白色边界的双线性采样。
///
/// 与常见的图像重采样约定一致：越界像素按 255（白色）处理。
fn sample_bilinear(gray: &GrayImage, x: f64, y: f64) -> f64 {
    let (width, height) = gray.dimensions();
    let width = width as i64;
    let height = height as i64;
    let raw = gray.as_raw();

    let border_pixel = |px: i64, py: i64| -> f64 {
        if px < 0 || px >= width || py < 0 || py >= height {
            return 255.0;
        }
        raw[(py * width + px) as usize] as f64
    };

    let x0 = x.floor();
    let y0 = y.floor();
    let fx = x - x0;
    let fy = y - y0;
    let (x0, y0) = (x0 as i64, y0 as i64);
    let v00 = border_pixel(x0, y0);
    let v10 = border_pixel(x0 + 1, y0);
    let v01 = border_pixel(x0, y0 + 1);
    let v11 = border_pixel(x0 + 1, y0 + 1);
    v00 * (1.0 - fx) * (1.0 - fy) + v10 * fx * (1.0 - fy) + v01 * (1.0 - fx) * fy + v11 * fx * fy
}

/// 预计算每个圆周模块的单位方向，避免每个径向采样重复计算 sin/cos。
fn ring_directions() -> &'static [(f64, f64); RING_MODULES] {
    static DIRECTIONS: OnceLock<[(f64, f64); RING_MODULES]> = OnceLock::new();
    DIRECTIONS.get_or_init(|| {
        std::array::from_fn(|k| {
            #[cfg(test)]
            RING_ANGLE_CALCULATIONS.with(|count| count.set(count.get() + 1));
            let angle = ((k as f64 + 0.5) * 360.0 / RING_MODULES as f64).to_radians();
            (angle.cos(), angle.sin())
        })
    })
}

/// 在一条环上采样 `n` 个模块中心，返回各模块的平均灰度。
///
/// 每个模块沿半径方向在 `+/- radial_span` 像素内取 `radial_samples` 个点，
/// 求平均以抵消抗锯齿和轻微错位。是否判为暗由 `sample_rings` 统一决定。
fn sample_ring_averages(
    gray: &GrayImage,
    cx: f64,
    cy: f64,
    radius: f64,
    radial_span: f64,
    radial_samples: usize,
) -> [f64; RING_MODULES] {
    let directions = ring_directions();
    let mut sums = [0.0f64; RING_MODULES];
    for s in 0..radial_samples {
        let r = if radial_samples == 1 {
            radius
        } else {
            radius - radial_span + (2.0 * radial_span * s as f64) / (radial_samples - 1) as f64
        };
        for (k, sum) in sums.iter_mut().enumerate() {
            let (cosine, sine) = directions[k];
            let x = cx + r * cosine;
            let y = cy + r * sine;
            *sum += sample_bilinear(gray, x, y);
        }
    }

    let count = radial_samples as f64;
    std::array::from_fn(|index| sums[index] / count)
}

/// 按当前尺度采样数据环。
///
/// 固定采样五条环：四环版式会忽略多出的第五条，五环版式（格式码 6）
/// 则需要它。每条环的模块数由版本决定，版本 3 为 120。
///
/// 阈值不写死 128，而是对全部采样值做 Otsu 分割：不同配色（例如深玫红
/// 配浅粉）在灰度化后可能整体偏暗或偏亮，固定阈值会把大量模块判反。
pub fn sample_rings(
    gray: &GrayImage,
    cx: f64,
    cy: f64,
    scale: f64,
) -> [[u8; RING_MODULES]; MAX_RINGS] {
    let mut averages = [[0f64; RING_MODULES]; MAX_RINGS];
    for (ring, &ring_radius) in averages.iter_mut().zip(RING_RADII_5.iter()) {
        *ring = sample_ring_averages(gray, cx, cy, ring_radius * scale, 1.8, 7);
    }

    let threshold = otsu_threshold(&averages);
    let mut rings = [[0u8; RING_MODULES]; MAX_RINGS];
    for (ring, values) in rings.iter_mut().zip(averages.iter()) {
        for (module, &value) in ring.iter_mut().zip(values.iter()) {
            *module = u8::from(value < threshold);
        }
    }
    rings
}

/// 对环采样值做 Otsu 阈值分割；对比度不足时退回 128。
fn otsu_threshold(values: &[[f64; RING_MODULES]; MAX_RINGS]) -> f64 {
    let mut histogram = [0u32; 256];
    let mut total = 0u32;
    for value in values.iter().flatten() {
        histogram[value.round().clamp(0.0, 255.0) as usize] += 1;
        total += 1;
    }
    if total == 0 {
        return 128.0;
    }

    // 先看 10% / 90% 分位：几乎全暗或全亮时没有可分割的两类。
    let mut ordered = [0.0f64; MAX_RINGS * RING_MODULES];
    for (slot, value) in ordered.iter_mut().zip(values.iter().flatten()) {
        *slot = *value;
    }
    let low_index = ordered.len() / 10;
    let high_index = ordered.len() * 9 / 10;
    let low = {
        let (_, value, _) = ordered.select_nth_unstable_by(low_index, |a, b| {
            a.partial_cmp(b).unwrap_or(Ordering::Equal)
        });
        *value
    };
    let high = {
        let (_, value, _) = ordered[low_index + 1..]
            .select_nth_unstable_by(high_index - low_index - 1, |a, b| {
                a.partial_cmp(b).unwrap_or(Ordering::Equal)
            });
        *value
    };
    if high - low < 24.0 {
        return 128.0;
    }

    let sum_all: f64 = histogram
        .iter()
        .enumerate()
        .map(|(level, &count)| level as f64 * count as f64)
        .sum();
    let mut weight_dark = 0u32;
    let mut sum_dark = 0.0f64;
    let mut best_variance = -1.0f64;
    let mut threshold = 128.0f64;
    for (level, &count) in histogram.iter().enumerate() {
        weight_dark += count;
        if weight_dark == 0 {
            continue;
        }
        let weight_light = total - weight_dark;
        if weight_light == 0 {
            break;
        }
        sum_dark += level as f64 * count as f64;
        let mean_dark = sum_dark / weight_dark as f64;
        let mean_light = (sum_all - sum_dark) / weight_light as f64;
        let variance = weight_dark as f64 * weight_light as f64 * (mean_dark - mean_light).powi(2);
        if variance > best_variance {
            best_variance = variance;
            threshold = level as f64 + 0.5;
        }
    }
    threshold
}

#[cfg(test)]
mod tests {
    use image::{imageops, DynamicImage, GrayImage, Luma, Rgba, RgbaImage};

    use super::{find_finders_global, locator_candidates};
    use crate::scan_tests::dy_image_with_gray_center;

    #[test]
    fn customized_density_filter_does_not_add_false_finder_groups() {
        let encoded = crate::dy::encode_text("frame styling", crate::dy::EncodeOptions::default())
            .expect("encoded");
        for style in ["arcs", "ring", "dots", "orbit", "radar"] {
            let options = crate::dy::RenderOptions {
                frame_style: style.to_string(),
                frame_width: 12.0,
                frame_count: 32,
                frame_rotation: 17.0,
                frame_gap: 3.0,
                ..crate::dy::RenderOptions::default()
            };
            let png = crate::dy::render_raster(&encoded, &options, "png").expect("PNG");
            let image = image::load_from_memory(&png).expect("image");
            let gray = crate::scan::to_gray_with_white_bg(&image);
            let found = find_finders_global(&gray);
            assert_eq!(found.len(), 1, "{style}: {} groups", found.len());
        }
    }

    #[test]
    fn customized_finder_density_bounds_are_detected_without_a_center_disk() {
        let mut image_png = std::io::Cursor::new(Vec::new());
        DynamicImage::ImageRgba8(RgbaImage::from_pixel(1, 1, Rgba([255, 255, 255, 255])))
            .write_to(&mut image_png, image::ImageFormat::Png)
            .expect("PNG");
        let encoded = crate::dy::encode_text("finder bounds", crate::dy::EncodeOptions::default())
            .expect("encoded");
        for (style, width) in [("square", 4.5), ("diamond", 2.5)] {
            let options = crate::dy::RenderOptions {
                finder_style: style.to_string(),
                finder_width: width,
                center_image: Some(image_png.get_ref().clone()),
                transparent: true,
                ..crate::dy::RenderOptions::default()
            };
            let png = crate::dy::render_raster(&encoded, &options, "png").expect("PNG");
            let image = image::load_from_memory(&png).expect("image");
            let gray = crate::scan::to_gray_with_white_bg(&image);
            let stats = super::connected_components(
                &super::threshold_mask(&gray, |v| v < 128),
                gray.width() as usize,
                gray.height() as usize,
            );
            let fills = stats
                .iter()
                .filter(|s| (s.cx - 345.6).hypot(s.cy - 345.6) < 5.0)
                .map(|s| s.area as f64 / (s.width * s.height) as f64)
                .collect::<Vec<_>>();
            assert!(
                !find_finders_global(&gray).is_empty(),
                "{style} width {width}, component fills {fills:?}"
            );
        }
    }

    fn reference_otsu_threshold(values: &[[f64; super::RING_MODULES]; super::MAX_RINGS]) -> f64 {
        let mut histogram = [0u32; 256];
        let mut total = 0u32;
        for value in values.iter().flatten() {
            histogram[value.round().clamp(0.0, 255.0) as usize] += 1;
            total += 1;
        }
        if total == 0 {
            return 128.0;
        }
        let mut sorted: Vec<f64> = values.iter().flatten().copied().collect();
        sorted.sort_by(|a, b| a.partial_cmp(b).unwrap_or(super::Ordering::Equal));
        if sorted[sorted.len() * 9 / 10] - sorted[sorted.len() / 10] < 24.0 {
            return 128.0;
        }
        let sum_all: f64 = histogram
            .iter()
            .enumerate()
            .map(|(level, &count)| level as f64 * count as f64)
            .sum();
        let mut weight_dark = 0u32;
        let mut sum_dark = 0.0f64;
        let mut best_variance = -1.0f64;
        let mut threshold = 128.0f64;
        for (level, &count) in histogram.iter().enumerate() {
            weight_dark += count;
            if weight_dark == 0 {
                continue;
            }
            let weight_light = total - weight_dark;
            if weight_light == 0 {
                break;
            }
            sum_dark += level as f64 * count as f64;
            let mean_dark = sum_dark / weight_dark as f64;
            let mean_light = (sum_all - sum_dark) / weight_light as f64;
            let variance =
                weight_dark as f64 * weight_light as f64 * (mean_dark - mean_light).powi(2);
            if variance > best_variance {
                best_variance = variance;
                threshold = level as f64 + 0.5;
            }
        }
        threshold
    }

    fn reference_sample_rings(
        gray: &GrayImage,
        cx: f64,
        cy: f64,
        scale: f64,
    ) -> [[u8; super::RING_MODULES]; super::MAX_RINGS] {
        let directions = super::ring_directions();
        let mut averages = [[0.0f64; super::RING_MODULES]; super::MAX_RINGS];
        for (ring, &radius) in averages.iter_mut().zip(super::RING_RADII_5.iter()) {
            let mut sums = [0.0f64; super::RING_MODULES];
            for sample in 0..7 {
                let radial = radius * scale - 1.8 + (3.6 * sample as f64) / 6.0;
                for (module, sum) in sums.iter_mut().enumerate() {
                    let (cosine, sine) = directions[module];
                    *sum += super::sample_bilinear(gray, cx + radial * cosine, cy + radial * sine);
                }
            }
            let samples: Vec<f64> = sums.iter().map(|sum| sum / 7.0).collect();
            ring.copy_from_slice(&samples);
        }
        let threshold = reference_otsu_threshold(&averages);
        let mut rings = [[0u8; super::RING_MODULES]; super::MAX_RINGS];
        for (ring, values) in rings.iter_mut().zip(averages.iter()) {
            for (module, &value) in ring.iter_mut().zip(values.iter()) {
                *module = u8::from(value < threshold);
            }
        }
        rings
    }

    #[test]
    fn partial_selection_matches_sorted_otsu_for_low_contrast_and_noise() {
        let mut seed = 0x582d7a19u32;
        for spread in [0.0, 23.999, 24.0, 24.001, 255.0] {
            for sample in 0..64 {
                let mut values = [[0.0f64; super::RING_MODULES]; super::MAX_RINGS];
                for value in values.iter_mut().flatten() {
                    seed ^= seed << 13;
                    seed ^= seed >> 17;
                    seed ^= seed << 5;
                    *value = if sample % 2 == 0 {
                        128.0 - spread / 2.0 + spread * (seed as f64 / u32::MAX as f64)
                    } else {
                        128.0 - spread / 2.0 + spread * (seed & 1) as f64
                    };
                }
                assert_eq!(
                    super::otsu_threshold(&values),
                    reference_otsu_threshold(&values),
                    "spread={spread}, sample={sample}"
                );
            }
        }
    }

    #[test]
    fn ring_sampling_matches_original_thresholded_modules() {
        let gray = GrayImage::from_fn(480, 360, |x, y| {
            let value = ((x * 17 + y * 29 + ((x / 11 + y / 7) % 2) * 83) % 256) as u8;
            Luma([value])
        });

        for (cx, cy, scale) in [
            (240.0, 180.0, 0.35),
            (210.25, 164.75, 0.9),
            (12.0, 16.0, 1.3),
        ] {
            let actual = super::sample_rings(&gray, cx, cy, scale);
            let expected = reference_sample_rings(&gray, cx, cy, scale);
            assert_eq!(actual, expected, "cx={cx}, cy={cy}, scale={scale}");
        }
    }
    #[test]
    fn sample_rings_evaluates_each_module_direction_at_most_once() {
        let gray = GrayImage::from_pixel(320, 320, Luma([255]));
        super::reset_ring_angle_calculations();

        let _ = super::sample_rings(&gray, 160.0, 160.0, 0.5);

        let angle_calculations = super::ring_angle_calculations();
        assert!(
            angle_calculations <= crate::dy::layout::RING_MODULES,
            "ring sampler recalculated {angle_calculations} module angles"
        );
    }

    #[test]
    fn locator_candidates_reuses_connected_components_for_each_threshold() {
        let width = 128;
        let height = 96;
        let gray = GrayImage::from_fn(width, height, |x, _| {
            if x < width / 2 {
                Luma([0])
            } else {
                Luma([255])
            }
        });

        super::reset_component_pixels_visited();
        let _ = locator_candidates(&gray);
        let visited = super::component_pixels_visited();
        let area = (width * height) as usize;

        assert!(
            visited < area * 3 / 2,
            "candidate search revisited thresholded pixels: {visited} visits for {area} pixels"
        );
    }
    #[test]
    fn finds_each_global_finder_group_for_multiple_custom_center_codes() {
        let mut canvas = RgbaImage::from_pixel(1040, 360, Rgba([255, 255, 255, 255]));
        for (index, text) in ["global-left", "global-middle", "global-right"]
            .iter()
            .enumerate()
        {
            let code = dy_image_with_gray_center(text, 300);
            imageops::overlay(&mut canvas, &code, 20 + index as i64 * 350, 30);
        }
        let gray = DynamicImage::ImageRgba8(canvas).to_luma8();
        let finders = find_finders_global(&gray);
        let centers = finders
            .iter()
            .map(|finder| finder.center.0)
            .collect::<Vec<_>>();

        assert_eq!(
            finders.len(),
            3,
            "expected one global finder group per code; centers: {centers:?}"
        );
        for expected_x in [170.0, 520.0, 870.0] {
            assert!(
                centers.iter().any(|&x| (x - expected_x).abs() <= 2.0),
                "expected global finder candidate near x={expected_x}; got {centers:?}"
            );
        }
    }
    #[test]
    fn finds_multiple_bright_name_card_disks() {
        let mut gray = GrayImage::from_pixel(700, 320, Luma([0]));
        for center_x in [170i32, 530i32] {
            for y in 70i32..250 {
                for x in (center_x - 90)..(center_x + 90) {
                    if (x - center_x).pow(2) + (y - 160).pow(2) <= 90i32.pow(2) {
                        gray.put_pixel(x as u32, y as u32, Luma([255]));
                    }
                }
            }
        }

        let centers = locator_candidates(&gray)
            .into_iter()
            .map(|locator| locator.center.0.round() as i32)
            .collect::<Vec<_>>();

        assert!(centers.iter().any(|&x| (x - 170).abs() <= 1));
        assert!(centers.iter().any(|&x| (x - 530).abs() <= 1));
    }
}
