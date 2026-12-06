use image::{imageops, Rgba, RgbaImage};
use std::path::Path;

use crate::{
    build_qr,
    dy::{encode_text, render_raster, EncodeOptions, RenderOptions},
    render_svg_raster,
    scan::reset_scan_work,
    scan::scan_qr_all,
    scan::scan_qr_all_detailed,
    scan::scan_work,
    QRCodeOpts,
};

const FIXTURE_SEED: u32 = 0x2026_1203;

fn next_random(state: &mut u32) -> u32 {
    let mut value = *state;
    value ^= value << 13;
    value ^= value >> 17;
    value ^= value << 5;
    *state = value;
    value
}

pub(crate) fn qr_image(text: &str, size: u32) -> RgbaImage {
    let qr = build_qr(QRCodeOpts {
        data: text.to_owned(),
        size: Some(size),
        margin: Some(8),
        shape: None,
        dots_options: None,
        corners_square_options: None,
        corners_dot_options: None,
        background_options: None,
        image: None,
        image_options: None,
    })
    .expect("valid QR options");
    let svg = qr.render_svg().expect("QR SVG renders");
    let png = render_svg_raster(&svg, "png").expect("QR PNG renders");
    image::load_from_memory(&png)
        .expect("generated QR PNG decodes")
        .to_rgba8()
}

fn multi_qr_grid() -> (RgbaImage, Vec<String>) {
    const WIDTH: u32 = 1280;
    const HEIGHT: u32 = 820;
    const MARGIN: u32 = 24;
    const ROWS: [u32; 3] = [24, 306, 574];
    const COUNTS: [u32; 3] = [3, 2, 3];

    let mut canvas = RgbaImage::from_pixel(WIDTH, HEIGHT, Rgba([255, 255, 255, 255]));
    let mut seed = FIXTURE_SEED;
    let mut placed = Vec::new();
    let mut serial = 0;

    for (row, (&base_y, &count)) in ROWS.iter().zip(COUNTS.iter()).enumerate() {
        let segment = (WIDTH - MARGIN * 2) / count;
        for column in 0..count {
            let size = 142 + next_random(&mut seed) % 61;
            let available_x = segment.saturating_sub(size);
            let x = MARGIN + column * segment + next_random(&mut seed) % (available_x + 1);
            let jitter = (next_random(&mut seed) % 25) as i32 - 12;
            let y = (base_y as i32 + jitter).max(0) as u32;
            let text = if serial == 1 || serial == 6 {
                "duplicate-payload".to_owned()
            } else {
                format!("multi-row-{row}-code-{serial}")
            };
            let code = qr_image(&text, size);
            imageops::overlay(&mut canvas, &code, x as i64, y as i64);
            placed.push((row, y, x, text));
            serial += 1;
        }
    }

    placed.sort_by_key(|(row, _, x, _)| (*row, *x));
    let expected = placed.into_iter().map(|(_, _, _, text)| text).collect();
    (canvas, expected)
}

pub(crate) fn encode_png(image: &RgbaImage) -> Vec<u8> {
    let mut bytes = std::io::Cursor::new(Vec::new());
    image::DynamicImage::ImageRgba8(image.clone())
        .write_to(&mut bytes, image::ImageFormat::Png)
        .expect("composite PNG encodes");
    bytes.into_inner()
}

#[test]
fn detects_multiple_qrs_in_reading_order_and_keeps_same_payload_at_distinct_positions() {
    let (image, expected) = multi_qr_grid();
    let png = encode_png(&image);

    if let Some(path) = std::env::var_os("QRCODE_MULTI_FIXTURE_OUTPUT") {
        let path = Path::new(&path);
        std::fs::create_dir_all(path.parent().expect("fixture has a parent"))
            .expect("fixture directory is created");
        std::fs::write(path, &png).expect("fixture PNG is written");
    }

    assert_eq!(scan_qr_all(&png), expected);
    let detailed = scan_qr_all_detailed(&png);
    assert_eq!(detailed.len(), expected.len());
    assert_eq!(
        detailed
            .iter()
            .map(|item| item.text.as_str())
            .collect::<Vec<_>>(),
        expected.iter().map(String::as_str).collect::<Vec<_>>()
    );
    assert_eq!(
        expected
            .iter()
            .filter(|text| *text == "duplicate-payload")
            .count(),
        2
    );
}

pub(crate) fn dy_image_with_gray_center(text: &str, size: u32) -> RgbaImage {
    let mut center = std::io::Cursor::new(Vec::new());
    image::DynamicImage::ImageRgba8(RgbaImage::from_pixel(48, 48, Rgba([128, 128, 128, 255])))
        .write_to(&mut center, image::ImageFormat::Png)
        .expect("gray center image encodes");
    let encoded = encode_text(text, EncodeOptions::default()).expect("valid Douyin payload");
    let png = render_raster(
        &encoded,
        &RenderOptions {
            size: Some(size),
            margin: 0,
            light_color: "#808080".to_owned(),
            center_image: Some(center.into_inner()),
            ..RenderOptions::default()
        },
        "png",
    )
    .expect("Douyin code with custom center renders");
    image::load_from_memory(&png)
        .expect("generated Douyin PNG decodes")
        .to_rgba8()
}
fn dy_image(text: &str, size: u32) -> RgbaImage {
    let encoded = encode_text(text, EncodeOptions::default()).expect("valid Douyin payload");
    let png = render_raster(
        &encoded,
        &RenderOptions {
            size: Some(size),
            margin: 0,
            ..RenderOptions::default()
        },
        "png",
    )
    .expect("Douyin code PNG renders");
    image::load_from_memory(&png)
        .expect("generated Douyin PNG decodes")
        .to_rgba8()
}

#[test]
fn detects_multiple_douyin_codes_in_reading_order() {
    let mut canvas = RgbaImage::from_pixel(1000, 560, Rgba([255, 255, 255, 255]));
    let left = dy_image("douyin-left", 240);
    let right = dy_image("douyin-right", 240);
    imageops::overlay(&mut canvas, &right, 700, 40);
    imageops::overlay(&mut canvas, &left, 40, 320);

    assert_eq!(
        scan_qr_all(&encode_png(&canvas)),
        ["douyin-right", "douyin-left"]
    );
}

#[test]
fn scanner_grayscale_matches_srgb_luma_for_opaque_color_pixels() {
    let image = image::DynamicImage::ImageRgba8(RgbaImage::from_fn(4, 1, |x, _| match x {
        0 => Rgba([255, 0, 0, 255]),
        1 => Rgba([0, 255, 0, 255]),
        2 => Rgba([0, 0, 255, 255]),
        _ => Rgba([128, 128, 128, 255]),
    }));

    assert_eq!(crate::scan::to_gray_with_white_bg(&image), image.to_luma8());
}

#[test]
fn detects_mixed_qr_and_douyin_codes_in_reading_order() {
    let mut canvas = RgbaImage::from_pixel(1180, 600, Rgba([255, 255, 255, 255]));
    let top_left = qr_image("top-left-qr", 240);
    let top_right = dy_image("top-right-douyin", 240);
    let bottom_left = dy_image("bottom-left-douyin", 240);
    let bottom_right = qr_image("bottom-right-qr", 240);

    imageops::overlay(&mut canvas, &top_left, 30, 30);
    imageops::overlay(&mut canvas, &top_right, 900, 30);
    imageops::overlay(&mut canvas, &bottom_left, 30, 320);
    imageops::overlay(&mut canvas, &bottom_right, 900, 320);

    assert_eq!(
        scan_qr_all(&encode_png(&canvas)),
        [
            "top-left-qr",
            "top-right-douyin",
            "bottom-left-douyin",
            "bottom-right-qr"
        ]
    );
}

#[test]
fn retains_small_douyin_code_outside_qr_exclusion() {
    let mut canvas = RgbaImage::from_pixel(600, 420, Rgba([255, 255, 255, 255]));
    let qr = qr_image("nearby-qr", 360);
    let douyin = dy_image("nearby-small-douyin", 72);
    imageops::overlay(&mut canvas, &qr, 8, 30);
    imageops::overlay(&mut canvas, &douyin, 500, 174);
    let png = encode_png(&canvas);
    crate::dy::reset_dy_search_work();

    if let Some(path) = std::env::var_os("QRCODE_MIXED_SMALL_FIXTURE_OUTPUT") {
        let path = Path::new(&path);
        std::fs::create_dir_all(path.parent().expect("fixture has a parent"))
            .expect("fixture directory is created");
        std::fs::write(path, &png).expect("mixed-size fixture PNG is written");
    }

    assert_eq!(scan_qr_all(&png), ["nearby-qr", "nearby-small-douyin"]);
    let work = crate::dy::dy_search_work();
    assert!(work.locator_candidates > 0);
    assert!(work.scale_samples > 0);
    assert!(
        work.scale_samples <= 300,
        "small-code scan work regressed above the pre-refinement baseline: {work:?}"
    );
}

#[test]
fn detects_multiple_custom_center_douyin_codes_using_global_finders() {
    let mut canvas = RgbaImage::from_pixel(1040, 360, Rgba([255, 255, 255, 255]));
    let expected = [
        "custom-center-left",
        "custom-center-middle",
        "custom-center-right",
    ];

    for (index, text) in expected.iter().enumerate() {
        let code = dy_image_with_gray_center(text, 300);
        imageops::overlay(&mut canvas, &code, 20 + index as i64 * 350, 30);
    }

    let gray = image::DynamicImage::ImageRgba8(canvas.clone()).to_luma8();
    let decoded = crate::dy::decode_gray_all_detailed_excluding(&gray, &[]);
    assert_eq!(
        decoded
            .iter()
            .map(|item| item.text.as_str())
            .collect::<Vec<_>>(),
        expected
    );
    assert_eq!(scan_qr_all(&encode_png(&canvas)), expected);
}

#[test]
fn finds_a_low_contrast_qr_after_two_clear_qrs_in_a_mixed_scale_image() {
    let mut canvas = RgbaImage::from_pixel(2400, 1500, Rgba([212, 212, 212, 255]));
    let left = qr_image("large-left", 300);
    let right = qr_image("large-right", 300);
    let mut low_contrast = qr_image("low-contrast-region", 180);
    for pixel in low_contrast.pixels_mut() {
        let value = if pixel[0] < 128 { 202 } else { 212 };
        *pixel = Rgba([value, value, value, 255]);
    }
    imageops::overlay(&mut canvas, &left, 50, 50);
    imageops::overlay(&mut canvas, &right, 2050, 50);
    imageops::overlay(&mut canvas, &low_contrast, 1110, 1100);

    assert_eq!(
        scan_qr_all(&encode_png(&canvas)),
        ["large-left", "large-right", "low-contrast-region"]
    );
}

#[test]
fn enhanced_scan_adds_a_low_contrast_qr_after_finding_two_clear_qrs() {
    let mut canvas = RgbaImage::from_pixel(1150, 460, Rgba([255, 255, 255, 255]));
    let left = qr_image("clear-left", 210);
    let middle = qr_image("clear-middle", 210);
    let mut low_contrast = qr_image("low-contrast-right", 210);
    for pixel in low_contrast.pixels_mut() {
        let value = if pixel[0] < 128 { 252 } else { 255 };
        *pixel = Rgba([value, value, value, 255]);
    }

    imageops::overlay(&mut canvas, &left, 36, 112);
    imageops::overlay(&mut canvas, &middle, 452, 112);
    imageops::overlay(&mut canvas, &low_contrast, 868, 112);

    assert_eq!(
        scan_qr_all(&encode_png(&canvas)),
        ["clear-left", "clear-middle", "low-contrast-right"]
    );
}

#[test]
fn returns_no_results_for_blank_or_invalid_images() {
    let blank = RgbaImage::from_pixel(160, 120, Rgba([255, 255, 255, 255]));
    let png = encode_png(&blank);
    if let Some(path) = std::env::var_os("QRCODE_BLANK_FIXTURE_OUTPUT") {
        let path = Path::new(&path);
        std::fs::create_dir_all(path.parent().expect("fixture has a parent"))
            .expect("fixture directory is created");
        std::fs::write(path, &png).expect("blank fixture PNG is written");
    }
    assert!(scan_qr_all(&png).is_empty());
    assert!(scan_qr_all(&[]).is_empty());
}

#[test]
fn repeated_preprocessing_and_region_hits_are_deduplicated_by_location() {
    let mut canvas = RgbaImage::from_pixel(1600, 1200, Rgba([255, 255, 255, 255]));
    let qr = qr_image("single-physical-code", 220);
    imageops::overlay(&mut canvas, &qr, 680, 490);
    assert_eq!(scan_qr_all(&encode_png(&canvas)), ["single-physical-code"]);
}

#[test]
fn detects_more_than_eight_douyin_codes_without_truncating_candidates() {
    let mut canvas = RgbaImage::from_pixel(800, 800, Rgba([255, 255, 255, 255]));
    let expected = (0..9)
        .map(|index| format!("dy-grid-{index}"))
        .collect::<Vec<_>>();

    for (index, text) in expected.iter().enumerate() {
        let code = dy_image(text, 205);
        let column = (index % 3) as i64;
        let row = (index / 3) as i64;
        imageops::overlay(&mut canvas, &code, 24 + column * 258, 24 + row * 258);
    }

    assert_eq!(scan_qr_all(&encode_png(&canvas)), expected);
}

#[test]
fn keeps_neighboring_qrs_as_distinct_codes() {
    let mut canvas = RgbaImage::from_pixel(430, 230, Rgba([255, 255, 255, 255]));
    let left = qr_image("neighbor-left", 190);
    let right = qr_image("neighbor-right", 190);
    imageops::overlay(&mut canvas, &left, 20, 20);
    imageops::overlay(&mut canvas, &right, 214, 20);

    assert_eq!(
        scan_qr_all(&encode_png(&canvas)),
        ["neighbor-left", "neighbor-right"]
    );
}

#[test]
fn single_qr_does_not_fall_through_full_image_strategy_ladder() {
    let qr = qr_image("single-fast-path", 360);
    reset_scan_work();

    assert_eq!(scan_qr_all(&encode_png(&qr)), ["single-fast-path"]);

    let work = scan_work();
    assert_eq!(
        work.candidate_passes, 1,
        "full-frame QR should stop redundant preprocessing passes: {work:?}"
    );
    assert!(
        work.decode_passes <= 4,
        "single QR used {} decode passes: {work:?}",
        work.decode_passes
    );
    assert_eq!(
        work.region_passes, 0,
        "single QR must not scan regions: {work:?}"
    );
}

#[test]
fn confirmed_qr_exclusion_avoids_douyin_component_flood_fill() {
    let qr = qr_image("single-fast-path", 360);
    crate::dy::reset_component_pixels_visited();
    crate::dy::reset_dy_decode_passes();

    assert_eq!(scan_qr_all(&encode_png(&qr)), ["single-fast-path"]);

    let visited = crate::dy::component_pixels_visited();
    assert!(
        visited < 1_000_000,
        "QR pixels still caused excessive Douyin component flood-fill work: {visited}"
    );
    assert_eq!(
        crate::dy::dy_decode_passes(),
        1,
        "QR exclusion should avoid redundant upscaled full-image Douyin searches"
    );
}

#[test]
fn large_blank_image_does_not_scan_regions() {
    let blank = RgbaImage::from_pixel(1920, 1080, Rgba([255, 255, 255, 255]));
    reset_scan_work();

    assert!(scan_qr_all(&encode_png(&blank)).is_empty());

    let work = scan_work();
    assert!(
        work.decode_passes <= 4,
        "blank image used {} decode passes: {work:?}",
        work.decode_passes
    );
    assert_eq!(
        work.region_passes, 0,
        "blank image must not scan regions: {work:?}"
    );
    assert_eq!(
        work.candidate_passes, 0,
        "uniform blank image should bypass QR candidate detection: {work:?}"
    );
}
#[test]
fn finds_inverted_qr() {
    let mut qr = qr_image("inverted-fast-path", 300);
    for pixel in qr.pixels_mut() {
        pixel.0[0] = 255 - pixel.0[0];
        pixel.0[1] = 255 - pixel.0[1];
        pixel.0[2] = 255 - pixel.0[2];
    }

    assert_eq!(scan_qr_all(&encode_png(&qr)), ["inverted-fast-path"]);
}

#[test]
fn finds_styled_qr_with_gradient_and_rounded_modules() {
    let qr = build_qr(QRCodeOpts {
        data: "styled-fast-path".to_owned(),
        size: Some(360),
        margin: Some(8),
        shape: None,
        dots_options: Some(crate::DotsOpts {
            dot_type: "extra-rounded".to_owned(),
            scale: None,
            roundness: None,
            rotation: None,
            color: None,
            gradient: Some(crate::GradientOpts {
                color_from: "#23395d".to_owned(),
                color_to: "#7a2048".to_owned(),
            }),
        }),
        corners_square_options: Some(crate::CornersSquareOpts {
            corner_type: "extra-rounded".to_owned(),
            color: Some("#23395d".to_owned()),
            gradient: None,
        }),
        corners_dot_options: Some(crate::CornersDotOpts {
            corner_type: "dot".to_owned(),
            color: Some("#7a2048".to_owned()),
            gradient: None,
        }),
        background_options: Some(crate::BackgroundOpts {
            color: None,
            transparent: Some(true),
            gradient: None,
            round: None,
        }),
        image: None,
        image_options: None,
    })
    .expect("styled QR options");
    let svg = qr.render_svg().expect("styled QR renders");
    let png = render_svg_raster(&svg, "png").expect("styled QR rasterizes");
    let image = image::load_from_memory(&png)
        .expect("styled QR decodes")
        .to_rgba8();

    assert_eq!(scan_qr_all(&encode_png(&image)), ["styled-fast-path"]);
}
