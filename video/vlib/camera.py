"""Camera push-ins and the drawn cursor, all in 1600x900 page CSS pixels."""
import math

W, H = 1600, 900
MIN_SCALE, MAX_SCALE = 1.0, 2.0
CAMERA_MOVE = 0.8
MOVE_LEAD = 0.55        # cursor starts travelling this long before its action
PRESS_SECONDS = 0.35
ARC = 0.12              # cursor path bows upward by this fraction of the distance
CURSOR_HOME = (1300, 760)
PRESS_ACTIONS = {"click", "upload"}


def ease_in_out(u):
    u = min(1.0, max(0.0, u))
    return u * u * (3 - 2 * u)


def _clamp(cx, cy, scale):
    half_w, half_h = W / scale / 2, H / scale / 2
    return min(max(cx, half_w), W - half_w), min(max(cy, half_h), H - half_h), scale


def camera_keys(actions):
    keys = [{"t": float("-inf"), "cx": W / 2, "cy": H / 2, "scale": 1.0}]
    for a in actions:
        if a["do"] != "camera":
            continue
        box = a.get("box")
        if not box:
            keys.append({"t": a["t"], "cx": W / 2, "cy": H / 2, "scale": 1.0})
            continue
        x, y, w, h = box
        scale = a.get("scale") or min(MAX_SCALE, 0.6 * W / max(w, 1), 0.6 * H / max(h, 1))
        scale = min(MAX_SCALE, max(MIN_SCALE, scale))
        cx, cy, scale = _clamp(x + w / 2, y + h / 2, scale)
        keys.append({"t": a["t"], "cx": cx, "cy": cy, "scale": scale})
    keys.sort(key=lambda k: k["t"])
    return keys


def camera_at(t, keys, move=CAMERA_MOVE):
    state = (keys[0]["cx"], keys[0]["cy"], keys[0]["scale"])
    for i in range(1, len(keys)):
        key = keys[i]
        if key["t"] > t:
            break
        start = state
        target = (key["cx"], key["cy"], key["scale"])
        nxt = keys[i + 1]["t"] if i + 1 < len(keys) else float("inf")
        at = min(t, nxt)  # a newer key interrupts this move where it stands
        u = ease_in_out((at - key["t"]) / move)
        state = tuple(a + (b - a) * u for a, b in zip(start, target))
    return tuple(round(v, 4) for v in _clamp(*state))


def _bezier(p0, p1, u):
    (x0, y0), (x1, y1) = p0, p1
    dist = math.hypot(x1 - x0, y1 - y0)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2 - ARC * dist
    e = ease_in_out(u)
    x = (1 - e) ** 2 * x0 + 2 * (1 - e) * e * cx + e ** 2 * x1
    y = (1 - e) ** 2 * y0 + 2 * (1 - e) * e * cy + e ** 2 * y1
    return x, y


def cursor_at(t, actions):
    pos = CURSOR_HOME
    press = 0.0
    for a in actions:
        if not a.get("point"):
            continue
        target = tuple(a["point"])
        if t >= a["t"]:
            pos = target
            if a["do"] in PRESS_ACTIONS and t < a["t"] + PRESS_SECONDS:
                press = 1.0 - (t - a["t"]) / PRESS_SECONDS
            else:
                press = 0.0
            continue
        if t >= a["t"] - MOVE_LEAD:
            pos = _bezier(pos, target, (t - (a["t"] - MOVE_LEAD)) / MOVE_LEAD)
        break
    return pos[0], pos[1], press
