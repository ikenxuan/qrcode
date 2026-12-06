//! 可定制的码点和装饰几何，全部围绕协议规定的采样位置绘制。

use std::fmt::Write as _;

use super::{frame_conflicts, svg_number as n, RenderOptions, RING_MODULES};

#[allow(clippy::too_many_arguments)]
pub(super) fn draw_module_points(
    svg: &mut String,
    bits: &[u8; RING_MODULES],
    options: &RenderOptions,
    color: &str,
    cx: f64,
    cy: f64,
    radius: f64,
    thickness: f64,
    module_arc: f64,
) {
    for (index, &bit) in bits.iter().enumerate() {
        if bit == 0 {
            continue;
        }
        let angle = (index as f64 + 0.5) * module_arc;
        let x = cx + radius * angle.cos();
        let y = cy + radius * angle.sin();
        let radial = thickness / 2.0;
        let tangent = radius * (module_arc / 2.0 - options.module_gap.to_radians());
        let point = |radial: f64, tangential: f64| {
            format!(
                "{} {}",
                n(x + radial * angle.cos() - tangential * angle.sin()),
                n(y + radial * angle.sin() + tangential * angle.cos())
            )
        };
        // 路径直接使用画布坐标，避免逐点 transform 也变换 userSpaceOnUse 渐变。
        match options.module_style.as_str() {
            "diamond" => {
                let _ = write!(
                    svg,
                    "<path d=\"M {} L {} L {} L {} Z\" fill=\"{color}\"/>",
                    point(radial, 0.0),
                    point(0.0, tangent),
                    point(-radial, 0.0),
                    point(0.0, -tangent)
                );
            }
            "radial" => {
                let _ = write!(
                    svg,
                    "<path d=\"M {} L {} L {} L {} Z\" fill=\"{color}\"/>",
                    point(radial, tangent * 0.72),
                    point(-radial, tangent * 0.72),
                    point(-radial, -tangent * 0.72),
                    point(radial, -tangent * 0.72)
                );
            }
            _ => {
                let _ = write!(
                    svg,
                    "<path d=\"M {} A {} {} {} 1 0 {} A {} {} {} 1 0 {} Z\" fill=\"{color}\"/>",
                    point(radial, 0.0),
                    n(radial),
                    n(tangent * 0.96),
                    n(angle.to_degrees()),
                    point(-radial, 0.0),
                    n(radial),
                    n(tangent * 0.96),
                    n(angle.to_degrees()),
                    point(radial, 0.0)
                );
            }
        }
    }
}

/// 所有外框都限制在同一个半径为 11 的圆内，避免方角侵入外层数据环。
fn outline(style: &str, radius: f64, corner: f64) -> String {
    match style {
        "square" | "rounded" => {
            let half = radius / std::f64::consts::SQRT_2;
            let r = if style == "rounded" {
                (corner / std::f64::consts::SQRT_2).min(half)
            } else {
                0.0
            };
            format!("M {} {} H {} Q {} {} {} {} V {} Q {} {} {} {} H {} Q {} {} {} {} V {} Q {} {} {} {} Z",
                n(-half + r), n(-half), n(half - r), n(half), n(-half), n(half), n(-half + r),
                n(half - r), n(half), n(half), n(half - r), n(half), n(-half + r),
                n(-half), n(half), n(-half), n(half - r), n(-half + r),
                n(-half), n(-half), n(-half + r), n(-half))
        }
        "diamond" | "hexagon" => {
            let sides = if style == "diamond" { 4 } else { 6 };
            let mut path = String::new();
            for index in 0..sides {
                let angle = index as f64 * std::f64::consts::TAU / sides as f64;
                let _ = write!(
                    path,
                    "{} {} {} ",
                    if index == 0 { "M" } else { "L" },
                    n(radius * angle.cos()),
                    n(radius * angle.sin())
                );
            }
            path.push('Z');
            path
        }
        _ => format!(
            "M {} 0 A {} {} 0 1 0 {} 0 A {} {} 0 1 0 {} 0 Z",
            n(radius),
            n(radius),
            n(radius),
            n(-radius),
            n(radius),
            n(radius),
            n(radius)
        ),
    }
}

#[allow(clippy::too_many_arguments)]
pub(super) fn draw_finder(
    svg: &mut String,
    options: &RenderOptions,
    ring_color: &str,
    dot_color: &str,
    x: f64,
    y: f64,
    scale: f64,
) {
    let _ = write!(
        svg,
        "<g transform=\"translate({} {}) scale({})\">",
        n(x),
        n(y),
        n(scale)
    );
    if options.finder_style == "ring" {
        let _ = write!(
            svg,
            "<circle r=\"{}\" fill=\"none\" stroke=\"{ring_color}\" stroke-width=\"{}\"/>",
            n(11.0 - options.finder_width / 2.0),
            n(options.finder_width)
        );
    } else {
        let outer = outline(&options.finder_style, 11.0, options.finder_radius);
        let inner = outline(
            &options.finder_style,
            11.0 - options.finder_width,
            (options.finder_radius - options.finder_width).max(0.0),
        );
        let _ = write!(
            svg,
            "<path d=\"{outer} {inner}\" fill=\"{ring_color}\" fill-rule=\"evenodd\"/>"
        );
    }
    let _ = write!(
        svg,
        "<path d=\"{}\" fill=\"{dot_color}\"/></g>",
        outline(&options.finder_dot_style, options.finder_dot_radius, 0.0)
    );
}

#[allow(clippy::too_many_arguments)]
pub(super) fn draw_frame_marker(
    svg: &mut String,
    style: &str,
    color: &str,
    cx: f64,
    cy: f64,
    scale: f64,
    radius: f64,
    angle: f64,
    radial: f64,
    tangent: f64,
) {
    let a = angle.to_radians();
    let _ = write!(
        svg,
        "<g transform=\"translate({} {}) rotate({}) scale({})\" fill=\"{color}\">",
        n(cx + radius * scale * a.cos()),
        n(cy + radius * scale * a.sin()),
        n(angle),
        n(scale)
    );
    match style {
        "diamonds" => {
            let _ = write!(
                svg,
                "<path d=\"M {} 0 L 0 {} L {} 0 L 0 {} Z\"/>",
                n(radial),
                n(tangent),
                n(-radial),
                n(-tangent)
            );
        }
        "radar" => {
            let _ = write!(
                svg,
                "<rect x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\" rx=\"0.6\"/>",
                n(-radial),
                n(-tangent * 0.23),
                n(radial * 2.0),
                n(tangent * 0.46)
            );
        }
        "dotted-ring" => {
            let _ = write!(svg, "<circle r=\"{}\"/>", n(radial * 0.45));
        }
        _ => {
            let _ = write!(
                svg,
                "<ellipse rx=\"{}\" ry=\"{}\"/>",
                n(radial),
                n(tangent * 0.7)
            );
        }
    }
    svg.push_str("</g>");
}

#[allow(clippy::too_many_arguments)]
pub(super) fn draw_wave_frame(
    svg: &mut String,
    options: &RenderOptions,
    color: &str,
    cx: f64,
    cy: f64,
    scale: f64,
    mid: f64,
    width: f64,
) {
    let braid = options.frame_style == "braid";
    let tracks = if braid { 2 } else { 1 };
    let rotation = options.frame_rotation.rem_euclid(360.0);
    let samples = (options.frame_count * 24).max(720);
    for track in 0..tracks {
        let mut path = String::new();
        let mut connected = false;
        for index in 0..=samples {
            let angle = index as f64 * 360.0 / samples as f64;
            // 给笔画宽度预留角度，端点圆角不会碰到定位标记。
            if frame_conflicts(options, angle, (width * 0.16 / mid).asin().to_degrees()) {
                connected = false;
                continue;
            }
            let phase = (angle - rotation).to_radians() * options.frame_count as f64
                + track as f64 * std::f64::consts::PI;
            let radius = mid + width * 0.32 * phase.sin();
            let a = angle.to_radians();
            let _ = write!(
                path,
                "{} {} {} ",
                if connected { "L" } else { "M" },
                n(cx + radius * scale * a.cos()),
                n(cy + radius * scale * a.sin())
            );
            connected = true;
        }
        let _ = write!(
            svg,
            "<path d=\"{path}\" fill=\"none\" stroke=\"{color}\" stroke-width=\"{}\" \
            stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
            n(width * scale * if braid { 0.18 } else { 0.28 })
        );
    }
}
