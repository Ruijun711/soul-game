"""Generate PixelSpec v1 files for 票選之魂 (code-drawn pixel art, no image model).

Every frame is composed here with small drawing helpers, then written as a full-canvas
pose so render_pixelspec.py can outline, QA and export it.
"""
import json, math, os, sys

OUT = os.path.join(os.path.dirname(__file__), "..", "art", "specs")


class G:
    def __init__(s, w, h):
        s.w, s.h = w, h
        s.a = [["."] * w for _ in range(h)]

    def px(s, x, y, c):
        x, y = int(round(x)), int(round(y))
        if 0 <= x < s.w and 0 <= y < s.h and c not in ". ":
            s.a[y][x] = c

    def rect(s, x, y, w, h, c):
        for j in range(h):
            for i in range(w):
                s.px(x + i, y + j, c)

    def rows(s, x, y, rows, remap=None):
        for j, r in enumerate(rows):
            for i, ch in enumerate(r):
                if ch in ". ":
                    continue
                if remap and ch in remap:
                    ch = remap[ch]
                s.px(x + i, y + j, ch)

    def line(s, x0, y0, x1, y1, c, t=1):
        x0, y0, x1, y1 = int(round(x0)), int(round(y0)), int(round(x1)), int(round(y1))
        dx, dy = abs(x1 - x0), -abs(y1 - y0)
        sx, sy = (1 if x0 < x1 else -1), (1 if y0 < y1 else -1)
        err = dx + dy
        while True:
            for a in range(t):
                for b in range(t):
                    s.px(x0 + a - (t - 1) // 2, y0 + b - (t - 1) // 2, c)
            if x0 == x1 and y0 == y1:
                break
            e2 = 2 * err
            if e2 >= dy:
                err += dy
                x0 += sx
            if e2 <= dx:
                err += dx
                y0 += sy

    def ellipse(s, cx, cy, rx, ry, c):
        for y in range(int(cy - ry) - 1, int(cy + ry) + 2):
            for x in range(int(cx - rx) - 1, int(cx + rx) + 2):
                if ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1.0:
                    s.px(x, y, c)

    def out(s):
        n = 0
        for y in range(s.h):
            for x in range(s.w):
                if (x in (0, s.w - 1) or y in (0, s.h - 1)) and s.a[y][x] != ".":
                    s.a[y][x] = "."
                    n += 1
        if n:
            print("  cropped", n, "border px", file=sys.stderr)
        return ["".join(r) for r in s.a]


def spec(name, canvas, anchor, palette, frames, clips, variants=None):
    poses = {}
    fr = []
    first = None
    for fname, g in frames:
        rows = g.out()
        poses[fname] = rows
        first = first or fname
        fr.append({"name": fname, "layers": {"art": {"rows": fname}}})
    d = {
        "schema": "codeart2d.pixelspec.v1",
        "name": name,
        "canvas": list(canvas),
        "anchor_px": list(anchor),
        "palette": palette,
        "outline": {"mode": "solid", "color": "k"},
        "poses": poses,
        "layers": [{"name": "art", "z": 0, "origin": [0, 0], "rows": first}],
        "frames": fr,
        "clips": clips,
    }
    if variants:
        d["variants"] = variants
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, name + ".pixelspec.json"), "w", encoding="utf-8") as f:
        json.dump(d, f, ensure_ascii=False, indent=1)


def clip(frames, ms, loop):
    return {"frames": frames, "duration_ms": ms, "loop": loop}


# ---------------------------------------------------------------- shared legs
LEG = {
    "straight": ["..ppp..", "..ppp..", "..ppp..", "..ppp..", "..ppp..", "..ppp..", "..ppp..", "..oooo.", "..oooo."],
    "fwd": ["..ppp..", "..ppp..", "..pppp.", "...ppp.", "...ppp.", "...ppp.", "....ppp", "...oooo", "...oooo"],
    "back": ["..ppp..", "..ppp..", ".pppp..", ".ppp...", ".ppp...", "ppp....", "ppp....", "oooo...", "oooo..."],
    "bent": ["..ppp..", "..pppp.", "...pppp", "....ppp", "...ppp.", "..ppp..", "..ppp..", "..oooo.", "..oooo."],
}
FAR = {"p": "P", "o": "O"}


def sword(g, hx, hy, ang, L=11):
    d = (math.cos(math.radians(ang)), math.sin(math.radians(ang)))
    n = (-d[1], d[0])
    g.line(hx - d[0] * 3, hy - d[1] * 3, hx, hy, "B", 1)
    bx, by = hx + d[0] * 2, hy + d[1] * 2
    ex, ey = hx + d[0] * L, hy + d[1] * L
    g.line(bx, by, ex, ey, "b", 2)
    g.line(bx + n[0], by + n[1], ex - d[0] + n[0] * 0.6, ey - d[1] + n[1] * 0.6, "c", 1)
    gx, gy = hx + d[0] * 1.5, hy + d[1] * 1.5
    g.line(gx - n[0] * 2, gy - n[1] * 2, gx + n[0] * 2, gy + n[1] * 2, "g", 1)


# ---------------------------------------------------------------- player
P_PAL = {
    "k": "#1b1424", "h": "#2b2238", "r": "#d8383a", "s": "#f2c493", "S": "#c48a62",
    "w": "#eeeef4", "W": "#a9adc8", "p": "#3d4a78", "P": "#27304f", "o": "#6b3f22",
    "O": "#432714", "b": "#d49a5a", "c": "#f3d39b", "B": "#7a4a26", "g": "#e0b040",
    "y": "#fff1b8",
}
P_HEAD = ["..hhhhh..", ".hhhhhhh.", "rrrrrrrrr", "hhhsssss.", "hhssssks.", "hhsssssss", ".hssssSs.", "..ssss..."]
P_TORSO = ["..wwwww..", ".Wwwwwrr.", ".Wwwwrrw.", ".Wwwrrww.", ".Wwrrwww.", ".Wrrwwww.", ".rrwwwww.", ".ppppppp.", ".ppppppp."]


def player(near="straight", far="straight", hand=(17, 27), ang=35, L=11, bob=0, dx=0, extra=None, nosword=False):
    g = G(40, 40)
    g.rows(9, 29, LEG[far], FAR)
    g.rows(11, 29, LEG[near])
    g.rows(10 + dx, 20 + bob, P_TORSO)
    g.rows(10 + dx, 12 + bob, P_HEAD)
    g.px(9 + dx, 14 + bob, "r"); g.px(8 + dx, 15 + bob, "r"); g.px(7 + dx, 15 + bob, "r")
    sx, sy = 14 + dx, 21 + bob
    hx, hy = hand
    if not nosword:
        sword(g, hx, hy, ang, L)
    g.line(sx, sy, hx, hy, "W", 2)
    g.rect(hx, hy, 2, 2, "s")
    if extra:
        extra(g)
    return g


def roll(phase):
    g = G(40, 40)
    cx, cy, r = 15.5, 31, 6.6
    for y in range(22, 39):
        for x in range(6, 28):
            dd = math.hypot(x - cx, y - cy)
            if dd > r:
                continue
            a = (math.degrees(math.atan2(y - cy, x - cx)) - phase) % 360
            if a < 95:
                c = "h"
            elif a < 120:
                c = "r"
            elif a < 150:
                c = "s"
            elif a < 250:
                c = "w" if dd < r - 1.5 else "W"
            else:
                c = "p"
            g.px(x, y, c)
    return g


def bento(x, y):
    def f(g):
        g.rows(x, y, ["rrrrr", "ryyyr", "rrrrr"])
    return f


def build_player():
    F = []
    F.append(("idle0", player()))
    F.append(("idle1", player(bob=1, hand=(17, 28))))
    F.append(("run0", player("fwd", "back", hand=(18, 26), ang=15)))
    F.append(("run1", player("bent", "straight", hand=(18, 27), ang=25, bob=1)))
    F.append(("run2", player("back", "fwd", hand=(18, 26), ang=15)))
    F.append(("run3", player("straight", "bent", hand=(18, 27), ang=25, bob=1)))
    F.append(("jump", player("bent", "back", hand=(18, 23), ang=-25)))
    F.append(("fall", player("fwd", "bent", hand=(19, 24), ang=5)))
    for i in range(4):
        F.append((f"roll{i}", roll(i * 90)))
    F.append(("l_wind", player("straight", "back", hand=(12, 19), ang=-115, L=11)))
    F.append(("l_hit", player("fwd", "back", hand=(21, 23), ang=0, L=13, dx=1)))
    F.append(("l_follow", player("fwd", "back", hand=(19, 28), ang=55, L=11, dx=1)))
    F.append(("h_wind", player("back", "straight", hand=(14, 15), ang=-105, L=12, dx=-1)))
    F.append(("h_slam", player("fwd", "back", hand=(21, 26), ang=58, L=12, dx=1, bob=1)))
    F.append(("heal0", player(hand=(19, 23), nosword=True, extra=bento(19, 21))))
    F.append(("heal1", player(hand=(18, 18), nosword=True, extra=bento(18, 16))))
    F.append(("hurt", player("back", "straight", hand=(16, 27), ang=70, dx=-1)))
    clips = {
        "idle": clip(["idle0", "idle1"], 500, True),
        "run": clip(["run0", "run1", "run2", "run3"], 110, True),
        "jump": clip(["jump"], 100, False),
        "fall": clip(["fall"], 100, False),
        "roll": clip(["roll0", "roll1", "roll2", "roll3"], 90, False),
        "light": clip(["l_wind", "l_hit", "l_follow"], 90, False),
        "heavy": clip(["h_wind", "h_slam"], 200, False),
        "heal": clip(["heal0", "heal1"], 300, False),
        "hurt": clip(["hurt"], 200, False),
    }
    spec("player", (40, 40), (14, 39), P_PAL, F, clips)


# ---------------------------------------------------------------- flyer worker
W_PAL = {
    "k": "#1b1424", "C": "#e05030", "d": "#902818", "h": "#30241c", "s": "#e8b888", "S": "#b88060",
    "u": "#4a6aa8", "v": "#f0c020", "q": "#fff4c0", "p": "#5a5048", "P": "#3a332e", "o": "#2a2420",
    "O": "#1e1a18", "f": "#ffffff", "F": "#c8c8d8",
}
W_HEAD = ["..CCCC...", ".CCCCCC..", ".CCCCCCdd", ".hhsssss.", ".hsssks..", ".hssssss.", "..sssSs..", "...sss..."]
W_TORSO = ["..uuuuu..", ".vvuuuvv.", ".vvvuvvv.", ".vqqqqqv.", ".vvvvvvv.", ".vqqqqqv.", ".vvvvvvv.", ".ppppppp.", ".ppppppp."]


def worker(near="straight", far="straight", hand=(17, 22), bob=0, flyers=True):
    g = G(28, 36)
    g.rows(8, 25, LEG[far], FAR)
    g.rows(10, 25, LEG[near])
    g.rows(9, 16 + bob, W_TORSO)
    g.rows(9, 8 + bob, W_HEAD)
    hx, hy = hand
    g.line(13, 17 + bob, hx, hy, "u", 2)
    if flyers:
        g.rows(hx, hy - 2, ["ffff", "fFff", "ffFf"])
    g.rect(hx, hy, 2, 2, "s")
    return g


def build_worker():
    F = [
        ("walk0", worker("fwd", "back")),
        ("walk1", worker("bent", "straight", bob=1, hand=(17, 23))),
        ("walk2", worker("back", "fwd")),
        ("walk3", worker("straight", "bent", bob=1, hand=(17, 23))),
        ("wind", worker("straight", "back", hand=(10, 12))),
        ("throw", worker("fwd", "back", hand=(22, 17), flyers=False)),
    ]
    clips = {"walk": clip(["walk0", "walk1", "walk2", "walk3"], 160, True),
             "wind": clip(["wind"], 100, False), "throw": clip(["throw"], 100, False)}
    spec("worker", (28, 36), (13, 35), W_PAL, F, clips)


# ---------------------------------------------------------------- flag waver
FL_PAL = {
    "k": "#1b1424", "r": "#f0f0f0", "h": "#1e1812", "s": "#d8a070", "S": "#a87050",
    "u": "#e07828", "U": "#a85418", "p": "#3a3a48", "P": "#26262f", "o": "#2a2420", "O": "#1e1a18",
    "B": "#8a6a40", "F": "#7a3fb0", "G": "#f0a030", "H": "#5a2a88",
}
FL_HEAD = ["..hhhhh..", ".hhhhhhh.", "rrrrrrrrr", "hhhsssss.", "hhssssks.", "hhsssssss", ".hssssSs.", "..ssss..."]
FL_TORSO = ["..uuuuu..", ".Uuuuuuu.", ".Uuuuuuu.", ".Uuuuuuu.", ".Uuuuuuu.", ".Uuuuuuu.", ".Uuuuuuu.", ".ppppppp.", ".ppppppp."]


def flag(g, ex, ey, ang, ln=15, wd=11, wave=0.0, side=1):
    d = (math.cos(math.radians(ang)), math.sin(math.radians(ang)))
    n = (-d[1] * side, d[0] * side)
    for y in range(g.h):
        for x in range(g.w):
            vx, vy = x - ex, y - ey
            t = -(vx * d[0] + vy * d[1])
            u = vx * n[0] + vy * n[1]
            t2 = t + math.sin(u * 0.6 + wave) * 1.6
            if 0 <= t2 <= ln and 0.5 <= u <= wd:
                band = int(u / (wd / 3.0))
                g.px(x, y, "F" if band != 1 else "G")


def waver(near="straight", far="straight", hand=(24, 40), ang=-90, plen=34, wave=0.0, side=1):
    g = G(60, 56)
    hx, hy = hand
    d = (math.cos(math.radians(ang)), math.sin(math.radians(ang)))
    ex, ey = hx + d[0] * plen, hy + d[1] * plen
    flag(g, ex, ey, ang, wave=wave, side=side)
    g.line(hx - d[0] * 6, hy - d[1] * 6, ex, ey, "B", 1)
    g.rows(16, 45, LEG[far], FAR)
    g.rows(18, 45, LEG[near])
    g.rows(17, 36, FL_TORSO)
    g.rows(17, 28, FL_HEAD)
    g.line(21, 37, hx, hy, "U", 2)
    g.rect(hx, hy, 2, 2, "s")
    return g


def build_waver():
    F = [
        ("idle0", waver(wave=0.0)),
        ("idle1", waver(wave=2.0, hand=(24, 39))),
        ("wind", waver("straight", "back", hand=(19, 37), ang=-110, plen=30, wave=1.0, side=-1)),
        ("swing", waver("fwd", "back", hand=(27, 40), ang=8, plen=28, wave=0.5)),
    ]
    clips = {"idle": clip(["idle0", "idle1"], 300, True), "wind": clip(["wind"], 100, False),
             "swing": clip(["swing"], 100, False)}
    spec("waver", (60, 56), (22, 55), FL_PAL, F, clips)


# ---------------------------------------------------------------- truck
T_PAL = {
    "k": "#141018", "w": "#f4f0e0", "r": "#d83030", "u": "#3a70c8", "U": "#24489a", "x": "#a8e0ff",
    "m": "#9aa0b0", "M": "#5a6070", "t": "#2a2a30", "T": "#707078", "y": "#ffe060", "g": "#e0b040",
}


def truck(ph):
    g = G(74, 44)
    g.rect(6, 12, 44, 21, "r")
    g.rect(8, 14, 40, 17, "w")
    g.rect(4, 32, 64, 4, "M")
    g.rect(50, 18, 16, 14, "u")
    g.rect(52, 20, 10, 6, "x")
    g.rect(64, 26, 3, 3, "y")
    g.rect(50, 28, 16, 4, "U")
    for sx in (14, 34):
        g.rect(sx + 2, 9, 2, 3, "M")
        g.rows(sx - 2, 3, ["mmmmmmmmmm", ".mmmmmmmm.", "..mMMMMm..", "...mmmm...", "....mm...."])
    for wx in (17, 55):
        g.ellipse(wx, 37, 5.0, 5.0, "t")
        g.ellipse(wx, 37, 2.0, 2.0, "T")
        a = math.radians(ph * 45)
        g.line(wx + math.cos(a) * 3.5, 37 + math.sin(a) * 3.5, wx - math.cos(a) * 3.5, 37 - math.sin(a) * 3.5, "T", 1)
    return g


def build_truck():
    F = [("drive0", truck(0)), ("drive1", truck(1))]
    spec("truck", (74, 44), (37, 43), T_PAL, F, {"drive": clip(["drive0", "drive1"], 90, True)})


# ---------------------------------------------------------------- troll imp
I_PAL = {"k": "#140c18", "g": "#58b848", "G": "#38803a", "e": "#ffffff", "x": "#140c18", "W": "#503a68",
         "y": "#80f0ff", "n": "#c8c8e0"}


def imp(up):
    g = G(22, 20)
    if up:
        g.rows(1, 2, ["WW......WW."[:0] or "WW.............WW", ".WWW.........WWW.", "..WWW.......WWW..", "...WW.......WW..."])
    else:
        g.rows(1, 8, ["...WW.......WW...", "..WWW.......WWW..", ".WWW.........WWW.", "WW.............WW"])
    g.ellipse(10.5, 10, 5.5, 5.5, "g")
    g.rows(6, 3, ["G........G", ".G......G."])
    g.rows(7, 8, ["eex..eex", "eex..eex"])
    g.rows(8, 12, ["GGGGG"])
    g.rect(14, 12, 4, 5, "n")
    g.rect(15, 13, 2, 3, "y")
    return g


def build_imp():
    F = [("fly0", imp(True)), ("fly1", imp(False))]
    spec("imp", (22, 20), (11, 19), I_PAL, F, {"fly": clip(["fly0", "fly1"], 120, True)})


# ---------------------------------------------------------------- boss
B_PAL = {
    "k": "#140c18", "n": "#262c4a", "N": "#181c30", "w": "#f0f0f4", "r": "#c02028", "R": "#e83848",
    "g": "#f0c040", "s": "#eab890", "S": "#c08a68", "h": "#c8c8d0", "H": "#9090a0", "x": "#202028",
    "e": "#ffffff", "m": "#808088", "f": "#e8c878", "F": "#b89848", "o": "#101014", "M": "#d02020",
}
B_HEAD = [
    "....hhhhhhhhhhh.....",
    "..hhhhhhhhhhhhhhh...",
    ".hhhHhhhhhhhhhhhhh..",
    "hhhHHhhhhhhhhhhhhhh.",
    "hhhhhsssssssssssshh.",
    "hhhsssssssssssssssh.",
    "hhsssssssssssssssss.",
    "hsssssxxxxxsxxxxxs..",
    "ssssssxeexxxxeexxs..",
    "Sssssssxxxssxxxsss..",
    "Sssssssssssssssssss.",
    "SSsssssssssssSsssss.",
    ".Sssssssssssmmmmmss.",
    ".SSssssssssmmmmmmms.",
    "..SSsssssssssssssss.",
    "...SSsssssssssssss..",
    "....SSSSsssssssss...",
    "......SSSSSSSSS.....",
]
B_MOUTH_OPEN = ["MMMM", "MooM", "MMMM"]


def boss(lh=(20, 62), rh=(58, 62), bob=0, crouch=0, item=None, mouth=False, lean=0):
    g = G(84, 82)
    by = crouch
    # legs
    for lx in (30, 42):
        g.rect(lx, 66 + by // 2, 8, 12 - by // 2, "N")
        g.rect(lx - 1, 75, 11, 3, "o")
    # body
    cx, cy = 38 + lean, 52 + by + bob
    g.ellipse(cx, cy, 18, 16, "n")
    for i in range(14):
        w = max(0, 7 - i // 2)
        g.rect(cx + 3 - w, cy - 16 + i, 2 * w, 1, "w")
    g.line(cx + 3, cy - 15, cx + 3, cy - 3, "r", 2)
    g.ellipse(cx + 11, cy - 9, 3.6, 3.6, "R")
    g.rect(cx + 10, cy - 10, 2, 2, "g")
    g.line(cx + 10, cy - 6, cx + 9, cy - 1, "R", 1)
    g.line(cx + 12, cy - 6, cx + 13, cy - 1, "R", 1)
    g.rect(cx - 16, cy + 6, 33, 2, "N")
    # head
    hx, hy = cx - 9 + 2, cy - 34
    g.rows(hx, hy, B_HEAD)
    if mouth:
        g.rows(hx + 12, hy + 13, B_MOUTH_OPEN)
    # arms
    for (sx, sy), (ex, ey) in (((cx - 14, cy - 10), lh), ((cx + 14, cy - 10), rh)):
        g.line(sx, sy, ex, ey, "n", 5)
        g.ellipse(ex, ey, 3.2, 3.2, "s")
    if item:
        item(g)
    return g


def folder(x, y):
    def f(g):
        g.rows(x, y, ["FFFF......", "ffffffffff", "ffffffffff", "fwwwwwwwff", "ffffffffff", "ffffffffff"])
    return f


def mic(x, y):
    def f(g):
        g.rows(x, y, ["mxm", "xmx", "mxm", ".m.", ".m.", ".m.", ".m."])
    return f


def build_boss():
    F = [
        ("idle0", boss()),
        ("idle1", boss(bob=1, lh=(20, 63), rh=(58, 63))),
        ("slam_wind", boss(lh=(28, 10), rh=(50, 8), bob=-1)),
        ("slam", boss(lh=(60, 66), rh=(70, 64), lean=4, crouch=2)),
        ("throw_wind", boss(rh=(30, 14), lh=(18, 60), item=folder(24, 6))),
        ("throw", boss(rh=(74, 42), lh=(18, 60), lean=3)),
        ("mic", boss(rh=(52, 34), lh=(20, 60), mouth=True, item=mic(53, 25))),
        ("crouch", boss(lh=(16, 66), rh=(62, 66), crouch=4)),
        ("leap", boss(lh=(24, 14), rh=(54, 14), bob=-2)),
    ]
    clips = {
        "idle": clip(["idle0", "idle1"], 400, True),
        "slam_wind": clip(["slam_wind"], 100, False), "slam": clip(["slam"], 100, False),
        "throw_wind": clip(["throw_wind"], 100, False), "throw": clip(["throw"], 100, False),
        "mic": clip(["mic"], 100, False), "crouch": clip(["crouch"], 100, False), "leap": clip(["leap"], 100, False),
    }
    spec("boss", (84, 82), (40, 79), B_PAL, F, clips,
         variants={"calm": {}, "rage": {"s": "#ee7a62", "S": "#c04838", "n": "#3a1a3a", "N": "#240e26", "h": "#f0f0f0"}})


# ---------------------------------------------------------------- service office (save point)
O_PAL = {"k": "#140c18", "r": "#b82028", "g": "#f0c040", "w": "#e8dcc0", "W": "#b8a888", "d": "#20181c",
         "L": "#a02020", "l": "#e05030", "t": "#6a4a30", "b": "#3a6a9a"}


def office():
    g = G(66, 58)
    g.rect(6, 18, 54, 38, "w")
    g.rect(6, 18, 3, 38, "W")
    g.rect(4, 4, 58, 14, "g")
    g.rect(6, 6, 54, 10, "r")
    g.rect(24, 30, 18, 26, "d")
    g.rect(11, 26, 9, 10, "b"); g.rect(46, 26, 9, 10, "b")
    g.rect(11, 30, 9, 1, "W"); g.rect(46, 30, 9, 1, "W")
    g.rect(4, 18, 58, 2, "t")
    for lx in (16, 50):
        g.line(lx, 20, lx, 22, "t")
        g.ellipse(lx, 26 + 12, 3, 4, "L")
        g.rect(lx - 1, 37, 2, 3, "l")
    g.rect(8, 50, 12, 6, "t")
    return g


def build_office():
    spec("office", (66, 58), (33, 57), O_PAL, [("office", office())], {"idle": clip(["office"], 1000, True)},
         variants={"dark": {"d": "#20181c", "L": "#602020", "l": "#803020"},
                   "lit": {"d": "#ffd27a", "L": "#e83030", "l": "#ffe080"}})


# ---------------------------------------------------------------- small items
S_PAL = {"k": "#140c18", "w": "#ffffff", "W": "#c8c8d8", "r": "#d02028", "f": "#e8c878", "F": "#b89848",
         "y": "#fff1b8", "g": "#f0c040", "b": "#3a6aa8", "x": "#202028", "R": "#b02828"}


def item(rows, w, h):
    g = G(w, h)
    g.rows(1, 1, rows)
    return g


def build_items():
    F = [
        ("flyer", item(["wwwww", "wWWww", "wwwWw", "wwwww"], 7, 6)),
        ("comment", item(["..wwwwwwww..", ".wwwwrrwwww.", ".wwwwrrwwww.", ".wwwwrrwwww.", ".wwwwwwwwww.", ".wwwwrrwwww.", "..wwwwwwww..", "...ww.......", "..w........."], 14, 11)),
        ("folder", item(["FFFF......", "ffffffffff", "ffffffffff", "fwwwwwwwff", "ffffffffff", "ffffffffff"], 12, 8)),
        ("ballot", item(["wwwww", "wwwww", "w.rr.w"[:5].replace(".", "w"), "wrrrw", "wwrww", "wwwww", "WWWWW"], 7, 9)),
        ("votebox", item([".gggggggg.", "gggxxxxggg", "bbbbbbbbbb", "bwwwwwwwwb", "bwwrrrrwwb", "bwwrwwrwwb", "bwwrrrrwwb", "bwwwwwwwwb", "bbbbbbbbbb"], 12, 11)),
        ("bento", item(["RRRRRRRR", "RyyyyyyR", "RyyyrryR", "RyyyyyyR", "RRRRRRRR"], 10, 7)),
    ]
    clips = {n: clip([n], 1000, True) for n, _ in F}
    spec("items", (14, 11), (7, 10), S_PAL, [(n, pad(g, 14, 11)) for n, g in F], clips)


def pad(g, w, h):
    n = G(w, h)
    ox, oy = (w - g.w) // 2, (h - g.h) // 2
    for y in range(g.h):
        for x in range(g.w):
            n.px(x + ox, y + oy, g.a[y][x])
    return n


if __name__ == "__main__":
    for f in (build_player, build_worker, build_waver, build_truck, build_imp, build_boss, build_office, build_items):
        f()
    print("ok")
