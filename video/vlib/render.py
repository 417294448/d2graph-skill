"""Compose one 1920x1080 output frame: backdrop, browser window, camera crop, cursor, callout, badge, subtitles."""
import bisect
import math
from functools import lru_cache
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

from vlib.camera import H as PAGE_H, W as PAGE_W, camera_at, camera_keys, cursor_at, ease_in_out
from vlib.srt import LEAD
from vlib.storyboard import wrap

OUT_W, OUT_H = 1920, 1080
SRC_SCALE = 2
BRAND = (109, 94, 246)
BG_TOP, BG_BOTTOM = (11, 11, 26), (26, 20, 64)

WIN_W = 1652                                # ~86% of the frame width
BAR_H = 36
CONTENT_W, CONTENT_H = WIN_W, round(WIN_W * PAGE_H / PAGE_W)
WIN_H = BAR_H + CONTENT_H
WIN_X, WIN_Y = (OUT_W - WIN_W) // 2, (OUT_H - WIN_H) // 2
RADIUS = 16
SHADOW_BLUR, SHADOW_ALPHA = 40, 0.45

SUB_BOTTOM = 64
SUB_BAND_TOP = 860                          # keep camera targets above the subtitle band
SUB_FADE = 0.12
CALLOUT_DELAY, CALLOUT_IN, CALLOUT_OUT, CALLOUT_RISE = 0.3, 0.35, 0.4, 12
BADGE_SLIDE = 0.4
INTRO_LOGO_END, INTRO_RISE_END, INTRO_RISE = 1.6, 3.2, 120
OUTRO_FADE = 0.6

FONT_DIR = Path("C:/Windows/Fonts")
FONTS = {
    "en": FONT_DIR / "seguisb.ttf",
    "en-bold": FONT_DIR / "seguibl.ttf",
    "zh": FONT_DIR / "msyhbd.ttc",
    "mono": FONT_DIR / "consola.ttf",
}
SUB_SIZE = {"en": 40, "zh": 42}
END_CARD = {
    "en": ("Clarity, delivered.", "13 templates · One offline HTML · Built for your coding agent"),
    "zh": ("清晰，即刻呈现。", "13 套模板 · 一个离线 HTML · 为你的编程助手而生"),
}
REPO = "github.com/417294448/d2graph-skill"
POINTER_ACTIONS = {"move", "click", "upload"}


@lru_cache(maxsize=None)
def font(kind, size):
    return ImageFont.truetype(str(FONTS[kind]), size)


def text_font(lang, size):
    return font("zh" if lang == "zh" else "en", size)


def rounded_mask(size, radius, corners=(True, True, True, True), ss=4):
    w, h = size
    big = Image.new("L", (w * ss, h * ss), 0)
    ImageDraw.Draw(big).rounded_rectangle((0, 0, w * ss - 1, h * ss - 1), radius * ss, fill=255, corners=corners)
    return big.resize((w, h), Image.LANCZOS)


def build_backdrop():
    """Oversized gradient with two soft brand glows; each frame crops a slowly drifting window of it."""
    w, h = OUT_W + 160, OUT_H + 120
    grad = Image.linear_gradient("L").resize((w, h))
    top, bottom = Image.new("RGB", (w, h), BG_TOP), Image.new("RGB", (w, h), BG_BOTTOM)
    bg = Image.composite(bottom, top, grad).convert("RGBA")
    glow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(glow)
    for (gx, gy, r, a) in ((0.18, 0.22, 520, 120), (0.86, 0.82, 600, 95)):
        d.ellipse((gx * w - r, gy * h - r, gx * w + r, gy * h + r), fill=(*BRAND, a))
    glow = glow.filter(ImageFilter.GaussianBlur(220))
    return Image.alpha_composite(bg, glow)


def build_shadow():
    pad = SHADOW_BLUR * 3
    sh = Image.new("L", (WIN_W + 2 * pad, WIN_H + 2 * pad), 0)
    sh.paste(rounded_mask((WIN_W, WIN_H), RADIUS), (pad, pad + 18))
    sh = sh.filter(ImageFilter.GaussianBlur(SHADOW_BLUR)).point(lambda v: int(v * SHADOW_ALPHA))
    layer = Image.new("RGBA", sh.size, (0, 0, 0, 255))
    layer.putalpha(sh)
    return layer, pad


def build_cursor(height=28, ss=4):
    """Arrow pointer: white fill, thin dark outline, soft drop shadow. Returns RGBA with tip at (pad, pad)."""
    pts = [(0, 0), (0, 22), (5.4, 17.2), (9.2, 25.6), (12.6, 24.1), (8.9, 15.9), (16, 15.6)]
    k = height / 26 * ss
    pad = 6 * ss
    size = (int(18 * k + 2 * pad), int(28 * k + 2 * pad))
    poly = [(pad + x * k, pad + y * k) for x, y in pts]
    shadow = Image.new("L", size, 0)
    ImageDraw.Draw(shadow).polygon([(x + 1.5 * ss, y + 2.5 * ss) for x, y in poly], fill=110)
    shadow = shadow.filter(ImageFilter.GaussianBlur(2.2 * ss))
    img = Image.new("RGBA", size, (0, 0, 0, 0))
    img.putalpha(shadow)
    d = ImageDraw.Draw(img)
    d.polygon(poly, fill=(255, 255, 255, 255), outline=(24, 24, 36, 255), width=int(1.5 * ss))
    out = img.resize((size[0] // ss, size[1] // ss), Image.LANCZOS)
    return out, pad // ss


def render_logo(svg, png, width):
    """Rasterise an SVG lockup with a transparent background (Chromium does the SVG work)."""
    from playwright.sync_api import sync_playwright
    markup = Path(svg).read_text(encoding="utf-8")
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        page = browser.new_page(viewport={"width": width, "height": width}, device_scale_factor=1)
        page.set_content(f"<html><body style='margin:0;background:transparent'>"
                         f"<div id='l' style='width:{width}px;display:inline-block;line-height:0'>{markup}</div></body></html>")
        page.eval_on_selector("#l svg", f"s => {{ s.setAttribute('width', {width}); s.removeAttribute('height'); }}")
        page.locator("#l").screenshot(path=str(png), omit_background=True)
        browser.close()


class Renderer:
    def __init__(self, timeline, frames, actions, lang, cache, logo=None):
        self.tl, self.lang, self.cache = timeline, lang, Path(cache)
        self.frames = sorted(frames, key=lambda f: f["t"])
        self.frame_times = [f["t"] for f in self.frames]
        self.actions = sorted(actions, key=lambda a: a["t"])
        self.pointer = [a for a in self.actions if a.get("point")]
        self.keys = camera_keys(self.actions)
        self.chapters = timeline["chapters"]
        self.content_ids = [c["id"] for c in self.chapters[1:-1]]
        self.backdrop = build_backdrop()
        self.shadow, self.shadow_pad = build_shadow()
        self.win_mask = rounded_mask((WIN_W, WIN_H), RADIUS)
        self.chrome = self._chrome()
        self.cursor, self.cursor_pad = build_cursor()
        self.logo = Image.open(logo).convert("RGBA") if logo and Path(logo).exists() else None
        self._src_key, self._src_img = None, None
        self._subs = {}

    # ---- lookups -------------------------------------------------------
    def source_at(self, t):
        i = bisect.bisect_right(self.frame_times, t) - 1
        return self.frames[max(i, 0)]

    def chapter_at(self, t):
        for c in self.chapters:
            if c["start"] <= t < c["end"]:
                return c
        return self.chapters[-1]

    def _source(self, t):
        f = self.source_at(t)
        if f["file"] != self._src_key:
            self._src_key, self._src_img = f["file"], Image.open(self.cache / f["file"]).convert("RGB")
        return self._src_img

    # ---- static pieces ---------------------------------------------------
    def _chrome(self):
        img = Image.new("RGBA", (WIN_W, WIN_H), (255, 255, 255, 255))
        d = ImageDraw.Draw(img)
        d.rectangle((0, 0, WIN_W, BAR_H), fill=(243, 244, 248, 255))
        d.line((0, BAR_H - 1, WIN_W, BAR_H - 1), fill=(226, 228, 236, 255))
        for i, c in enumerate(((255, 95, 87), (254, 188, 46), (40, 200, 64))):
            cx = 22 + i * 20
            d.ellipse((cx - 6, BAR_H / 2 - 6, cx + 6, BAR_H / 2 + 6), fill=(*c, 255))
        f = font("mono", 15)
        w = d.textlength("output.html", font=f)
        d.text(((WIN_W - w) / 2, BAR_H / 2), "output.html", font=f, fill=(90, 96, 112, 255), anchor="lm")
        return img

    def _subtitle(self, text):
        if text not in self._subs:
            size = SUB_SIZE[self.lang]
            f = text_font(self.lang, size)
            rows = wrap(text, self.lang)
            gap = round(size * 0.3)
            widths = [ImageDraw.Draw(Image.new("L", (1, 1))).textlength(r, font=f) for r in rows]
            pw, ph = int(max(widths) + 56), int(len(rows) * size + (len(rows) - 1) * gap + 30)
            img = Image.new("RGBA", (pw, ph), (0, 0, 0, 0))
            plate = Image.new("RGBA", (pw, ph), (10, 10, 24, 190))
            img.paste(plate, (0, 0), rounded_mask((pw, ph), 14))
            d = ImageDraw.Draw(img)
            y = 15 + size / 2
            for r, w in zip(rows, widths):
                d.text(((pw - w) / 2, y), r, font=f, fill=(255, 255, 255, 255), anchor="lm")
                y += size + gap
            self._subs[text] = img
        return self._subs[text]

    # ---- per-frame pieces ----------------------------------------------
    def _camera(self, t):
        cx, cy, s = camera_at(t, self.keys)
        x, y, _ = cursor_at(t, self.pointer)
        sy = WIN_Y + BAR_H + (y - (cy - PAGE_H / s / 2)) * s * CONTENT_H / PAGE_H
        if sy > SUB_BAND_TOP and s > 1.0:
            cy += (sy - SUB_BAND_TOP) / (s * CONTENT_H / PAGE_H)
            cy = min(cy, PAGE_H - PAGE_H / s / 2)
        return cx, cy, s

    def _to_window(self, x, y, cam):
        cx, cy, s = cam
        kx, ky = s * CONTENT_W / PAGE_W, s * CONTENT_H / PAGE_H
        return (x - (cx - PAGE_W / s / 2)) * kx, BAR_H + (y - (cy - PAGE_H / s / 2)) * ky

    def _page(self, t, cam):
        cx, cy, s = cam
        w, h = PAGE_W / s, PAGE_H / s
        x0, y0 = max(0.0, cx - w / 2), max(0.0, cy - h / 2)
        x1, y1 = min(float(PAGE_W), x0 + w), min(float(PAGE_H), y0 + h)
        box = tuple(v * SRC_SCALE for v in (x0, y0, x1, y1))
        return self._source(t).resize((CONTENT_W, CONTENT_H), Image.LANCZOS, box=box)

    def _draw_cursor(self, win, t, cam):
        x, y, press = cursor_at(t, self.pointer)
        wx, wy = self._to_window(x, y, cam)
        if not (-40 < wx < WIN_W + 40 and BAR_H - 40 < wy < WIN_H + 40):
            return
        if press > 0:
            ring = Image.new("RGBA", win.size, (0, 0, 0, 0))
            r = 12 + (1 - press) * 22
            ImageDraw.Draw(ring).ellipse((wx - r, wy - r, wx + r, wy + r), fill=(*BRAND, int(90 * press)),
                                         outline=(*BRAND, int(230 * press)), width=3)
            win.alpha_composite(ring)
        k = (0.85 + 0.15 * cam[2]) * (1 - 0.08 * press)
        sprite = self.cursor if abs(k - 1) < 1e-3 else self.cursor.resize(
            (max(1, round(self.cursor.width * k)), max(1, round(self.cursor.height * k))), Image.LANCZOS)
        pad = self.cursor_pad * k
        win.alpha_composite(sprite, (round(wx - pad), round(wy - pad)))

    def _draw_callout(self, win, t, cam, chapter):
        text = chapter.get("callout")
        if not text:
            return
        anchor = next((a for a in self.pointer if chapter["start"] <= a["t"] < chapter["end"]), None)
        if not anchor:
            return
        t0, t1 = anchor["t"] + CALLOUT_DELAY, chapter["end"] - CALLOUT_OUT
        if not t0 <= t < t1:
            return
        alpha = min(ease_in_out((t - t0) / CALLOUT_IN), ease_in_out((t1 - t) / 0.25))
        rise = (1 - ease_in_out((t - t0) / CALLOUT_IN)) * CALLOUT_RISE
        f = text_font(self.lang, 24)
        tw = ImageDraw.Draw(win).textlength(text, font=f)
        pw, ph = int(tw + 36), 46
        ax, ay = self._to_window(*anchor["point"], cam)
        x, y = ax + 24, ay - 24 - ph
        if x + pw > WIN_W - 12:
            x = ax - 24 - pw
        if y < BAR_H + 12:
            y = ay + 28
        pill = Image.new("RGBA", (pw, ph), (0, 0, 0, 0))
        body = Image.new("RGBA", (pw, ph), (*BRAND, 245))
        pill.paste(body, (0, 0), rounded_mask((pw, ph), ph // 2))
        ImageDraw.Draw(pill).text((pw / 2, ph / 2), text, font=f, fill=(255, 255, 255, 255), anchor="mm")
        pill.putalpha(pill.getchannel("A").point(lambda v: int(v * alpha)))
        win.alpha_composite(pill, (round(x), round(y + rise)))

    def _draw_badge(self, win, t, chapter):
        if chapter["id"] not in self.content_ids:
            return
        n = self.content_ids.index(chapter["id"]) + 1
        u = ease_in_out((t - chapter["start"]) / BADGE_SLIDE)
        d = ImageDraw.Draw(win)
        x = 92 - (1 - u) * 30
        num = f"{n:02d} / {len(self.content_ids)}"
        fn, fl = font("mono", 14), text_font(self.lang, 15)
        a = int(255 * u)
        d.text((x, BAR_H / 2), num, font=fn, fill=(*BRAND, a), anchor="lm")
        d.text((x + d.textlength(num, font=fn) + 10, BAR_H / 2), chapter["badge"], font=fl, fill=(55, 60, 78, a), anchor="lm")

    def _window(self, t, chapter):
        cam = self._camera(t)
        win = self.chrome.copy()
        win.paste(self._page(t, cam), (0, BAR_H))
        self._draw_badge(win, t, chapter)
        self._draw_callout(win, t, cam, chapter)
        self._draw_cursor(win, t, cam)
        win.putalpha(self.win_mask)
        return win

    def _place_window(self, canvas, win, dy=0.0, alpha=1.0, scale=1.0):
        if alpha <= 0:
            return
        sh = self.shadow
        if scale != 1.0:
            win = win.resize((round(WIN_W * scale), round(WIN_H * scale)), Image.LANCZOS)
            sh = sh.resize((round(sh.width * scale), round(sh.height * scale)), Image.LANCZOS)
        if alpha < 1.0:
            win = win.copy()
            win.putalpha(win.getchannel("A").point(lambda v: int(v * alpha)))
            sh = sh.copy()
            sh.putalpha(sh.getchannel("A").point(lambda v: int(v * alpha)))
        x = (OUT_W - win.width) / 2
        y = (OUT_H - win.height) / 2 + dy
        canvas.alpha_composite(sh, (round(x - self.shadow_pad * scale), round(y - self.shadow_pad * scale)))
        canvas.alpha_composite(win, (round(x), round(y)))

    def _draw_logo(self, canvas, center_y, alpha, scale=1.0):
        if not self.logo or alpha <= 0:
            return
        logo = self.logo
        if scale != 1.0:
            logo = logo.resize((round(logo.width * scale), round(logo.height * scale)), Image.LANCZOS)
        if alpha < 1.0:
            logo = logo.copy()
            logo.putalpha(logo.getchannel("A").point(lambda v: int(v * alpha)))
        canvas.alpha_composite(logo, (round((OUT_W - logo.width) / 2), round(center_y - logo.height / 2)))

    def _end_card(self, canvas, alpha):
        if alpha <= 0:
            return
        layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
        d = ImageDraw.Draw(layer)
        title, sub = END_CARD[self.lang]
        cy = OUT_H / 2 - 40
        if self.logo:
            logo = self.logo.resize((round(self.logo.width * 0.5), round(self.logo.height * 0.5)), Image.LANCZOS)
            layer.alpha_composite(logo, (round((OUT_W - logo.width) / 2), round(cy - 250)))
        d.text((OUT_W / 2, cy - 40), title, font=text_font(self.lang, 76) if self.lang == "zh" else font("en-bold", 76),
               fill=(255, 255, 255, 255), anchor="mm")
        d.text((OUT_W / 2, cy + 50), sub, font=text_font(self.lang, 28), fill=(196, 200, 228, 255), anchor="mm")
        url_f = font("mono", 30)
        uw = d.textlength(REPO, font=url_f)
        d.rounded_rectangle((OUT_W / 2 - uw / 2 - 26, cy + 112, OUT_W / 2 + uw / 2 + 26, cy + 170), 29, fill=(*BRAND, 255))
        d.text((OUT_W / 2, cy + 141), REPO, font=url_f, fill=(255, 255, 255, 255), anchor="mm")
        if alpha < 1.0:
            layer.putalpha(layer.getchannel("A").point(lambda v: int(v * alpha)))
        canvas.alpha_composite(layer)

    def _draw_subtitle(self, canvas, t):
        for line in self.tl["lines"]:
            start, end = line["start"] - LEAD, line["end"]
            if start <= t < end:
                img = self._subtitle(line["text"])
                a = min(1.0, (t - start) / SUB_FADE, (end - t) / SUB_FADE)
                if a < 1.0:
                    img = img.copy()
                    img.putalpha(img.getchannel("A").point(lambda v: int(v * a)))
                canvas.alpha_composite(img, (round((OUT_W - img.width) / 2), OUT_H - SUB_BOTTOM - img.height))
                return

    # ---- public --------------------------------------------------------
    def frame(self, t):
        ox = 80 + 60 * math.sin(t / 9.0)
        oy = 60 + 45 * math.cos(t / 11.0)
        canvas = self.backdrop.crop((round(ox), round(oy), round(ox) + OUT_W, round(oy) + OUT_H))
        chapter = self.chapter_at(t)
        first, last = self.chapters[0], self.chapters[-1]
        if chapter is first and t < INTRO_RISE_END:
            logo_in = ease_in_out(t / 0.8)
            logo_out = 1 - ease_in_out((t - INTRO_LOGO_END) / (INTRO_RISE_END - INTRO_LOGO_END))
            self._draw_logo(canvas, OUT_H / 2 - (1 - logo_out) * 80, min(logo_in, logo_out), 0.96 + 0.04 * logo_in)
            if t >= INTRO_LOGO_END:
                u = ease_in_out((t - INTRO_LOGO_END) / (INTRO_RISE_END - INTRO_LOGO_END))
                self._place_window(canvas, self._window(t, chapter), dy=(1 - u) * INTRO_RISE, alpha=u)
        elif chapter is last and len(self.chapters) > 1:
            outro_lines = [l for l in self.tl["lines"] if l["chapter"] == last["id"]]
            fade_at = outro_lines[0]["end"] if outro_lines else last["start"]
            u = ease_in_out((t - fade_at) / OUTRO_FADE)
            self._place_window(canvas, self._window(t, chapter), alpha=1 - u, scale=1 - 0.08 * u)
            self._end_card(canvas, u)
        else:
            self._place_window(canvas, self._window(t, chapter))
        self._draw_subtitle(canvas, t)
        return canvas.convert("RGB")
