"""Drive the real page on the timeline clock, grab true 2x frames, and log every action.

Headless Chromium screencasts at CSS-pixel size even with deviceScaleFactor 2, so frames come from
Page.captureScreenshot with a scale-2 clip (re-rasterised, ~0.27 s each). To still get a smooth video
the whole page runs `slow` times slower: CSS animations via the Animation domain, our own actions,
typing and scrolling by stretching the clock. Boxes and points are logged in 1600x900 page pixels."""
import base64
import json
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

PAGE_W, PAGE_H = 1600, 900
SCALE = 2
CLIP = {"x": 0, "y": 0, "width": PAGE_W, "height": PAGE_H, "scale": SCALE}
JPEG_QUALITY = 90
SETTLE_MS = 1500        # fonts / first render before the clock starts
HOVER_LEAD = 0.08       # real mouse lands just before the drawn cursor's click
SCROLL_SECONDS = 0.7
HEADER_OFFSET = 72      # sticky header height when scrolling a section into view
TYPE_DELAY_MS = 45
POINTER_ACTIONS = {"move", "click", "upload"}

SCROLL_TARGET = """([selector, offset]) => {
  const el = document.querySelector(selector);
  return el.matches('header, header *') ? 0
    : Math.max(0, el.getBoundingClientRect().top + window.scrollY - offset);
}"""


class RecordError(RuntimeError):
    pass


def resolve(page, step):
    selector = step["selector"]
    loc = page.locator(selector)
    if loc.count() == 0 or not loc.first.is_visible():
        raise RecordError(f"{step.get('chapter', '?')}: {selector} not found or not visible")
    b = loc.first.bounding_box()
    box = [round(b["x"], 1), round(b["y"], 1), round(b["width"], 1), round(b["height"], 1)]
    point = [round(b["x"] + b["width"] / 2, 1), round(b["y"] + b["height"] / 2, 1)]
    return box, point


def _perform(page, step, root, slow):
    """Run one step; return the action-log fields (box / point / scale) for it."""
    do = step["do"]
    entry = {"point": None, "box": None, "scale": step.get("scale")}
    if do in POINTER_ACTIONS:
        box, point = resolve(page, step)
        entry.update(box=box, point=point)
        page.mouse.move(*point, steps=4)
        if do == "click":
            page.mouse.down()
            page.mouse.up()
        elif do == "upload":
            with page.expect_file_chooser() as chooser:
                page.mouse.down()
                page.mouse.up()
            chooser.value.set_files(str(root / step["file"]))
    elif do == "camera" and step["selector"] != "full":
        entry["box"], _ = resolve(page, step)
    elif do == "restore":
        if not page.locator(step["selector"]).count():
            raise RecordError(f"{step.get('chapter', '?')}: {step['selector']} not found")
        page.eval_on_selector(step["selector"], "el => el.click()")
    elif do == "type":
        page.keyboard.type(step["text"], delay=TYPE_DELAY_MS * slow)
    elif do == "key":
        page.keyboard.press(step["key"])
    elif do == "scroll":
        resolve(page, step)
        start = page.evaluate("() => window.scrollY")
        target = page.evaluate(SCROLL_TARGET, [step["selector"], HEADER_OFFSET])
        span = SCROLL_SECONDS * slow
        t0 = time.monotonic()
        while True:
            u = min(1.0, (time.monotonic() - t0) / span)
            eased = u * u * u * 4 if u < 0.5 else 1 - (-2 * u + 2) ** 3 / 2
            page.evaluate("(y) => window.scrollTo(0, y)", start + (target - start) * eased)
            if u >= 1.0:
                break
            time.sleep(0.03)
        page.evaluate("(y) => window.scrollTo(0, y)", target)
    return entry


def record(timeline, page_path, out, slow=10.0, root=None):
    out = Path(out)
    root = Path(root) if root else Path(page_path).resolve().parent.parent
    frames_dir = out / "frames"
    frames_dir.mkdir(parents=True, exist_ok=True)
    for old in frames_dir.glob("*.jpg"):
        old.unlink()
    frames, actions = [], []
    steps = timeline["steps"]
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        page = browser.new_page(viewport={"width": PAGE_W, "height": PAGE_H},
                                device_scale_factor=SCALE, accept_downloads=True)
        page.goto(Path(page_path).resolve().as_uri())
        page.wait_for_timeout(SETTLE_MS)
        page.mouse.move(1300, 760)
        cdp = page.context.new_cdp_session(page)
        cdp.send("Animation.enable")
        cdp.send("Animation.setPlaybackRate", {"playbackRate": 1.0 / slow})
        mono0 = time.monotonic()
        clock = lambda: (time.monotonic() - mono0) / slow  # noqa: E731 - video time
        i = 0
        while True:
            now = clock()
            if i < len(steps):
                step = steps[i]
                lead = HOVER_LEAD if step["do"] in POINTER_ACTIONS else 0.0
                if now >= step["t"] - lead:
                    try:
                        entry = _perform(page, step, root, slow)
                    except RecordError:
                        page.screenshot(path=str(out / "error.png"))
                        raise
                    late = now - (step["t"] - lead)
                    if late > 0.15:
                        print(f"  warn: {step['chapter']} {step['do']} ran {late:.2f}s late", file=sys.stderr)
                    actions.append({"t": round(now + lead, 3), "do": step["do"], "chapter": step["chapter"], **entry})
                    i += 1
                    continue
            if now >= timeline["total"]:
                break
            # CDP clip coordinates are document coordinates; offset by the scroll position so the
            # captured frame is always the current 1600x900 viewport.
            scroll = page.evaluate("() => [window.scrollX, window.scrollY]")
            clip = dict(CLIP, x=scroll[0], y=scroll[1])
            shot = cdp.send("Page.captureScreenshot", {"format": "jpeg", "quality": JPEG_QUALITY, "clip": clip,
                                                        "optimizeForSpeed": True})
            name = f"{len(frames):06d}.jpg"
            (frames_dir / name).write_bytes(base64.b64decode(shot["data"]))
            frames.append({"t": round(now, 4), "file": f"frames/{name}"})
        browser.close()
    if not frames:
        raise RecordError("no frames captured")
    span = frames[-1]["t"] - frames[0]["t"]
    print(f"  recorded {len(frames)} frames, {len(frames) / max(span, 1e-6):.1f} fps effective (slow={slow})", file=sys.stderr)
    (out / "frames.json").write_text(json.dumps(frames), encoding="utf-8")
    (out / "actions.json").write_text(json.dumps(actions, indent=1), encoding="utf-8")
    return frames, actions
