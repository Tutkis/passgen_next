"""Генерирует иконки PWA для passgen: ключ на градиенте."""
from PIL import Image, ImageDraw, ImageOps
from collections import Counter

ACCENT1 = '#4f46e5'
ACCENT2 = '#22d3ee'
SS = 4


def gradient(size):
    mask = Image.linear_gradient('L').rotate(45, expand=False).resize((size, size))
    return ImageOps.colorize(mask, ACCENT1, ACCENT2).convert('RGBA')


def rounded_mask(size, ratio):
    mask = Image.new('L', (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, size - 1, size - 1], radius=int(size * ratio), fill=255)
    return mask


def draw_key(draw, size, scale=1.0, offset=0.0):
    """Ключ в единичных координатах (0..1), белый. offset — сдвиг в долях стороны."""
    def P(x, y):
        return (x * scale + offset) * size, (y * scale + offset) * size

    cx, cy = P(0.34, 0.44)
    r_out = 0.15 * scale * size
    ring = 0.055 * scale * size

    draw.ellipse([cx - r_out, cy - r_out, cx + r_out, cy + r_out], outline='white', width=int(ring))

    shaft = 0.068 * scale * size
    x1 = cx + r_out * 0.55
    x2 = P(0.80, 0.5)[0]
    draw.rounded_rectangle([x1, cy - shaft / 2, x2, cy + shaft / 2], radius=shaft / 2.2, fill='white')

    tw = 0.042 * scale * size
    for tx, th in ((0.615, 0.10), (0.705, 0.072)):
        bx = P(tx, 0.5)[0]
        draw.rounded_rectangle([bx, cy + shaft / 2 - 1, bx + tw, cy + shaft / 2 + th * scale * size],
                               radius=tw / 3, fill='white')


def make(size, *, maskable=False, radius_ratio=0.22, scale=0.9, offset=0.05):
    S = size * SS
    canvas = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    bg = gradient(S)
    if maskable:
        canvas.paste(bg, (0, 0))
        draw_key(ImageDraw.Draw(canvas), S, scale=0.62, offset=0.19)
    else:
        canvas.paste(bg, (0, 0), rounded_mask(S, radius_ratio))
        overlay = Image.new('RGBA', (S, S), (0, 0, 0, 0))
        draw_key(ImageDraw.Draw(overlay), S, scale=scale, offset=offset)
        canvas.alpha_composite(overlay)
    return canvas.resize((size, size), Image.LANCZOS)


def make_opaque(size, *, scale=0.9, offset=0.05):
    S = size * SS
    canvas = gradient(S)
    draw_key(ImageDraw.Draw(canvas), S, scale=scale, offset=offset)
    return canvas.resize((size, size), Image.LANCZOS).convert('RGB')


def white_ratio(img):
    c = Counter(img.convert('RGBA').get_flattened_data())
    total = img.width * img.height
    white = sum(n for (r, g, b, a), n in c.items() if r > 200 and g > 200 and b > 200 and a > 100)
    return white / total


if __name__ == '__main__':
    import os
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'icons')
    os.makedirs(out, exist_ok=True)

    icon192 = make(192)
    icon512 = make(512)
    maskable = make(512, maskable=True)
    apple = make_opaque(180)
    fav32 = make_opaque(32)

    for name, img in (('icon-192.png', icon192), ('icon-512.png', icon512),
                      ('icon-maskable-512.png', maskable), ('apple-touch-icon.png', apple),
                      ('favicon-32.png', fav32)):
        img.save(os.path.join(out, name))
        print(name, 'white=%.1f%%' % (white_ratio(img) * 100))
