"""Генерирует текстуры материалов и картинки для демо-заведений (нужны numpy и Pillow).
Любой файл в public/textures можно заменить настоящим фото с тем же именем."""
import os, numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.join(os.path.dirname(__file__), '..', 'public')
N = 384
rng = np.random.default_rng(7)

def noise(sx, sy=None, n=N):
    """Бесшовный шум: размер пятна sx × sy пикселей, значения примерно -1..1."""
    sy = sy or sx
    fx = np.fft.fftfreq(n)[None, :]; fy = np.fft.fftfreq(n)[:, None]
    k = np.exp(-((fx * sx) ** 2 + (fy * sy) ** 2) * 6)
    a = np.fft.ifft2(np.fft.fft2(rng.standard_normal((n, n))) * k).real
    return (a - a.mean()) / (a.std() * 2.2)

def rgb(c): return np.array(c, float)[None, None, :]
def shade(color, *layers):
    v = sum(amount * layer for layer, amount in layers)
    return rgb(color) + v[..., None] if np.ndim(v) else rgb(color) + np.zeros((N, N, 1))
def save(name, a):
    Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(f'{ROOT}/textures/{name}.jpg', quality=82)

yy, xx = np.mgrid[0:N, 0:N]

def planks(color, rows, joints, grain=26, vary=20, gap=55):
    h = N // rows; row = yy // h
    offs = rng.integers(0, N, rows)[row]
    seg = ((xx + offs) % N) // (N // joints)
    tone = rng.uniform(-vary, vary, (rows, joints))[row, seg]
    g = noise(90, 2) * grain + noise(30, 1) * grain * .5 + noise(3) * 5
    rings = np.sin((yy + noise(70, 14) * 26) * .55) * grain * .22
    a = rgb(color) + (tone + g + rings)[..., None] * np.array([1, .82, .6])
    edge = (yy % h < 2) | (((xx + offs) % (N // joints)) < 2)
    a[edge] -= gap
    a[(yy % h == 2)] += 12
    return a

def tiles(color, k, grout, vary=10, speck=8, vein=0):
    s = N // k; t = rng.uniform(-vary, vary, (k, k))[yy // s, xx // s]
    a = shade(color, (noise(4), speck), (noise(60), vary)) + t[..., None]
    if vein:
        v = np.exp(-np.abs(noise(80) + noise(20) * .35) * 14); a -= v[..., None] * vein
    g = (xx % s < 3) | (yy % s < 3)
    a[g] = grout
    a[(xx % s == 3) | (yy % s == 3)] += 16
    a[(xx % s == s - 1) | (yy % s == s - 1)] -= 18
    return a

def cells(count, size=N):
    pts = rng.uniform(0, size, (count, 2))
    all_pts = np.concatenate([pts + (dx * size, dy * size) for dx in (-1, 0, 1) for dy in (-1, 0, 1)])
    d1 = np.full((size, size), 1e9); d2 = d1.copy(); idx = np.zeros((size, size), int)
    Y, X = np.mgrid[0:size, 0:size]
    for i, (px, py) in enumerate(all_pts):
        if not (-40 < px < size + 40 and -40 < py < size + 40): continue
        d = np.hypot(X - px, Y - py)
        closer = d < d1
        d2 = np.where(closer, d1, np.minimum(d2, d)); idx = np.where(closer, i, idx); d1 = np.where(closer, d, d1)
    return d1, d2, idx

def lit(height, k):
    return (np.roll(height, (2, 2), (0, 1)) - np.roll(height, (-2, -2), (0, 1))) * k

# полы и дерево
save('oak', planks((182, 136, 88), 6, 2))
save('walnut', planks((106, 70, 48), 6, 2, vary=14, gap=30))
save('laminate', planks((202, 172, 134), 8, 2, grain=14, vary=10, gap=30))
save('parquet', (lambda h, v: np.where(((xx // 96 + yy // 96) % 2 == 0)[..., None], h, v))(planks((170, 120, 76), 8, 4), planks((170, 120, 76), 8, 4).transpose(1, 0, 2)))
save('tile', tiles((214, 208, 198), 4, (160, 154, 144)))
save('tile_dark', tiles((76, 80, 84), 4, (46, 48, 50)))
save('marble', tiles((234, 231, 226), 2, (205, 201, 195), vary=5, speck=3, vein=92))
save('marble_dark', tiles((48, 52, 56), 2, (38, 40, 44), vary=5, speck=3, vein=-105))
save('concrete', shade((163, 162, 158), (noise(120), 16), (noise(24), 9), (noise(2), 8), (np.minimum(noise(5) + 1.3, 0), 30)))
save('asphalt', shade((92, 93, 94), (noise(2), 36), (noise(40), 8)))
save('grass', shade((92, 132, 66), (noise(2, 8), 34), (noise(8), 18), (noise(70), 16)) + (noise(40)[..., None] * np.array([14, 6, -4])))
save('carpet', shade((232, 230, 226), (noise(2), 20), (noise(14), 7), (((xx // 4 + yy // 4) % 2) * 1.0, 8)))
# стены
def brick():
    bh, bw = 48, 96; row = yy // bh; x = (xx + (row % 2) * bw // 2) % N
    t = rng.uniform(-22, 22, (N // bh, N // bw))[row, x // bw]
    a = shade((158, 82, 62), (noise(3), 20), (noise(26), 14)) + t[..., None]
    m = (yy % bh < 6) | (x % bw < 6); a[m] = (np.array((198, 190, 178)) + noise(2)[m][:, None] * 14)
    a[(yy % bh == 6)] += 18; a[(yy % bh == bh - 1)] -= 26
    return a
save('brick', brick())
d1, d2, idx = cells(48)
h = np.clip(d2 - d1, 0, 14)
save('stone', shade((154, 146, 132), (noise(3), 16), (noise(20), 14), (lit(h, 2.4), 1)) + rng.uniform(-24, 24, idx.max() + 1)[idx][..., None] - ((d2 - d1) < 4)[..., None] * 62)
save('plaster', shade((236, 234, 230), (lit(noise(9), 9), 1), (noise(2), 5), (noise(80), 5)))
save('panel', planks((148, 104, 70), 4, 1, vary=10, gap=45).transpose(1, 0, 2))
# обивка: светлая основа, цвет накладывается поверх
def leather(count, depth, base):
    d1, d2, _ = cells(count)
    h = np.clip(d2 - d1, 0, 7) + noise(6) * 1.6
    return shade((base,) * 3, (lit(h, depth), 1), (noise(2), 4), (noise(70), 8))
save('leather', leather(900, 6, 214))
save('eco', leather(2000, 3.2, 222))
save('fabric', shade((212,) * 3, (np.sin(xx * np.pi / 3) * np.sin(yy * np.pi / 3), 22), (noise(2, 14), 10), (noise(14, 2), 10), (noise(2), 9)))
save('velvet', shade((204,) * 3, (noise(46, 18), 30), (noise(11), 9), (noise(1.5), 10)))
def fur():
    S = N; im = Image.new('L', (S, S), 176); d = ImageDraw.Draw(im); flow = noise(70)
    for _ in range(9000):
        x, y = rng.uniform(0, S, 2); a = 1.3 + flow[int(y), int(x)] * 1.6 + rng.uniform(-.4, .4)
        l = rng.uniform(9, 22); c = int(rng.uniform(140, 255))
        for dx in (-S, 0, S):
            for dy in (-S, 0, S):
                if -25 < x + dx < S + 25 and -25 < y + dy < S + 25:
                    d.line([(x + dx, y + dy), (x + dx + np.cos(a) * l, y + dy + np.sin(a) * l)], fill=c, width=2)
    return np.repeat(np.array(im, float)[..., None], 3, 2)
save('fur', fur())
def weave():
    s = 24; u, v = xx % s, yy % s; over = ((xx // s + yy // s) % 2 == 0)
    h = np.where(over, np.sin(v / s * np.pi), np.sin(u / s * np.pi))
    return rgb((196, 156, 102)) + ((h - .65) * 105 + noise(2) * 10 + noise(30) * 9)[..., None] * np.array([1, .85, .6])
save('rattan', weave())
save('metal', shade((188, 191, 196), (noise(160, 1), 22), (noise(80, 1), 10), (noise(120), 12)))
save('plastic', shade((230,) * 3, (noise(90), 6), (noise(1.5), 2)))
save('glass', shade((190, 222, 228), (np.maximum(np.sin((xx + yy) * 2 * np.pi / 192), 0) ** 8, 44), (noise(90), 6)))

# ---------- картинки блюд для демо: тарелка сверху на столе ----------
def dishes():
    import random
    S = 960
    def tex(n):
        t = Image.open(f'{ROOT}/textures/{n}.jpg')
        out = Image.new('RGB', (S, S))
        for x in range(0, S, N):
            for y in range(0, S, N): out.paste(t.resize((N, N)), (x, y))
        return out
    def put(im, draw, blur=18, off=(10, 22), alpha=110):
        """нарисовать слой с мягкой тенью"""
        layer = Image.new('RGBA', (S, S), (0, 0, 0, 0)); draw(ImageDraw.Draw(layer))
        sh = Image.new('RGBA', (S, S), (0, 0, 0, 0))
        sh.paste((20, 12, 6, alpha), off, layer.split()[3].point(lambda v: 255 if v > 0 else 0))
        im.alpha_composite(sh.filter(ImageFilter.GaussianBlur(blur))); im.alpha_composite(layer)
    def el(d, cx, cy, rx, ry, c): d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=c)
    def jit(c, k=22):
        j = random.randint(-k, k); return tuple(max(0, min(255, v + j)) for v in c)
    def scatter(d, n, R, fn, cx=480, cy=480):
        for _ in range(n):
            a = random.uniform(0, 6.283); r = R * random.random() ** .5
            fn(d, cx + np.cos(a) * r, cy + np.sin(a) * r)
    def plate(im, r=350, c=(244, 241, 234)):
        put(im, lambda d: el(d, 480, 480, r, r, c), 30, (16, 34), 130)
        put(im, lambda d: el(d, 480, 480, r - 55, r - 55, tuple(v - 9 for v in c)), 8, (0, 4), 45)
    def noodles(d, col, n, R, w=11):
        for _ in range(n):
            a = random.uniform(0, 6.283); r = R * random.random() ** .5
            x, y = 480 + np.cos(a) * r, 480 + np.sin(a) * r; st = random.uniform(0, 360)
            q = random.uniform(40, 80); d.arc([x - q, y - q, x + q, y + q], st, st + random.uniform(70, 170), fill=jit(col), width=w)
    def chunk(col, s=30):
        def f(d, x, y):
            a = random.uniform(0, 6); pts = [(x + np.cos(a + i * 1.4) * s * random.uniform(.6, 1.2), y + np.sin(a + i * 1.4) * s * random.uniform(.6, 1.2)) for i in range(5)]
            d.polygon(pts, fill=jit(col)); el(d, x - s * .25, y - s * .25, s * .25, s * .18, jit(tuple(min(255, v + 45) for v in col), 10))
        return f
    herb = lambda d, x, y: el(d, x, y, random.uniform(4, 11), random.uniform(3, 7), jit((74, 128, 52), 30))
    onion = lambda d, x, y: d.arc([x - 26, y - 26, x + 26, y + 26], random.uniform(0, 360), random.uniform(0, 360) + 150, fill=(238, 228, 214), width=6)
    carrot = lambda d, x, y: d.line([(x, y), (x + random.uniform(-40, 40), y + random.uniform(-40, 40))], fill=jit((226, 128, 38)), width=9)
    grain = lambda d, x, y: el(d, x, y, 7, 4, jit((226, 174, 84), 26)) if random.random() < .5 else el(d, x, y, 4, 7, jit((238, 196, 110), 20))
    def bowl(im, soup):
        put(im, lambda d: el(d, 480, 480, 330, 330, (52, 74, 120)), 34, (18, 38), 140)
        put(im, lambda d: el(d, 480, 480, 300, 300, (236, 232, 222)), 4, (0, 3), 40)
        put(im, lambda d: el(d, 480, 480, 262, 262, soup), 10, (0, 8), 90)
    def dumpling(im, x, y, col=(238, 224, 194)):
        put(im, lambda d: el(d, x, y, 92, 82, col), 12, (6, 14), 100)
        def folds(d):
            for i in range(9):
                a = i * .698; d.line([(x, y), (x + np.cos(a) * 62, y + np.sin(a) * 56)], fill=(204, 180, 140, 255), width=5)
            el(d, x, y, 14, 13, (222, 204, 170, 255)); el(d, x - 30, y - 30, 22, 14, (255, 248, 230, 160))
        put(im, folds, 3, (2, 3), 30)
    def cup(im, liquid, foam=None):
        put(im, lambda d: el(d, 480, 480, 300, 300, (240, 237, 230)), 30, (16, 34), 120)
        put(im, lambda d: (d.rounded_rectangle([640, 440, 760, 520], 40, fill=(228, 224, 216)), el(d, 470, 480, 210, 210, (248, 246, 241))), 16, (8, 18), 100)
        put(im, lambda d: el(d, 470, 480, 172, 172, liquid), 8, (0, 6), 90)
        if foam:
            put(im, lambda d: (el(d, 432, 468, 62, 62, foam), el(d, 508, 468, 62, 62, foam), d.polygon([(376, 494), (564, 494), (470, 590)], fill=foam)), 6, (0, 2), 30)
        else:
            put(im, lambda d: d.arc([350, 360, 590, 600], 190, 260, fill=(255, 255, 255, 120), width=16), 4, (0, 0), 0)
    def skewers(im):
        for i, y in enumerate((370, 480, 590)):
            put(im, lambda d: d.line([(170, y + 30), (800, y - 30)], fill=(168, 150, 124), width=12), 6, (3, 9), 90)
            def meat(d):
                for k in range(6):
                    x = 290 + k * 78; chunk((134, 72, 40), 46)(d, x, y + 30 - (x - 170) * 60 / 630); d.line([(x - 22, y - 8), (x + 18, y + 14)], fill=(66, 34, 20), width=7)
            put(im, meat, 9, (4, 12), 100)
        put(im, lambda d: scatter(d, 9, 90, onion, 640, 640), 4, (2, 6), 70)

    out = {}
    def make(name, bg, fn):
        random.seed(name)
        im = tex(bg).convert('RGBA'); fn(im)
        a = np.array(im.convert('RGB'), float)
        yy_, xx_ = np.mgrid[0:S, 0:S]; vig = 1.08 - ((xx_ - 380) ** 2 + (yy_ - 360) ** 2) / (S * S) * .55
        a = np.clip(a * vig[..., None] + rng.normal(0, 3.2, a.shape), 0, 255)
        Image.fromarray(a.astype(np.uint8)).resize((480, 480), Image.LANCZOS).save(f'{ROOT}/demo/{name}.jpg', quality=80)

    def besh(im, big=False):
        plate(im, 390 if big else 350)
        put(im, lambda d: [chunk((236, 214, 160), 52)(d, 480 + random.uniform(-200, 200), 480 + random.uniform(-190, 190)) for _ in range(46 if big else 30)], 6, (2, 8), 60)
        put(im, lambda d: scatter(d, 22 if big else 13, 170, chunk((126, 74, 48), 46)), 10, (4, 12), 100)
        put(im, lambda d: (scatter(d, 16, 190, onion), scatter(d, 90, 210, herb)), 3, (2, 4), 60)
    make('besh', 'walnut', besh); make('besh_big', 'walnut', lambda im: besh(im, True))
    make('plov', 'oak', lambda im: (plate(im), put(im, lambda d: scatter(d, 2600, 250, grain), 14, (4, 14), 110), put(im, lambda d: (scatter(d, 45, 190, carrot), scatter(d, 9, 160, chunk((118, 62, 34), 42))), 5, (3, 7), 90), put(im, lambda d: scatter(d, 30, 180, herb), 2, (1, 3), 50)))
    make('manty', 'marble', lambda im: (plate(im), [dumpling(im, x, y) for x, y in ((390, 370), (570, 390), (370, 550), (550, 580), (475, 475))], put(im, lambda d: scatter(d, 40, 230, herb), 2, (1, 3), 40)))
    make('shorpo', 'oak', lambda im: (bowl(im, (196, 140, 54)), put(im, lambda d: (scatter(d, 6, 150, chunk((224, 190, 112), 48)), scatter(d, 4, 150, chunk((122, 70, 42), 46)), scatter(d, 8, 160, chunk((224, 118, 34), 28))), 8, (3, 9), 90), put(im, lambda d: scatter(d, 80, 225, herb), 2, (1, 2), 30)))
    make('lagman', 'walnut', lambda im: (bowl(im, (156, 66, 34)), put(im, lambda d: noodles(d, (234, 206, 144), 150, 190), 4, (2, 5), 70), put(im, lambda d: (scatter(d, 8, 160, chunk((112, 60, 40), 34)), scatter(d, 10, 170, chunk((188, 52, 36), 28)), scatter(d, 9, 170, chunk((76, 128, 56), 26)), scatter(d, 60, 210, herb)), 4, (2, 5), 70)))
    make('samsa', 'stone', lambda im: (plate(im, 350, (200, 176, 140)), [put(im, lambda d, x=x, y=y, a=a: d.polygon([(x + np.cos(a + i * 2.09) * 150, y + np.sin(a + i * 2.09) * 150) for i in range(3)], fill=(206, 142, 66)), 12, (6, 14), 110) for x, y, a in ((390, 400, .3), (590, 450, 1.4), (440, 600, 2.3))], put(im, lambda d: [scatter(d, 26, 55, lambda d2, x, y: el(d2, x, y, 4, 2.5, (60, 40, 24)), cx, cy) for cx, cy in ((390, 400), (590, 450), (440, 600))], 1, (0, 1), 20)))
    make('salad', 'marble', lambda im: (bowl(im, (226, 222, 210)), put(im, lambda d: scatter(d, 60, 200, chunk((86, 146, 60), 44)), 7, (3, 9), 80), put(im, lambda d: (scatter(d, 14, 190, chunk((206, 52, 40), 34)), scatter(d, 12, 190, chunk((240, 236, 224), 24)), scatter(d, 8, 180, chunk((60, 40, 70), 18)), scatter(d, 12, 190, onion)), 5, (2, 7), 80)))
    make('shashlik', 'concrete', lambda im: (plate(im, 390, (60, 58, 56)), skewers(im)))
    make('tea', 'oak', lambda im: cup(im, (170, 92, 32)))
    make('coffee', 'walnut', lambda im: cup(im, (148, 90, 48), (242, 224, 196)))
    make('maksym', 'oak', lambda im: cup(im, (190, 154, 104)))
    make('compote', 'marble', lambda im: (cup(im, (214, 118, 34)), put(im, lambda d: scatter(d, 6, 110, chunk((236, 150, 40), 36), 470, 480), 6, (2, 6), 70)))
    make('burger', 'tile_dark', lambda im: (plate(im), put(im, lambda d: el(d, 480, 480, 190, 185, (90, 140, 56)), 10, (6, 16), 100), put(im, lambda d: el(d, 486, 486, 172, 168, (198, 122, 48)), 14, (6, 14), 100), put(im, lambda d: (el(d, 440, 430, 80, 56, (230, 160, 80, 150)), scatter(d, 40, 130, lambda d2, x, y: el(d2, x, y, 8, 5, (250, 232, 190)))), 4, (1, 2), 40), put(im, lambda d: [d.rounded_rectangle([640 + i * 22, 300 + i * 9, 660 + i * 22, 470 + i * 9], 8, fill=jit((236, 188, 72))) for i in range(6)], 6, (4, 8), 90)))
    make('pizza', 'walnut', lambda im: (put(im, lambda d: el(d, 480, 480, 340, 340, (206, 148, 74)), 26, (14, 30), 130), put(im, lambda d: el(d, 480, 480, 296, 296, (184, 62, 34)), 4, (0, 2), 30), put(im, lambda d: scatter(d, 70, 260, chunk((244, 212, 130), 44)), 6, (0, 3), 40), put(im, lambda d: (scatter(d, 16, 240, lambda d2, x, y: el(d2, x, y, 36, 36, (152, 38, 30))), scatter(d, 16, 240, lambda d2, x, y: el(d2, x, y, 20, 11, (58, 110, 44)))), 4, (2, 4), 60), put(im, lambda d: [d.line([(480, 480), (480 + np.cos(i * .785) * 340, 480 + np.sin(i * .785) * 340)], fill=(90, 46, 20, 170), width=5) for i in range(8)], 2, (0, 0), 0)))
    make('dessert', 'marble', lambda im: (plate(im), put(im, lambda d: d.polygon([(330, 400), (660, 470), (400, 650)], fill=(228, 176, 104)), 14, (10, 22), 120), put(im, lambda d: [d.line([(345 + i * 6, 420 + i * 30), (610 - i * 30, 475 + i * 16)], fill=(146, 88, 40), width=8) for i in range(6)], 3, (1, 3), 40), put(im, lambda d: scatter(d, 8, 60, lambda d2, x, y: el(d2, x, y, 22, 22, jit((184, 34, 58), 20)), 590, 610), 7, (4, 10), 100)))
    print('dishes ok')

if __name__ == '__main__': dishes()
