//! 艺术几何适配层。只消费本库生成器自己的 SVG（不接受外部 SVG）。
//! 保留上游编码、实际可见模块、Logo 避让和圆形装饰布局，只替换七个几何层的 d。
//! 方形基元语法或图层数量改变时明确报错，防止上游升级后悄悄生成错误二维码。

use std::collections::HashSet;
use std::f64::consts::{PI, TAU};
use std::fmt::Write;

use qr_code_styling::figures::{
    traits::{Num, PathBuilder},
    QRDot,
};
use qr_code_styling::{QRCodeStyling, ShapeType};

use crate::{map_dot_type, DotsOpts, QRCodeOpts};

const STYLES: [&str; 12] = [
    "diamond", "mosaic", "stripe", "woven", "circuit", "petal", "cross", "hexagon", "beads",
    "star", "leaf", "sparkle",
];

pub(super) fn needs_modules(dots: &DotsOpts) -> bool {
    STYLES.contains(&dots.dot_type.as_str())
        || dots.scale.unwrap_or(1.0) != 1.0
        || dots.rotation.unwrap_or(0.0) != 0.0
}

pub(super) struct ArtOptions {
    style: String,
    scale: f64,
    roundness: f64,
    rotation: f64,
    modules: bool,
    frame: String,
    center: String,
}

impl ArtOptions {
    pub(super) fn new(opts: &QRCodeOpts) -> Result<Self, String> {
        let dots = opts.dots_options.as_ref();
        let scale = dots.and_then(|d| d.scale).unwrap_or(1.0);
        let roundness = dots.and_then(|d| d.roundness).unwrap_or(0.5);
        let rotation = dots.and_then(|d| d.rotation).unwrap_or(0.0);
        for (name, value, min, max) in [
            ("scale", scale, 0.65, 1.0),
            ("roundness", roundness, 0.0, 1.0),
        ] {
            if !value.is_finite() || !(min..=max).contains(&value) {
                return Err(format!("dotsOptions.{name} 必须为 {min} ~ {max} 的有限数"));
            }
        }
        if !rotation.is_finite() {
            return Err("dotsOptions.rotation 必须为有限数".into());
        }
        Ok(Self {
            style: dots.map(|d| d.dot_type.clone()).unwrap_or_default(),
            scale,
            roundness,
            rotation: rotation.rem_euclid(360.0).to_radians(),
            modules: dots.is_some_and(needs_modules),
            frame: opts
                .corners_square_options
                .as_ref()
                .map(|c| c.corner_type.clone())
                .unwrap_or_default(),
            center: opts
                .corners_dot_options
                .as_ref()
                .map(|c| c.corner_type.clone())
                .unwrap_or_default(),
        })
    }
}

#[derive(Clone, Copy)]
struct Module {
    x: f64,
    y: f64,
    size: f64,
}

fn parse_modules(path: &str) -> Result<Vec<Module>, String> {
    let invalid = || "艺术点阵：生成器方形模块格式发生变化".to_string();
    if !path.is_empty() && !path.starts_with('M') {
        return Err(invalid());
    }
    path.split('M')
        .skip(1)
        .map(|part| {
            let (position, lines) = part.split_once('l').ok_or_else(invalid)?;
            let values: Vec<f64> = position
                .split_whitespace()
                .map(str::parse)
                .collect::<Result<_, _>>()
                .map_err(|_| invalid())?;
            if values.len() != 2 {
                return Err(invalid());
            }
            let size: f64 = lines
                .split_whitespace()
                .next()
                .ok_or_else(invalid)?
                .parse()
                .map_err(|_| invalid())?;
            if !size.is_finite() || size <= 0.0 {
                return Err(invalid());
            }
            let expected = format!(
                "{} {}l{} 0l0 {}l{} 0z",
                Num(values[0]),
                Num(values[1]),
                Num(size),
                Num(size),
                Num(-size)
            );
            if part != expected {
                return Err(invalid());
            }
            Ok(Module {
                x: values[0],
                y: values[1],
                size,
            })
        })
        .collect()
}

fn key(x: f64, y: f64) -> (i64, i64) {
    ((x * 1000.0).round() as i64, (y * 1000.0).round() as i64)
}

// 归一化路径笔：旋转直接写进坐标，所有码点仍合并为一个 path，避免成千上万个 SVG 节点。
struct Pen<'a> {
    out: &'a mut String,
    cx: f64,
    cy: f64,
    size: f64,
    sin: f64,
    cos: f64,
}

impl<'a> Pen<'a> {
    fn new(out: &'a mut String, x: f64, y: f64, size: f64, angle: f64) -> Self {
        let (sin, cos) = angle.sin_cos();
        Self {
            out,
            cx: x + size / 2.0,
            cy: y + size / 2.0,
            size,
            sin,
            cos,
        }
    }
    fn point(&self, x: f64, y: f64) -> (Num, Num) {
        let (dx, dy) = ((x - 0.5) * self.size, (y - 0.5) * self.size);
        (
            Num(self.cx + dx * self.cos - dy * self.sin),
            Num(self.cy + dx * self.sin + dy * self.cos),
        )
    }
    fn m(&mut self, x: f64, y: f64) {
        let (x, y) = self.point(x, y);
        let _ = write!(self.out, "M{x} {y}");
    }
    fn l(&mut self, x: f64, y: f64) {
        let (x, y) = self.point(x, y);
        let _ = write!(self.out, "L{x} {y}");
    }
    fn q(&mut self, cx: f64, cy: f64, x: f64, y: f64) {
        let (cx, cy) = self.point(cx, cy);
        let (x, y) = self.point(x, y);
        let _ = write!(self.out, "Q{cx} {cy} {x} {y}");
    }
    fn close(&mut self) {
        self.out.push('z');
    }
    fn polygon(&mut self, points: &[(f64, f64)]) {
        self.m(points[0].0, points[0].1);
        for &(x, y) in &points[1..] {
            self.l(x, y);
        }
        self.close();
    }
    fn rect(&mut self, x: f64, y: f64, w: f64, h: f64, r: f64) {
        let r = r.min(w / 2.0).min(h / 2.0);
        self.m(x + r, y);
        self.l(x + w - r, y);
        self.q(x + w, y, x + w, y + r);
        self.l(x + w, y + h - r);
        self.q(x + w, y + h, x + w - r, y + h);
        self.l(x + r, y + h);
        self.q(x, y + h, x, y + h - r);
        self.l(x, y + r);
        self.q(x, y, x + r, y);
        self.close();
    }
    fn circle(&mut self, cx: f64, cy: f64, radius: f64) {
        // 四段三次贝塞尔圆，旋转后依然成立。
        let k = radius * 0.5522847498;
        self.m(cx + radius, cy);
        for points in [
            [
                (cx + radius, cy + k),
                (cx + k, cy + radius),
                (cx, cy + radius),
            ],
            [
                (cx - k, cy + radius),
                (cx - radius, cy + k),
                (cx - radius, cy),
            ],
            [
                (cx - radius, cy - k),
                (cx - k, cy - radius),
                (cx, cy - radius),
            ],
            [
                (cx + k, cy - radius),
                (cx + radius, cy - k),
                (cx + radius, cy),
            ],
        ] {
            let a = self.point(points[0].0, points[0].1);
            let b = self.point(points[1].0, points[1].1);
            let c = self.point(points[2].0, points[2].1);
            let _ = write!(self.out, "C{} {} {} {} {} {}", a.0, a.1, b.0, b.1, c.0, c.1);
        }
        self.close();
    }
    fn leaf(&mut self, inset: f64, curve: f64) {
        let e = 1.0 - inset;
        self.m(inset, inset);
        self.l(0.5, inset);
        self.q(e, inset + curve, e, 0.5);
        self.l(e, e);
        self.l(0.5, e);
        self.q(inset, e - curve, inset, 0.5);
        self.close();
    }
    fn star(&mut self, count: usize, inner: f64) {
        let points: Vec<_> = (0..count * 2)
            .map(|i| {
                let angle = -PI / 2.0 + i as f64 * PI / count as f64;
                let r = if i % 2 == 0 { 0.5 } else { inner };
                (0.5 + r * angle.cos(), 0.5 + r * angle.sin())
            })
            .collect();
        self.polygon(&points);
    }
    fn cross(&mut self, width: f64) {
        let a = (1.0 - width) / 2.0;
        let b = 1.0 - a;
        self.polygon(&[
            (a, 0.0),
            (b, 0.0),
            (b, a),
            (1.0, a),
            (1.0, b),
            (b, b),
            (b, 1.0),
            (a, 1.0),
            (a, b),
            (0.0, b),
            (0.0, a),
            (a, a),
        ]);
    }
}

fn draw_module(
    out: &mut String,
    module: Module,
    art: &ArtOptions,
    neighbors: [bool; 4],
    parity: bool,
) {
    let size = module.size * art.scale;
    let angle = art.rotation;
    // 任意旋转后的包围盒不超过模块原始范围，不能侵入白模块。
    let fitted = size / (angle.cos().abs() + angle.sin().abs()).max(1.0);
    let offset = (module.size - fitted) / 2.0;
    let mut pen = Pen::new(out, module.x + offset, module.y + offset, fitted, angle);
    let r = art.roundness;
    match art.style.as_str() {
        "diamond" => pen.polygon(&[(0.5, 0.0), (1.0, 0.5), (0.5, 1.0), (0.0, 0.5)]),
        "mosaic" => pen.rect(0.055, 0.055, 0.89, 0.89, 0.32 * r),
        "stripe" => pen.rect(0.0, 0.13, 1.0, 0.74, 0.12 + r * 0.25),
        "woven" => {
            if parity {
                pen.rect(0.13, 0.0, 0.74, 1.0, 0.1 + r * 0.2);
            } else {
                pen.rect(0.0, 0.13, 1.0, 0.74, 0.1 + r * 0.2);
            }
        }
        "circuit" | "beads" => {
            // 各子路径方向一致，非零填充不会在圆珠与连接线交叠处挖出洞。
            let width = if art.style == "circuit" {
                0.26 + r * 0.12
            } else {
                0.17 + r * 0.10
            };
            let a = (1.0 - width) / 2.0;
            if neighbors[0] {
                pen.rect(0.0, a, 0.5, width, 0.0);
            }
            if neighbors[1] {
                pen.rect(0.5, a, 0.5, width, 0.0);
            }
            if neighbors[2] {
                pen.rect(a, 0.0, width, 0.5, 0.0);
            }
            if neighbors[3] {
                pen.rect(a, 0.5, width, 0.5, 0.0);
            }
            if art.style == "circuit" {
                pen.rect(0.13, 0.13, 0.74, 0.74, r * 0.23);
            } else {
                pen.circle(0.5, 0.5, 0.44);
            }
        }
        "petal" => {
            let c = 0.14 + r * 0.07;
            pen.m(0.5, 0.06);
            pen.q(0.78, 0.0, 0.78, c);
            pen.q(1.0, 0.22, 0.94, 0.5);
            pen.q(1.0, 0.78, 1.0 - c, 0.78);
            pen.q(0.78, 1.0, 0.5, 0.94);
            pen.q(0.22, 1.0, 0.22, 1.0 - c);
            pen.q(0.0, 0.78, 0.06, 0.5);
            pen.q(0.0, 0.22, c, 0.22);
            pen.q(0.22, 0.0, 0.5, 0.06);
            pen.close();
        }
        "cross" => pen.cross(0.5 + r * 0.18),
        "hexagon" => pen.polygon(&[
            (0.25, 0.03),
            (0.75, 0.03),
            (1.0, 0.5),
            (0.75, 0.97),
            (0.25, 0.97),
            (0.0, 0.5),
        ]),
        "star" => pen.star(5, 0.31 + r * 0.08),
        "leaf" => {
            if parity {
                // 叶片中心对称，转 90° 才会得到另一条对角线的朝向。
                (pen.sin, pen.cos) = (pen.cos, -pen.sin);
            }
            pen.leaf(0.035, 0.2 - r * 0.18);
        }
        "sparkle" => pen.star(4, 0.30 + r * 0.07),
        legacy => {
            // 原有样式仍使用原生 QRDot，不能因启用旋转而丢失原先造型。
            let drawer = QRDot::new(map_dot_type(legacy));
            let mut original = String::new();
            drawer.push_path(
                &mut original,
                module.x + offset,
                module.y + offset,
                fitted,
                Some(&|dx, dy| match (dx, dy) {
                    (-1, 0) => neighbors[0],
                    (1, 0) => neighbors[1],
                    (0, -1) => neighbors[2],
                    (0, 1) => neighbors[3],
                    _ => false,
                }),
            );
            if angle == 0.0 {
                pen.out.push_str(&original);
            } else {
                let mut rotated =
                    PathBuilder::new(pen.out, module.x + offset, module.y + offset, fitted, angle);
                // QRDot 的公开路径语法为 M/m/l/a/z，圆弧保持半径和扫向，仅旋转端点。
                for part in original
                    .split_inclusive(|c: char| c.is_ascii_alphabetic())
                    .collect::<Vec<_>>()
                    .windows(2)
                {
                    let command = part[0].chars().last().unwrap();
                    let numbers = part[1].trim_end_matches(|c: char| c.is_ascii_alphabetic());
                    let v: Vec<f64> = numbers
                        .split_whitespace()
                        .map(|n| n.parse().expect("QRDot emits numeric paths"))
                        .collect();
                    match command {
                        'M' => {
                            rotated.move_to(v[0], v[1]);
                        }
                        'm' => {
                            rotated.move_by(v[0], v[1]);
                        }
                        'l' => {
                            rotated.line_by(v[0], v[1]);
                        }
                        'a' => {
                            rotated.arc_by(v[0], v[3] != 0.0, v[4] != 0.0, v[5], v[6]);
                        }
                        _ => {}
                    }
                    if part[1].ends_with('z') {
                        rotated.close();
                    }
                }
            }
        }
    }
}

fn frame_path(style: &str, x: f64, y: f64, size: f64, angle: f64) -> String {
    let mut path = String::new();
    let mut pen = Pen::new(&mut path, x, y, size, angle);
    match style {
        "rounded" => {
            pen.rect(0.0, 0.0, 1.0, 1.0, 0.13);
            pen.rect(1.0 / 7.0, 1.0 / 7.0, 5.0 / 7.0, 5.0 / 7.0, 0.07);
        }
        "classy" | "leaf" => {
            let curve = if style == "leaf" { 0.0 } else { 0.25 };
            pen.leaf(0.0, curve);
            pen.leaf(1.0 / 7.0, curve);
        }
        "cut" => {
            for inset in [0.0, 1.0 / 7.0] {
                let e = 1.0 - inset;
                let c = 0.17;
                pen.polygon(&[
                    (inset + c, inset),
                    (e - c, inset),
                    (e, inset + c),
                    (e, e - c),
                    (e - c, e),
                    (inset + c, e),
                    (inset, e - c),
                    (inset, inset + c),
                ]);
            }
        }
        "stitched" => {
            // 连续内框保证定位扫描线，外缘短针脚制造织绣质感。
            pen.rect(0.015, 0.015, 0.97, 0.97, 0.05);
            pen.rect(1.0 / 7.0, 1.0 / 7.0, 5.0 / 7.0, 5.0 / 7.0, 0.04);
            for i in 0..7 {
                let t = (i as f64 + 0.18) / 7.0;
                pen.rect(t, 0.0, 0.08, 0.015, 0.0);
                pen.rect(t, 0.985, 0.08, 0.015, 0.0);
                pen.rect(0.0, t, 0.015, 0.08, 0.0);
                pen.rect(0.985, t, 0.015, 0.08, 0.0);
            }
        }
        _ => {}
    }
    path
}

fn center_path(style: &str, x: f64, y: f64, size: f64, angle: f64) -> String {
    let mut path = String::new();
    let mut pen = Pen::new(&mut path, x, y, size, angle);
    match style {
        "rounded" => pen.rect(0.0, 0.0, 1.0, 1.0, 0.22),
        "diamond" => pen.polygon(&[(0.5, 0.0), (1.0, 0.5), (0.5, 1.0), (0.0, 0.5)]),
        "leaf" => pen.leaf(0.0, 0.0),
        "star" => pen.star(5, 0.37),
        "cross" => pen.cross(0.65),
        "classy" => pen.leaf(0.0, 0.27),
        _ => {}
    }
    path
}

pub(super) fn render(qr: &QRCodeStyling, art: &ArtOptions) -> Result<String, String> {
    let svg = qr.render_svg().map_err(|e| e.to_string())?;
    let frame = ["rounded", "classy", "leaf", "cut", "stitched"].contains(&art.frame.as_str());
    let center =
        ["rounded", "diamond", "leaf", "star", "cross", "classy"].contains(&art.center.as_str());
    if !art.modules && !frame && !center {
        return Ok(svg);
    }

    let mut ranges = Vec::new();
    for (start, _) in svg.match_indices("<path ") {
        let end = start
            + svg[start..]
                .find("/>")
                .ok_or("艺术样式：缺少路径结束标记")?;
        let d = start
            + svg[start..end]
                .find(" d=\"")
                .ok_or("艺术样式：缺少路径数据")?
            + 4;
        let d_end = d + svg[d..end].find('"').ok_or("艺术样式：无效路径数据")?;
        ranges.push(d..d_end);
    }
    if ranges.len() != 7 {
        return Err("艺术样式：生成器几何图层发生变化".into());
    }
    let mut replacements: [Option<String>; 7] = Default::default();
    if art.modules {
        let modules = parse_modules(&svg[ranges[0].clone()])?;
        let occupied: HashSet<_> = modules.iter().map(|m| key(m.x, m.y)).collect();
        let origin = modules
            .iter()
            .fold((f64::INFINITY, f64::INFINITY), |(x, y), m| {
                (x.min(m.x), y.min(m.y))
            });
        let mut path = String::with_capacity(modules.len() * 100);
        for m in modules {
            let neighbors = [(-1.0, 0.0), (1.0, 0.0), (0.0, -1.0), (0.0, 1.0)]
                .map(|(dx, dy)| occupied.contains(&key(m.x + dx * m.size, m.y + dy * m.size)));
            let parity = (((m.x - origin.0) / m.size).round() as i64
                + ((m.y - origin.1) / m.size).round() as i64)
                % 2
                == 0;
            draw_module(&mut path, m, art, neighbors, parity);
        }
        replacements[0] = Some(path);
    }
    if frame || center {
        let opts = qr.options();
        let count = qr.module_count() as f64;
        let available = opts
            .width
            .min(opts.height)
            .saturating_sub(opts.margin.saturating_mul(2)) as f64;
        let qr_size = if opts.shape == ShapeType::Circle {
            available / 2.0_f64.sqrt()
        } else {
            available
        };
        let unit = (qr_size / count).floor();
        let origin = ((opts.width as f64 - count * unit) / 2.0).floor();
        for (i, (column, row, angle)) in [
            (0.0, 0.0, 0.0),
            (1.0, 0.0, TAU / 4.0),
            (0.0, 1.0, -TAU / 4.0),
        ]
        .into_iter()
        .enumerate()
        {
            let x = origin + column * unit * (count - 7.0);
            let y = origin + row * unit * (count - 7.0);
            if frame {
                replacements[1 + i * 2] = Some(frame_path(&art.frame, x, y, unit * 7.0, angle));
            }
            if center {
                replacements[2 + i * 2] = Some(center_path(
                    &art.center,
                    x + unit * 2.0,
                    y + unit * 2.0,
                    unit * 3.0,
                    angle,
                ));
            }
        }
    }
    let mut result = svg;
    for (range, replacement) in ranges.into_iter().zip(replacements).rev() {
        if let Some(path) = replacement {
            result.replace_range(range, &path);
        }
    }
    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{
        build_qr, render_qr, render_svg_raster, scan::scan_qr_all, CornersDotOpts,
        CornersSquareOpts,
    };

    fn options(style: &str) -> QRCodeOpts {
        QRCodeOpts {
            data: "艺术二维码 · hello 🌿".into(),
            size: Some(360),
            margin: Some(24),
            shape: None,
            dots_options: Some(DotsOpts {
                dot_type: style.into(),
                scale: None,
                roundness: None,
                rotation: None,
                color: None,
                gradient: None,
            }),
            corners_square_options: None,
            corners_dot_options: None,
            background_options: None,
            image: None,
            image_options: None,
        }
    }

    #[test]
    fn legacy_defaults_keep_original_geometry() {
        for style in [
            "square",
            "dots",
            "rounded",
            "classy",
            "classy-rounded",
            "extra-rounded",
        ] {
            let original = build_qr(options(style)).unwrap().render_svg().unwrap();
            assert_eq!(render_qr(options(style)).unwrap(), original, "{style}");
        }
    }

    #[test]
    fn adapter_rejects_changed_or_partial_square_grammar() {
        assert_eq!(parse_modules("M1 2l3 0l0 3l-3 0z").unwrap().len(), 1);
        for path in [
            "xM1 2l3 0l0 3l-3 0z",
            "M1 2h3v3h-3z",
            "M1 2l3 0l0 4l-3 0z",
            "M1 2l0 0l0 0l0 0z",
            "M1 2l3 0l0 3l-3 0zjunk",
        ] {
            assert!(parse_modules(path).is_err(), "{path}");
        }
    }

    #[test]
    fn svg_art_rasterizes_and_decodes_all_styles() {
        for style in STYLES {
            let mut opts = options(style);
            opts.corners_square_options = Some(CornersSquareOpts {
                corner_type: "leaf".into(),
                color: Some("#263b68".into()),
                gradient: None,
            });
            opts.corners_dot_options = Some(CornersDotOpts {
                corner_type: "star".into(),
                color: Some("#6b2449".into()),
                gradient: None,
            });
            let svg = render_qr(opts).unwrap();
            let png = render_svg_raster(&svg, "png").unwrap();
            assert_eq!(scan_qr_all(&png), ["艺术二维码 · hello 🌿"], "{style}");
        }
    }

    #[test]
    fn rotated_shapes_preserve_dark_centers_without_entering_white_cells() {
        for style in STYLES {
            let mut opts = options(style);
            opts.dots_options.as_mut().unwrap().rotation = Some(45.0);
            let art = ArtOptions::new(&opts).unwrap();
            let mut path = String::new();
            draw_module(
                &mut path,
                Module {
                    x: 20.0,
                    y: 20.0,
                    size: 60.0,
                },
                &art,
                [true; 4],
                false,
            );
            let svg = format!(
                r##"<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><path fill="#000000" d="{path}"/></svg>"##
            );
            let png = render_svg_raster(&svg, "png").unwrap();
            let image = image::load_from_memory(&png).unwrap().to_rgba8();
            assert!(image.get_pixel(50, 50).0[3] > 240, "{style} center");
            for (x, y, pixel) in image.enumerate_pixels() {
                if !(20..80).contains(&x) || !(20..80).contains(&y) {
                    assert_eq!(pixel.0[3], 0, "{style} leaked into ({x}, {y})");
                }
            }
        }
    }

    #[test]
    fn leaf_checkerboard_actually_alternates_leaf_direction() {
        let art = ArtOptions::new(&options("leaf")).unwrap();
        let draw = |parity| {
            let mut path = String::new();
            draw_module(
                &mut path,
                Module {
                    x: 10.0,
                    y: 10.0,
                    size: 80.0,
                },
                &art,
                [false; 4],
                parity,
            );
            let svg = format!(
                r##"<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><path fill="#000000" d="{path}"/></svg>"##
            );
            render_svg_raster(&svg, "png").unwrap()
        };
        // 旋转 180° 的叶片中心对称，实际像素完全相同；交错纹样应为两种方向。
        assert_ne!(draw(false), draw(true));
    }

    #[test]
    fn transparent_art_preserves_embedded_logo_pixels() {
        use std::io::Cursor;
        let logo = image::RgbaImage::from_pixel(32, 32, image::Rgba([201, 91, 65, 255]));
        let mut bytes = Cursor::new(Vec::new());
        logo.write_to(&mut bytes, image::ImageFormat::Png).unwrap();
        let mut opts = options("petal");
        opts.background_options = Some(crate::BackgroundOpts {
            color: None,
            transparent: Some(true),
            gradient: None,
            round: None,
        });
        opts.image = Some(bytes.into_inner());
        opts.image_options = Some(crate::ImgOpts {
            image_size: Some(0.2),
            margin: Some(4),
            round: Some(0.5),
            hide_background_dots: Some(true),
        });
        let svg = render_qr(opts).unwrap();
        assert!(svg.contains("<image href=\"data:image/png;base64,"));
        let png = render_svg_raster(&svg, "png").unwrap();
        let image = image::load_from_memory(&png).unwrap().to_rgba8();
        assert_eq!(image.get_pixel(0, 0).0[3], 0);
        assert_eq!(image.get_pixel(180, 180).0, [201, 91, 65, 255]);
        assert_eq!(scan_qr_all(&png), ["艺术二维码 · hello 🌿"]);
    }
}
