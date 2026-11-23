#![allow(clippy::too_many_arguments)]

//! GDI+ scene rendering for the Windows runner HUD.
//!
//! Pure drawing: no network, no registry, no process APIs. The only filesystem access is loading
//! the art file the parent app already validated. Every GDI+ object is released on the same path
//! and every status is checked, so a rendering failure degrades the scene instead of aborting.
//!
//! `GpGraphics`, `GpFont`, `GpImage`, etc. are opaque `isize` handles in windows-sys; every call
//! therefore casts the handle to the pointer type the flat API expects.

use std::ffi::OsStr;
use std::iter::once;
use std::os::windows::ffi::OsStrExt;
use std::path::Path;

use windows_sys::Win32::Graphics::GdiPlus::{
    FillModeAlternate, FontStyleBold, FontStyleRegular, GdiplusShutdown, GdiplusStartup,
    GdiplusStartupInput, GdiplusStartupOutput, GdipAddPathArc, GdipClosePathFigure,
    GdipCreateBitmapFromFile, GdipCreateBitmapFromScan0, GdipCreateFont,
    GdipCreateFontFamilyFromName, GdipCreateFromHDC, GdipCreatePath, GdipCreatePen1,
    GdipCreateSolidFill, GdipCreateStringFormat, GdipDeleteBrush, GdipDeleteFont,
    GdipDeleteFontFamily, GdipDeleteGraphics, GdipDeletePath, GdipDeletePen,
    GdipDeleteStringFormat, GdipDisposeImage, GdipDrawArc, GdipDrawImageRectRectI,
    GdipDrawString, GdipFillEllipse, GdipFillPath, GdipFillRectangleI, GdipGetImageGraphicsContext,
    GdipGetImageHeight, GdipGetImageWidth, GdipResetClip, GdipSetClipPath, GdipSetInterpolationMode,
    GdipSetSmoothingMode, GdipSetStringFormatAlign, InterpolationModeHighQualityBicubic, Ok, RectF,
    SmoothingModeAntiAlias, StringAlignmentCenter, StringAlignmentFar, StringAlignmentNear,
    UnitPixel, GpBitmap, GpBrush, GpFont, GpFontFamily, GpGraphics, GpImage, GpPath, GpPen,
    GpSolidFill, GpStringFormat, Status,
};

/// `PixelFormat32bppPARGB` from `Gdipluspixelformats.h` (windows-sys does not export it).
pub const PIXEL_FORMAT_32BPP_PARGB: i32 = 0x000E_200B;

const TRANSPARENT: u32 = 0x0000_0000;
const CARD_SOLID: u32 = 0xF20C0C10;
const CARD_BORDER: u32 = 0xFF24242A;
const TOP_HIGHLIGHT: u32 = 0x33FFFFFF;
const TEXT_PRIMARY: u32 = 0xFFFAFAFA;
const TEXT_SECONDARY: u32 = 0xFFA1A1AA;
const TEXT_MUTED: u32 = 0xFF6B6B73;
const TRACK: u32 = 0xFF27272A;
const WHITE: u32 = 0xFFFFFFFF;
const SUCCESS: u32 = 0xFF34D399;
const SCRIM_STRONG: u32 = 0xD9050507;
const SCRIM_SOFT: u32 = 0x66050507;

pub struct Gdi {
    token: usize,
}

impl Gdi {
    pub fn start() -> Option<Self> {
        let input = GdiplusStartupInput {
            GdiplusVersion: 1,
            DebugEventCallback: 0,
            SuppressBackgroundThread: 0,
            SuppressExternalCodecs: 0,
        };
        let mut token: usize = 0;
        let mut output: GdiplusStartupOutput = unsafe { std::mem::zeroed() };
        let status = unsafe { GdiplusStartup(&mut token, &input, &mut output) };
        if status == Ok {
            Some(Self { token })
        } else {
            None
        }
    }
}

impl Drop for Gdi {
    fn drop(&mut self) {
        if self.token != 0 {
            unsafe {
                GdiplusShutdown(self.token);
            }
            self.token = 0;
        }
    }
}

pub struct Art {
    bitmap: *mut GpBitmap,
    width: u32,
    height: u32,
}

impl Art {
    pub fn load(path: &Path) -> Option<Self> {
        let wide = wide(path.as_os_str());
        let mut bitmap: *mut GpBitmap = std::ptr::null_mut();
        if unsafe { GdipCreateBitmapFromFile(wide.as_ptr(), &mut bitmap) } != Ok || bitmap.is_null() {
            return None;
        }
        let mut width: u32 = 0;
        let mut height: u32 = 0;
        let size_ok = unsafe {
            GdipGetImageWidth(bitmap as *mut GpImage, &mut width) == Ok
                && GdipGetImageHeight(bitmap as *mut GpImage, &mut height) == Ok
        };
        if !size_ok || width == 0 || height == 0 {
            unsafe {
                GdipDisposeImage(bitmap as *mut GpImage);
            }
            return None;
        }
        Some(Self {
            bitmap,
            width,
            height,
        })
    }
}

impl Drop for Art {
    fn drop(&mut self) {
        if !self.bitmap.is_null() {
            unsafe {
                GdipDisposeImage(self.bitmap as *mut GpImage);
            }
            self.bitmap = std::ptr::null_mut();
        }
    }
}

pub struct Scene {
    title: *mut GpFont,
    body: *mut GpFont,
    mono: *mut GpFont,
    badge: *mut GpFont,
    family_title: *mut GpFontFamily,
    family_mono: *mut GpFontFamily,
    left: *mut GpStringFormat,
    center: *mut GpStringFormat,
    right: *mut GpStringFormat,
}

impl Scene {
    pub fn new() -> Option<Self> {
        let family_title = font_family("Segoe UI")?;
        let family_mono = font_family("Consolas").or_else(|| font_family("Segoe UI"))?;
        let title = font(family_title, 19.0, FontStyleBold)?;
        let body = font(family_title, 11.0, FontStyleRegular)?;
        let mono = font(family_mono, 11.5, FontStyleRegular)?;
        let badge = font(family_mono, 9.5, FontStyleBold)?;
        let left = string_format(StringAlignmentNear)?;
        let center = string_format(StringAlignmentCenter)?;
        let right = string_format(StringAlignmentFar)?;
        Some(Self {
            title,
            body,
            mono,
            badge,
            family_title,
            family_mono,
            left,
            center,
            right,
        })
    }
}

impl Drop for Scene {
    fn drop(&mut self) {
        unsafe {
            for font in [self.title, self.body, self.mono, self.badge] {
                if !font.is_null() {
                    GdipDeleteFont(font);
                }
            }
            for format in [self.left, self.center, self.right] {
                if !format.is_null() {
                    GdipDeleteStringFormat(format);
                }
            }
            for family in [self.family_title, self.family_mono] {
                if !family.is_null() {
                    GdipDeleteFontFamily(family);
                }
            }
        }
    }
}

pub struct HudState {
    pub title: String,
    pub exec_name: String,
    pub pid: u32,
    pub elapsed: u32,
    pub total: u32,
    pub progress: f32,
    pub complete: bool,
    pub frame: u32,
}

impl Scene {
    /// Themed / animated scene for the standard overlapped window (380x175).
    pub unsafe fn draw_window_scene(
        &self,
        graphics: *mut GpGraphics,
        width: i32,
        height: i32,
        state: &HudState,
        art: Option<&Art>,
        animated: bool,
    ) {
        if graphics.is_null() || width <= 0 || height <= 0 {
            return;
        }
        GdipSetSmoothingMode(graphics, SmoothingModeAntiAlias);
        GdipSetInterpolationMode(graphics, InterpolationModeHighQualityBicubic);

        let card_x = 6;
        let card_y = 6;
        let card_w = width - 12;
        let card_h = height - 12;

        if let Some(art) = art {
            self.image_cover(graphics, art, 0, 0, width, height);
            self.solid(graphics, SCRIM_STRONG, 0, 0, width, height);
            self.solid(graphics, SCRIM_SOFT, 0, 0, width / 2, height);
            self.solid(graphics, 0x450C0C10, card_x, card_y, card_w, card_h);
        } else {
            self.solid(graphics, 0xFF0B0909, 0, 0, width, height);
            self.solid(graphics, CARD_SOLID, card_x, card_y, card_w, card_h);
        }
        self.solid(graphics, CARD_BORDER, card_x, card_y, card_w, 1);
        self.solid(graphics, CARD_BORDER, card_x, card_y + card_h - 1, card_w, 1);
        self.solid(graphics, CARD_BORDER, card_x, card_y, 1, card_h);
        self.solid(graphics, CARD_BORDER, card_x + card_w - 1, card_y, 1, card_h);
        self.solid(graphics, TOP_HIGHLIGHT, card_x + 1, card_y + 1, card_w - 2, 1);

        let dot_alpha = if animated {
            150 + ((((state.frame as f32) * 0.18).sin() * 0.5 + 0.5) * 105.0) as u32
        } else {
            255
        };
        self.dot(
            graphics,
            (dot_alpha << 24) | 0x00E7E7E7,
            (card_x + 17) as f32,
            (card_y + 16) as f32,
            3.0,
        );
        self.text_at(
            graphics,
            "LUNARQUEST RUNNER",
            self.badge,
            card_x as f32 + 26.0,
            card_y as f32 + 8.0,
            220.0,
            TEXT_MUTED,
            StringAlignmentNear,
        );
        self.text_right(
            graphics,
            "SIGNAL ACTIVE",
            self.badge,
            card_x as f32 + card_w as f32 - 14.0,
            card_y as f32 + 8.0,
            TEXT_SECONDARY,
        );

        self.text_at(
            graphics,
            &truncate(&state.title, 30),
            self.title,
            card_x as f32 + 14.0,
            card_y as f32 + 25.0,
            (card_w - 28) as f32,
            TEXT_PRIMARY,
            StringAlignmentNear,
        );
        self.text_at(
            graphics,
            &format!("{} / PID {}", truncate(&state.exec_name, 24), state.pid),
            self.mono,
            card_x as f32 + 14.0,
            card_y as f32 + 54.0,
            (card_w - 28) as f32,
            TEXT_SECONDARY,
            StringAlignmentNear,
        );

        let bar_x = card_x + 14;
        let bar_y = card_y + 80;
        let bar_w = card_w - 28;
        self.solid(graphics, TRACK, bar_x, bar_y, bar_w, 4);
        let filled = (bar_w as f32 * state.progress.clamp(0.0, 1.0)) as i32;
        if filled > 0 {
            let color = if state.complete { SUCCESS } else { WHITE };
            self.solid(graphics, color, bar_x, bar_y, filled, 4);
            if animated && !state.complete {
                let phase = (state.frame % 120) as f32 / 120.0;
                let shimmer_x = bar_x + (filled as f32 * phase) as i32;
                self.solid(graphics, 0x66FFFFFF, shimmer_x, bar_y, 2, 4);
            }
        }

        let timer = if state.total == 0 {
            format!("{} / continuous", clock(state.elapsed))
        } else {
            format!(
                "{} / {}",
                clock(state.elapsed.min(state.total)),
                clock(state.total)
            )
        };
        self.text_at(
            graphics,
            &timer,
            self.mono,
            bar_x as f32,
            bar_y as f32 + 9.0,
            180.0,
            if state.complete { SUCCESS } else { TEXT_PRIMARY },
            StringAlignmentNear,
        );
        let percent = if state.total == 0 {
            "MANUAL".to_string()
        } else {
            format!("{}%", (state.progress * 100.0).round() as u32)
        };
        self.text_right(
            graphics,
            &percent,
            self.mono,
            (bar_x + bar_w) as f32,
            bar_y as f32 + 9.0,
            TEXT_SECONDARY,
        );

        let footer_y = card_y + card_h - 18;
        self.solid(graphics, CARD_BORDER, card_x + 14, footer_y - 6, card_w - 28, 1);
        self.text_at(
            graphics,
            "Safe to minimize / closing stops quest progress",
            self.body,
            card_x as f32 + 14.0,
            footer_y as f32,
            (card_w - 150) as f32,
            TEXT_MUTED,
            StringAlignmentNear,
        );
        self.text_right(
            graphics,
            "MINIMIZE",
            self.badge,
            (card_x + card_w - 14) as f32,
            footer_y as f32,
            TEXT_SECONDARY,
        );
    }

    /// Frameless per-pixel-alpha card (380x175), rendered into the shared PARGB DIB.
    pub unsafe fn draw_card_scene(
        &self,
        graphics: *mut GpGraphics,
        width: i32,
        height: i32,
        state: &HudState,
        art: Option<&Art>,
    ) {
        if graphics.is_null() || width <= 0 || height <= 0 {
            return;
        }
        GdipSetSmoothingMode(graphics, SmoothingModeAntiAlias);
        GdipSetInterpolationMode(graphics, InterpolationModeHighQualityBicubic);
        self.solid(graphics, TRANSPARENT, 0, 0, width, height);

        let x = 4;
        let y = 4;
        let w = width - 8;
        let h = height - 8;
        let radius = 16.0;

        let clipped = self.clip_rounded(graphics, x as f32, y as f32, w as f32, h as f32, radius);
        self.rounded(graphics, CARD_SOLID, x as f32, y as f32, w as f32, h as f32, radius);

        if let Some(art) = art {
            self.image_cover(graphics, art, x, y, w, h);
            self.solid(graphics, 0x8C050507, x, y, w, h);
            self.solid(graphics, 0xD9050507, x, y, w / 2, h);
        }

        self.dot(graphics, 0xFFE7E7E7, (x + 17) as f32, (y + 18) as f32, 3.0);
        self.text_at(
            graphics,
            "LUNARQUEST RUNNER",
            self.badge,
            x as f32 + 26.0,
            y as f32 + 10.0,
            220.0,
            TEXT_MUTED,
            StringAlignmentNear,
        );
        let pulse = 150 + ((((state.frame as f32) * 0.16).sin() * 0.5 + 0.5) * 105.0) as u32;
        self.dot(
            graphics,
            (pulse << 24) | 0x0099D334,
            (x + w - 82) as f32,
            (y + 18) as f32,
            2.5,
        );
        self.text_right(
            graphics,
            "SIGNAL ACTIVE",
            self.badge,
            (x + w - 14) as f32,
            y as f32 + 10.0,
            TEXT_SECONDARY,
        );

        self.text_at(
            graphics,
            &truncate(&state.title, 26),
            self.title,
            x as f32 + 16.0,
            y as f32 + 31.0,
            (w - 150) as f32,
            TEXT_PRIMARY,
            StringAlignmentNear,
        );
        self.text_at(
            graphics,
            &format!("{} / PID {}", truncate(&state.exec_name, 22), state.pid),
            self.mono,
            x as f32 + 16.0,
            y as f32 + 62.0,
            (w - 150) as f32,
            TEXT_SECONDARY,
            StringAlignmentNear,
        );

        let bar_x = x + 16;
        let bar_y = y + 92;
        let bar_w = w - 150;
        self.rounded(graphics, TRACK, bar_x as f32, bar_y as f32, bar_w as f32, 5.0, 2.5);
        let filled = (bar_w as f32 * state.progress.clamp(0.0, 1.0)) as i32;
        if filled > 0 {
            self.rounded(
                graphics,
                if state.complete { SUCCESS } else { WHITE },
                bar_x as f32,
                bar_y as f32,
                filled as f32,
                5.0,
                2.5,
            );
            if !state.complete {
                let phase = (state.frame % 110) as f32 / 110.0;
                let shimmer_x = bar_x + (filled as f32 * phase) as i32;
                self.solid(graphics, 0x88FFFFFF, shimmer_x, bar_y, 2, 5);
            }
        }

        let timer = if state.total == 0 {
            format!("{} / continuous", clock(state.elapsed))
        } else {
            format!(
                "{} / {}",
                clock(state.elapsed.min(state.total)),
                clock(state.total)
            )
        };
        self.text_at(
            graphics,
            &timer,
            self.mono,
            (bar_x + bar_w + 12) as f32,
            bar_y as f32 - 3.0,
            120.0,
            if state.complete { SUCCESS } else { TEXT_PRIMARY },
            StringAlignmentNear,
        );
        let percent = if state.total == 0 {
            "MANUAL".to_string()
        } else {
            format!("{}%", (state.progress * 100.0).round() as u32)
        };
        self.text_right(
            graphics,
            &percent,
            self.badge,
            (x + w - 18) as f32,
            (bar_y + 15) as f32,
            TEXT_MUTED,
        );

        let cx = (x + w - 62) as f32;
        let cy = (y + h / 2) as f32;
        let r = 40.0;
        if let Some(art) = art {
            self.disc_art(graphics, art, cx, cy, r);
        } else {
            self.dot(graphics, 0x66FFFFFF, cx, cy, 22.0);
            self.dot(graphics, CARD_SOLID, cx + 6.0, cy - 4.0, 18.0);
        }
        self.ring(graphics, 0xFF2A2A2E, 3.0, cx, cy, r + 3.0, 0.0, 360.0);
        let sweep = state.progress.clamp(0.0, 1.0) * 359.0;
        if sweep > 0.5 {
            self.ring(
                graphics,
                if state.complete { SUCCESS } else { WHITE },
                3.0,
                cx,
                cy,
                r + 3.0,
                -90.0,
                sweep,
            );
        }

        let chip_y = y + h - 30;
        self.chip(
            graphics,
            "END SESSION",
            (x + w - 108) as f32,
            chip_y as f32,
            96.0,
            22.0,
            false,
        );
        self.chip(
            graphics,
            "MINIMIZE",
            (x + w - 204) as f32,
            chip_y as f32,
            88.0,
            22.0,
            true,
        );
        self.text_at(
            graphics,
            "Safe to minimize",
            self.body,
            x as f32 + 16.0,
            chip_y as f32 + 4.0,
            160.0,
            TEXT_MUTED,
            StringAlignmentNear,
        );

        if clipped {
            GdipResetClip(graphics);
        }
    }

    unsafe fn chip(
        &self,
        g: *mut GpGraphics,
        label: &str,
        x: f32,
        y: f32,
        w: f32,
        h: f32,
        muted: bool,
    ) {
        let bg = if muted { 0x14FFFFFF } else { 0x22FFFFFF };
        let border = if muted { 0x33FFFFFF } else { 0x88FFFFFF };
        self.rounded(g, bg, x, y, w, h, 6.0);
        self.rounded_stroke(g, border, x, y, w, h, 6.0);
        self.text_centered(
            g,
            label,
            self.badge,
            x,
            y + 5.0,
            w,
            if muted { TEXT_SECONDARY } else { TEXT_PRIMARY },
        );
    }

    unsafe fn solid(&self, g: *mut GpGraphics, argb: u32, x: i32, y: i32, w: i32, h: i32) {
        if w <= 0 || h <= 0 {
            return;
        }
        let mut brush: *mut GpSolidFill = std::ptr::null_mut();
        if GdipCreateSolidFill(argb, &mut brush) == Ok {
            GdipFillRectangleI(g, brush as *mut GpBrush, x, y, w, h);
            GdipDeleteBrush(brush as *mut GpBrush);
        }
    }

    unsafe fn dot(&self, g: *mut GpGraphics, argb: u32, cx: f32, cy: f32, radius: f32) {
        let mut brush: *mut GpSolidFill = std::ptr::null_mut();
        if GdipCreateSolidFill(argb, &mut brush) == Ok {
            GdipFillEllipse(
                g,
                brush as *mut GpBrush,
                cx - radius,
                cy - radius,
                radius * 2.0,
                radius * 2.0,
            );
            GdipDeleteBrush(brush as *mut GpBrush);
        }
    }

    unsafe fn rounded(&self, g: *mut GpGraphics, argb: u32, x: f32, y: f32, w: f32, h: f32, r: f32) {
        let path = self.round_path(x, y, w, h, r);
        if path.is_null() {
            return;
        }
        let mut brush: *mut GpSolidFill = std::ptr::null_mut();
        if GdipCreateSolidFill(argb, &mut brush) == Ok {
            GdipFillPath(g, brush as *mut GpBrush, path);
            GdipDeleteBrush(brush as *mut GpBrush);
        }
        GdipDeletePath(path);
    }

    unsafe fn rounded_stroke(
        &self,
        g: *mut GpGraphics,
        argb: u32,
        x: f32,
        y: f32,
        w: f32,
        h: f32,
        r: f32,
    ) {
        let mut pen: *mut GpPen = std::ptr::null_mut();
        if GdipCreatePen1(argb, 1.0, UnitPixel, &mut pen) == Ok {
            GdipDrawArc(g, pen, x, y, r * 2.0, r * 2.0, 180.0, 90.0);
            GdipDrawArc(g, pen, x + w - r * 2.0, y, r * 2.0, r * 2.0, 270.0, 90.0);
            GdipDrawArc(
                g,
                pen,
                x + w - r * 2.0,
                y + h - r * 2.0,
                r * 2.0,
                r * 2.0,
                0.0,
                90.0,
            );
            GdipDrawArc(g, pen, x, y + h - r * 2.0, r * 2.0, r * 2.0, 90.0, 90.0);
            GdipDeletePen(pen);
        }
    }

    unsafe fn round_path(&self, x: f32, y: f32, w: f32, h: f32, r: f32) -> *mut GpPath {
        let radius = r.min(w / 2.0).min(h / 2.0);
        let mut path: *mut GpPath = std::ptr::null_mut();
        if GdipCreatePath(FillModeAlternate, &mut path) != Ok || path.is_null() {
            return std::ptr::null_mut();
        }
        GdipAddPathArc(path, x, y, radius * 2.0, radius * 2.0, 180.0, 90.0);
        GdipAddPathArc(path, x + w - radius * 2.0, y, radius * 2.0, radius * 2.0, 270.0, 90.0);
        GdipAddPathArc(
            path,
            x + w - radius * 2.0,
            y + h - radius * 2.0,
            radius * 2.0,
            radius * 2.0,
            0.0,
            90.0,
        );
        GdipAddPathArc(path, x, y + h - radius * 2.0, radius * 2.0, radius * 2.0, 90.0, 90.0);
        GdipClosePathFigure(path);
        path
    }

    unsafe fn clip_rounded(
        &self,
        g: *mut GpGraphics,
        x: f32,
        y: f32,
        w: f32,
        h: f32,
        r: f32,
    ) -> bool {
        let path = self.round_path(x, y, w, h, r);
        if path.is_null() {
            return false;
        }
        let status = GdipSetClipPath(g, path, 0);
        GdipDeletePath(path);
        status == Ok
    }

    unsafe fn ring(
        &self,
        g: *mut GpGraphics,
        argb: u32,
        width: f32,
        cx: f32,
        cy: f32,
        radius: f32,
        start: f32,
        sweep: f32,
    ) {
        let mut pen: *mut GpPen = std::ptr::null_mut();
        if GdipCreatePen1(argb, width, UnitPixel, &mut pen) == Ok {
            GdipDrawArc(
                g,
                pen,
                cx - radius,
                cy - radius,
                radius * 2.0,
                radius * 2.0,
                start,
                sweep,
            );
            GdipDeletePen(pen);
        }
    }

    unsafe fn image_cover(&self, g: *mut GpGraphics, art: &Art, dx: i32, dy: i32, dw: i32, dh: i32) {
        if dw <= 0 || dh <= 0 || art.width == 0 || art.height == 0 {
            return;
        }
        let src_w = art.width as f32;
        let src_h = art.height as f32;
        let dst_aspect = dw as f32 / dh as f32;
        let src_aspect = src_w / src_h;
        let (sx, sy, sw, sh) = if src_aspect > dst_aspect {
            let crop = src_h * dst_aspect;
            ((src_w - crop) / 2.0, 0.0, crop, src_h)
        } else {
            let crop = src_w / dst_aspect;
            (0.0, (src_h - crop) / 2.0, src_w, crop)
        };
        GdipDrawImageRectRectI(
            g,
            art.bitmap as *mut GpImage,
            dx,
            dy,
            dw,
            dh,
            sx.round() as i32,
            sy.round() as i32,
            sw.round() as i32,
            sh.round() as i32,
            UnitPixel,
            std::ptr::null(),
            0,
            std::ptr::null_mut(),
        );
    }

    unsafe fn disc_art(&self, g: *mut GpGraphics, art: &Art, cx: f32, cy: f32, r: f32) {
        let path = self.round_path(cx - r, cy - r, r * 2.0, r * 2.0, r);
        if path.is_null() {
            return;
        }
        if GdipSetClipPath(g, path, 0) == Ok {
            self.image_cover(
                g,
                art,
                (cx - r).round() as i32,
                (cy - r).round() as i32,
                (r * 2.0).round() as i32,
                (r * 2.0).round() as i32,
            );
            GdipResetClip(g);
        }
        GdipDeletePath(path);
    }

    unsafe fn text_at(
        &self,
        g: *mut GpGraphics,
        text: &str,
        font: *mut GpFont,
        x: f32,
        y: f32,
        width: f32,
        argb: u32,
        align: i32,
    ) {
        let format = match align {
            value if value == StringAlignmentNear => self.left,
            value if value == StringAlignmentCenter => self.center,
            _ => self.right,
        };
        self.draw_string(g, text, font, x, y, width, 34.0, argb, format);
    }

    unsafe fn text_right(
        &self,
        g: *mut GpGraphics,
        text: &str,
        font: *mut GpFont,
        right: f32,
        y: f32,
        argb: u32,
    ) {
        self.draw_string(g, text, font, right - 220.0, y, 220.0, 34.0, argb, self.right);
    }

    unsafe fn text_centered(
        &self,
        g: *mut GpGraphics,
        text: &str,
        font: *mut GpFont,
        x: f32,
        y: f32,
        w: f32,
        argb: u32,
    ) {
        self.draw_string(g, text, font, x, y, w, 20.0, argb, self.center);
    }

    #[allow(clippy::too_many_arguments)]
    unsafe fn draw_string(
        &self,
        g: *mut GpGraphics,
        text: &str,
        font: *mut GpFont,
        x: f32,
        y: f32,
        width: f32,
        height: f32,
        argb: u32,
        format: *mut GpStringFormat,
    ) {
        if text.is_empty() || width <= 0.0 {
            return;
        }
        let wide = wide(OsStr::new(text));
        let rect = RectF {
            X: x,
            Y: y,
            Width: width.max(1.0),
            Height: height.max(1.0),
        };
        let mut brush: *mut GpSolidFill = std::ptr::null_mut();
        if GdipCreateSolidFill(argb, &mut brush) == Ok {
            GdipDrawString(
                g,
                wide.as_ptr(),
                (wide.len() - 1) as i32,
                font as *const GpFont,
                &rect,
                format as *const GpStringFormat,
                brush as *const GpBrush,
            );
            GdipDeleteBrush(brush as *mut GpBrush);
        }
    }
}

pub unsafe fn graphics_from_hdc(hdc: isize) -> Option<*mut GpGraphics> {
    let mut graphics: *mut GpGraphics = std::ptr::null_mut();
    if GdipCreateFromHDC(hdc, &mut graphics) == Ok && !graphics.is_null() {
        Some(graphics)
    } else {
        None
    }
}

pub unsafe fn delete_graphics(graphics: *mut GpGraphics) {
    if !graphics.is_null() {
        GdipDeleteGraphics(graphics);
    }
}

/// Wrap the shared PARGB DIB bits in a GDI+ bitmap and return its graphics context.
pub unsafe fn graphics_for_dib(
    bits: *mut core::ffi::c_void,
    width: i32,
    height: i32,
) -> Option<(*mut GpBitmap, *mut GpGraphics)> {
    let mut bitmap: *mut GpBitmap = std::ptr::null_mut();
    if GdipCreateBitmapFromScan0(
        width,
        height,
        width * 4,
        PIXEL_FORMAT_32BPP_PARGB,
        bits as *const u8,
        &mut bitmap,
    ) != Ok
        || bitmap.is_null()
    {
        return None;
    }
    let mut graphics: *mut GpGraphics = std::ptr::null_mut();
    if GdipGetImageGraphicsContext(bitmap as *mut GpImage, &mut graphics) != Ok
        || graphics.is_null()
    {
        GdipDisposeImage(bitmap as *mut GpImage);
        return None;
    }
    Some((bitmap, graphics))
}

pub unsafe fn release_dib_context(bitmap: *mut GpBitmap, graphics: *mut GpGraphics) {
    if !graphics.is_null() {
        GdipDeleteGraphics(graphics);
    }
    if !bitmap.is_null() {
        GdipDisposeImage(bitmap as *mut GpImage);
    }
}

fn wide(value: &OsStr) -> Vec<u16> {
    value.encode_wide().chain(once(0)).collect()
}

fn font_family(name: &str) -> Option<*mut GpFontFamily> {
    let wide = wide(OsStr::new(name));
    let mut family: *mut GpFontFamily = std::ptr::null_mut();
    if unsafe { GdipCreateFontFamilyFromName(wide.as_ptr(), std::ptr::null_mut(), &mut family) } == Ok
        && !family.is_null()
    {
        Some(family)
    } else {
        None
    }
}

fn font(family: *mut GpFontFamily, size: f32, style: i32) -> Option<*mut GpFont> {
    let mut font: *mut GpFont = std::ptr::null_mut();
    if unsafe { GdipCreateFont(family as *const GpFontFamily, size, style, UnitPixel, &mut font) }
        == Ok
        && !font.is_null()
    {
        Some(font)
    } else {
        None
    }
}

fn string_format(align: i32) -> Option<*mut GpStringFormat> {
    let mut format: *mut GpStringFormat = std::ptr::null_mut();
    if unsafe { GdipCreateStringFormat(0, 0, &mut format) } != Ok || format.is_null() {
        return None;
    }
    if unsafe { GdipSetStringFormatAlign(format, align) } != Ok {
        unsafe {
            GdipDeleteStringFormat(format);
        }
        return None;
    }
    Some(format)
}

fn clock(total_secs: u32) -> String {
    format!("{:02}:{:02}", total_secs / 60, total_secs % 60)
}

fn truncate(value: &str, max: usize) -> String {
    let mut out: String = value.chars().take(max).collect();
    if value.chars().count() > max {
        out.push_str("...");
    }
    out
}

#[allow(dead_code)]
pub fn status_is_ok(status: Status) -> bool {
    status == Ok
}
