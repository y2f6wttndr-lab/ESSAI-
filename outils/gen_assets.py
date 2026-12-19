# gen_assets.py  --  pip install pillow
# Version photoréaliste avec variantes métalliques
from PIL import Image, ImageDraw, ImageFilter, ImageFont
import colorsys, os, json, math, random

OUT = "assets"
os.makedirs(OUT, exist_ok=True)

# ---- dimensions de base (1x). La platine fait 122x186 comme demandé. ----
PW, PH = 122, 186
CAP_W, CAP_H = 22, 30
BTN = 30
# centres des 4 boutons sur la platine (1x)
BTN_CX = 86
BTN_CY = [34, 70, 106, 142]
# fente du fader
SLOT_CX = 42
SLOT_TOP, SLOT_BOT = 24, 162
SLOT_BEZEL_W = 11     # creux visible
SLOT_HOLE_W  = 4      # le TROU transparent

# ---- PALETTES MÉTALLIQUES ----
METALS = {
    "argent": {
        "plate_base": (35, 37, 42),
        "plate_highlight": (75, 78, 85),
        "plate_shadow": (15, 16, 18),
        "cap_top": (220, 225, 230),
        "cap_mid": (180, 185, 192),
        "cap_bot": (100, 105, 112),
        "cap_highlight": (245, 248, 252),
        "cap_shadow": (50, 52, 58),
        "brush_color": (200, 205, 212),
        "screw_color": (160, 165, 172),
    },
    "or": {
        "plate_base": (45, 38, 22),
        "plate_highlight": (95, 78, 42),
        "plate_shadow": (20, 16, 8),
        "cap_top": (235, 200, 100),
        "cap_mid": (212, 175, 55),
        "cap_bot": (140, 110, 30),
        "cap_highlight": (255, 240, 160),
        "cap_shadow": (80, 60, 20),
        "brush_color": (220, 190, 90),
        "screw_color": (180, 150, 60),
    },
    "laiton": {
        "plate_base": (42, 40, 25),
        "plate_highlight": (88, 82, 48),
        "plate_shadow": (18, 17, 10),
        "cap_top": (210, 195, 110),
        "cap_mid": (181, 166, 66),
        "cap_bot": (120, 105, 40),
        "cap_highlight": (240, 228, 150),
        "cap_shadow": (65, 58, 25),
        "brush_color": (195, 180, 95),
        "screw_color": (165, 148, 55),
    },
    "cuivre": {
        "plate_base": (42, 28, 22),
        "plate_highlight": (92, 58, 42),
        "plate_shadow": (20, 12, 8),
        "cap_top": (218, 160, 120),
        "cap_mid": (184, 115, 71),
        "cap_bot": (120, 70, 40),
        "cap_highlight": (245, 195, 155),
        "cap_shadow": (70, 38, 22),
        "brush_color": (200, 140, 95),
        "screw_color": (170, 105, 60),
    },
    "anodise": {
        "plate_base": (25, 32, 48),
        "plate_highlight": (52, 68, 95),
        "plate_shadow": (10, 14, 22),
        "cap_top": (120, 165, 220),
        "cap_mid": (74, 120, 180),
        "cap_bot": (35, 65, 110),
        "cap_highlight": (170, 210, 245),
        "cap_shadow": (18, 35, 65),
        "brush_color": (100, 150, 200),
        "screw_color": (60, 95, 140),
    },
    "titane": {
        "plate_base": (38, 44, 56),
        "plate_highlight": (85, 98, 126),
        "plate_shadow": (14, 17, 24),
        "cap_top": (196, 206, 224),
        "cap_mid": (150, 164, 188),
        "cap_bot": (88, 100, 122),
        "cap_highlight": (238, 244, 252),
        "cap_shadow": (42, 50, 64),
        "brush_color": (160, 172, 194),
        "screw_color": (126, 138, 160),
    },
    "bronze": {
        "plate_base": (46, 34, 20),
        "plate_highlight": (104, 72, 36),
        "plate_shadow": (20, 14, 8),
        "cap_top": (220, 165, 95),
        "cap_mid": (165, 112, 55),
        "cap_bot": (95, 62, 28),
        "cap_highlight": (250, 205, 140),
        "cap_shadow": (55, 34, 15),
        "brush_color": (190, 135, 70),
        "screw_color": (150, 100, 48),
    },
    "emeraude": {
        "plate_base": (20, 40, 30),
        "plate_highlight": (48, 105, 78),
        "plate_shadow": (8, 16, 12),
        "cap_top": (130, 225, 170),
        "cap_mid": (55, 160, 105),
        "cap_bot": (22, 85, 55),
        "cap_highlight": (190, 250, 215),
        "cap_shadow": (10, 45, 30),
        "brush_color": (80, 180, 125),
        "screw_color": (55, 125, 85),
    },
    "rubis": {
        "plate_base": (44, 22, 26),
        "plate_highlight": (105, 48, 56),
        "plate_shadow": (18, 8, 10),
        "cap_top": (235, 120, 130),
        "cap_mid": (170, 55, 70),
        "cap_bot": (95, 25, 38),
        "cap_highlight": (255, 185, 190),
        "cap_shadow": (55, 12, 20),
        "brush_color": (190, 80, 95),
        "screw_color": (150, 55, 66),
    },
    "saphir": {
        "plate_base": (18, 26, 50),
        "plate_highlight": (45, 68, 130),
        "plate_shadow": (7, 10, 22),
        "cap_top": (120, 165, 245),
        "cap_mid": (55, 95, 200),
        "cap_bot": (25, 45, 120),
        "cap_highlight": (180, 210, 255),
        "cap_shadow": (12, 22, 65),
        "brush_color": (80, 125, 220),
        "screw_color": (50, 80, 160),
    },
    "rose": {
        "plate_base": (48, 34, 36),
        "plate_highlight": (108, 78, 82),
        "plate_shadow": (20, 13, 14),
        "cap_top": (240, 190, 185),
        "cap_mid": (200, 135, 135),
        "cap_bot": (125, 70, 75),
        "cap_highlight": (255, 225, 222),
        "cap_shadow": (70, 35, 40),
        "brush_color": (215, 155, 155),
        "screw_color": (180, 115, 118),
    },
    "arcenciel": {
        "rainbow": True,
        "plate_base": (52, 56, 64),
        "plate_highlight": (170, 175, 190),
        "plate_shadow": (18, 20, 26),
        "cap_top": (245, 245, 250),
        "cap_mid": (180, 185, 200),
        "cap_bot": (70, 75, 90),
        "cap_highlight": (255, 255, 255),
        "cap_shadow": (30, 32, 42),
        "brush_color": (210, 215, 225),
        "screw_color": (205, 210, 222),
    },
    "blanc": {
        "light": True,
        "plate_base": (186, 190, 198),
        "plate_highlight": (245, 247, 250),
        "plate_shadow": (118, 123, 134),
        "cap_top": (252, 253, 255),
        "cap_mid": (225, 229, 236),
        "cap_bot": (150, 156, 168),
        "cap_highlight": (255, 255, 255),
        "cap_shadow": (95, 100, 112),
        "brush_color": (235, 238, 244),
        "screw_color": (190, 195, 205),
    },
    "noir": {
        "plate_base": (16, 17, 20),
        "plate_highlight": (42, 45, 52),
        "plate_shadow": (5, 6, 8),
        "cap_top": (58, 61, 68),
        "cap_mid": (38, 41, 47),
        "cap_bot": (16, 18, 22),
        "cap_highlight": (95, 100, 110),
        "cap_shadow": (6, 7, 9),
        "brush_color": (55, 58, 66),
        "screw_color": (75, 80, 90),
    },
}

def font(sz):
    for p in ("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
              "C:/Windows/Fonts/segoeui.ttf",
              "/System/Library/Fonts/Supplemental/Arial Bold.ttf"):
        if os.path.exists(p):
            return ImageFont.truetype(p, sz)
    return ImageFont.load_default()

def lerp_color(c1, c2, t):
    """Interpolation linéaire entre deux couleurs RGB."""
    return tuple(int(c1[i] + (c2[i] - c1[i]) * t) for i in range(3))

def vgrad(w, h, top, bot):
    """Dégradé vertical."""
    im = Image.new("RGB", (1, h))
    d = im.load()
    for y in range(h):
        t = y / max(1, h-1)
        # Courbe non-linéaire pour plus de réalisme
        t_curve = t ** 0.8
        d[0, y] = lerp_color(top, bot, t_curve)
    return im.resize((w, h))

def hgrad(w, h, left, right):
    """Dégradé horizontal."""
    im = Image.new("RGB", (w, 1))
    d = im.load()
    for x in range(w):
        t = x / max(1, w-1)
        d[x, 0] = lerp_color(left, right, t)
    return im.resize((w, h))

def radial_gradient(w, h, center, radius, inner_color, outer_color):
    """Dégradé radial pour les reflets spéculaires."""
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    pixels = im.load()
    cx, cy = center
    for y in range(h):
        for x in range(w):
            dist = math.sqrt((x - cx)**2 + (y - cy)**2)
            t = min(1.0, dist / max(1, radius))
            t = t ** 1.5  # courbe plus douce
            alpha = int(255 * (1 - t))
            color = lerp_color(inner_color, outer_color, t)
            pixels[x, y] = color + (alpha,)
    return im

def add_noise(img, intensity=10):
    """Ajoute un grain subtil pour le réalisme."""
    w, h = img.size
    noise = Image.new("RGB", (w, h))
    pixels = noise.load()
    random.seed(42)  # reproductible
    for y in range(h):
        for x in range(w):
            v = random.randint(-intensity, intensity)
            pixels[x, y] = (128+v, 128+v, 128+v)
    # Mode overlay
    base = img.convert("RGB")
    result = Image.blend(base, noise, 0.03)
    return result

def brushed_metal_texture(w, h, base_color, highlight_color, scale=1):
    """Crée une texture de métal brossé réaliste."""
    img = Image.new("RGB", (w, h), base_color)
    d = ImageDraw.Draw(img)

    # Lignes de brossage horizontales avec variations
    random.seed(123)
    for y in range(0, h, max(1, scale)):
        # Variation d'intensité aléatoire
        intensity = random.uniform(0.3, 1.0)
        color = lerp_color(base_color, highlight_color, intensity * 0.3)
        x_start = random.randint(0, max(1, w // 10))
        x_end = w - random.randint(0, max(1, w // 10))
        alpha = random.randint(20, 80)
        d.line([x_start, y, x_end, y], fill=color, width=1)

    # Ajout de micro-rayures
    for _ in range(w * h // 500):
        x = random.randint(0, w-1)
        y = random.randint(0, h-1)
        length = random.randint(2, 8) * scale
        brightness = random.randint(-15, 15)
        scratch_color = tuple(max(0, min(255, base_color[i] + brightness)) for i in range(3))
        d.line([x, y, x + length, y], fill=scratch_color, width=1)

    return img

def rainbow_metal_texture(w, h, scale=1, hue_start=0.0, hue_span=1.0):
    """Métal brossé anodisé arc-en-ciel : la teinte tourne sur toute la largeur."""
    gray = brushed_metal_texture(w, h, (55, 55, 55), (215, 215, 215), scale).convert("L")
    shade = vgrad(w, h, (255, 255, 255), (60, 60, 60)).convert("L")
    lum = Image.blend(gray, shade, 0.45)
    lp = lum.load()
    out = Image.new("RGB", (w, h))
    op = out.load()
    for y in range(h):
        for x in range(w):
            hue = (hue_start + (x / max(1, w - 1)) * hue_span) % 1.0
            r, g, b = colorsys.hsv_to_rgb(hue, 0.66, 1.0)
            v = 0.24 + 0.76 * (lp[x, y] / 255.0)
            op[x, y] = (int(255 * r * v), int(255 * g * v), int(255 * b * v))
    return out

def rrect(draw, box, r, fill=None, outline=None, width=1):
    draw.rounded_rectangle(box, radius=r, fill=fill, outline=outline, width=width)

def draw_screw_photorealistic(d, cx, cy, r, metal, scale):
    """Dessine une vis photoréaliste avec reflets."""
    sc = metal["screw_color"]
    # Ombre portée
    shadow_offset = max(1, scale)
    d.ellipse([cx-r+shadow_offset, cy-r+shadow_offset, cx+r+shadow_offset, cy+r+shadow_offset],
              fill=(0, 0, 0))
    # Corps de la vis - dégradé radial simulé
    for ring in range(int(r), 0, -1):
        t = ring / r
        color = lerp_color(sc, tuple(max(0, c-40) for c in sc), t)
        d.ellipse([cx-ring, cy-ring, cx+ring, cy+ring], fill=color)
    # Reflet spéculaire (quart supérieur gauche)
    highlight_r = r * 0.4
    d.ellipse([cx-r*0.3-highlight_r, cy-r*0.3-highlight_r,
               cx-r*0.3+highlight_r, cy-r*0.3+highlight_r],
              fill=tuple(min(255, c+60) for c in sc))
    # Fente cruciforme
    slot_w = max(1, int(r * 0.15))
    slot_len = int(r * 0.6)
    dark = (10, 10, 12)
    d.line([cx - slot_len, cy, cx + slot_len, cy], fill=dark, width=slot_w)
    d.line([cx, cy - slot_len, cx, cy + slot_len], fill=dark, width=slot_w)
    # Bordure sombre
    d.ellipse([cx-r, cy-r, cx+r, cy+r], outline=(15, 15, 18), width=max(1, scale))

# ---------------- PLATINE ----------------
def make_plate(scale, metal_name="argent"):
    metal = METALS[metal_name]
    w, h = PW*scale, PH*scale

    # Fond avec texture métal brossé
    if metal.get("rainbow"):
        rgb = rainbow_metal_texture(w, h, scale)
        overlay = vgrad(w, h, metal["plate_highlight"], metal["plate_shadow"])
        rgb = Image.blend(rgb, overlay, 0.22)
    else:
        base_texture = brushed_metal_texture(w, h, metal["plate_base"], metal["plate_highlight"], scale)
        rgb = base_texture.copy()
        # Dégradé vertical subtil par-dessus
        overlay = vgrad(w, h, metal["plate_highlight"], metal["plate_shadow"])
        rgb = Image.blend(rgb, overlay, 0.4)
    d = ImageDraw.Draw(rgb)

    # Biseau extérieur avec reflets
    bevel_color = lerp_color(metal["plate_base"], (255,255,255), 0.15)
    rrect(d, [1*scale, 1*scale, w-2*scale, h-2*scale], 7*scale,
          outline=bevel_color, width=max(1, 2*scale))
    rrect(d, [2*scale, 2*scale, w-3*scale, h-3*scale], 6*scale,
          outline=metal["plate_shadow"], width=max(1, scale))

    # Reflet spéculaire en haut (simule une source de lumière)
    spec = Image.new("RGBA", (w, h), (0,0,0,0))
    spec_d = ImageDraw.Draw(spec)
    spec_color = tuple(min(255, c+30) for c in metal["plate_highlight"])
    spec_d.rounded_rectangle([w//4, 2*scale, 3*w//4, h//6], radius=10*scale,
                             fill=spec_color + (25,))
    spec = spec.filter(ImageFilter.GaussianBlur(3*scale))
    rgb = Image.alpha_composite(rgb.convert("RGBA"), spec).convert("RGB")
    d = ImageDraw.Draw(rgb)

    # Vis aux 4 coins (photoréalistes)
    for cx, cy in [(10,10),(PW-10,10),(10,PH-10),(PW-10,PH-10)]:
        draw_screw_photorealistic(d, cx*scale, cy*scale, 4*scale, metal, scale)

    # Graduations dB à gauche de la fente
    ticks = [("+5",SLOT_TOP+6),("0",SLOT_TOP+ (SLOT_BOT-SLOT_TOP)*0.40),
             ("-10",SLOT_TOP+(SLOT_BOT-SLOT_TOP)*0.66),("-20",SLOT_TOP+(SLOT_BOT-SLOT_TOP)*0.90)]
    f = font(8*scale)
    for lab, ty in ticks:
        ty = ty*scale
        # Ligne de graduation avec effet de profondeur ; encre sombre sur platine claire (blanc)
        if metal.get("light"):
            tick_color = (70, 72, 80)
            text_color = (38, 40, 46)
            text_shadow = (255, 255, 255)
            minor_color = (96, 99, 108)
        else:
            tick_color = lerp_color(metal["plate_base"], (200,202,208), 0.7)
            text_color = lerp_color(metal["plate_base"], (220,222,228), 0.85)
            text_shadow = (0, 0, 0)
            minor_color = lerp_color(metal["plate_base"], (120,122,128), 0.5)
        d.line([SLOT_CX*scale - 6*scale, ty, SLOT_CX*scale - 14*scale, ty],
               fill=tick_color, width=max(1, scale))
        # Ombre sous le texte
        d.text((SLOT_CX*scale - 16*scale + scale, ty - 5*scale + scale), lab,
               fill=text_shadow, font=f, anchor="rm")
        d.text((SLOT_CX*scale - 16*scale, ty - 5*scale), lab, fill=text_color, font=f, anchor="rm")
        # Petits traits intermédiaires
        for k in range(1,4):
            yy = ty + k*4*scale
            d.line([SLOT_CX*scale - 5*scale, yy, SLOT_CX*scale - 9*scale, yy],
                   fill=minor_color, width=max(1, scale))

    # Creux de la fente (bezel sombre) avec profondeur 3D
    bx0, bx1 = (SLOT_CX - SLOT_BEZEL_W/2)*scale, (SLOT_CX + SLOT_BEZEL_W/2)*scale
    by0, by1 = SLOT_TOP*scale, SLOT_BOT*scale

    # Ombre intérieure (simule la profondeur)
    inner_shadow = 3*scale
    d.rounded_rectangle([bx0-inner_shadow, by0-inner_shadow, bx1+inner_shadow, by1+inner_shadow],
                        radius=6*scale, fill=(5,5,7))
    # Fond de la fente
    rrect(d, [bx0, by0, bx1, by1], 5*scale, fill=(8,9,11))
    # Reflets sur les bords de la fente (lumière venant d'en haut)
    d.rounded_rectangle([bx0, by0, bx1, by1], radius=5*scale,
                        outline=lerp_color(metal["plate_base"], (80,82,88), 0.5), width=max(1, scale))
    # Ligne de lumière en haut de la fente
    d.line([bx0+5*scale, by0+scale, bx1-5*scale, by0+scale],
           fill=lerp_color(metal["plate_highlight"], (100,102,108), 0.3), width=max(1, scale))

    # Renfoncements pour les boutons avec effet 3D
    for cy in BTN_CY:
        cx = BTN_CX*scale
        cy_s = cy*scale
        r = (BTN/2)*scale
        # Ombre extérieure
        shadow_off = 2*scale
        d.rounded_rectangle([cx-r+shadow_off, cy_s-r+shadow_off, cx+r+shadow_off, cy_s+r+shadow_off],
                           radius=6*scale, fill=(5,5,7))
        # Creux
        recess_color = lerp_color(metal["plate_shadow"], (0,0,0), 0.3)
        rrect(d, [cx-r, cy_s-r, cx+r, cy_s+r], 6*scale, fill=recess_color)
        # Bordure avec reflet en haut
        top_edge = lerp_color(metal["plate_base"], metal["plate_highlight"], 0.3)
        bot_edge = metal["plate_shadow"]
        d.rounded_rectangle([cx-r, cy_s-r, cx+r, cy_s+r], radius=6*scale,
                           outline=lerp_color(top_edge, bot_edge, 0.5), width=max(1, scale))

    # ---- masque alpha : 255 partout SAUF le trou de la fente ----
    mask = Image.new("L", (w, h), 255)
    md = ImageDraw.Draw(mask)
    hx0, hx1 = (SLOT_CX - SLOT_HOLE_W/2)*scale, (SLOT_CX + SLOT_HOLE_W/2)*scale
    md.rounded_rectangle([hx0, by0+2*scale, hx1, by1-2*scale], radius=2*scale, fill=0)
    rgb.putalpha(mask)

    # Ajout de grain subtil
    rgb_rgb = rgb.convert("RGB")
    rgb_rgb = add_noise(rgb_rgb, 5)
    rgb = rgb_rgb.copy()
    rgb.putalpha(mask)

    return rgb

# ---------------- CHAPEAU ----------------
def make_cap(scale, metal_name="argent"):
    metal = METALS[metal_name]
    w, h = CAP_W*scale, CAP_H*scale

    # Texture de métal brossé pour le cap
    if metal.get("rainbow"):
        # même portion de spectre que la platine sous le chapeau (x 31 → 53 sur 122)
        base = rainbow_metal_texture(w, h, scale, hue_start=0.25, hue_span=0.20)
        grad = vgrad(w, h, metal["cap_top"], metal["cap_bot"])
        base = Image.blend(base, grad, 0.15)
    else:
        base = brushed_metal_texture(w, h, metal["cap_mid"], metal["cap_highlight"], scale)
        # Dégradé vertical pour la forme 3D
        grad = vgrad(w, h, metal["cap_top"], metal["cap_bot"])
        base = Image.blend(base, grad, 0.6)

    d = ImageDraw.Draw(base)

    # Reflet spéculaire horizontal (bande brillante au tiers supérieur)
    highlight_y = h // 4
    highlight_h = h // 6
    for y in range(highlight_y, highlight_y + highlight_h):
        t = 1.0 - abs(y - (highlight_y + highlight_h//2)) / (highlight_h//2)
        alpha_val = int(60 * t)
        highlight_color = tuple(min(255, c + 40) for c in metal["cap_highlight"])
        d.line([3*scale, y, w-3*scale, y], fill=highlight_color)

    # Rainure/indicateur central avec effet 3D
    my = h//2
    groove_h = max(2, 2*scale)
    # Ombre de la rainure
    d.rectangle([2*scale, my-groove_h, w-2*scale, my+groove_h+scale],
                fill=metal["cap_shadow"])
    # Fond de la rainure
    d.rectangle([2*scale, my-groove_h+scale, w-2*scale, my+groove_h],
                fill=lerp_color(metal["cap_shadow"], (0,0,0), 0.5))
    # Ligne brillante au centre de la rainure
    indicator_color = metal["cap_highlight"]
    d.rectangle([3*scale, my-scale//2, w-3*scale, my+scale//2], fill=indicator_color)

    # Bords avec reflets
    # Bord supérieur (lumière)
    d.rectangle([0, 0, w, max(1, 2*scale)], fill=metal["cap_highlight"])
    # Bord inférieur (ombre)
    d.rectangle([0, h-max(2, 3*scale), w, h], fill=metal["cap_shadow"])
    # Bords latéraux subtils
    d.rectangle([0, 0, max(1, scale), h], fill=lerp_color(metal["cap_mid"], metal["cap_highlight"], 0.3))
    d.rectangle([w-max(1, scale), 0, w, h], fill=lerp_color(metal["cap_mid"], metal["cap_shadow"], 0.3))

    # Ombre portée sous le cap (pour effet de profondeur quand placé sur la platine)
    shadow = Image.new("RGBA", (w + 4*scale, h + 4*scale), (0,0,0,0))
    shadow_d = ImageDraw.Draw(shadow)
    shadow_d.rounded_rectangle([2*scale, 2*scale, w+2*scale, h+2*scale],
                               radius=4*scale, fill=(0,0,0,80))
    shadow = shadow.filter(ImageFilter.GaussianBlur(2*scale))

    # Arrondir les coins via masque
    mask = Image.new("L", (w, h), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, w-1, h-1], radius=4*scale, fill=255)

    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    out.paste(base, (0, 0), mask)

    # Ajout de grain
    out_rgb = out.convert("RGB")
    out_rgb = add_noise(out_rgb, 4)
    out = out_rgb.convert("RGBA")
    out.putalpha(mask)

    return out

# ---------------- BOUTONS ----------------
COL = {
 "M":  {"on":(255,150,30),  "txt":(255,190,120)},
 "S":  {"on":(40,130,255),  "txt":(170,210,255)},
 "R":  {"on":(255,45,45),   "txt":(255,150,150)},
 "sq": {"on":(235,238,245), "txt":(255,255,255)},
}
def make_button(key, state, scale):
    s = BTN*scale
    img = Image.new("RGBA",(s,s),(0,0,0,0))
    on = state=="on"
    c = COL[key]["on"]
    # halo extérieur (allumé)
    if on:
        glow = Image.new("RGBA",(s,s),(0,0,0,0))
        gd = ImageDraw.Draw(glow)
        gd.rounded_rectangle([2*scale,2*scale,s-3*scale,s-3*scale], radius=6*scale, fill=c+(190,))
        glow = glow.filter(ImageFilter.GaussianBlur(3*scale))
        img = Image.alpha_composite(img, glow)
    d = ImageDraw.Draw(img)
    # cadre extérieur sombre
    d.rounded_rectangle([0,0,s-1,s-1], radius=7*scale, fill=(11,12,15,255))
    # lunette chromée
    bez = vgrad(s,s,(198,200,205),(64,66,72)).convert("RGBA")
    bmask = Image.new("L",(s,s),0)
    ImageDraw.Draw(bmask).rounded_rectangle([1*scale,1*scale,s-2*scale,s-2*scale], radius=6*scale, fill=255)
    img.paste(bez,(0,0),bmask)
    # gorge sombre
    d.rounded_rectangle([3*scale,3*scale,s-4*scale,s-4*scale], radius=5*scale, fill=(10,11,14,255))
    # face noire (elle reste sombre, même allumée)
    face = vgrad(s,s,(36,38,43),(19,20,24)).convert("RGBA")
    fmask = Image.new("L",(s,s),0)
    ImageDraw.Draw(fmask).rounded_rectangle([4*scale,4*scale,s-5*scale,s-5*scale], radius=4*scale, fill=255)
    img.paste(face,(0,0),fmask)
    # contour et lettre : seuls éléments éclairés quand la touche est allumée
    ring = c if on else (88,90,96)
    d.rounded_rectangle([4*scale,4*scale,s-5*scale,s-5*scale], radius=4*scale,
                        outline=ring+(255,), width=max(1,round(1.6*scale)) if on else max(1,scale))
    f = font(int(13*scale))
    cx, cy = s//2, s//2
    sym = COL[key]["txt"] if on else (128,130,136)
    if key=="sq":
        r = int(4*scale)
        d.rectangle([cx-r,cy-r,cx+r,cy+r], outline=sym, width=max(1,round(1.6*scale)) if on else max(1,scale))
    else:
        d.text((cx,cy), key, fill=sym, font=f, anchor="mm")
    return img

# ---------------- EXPORT ----------------
print("Génération des assets photoréalistes...")

# Générer pour chaque métal
for metal_name in METALS.keys():
    print(f"  Métal: {metal_name}")
    metal_dir = f"{OUT}/{metal_name}"
    os.makedirs(metal_dir, exist_ok=True)

    for sc in (1, 2):
        make_plate(sc, metal_name).save(f"{metal_dir}/plate_{sc}x.png")
        make_cap(sc, metal_name).save(f"{metal_dir}/cap_{sc}x.png")

        for k in ("M", "S", "R", "sq"):
            make_button(k, "off", sc).save(f"{metal_dir}/btn_{k}_off_{sc}x.png")
            make_button(k, "on", sc).save(f"{metal_dir}/btn_{k}_on_{sc}x.png")

# Aussi garder les fichiers à la racine (défaut = argent)
for sc in (1, 2):
    make_plate(sc, "argent").save(f"{OUT}/plate_{sc}x.png")
    make_cap(sc, "argent").save(f"{OUT}/cap_{sc}x.png")
    for k in ("M", "S", "R", "sq"):
        make_button(k, "off", sc).save(f"{OUT}/btn_{k}_off.png")
        make_button(k, "on", sc).save(f"{OUT}/btn_{k}_on.png")

# Layout pour l'intégration (positions 1x) - commun à tous les métaux
json.dump({
    "plate": {"w": PW, "h": PH},
    "slot": {"x": SLOT_CX, "top": SLOT_TOP, "bottom": SLOT_BOT},
    "cap": {"w": CAP_W, "h": CAP_H},
    "buttons": [{"key": k, "cx": BTN_CX, "cy": cy, "size": BTN}
                for k, cy in zip(("M", "S", "R", "sq"), BTN_CY)],
    "metals": list(METALS.keys())
}, open(f"{OUT}/layout.json", "w"), indent=2)

# Preview pour chaque métal
for metal_name in METALS.keys():
    sc = 2
    plate = make_plate(sc, metal_name)
    for k, cy in zip(("M", "S", "R", "sq"), BTN_CY):
        plate.alpha_composite(make_button(k, "on", sc),
                             (int((BTN_CX-BTN/2)*sc), int((cy-BTN/2)*sc)))
    plate.alpha_composite(make_cap(sc, metal_name),
                         (int((SLOT_CX-CAP_W/2)*sc),
                          int((SLOT_TOP+(SLOT_BOT-SLOT_TOP)*0.45-CAP_H/2)*sc)))
    plate.save(f"{OUT}/{metal_name}/preview.png")

# Planche de comparaison des apparences métalliques
previews = [(m, Image.open(f"{OUT}/{m}/preview.png").convert("RGBA")) for m in METALS.keys()]
pad, gap, label_h = 24, 24, 44
sheet = Image.new("RGBA", (2*pad + sum(p.width for _, p in previews) + gap*(len(previews)-1),
                          pad + previews[0][1].height + label_h), (30, 30, 32, 255))
x = pad
for m, p in previews:
    sheet.alpha_composite(p, (x, pad))
    nom = m.upper().replace("ARCENCIEL", "ARC-EN-CIEL")
    ImageDraw.Draw(sheet).text((x + p.width//2, pad + p.height + 8), nom,
                               fill=(235, 235, 235), font=font(16), anchor="ma")
    x += p.width + gap
sheet.save(f"{OUT}/preview_metaux.png")

# Preview principal (argent)
sc = 2
plate = make_plate(sc, "argent")
for k, cy in zip(("M", "S", "R", "sq"), BTN_CY):
    plate.alpha_composite(make_button(k, "on", sc),
                         (int((BTN_CX-BTN/2)*sc), int((cy-BTN/2)*sc)))
plate.alpha_composite(make_cap(sc, "argent"),
                     (int((SLOT_CX-CAP_W/2)*sc),
                      int((SLOT_TOP+(SLOT_BOT-SLOT_TOP)*0.45-CAP_H/2)*sc)))
plate.save(f"{OUT}/preview.png")

print(f"\nOK -> {OUT}")
print(f"Métaux générés: {', '.join(METALS.keys())}")
print("Structure:")
print(f"  {OUT}/")
print("  - plate_1x.png, plate_2x.png (défaut argent)")
print("  - cap_1x.png, cap_2x.png")
print("  - btn_*_on.png, btn_*_off.png")
print("  - preview.png")
print("  - layout.json")
for m in METALS.keys():
    print(f"  - {m}/")
    print("      plate_1x.png, plate_2x.png")
    print("      cap_1x.png, cap_2x.png")
    print("      btn_*_on_1x.png, btn_*_off_1x.png, ...")
    print("      preview.png")
