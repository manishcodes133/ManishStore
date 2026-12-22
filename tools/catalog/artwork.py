"""Product illustrations as standalone SVG files (940 x 788, transparent background).

Each template draws one kind of device from simple shapes, coloured by the product's body colour
and two screen/accent colours, so variants of the same device still look distinct. The drawings are
illustrations, not photos: swap a product's image URL in the seed data for a real photo at any time.
"""

from itertools import count

W, H = 940, 788
FONT = "Inter, 'Segoe UI', Arial, sans-serif"


# ---------- colour helpers ----------


def _rgb(hex_color: str) -> tuple[int, int, int]:
    h = hex_color.lstrip("#")
    return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)


def mix(a: str, b: str, t: float) -> str:
    ra, ga, ba = _rgb(a)
    rb, gb, bb = _rgb(b)
    return f"#{round(ra + (rb - ra) * t):02x}{round(ga + (gb - ga) * t):02x}{round(ba + (bb - ba) * t):02x}"


def light(c: str, t: float) -> str:
    return mix(c, "#ffffff", t)


def dark(c: str, t: float) -> str:
    return mix(c, "#000000", t)


# ---------- building blocks ----------


class Art:
    """Collects <defs> and shapes for one SVG."""

    def __init__(self, body: str, a1: str, a2: str):
        self.body, self.a1, self.a2 = body, a1, a2
        self.defs: list[str] = []
        self.parts: list[str] = []
        self._ids = count(1)
        self.defs.append(
            f'<linearGradient id="body" x1="0" y1="0" x2="0" y2="1">'
            f'<stop offset="0" stop-color="{light(body, 0.22)}"/><stop offset=".55" stop-color="{body}"/>'
            f'<stop offset="1" stop-color="{dark(body, 0.22)}"/></linearGradient>'
            f'<linearGradient id="bodyx" x1="0" y1="0" x2="1" y2="0">'
            f'<stop offset="0" stop-color="{dark(body, 0.12)}"/><stop offset=".45" stop-color="{light(body, 0.18)}"/>'
            f'<stop offset="1" stop-color="{dark(body, 0.2)}"/></linearGradient>'
            f'<linearGradient id="scr" x1="0" y1="0" x2="1" y2="1">'
            f'<stop offset="0" stop-color="{a1}"/><stop offset="1" stop-color="{a2}"/></linearGradient>'
            f'<radialGradient id="glass" cx=".35" cy=".3" r=".8">'
            f'<stop offset="0" stop-color="{light(a1, 0.35)}"/><stop offset=".35" stop-color="{dark(a2, 0.45)}"/>'
            f'<stop offset="1" stop-color="#050608"/></radialGradient>'
            f'<filter id="soft" x="-20%" y="-200%" width="140%" height="500%"><feGaussianBlur stdDeviation="14"/></filter>'
        )

    def uid(self, prefix: str) -> str:
        return f"{prefix}{next(self._ids)}"

    def add(self, *shapes: str) -> "Art":
        self.parts.extend(shapes)
        return self

    def shadow(self, cx: float, cy: float, rx: float, ry: float = 16, opacity: float = 0.18) -> "Art":
        return self.add(f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="#000" opacity="{opacity}" filter="url(#soft)"/>')

    def screen(self, x: float, y: float, w: float, h: float, r: float, kind: str = "abstract") -> "Art":
        """A lit screen with simple wallpaper, clipped to a rounded rectangle."""
        clip = self.uid("clip")
        self.defs.append(f'<clipPath id="{clip}"><rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}"/></clipPath>')
        g = [f'<g clip-path="url(#{clip})"><rect x="{x}" y="{y}" width="{w}" height="{h}" fill="url(#scr)"/>']
        if kind == "landscape":
            sky_y = y + h * 0.62
            g += [
                f'<circle cx="{x + w * 0.72}" cy="{y + h * 0.32}" r="{h * 0.11}" fill="{light(self.a1, 0.7)}" opacity=".9"/>',
                f'<path d="M{x},{sky_y} C{x + w * 0.2},{y + h * 0.42} {x + w * 0.38},{y + h * 0.5} {x + w * 0.55},{sky_y} '
                f'S{x + w * 0.85},{y + h * 0.45} {x + w},{y + h * 0.55} V{y + h} H{x} Z" fill="{dark(self.a2, 0.35)}" opacity=".85"/>',
                f'<path d="M{x},{y + h * 0.8} C{x + w * 0.3},{y + h * 0.62} {x + w * 0.6},{y + h * 0.9} {x + w},{y + h * 0.72} '
                f'V{y + h} H{x} Z" fill="{dark(self.a2, 0.6)}"/>',
            ]
        else:
            g += [
                f'<circle cx="{x + w * 0.8}" cy="{y + h * 0.18}" r="{max(w, h) * 0.42}" fill="#fff" opacity=".14"/>',
                f'<circle cx="{x + w * 0.12}" cy="{y + h * 0.95}" r="{max(w, h) * 0.38}" fill="{dark(self.a2, 0.5)}" opacity=".45"/>',
                f'<path d="M{x + w * 0.05},{y + h} C{x + w * 0.35},{y + h * 0.55} {x + w * 0.6},{y + h * 0.9} {x + w},{y + h * 0.4} '
                f'V{y + h} Z" fill="{light(self.a1, 0.25)}" opacity=".35"/>',
            ]
        g.append(f'<path d="M{x},{y} L{x + w * 0.45},{y} L{x},{y + h * 0.7} Z" fill="#fff" opacity=".06"/></g>')
        return self.add("".join(g))

    def lens(self, cx: float, cy: float, r: float) -> "Art":
        return self.add(
            f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="#16171b"/>',
            f'<circle cx="{cx}" cy="{cy}" r="{r * 0.86}" fill="none" stroke="#2c2e35" stroke-width="{r * 0.12}" stroke-dasharray="3 5"/>',
            f'<circle cx="{cx}" cy="{cy}" r="{r * 0.68}" fill="#0a0b0e"/>',
            f'<circle cx="{cx}" cy="{cy}" r="{r * 0.5}" fill="url(#glass)"/>',
            f'<ellipse cx="{cx - r * 0.18}" cy="{cy - r * 0.2}" rx="{r * 0.16}" ry="{r * 0.1}" fill="#fff" opacity=".55" '
            f'transform="rotate(-30 {cx - r * 0.18} {cy - r * 0.2})"/>',
        )

    def svg(self, title: str) -> str:
        esc = title.replace("&", "&amp;").replace("<", "&lt;")
        return (
            f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img">'
            f"<title>{esc}</title><defs>{''.join(self.defs)}</defs>{''.join(self.parts)}</svg>\n"
        )


# ---------- device templates ----------


def laptop(a: Art, gaming: bool = False) -> None:
    c = a.body
    a.shadow(470, 600, 420, 18)
    a.add(
        '<rect x="196" y="126" width="548" height="368" rx="24" fill="url(#body)"/>',
        '<rect x="206" y="136" width="528" height="348" rx="16" fill="#0f1115"/>',
    )
    a.screen(222, 152, 496, 312, 6)
    a.add(
        '<circle cx="470" cy="144" r="3.5" fill="#2a2d33"/>',
        f'<rect x="200" y="488" width="540" height="14" rx="4" fill="{dark(c, 0.45)}"/>',
        '<path d="M120,500 H820 L868,566 Q872,578 858,578 H82 Q68,578 72,566 Z" fill="url(#body)"/>',
        f'<path d="M120,500 H820 L832,516 H108 Z" fill="{light(c, 0.35)}" opacity=".8"/>',
        f'<rect x="405" y="500" width="130" height="9" rx="4.5" fill="{dark(c, 0.25)}"/>',
    )
    if gaming:
        a.add(
            f'<path d="M140,566 H800" stroke="{a.a1}" stroke-width="4" stroke-linecap="round" opacity=".9"/>',
            f'<path d="M206,150 V470" stroke="{a.a1}" stroke-width="3" opacity=".6"/>',
            f'<path d="M734,150 V470" stroke="{a.a1}" stroke-width="3" opacity=".6"/>',
        )


def phone(a: Art) -> None:
    c = a.body
    a.shadow(470, 712, 300, 16)
    a.add(
        '<g transform="rotate(-11 360 400)">',
        '<rect x="226" y="118" width="272" height="560" rx="46" fill="url(#bodyx)"/>',
        f'<rect x="250" y="142" width="128" height="128" rx="32" fill="{dark(c, 0.12)}" stroke="{light(c, 0.3)}" stroke-width="2"/>',
        '<circle cx="286" cy="178" r="23" fill="#121318" stroke="#3a3d45" stroke-width="5"/>',
        '<circle cx="342" cy="178" r="23" fill="#121318" stroke="#3a3d45" stroke-width="5"/>',
        '<circle cx="286" cy="234" r="23" fill="#121318" stroke="#3a3d45" stroke-width="5"/>',
        f'<circle cx="342" cy="234" r="9" fill="{light(c, 0.65)}"/>',
        "</g>",
        f'<rect x="420" y="100" width="282" height="584" rx="48" fill="{dark(c, 0.45)}"/>',
        f'<rect x="702" y="230" width="6" height="70" rx="3" fill="{dark(c, 0.3)}"/>',
        '<rect x="428" y="108" width="266" height="568" rx="41" fill="#0b0c0f"/>',
    )
    a.screen(438, 118, 246, 548, 33)
    a.add('<rect x="526" y="134" width="70" height="20" rx="10" fill="#000"/>')


def tablet(a: Art, pen: bool = False) -> None:
    c = a.body
    a.shadow(470, 650, 380, 16)
    a.add(
        '<rect x="120" y="160" width="700" height="470" rx="40" fill="url(#body)"/>',
        '<rect x="130" y="170" width="680" height="450" rx="32" fill="#0d0e12"/>',
    )
    a.screen(150, 190, 640, 410, 14)
    a.add('<circle cx="470" cy="180" r="3.5" fill="#2a2d33"/>')
    if pen:
        a.add(
            f'<rect x="850" y="180" width="22" height="430" rx="11" fill="{light(c, 0.55)}"/>',
            f'<path d="M850,600 L861,640 L872,600 Z" fill="{dark(c, 0.3)}"/>',
            f'<rect x="850" y="180" width="22" height="30" rx="11" fill="{a.a1}"/>',
        )


def ereader(a: Art) -> None:
    a.shadow(470, 712, 220, 14)
    a.add(
        '<rect x="290" y="80" width="360" height="620" rx="34" fill="url(#body)"/>',
        '<rect x="318" y="112" width="304" height="520" rx="8" fill="#e7e5df"/>',
    )
    lines = []
    for i in range(14):
        w = 250 if i % 5 != 4 else 150
        lines.append(f'<rect x="345" y="{150 + i * 32}" width="{w}" height="9" rx="4.5" fill="#9c9a94" opacity=".7"/>')
    a.add(
        '<rect x="345" y="128" width="140" height="12" rx="6" fill="#55534e"/>',
        *lines,
        f'<rect x="440" y="652" width="60" height="8" rx="4" fill="{dark(a.body, 0.3)}"/>',
    )


def headphones(a: Art, mic: bool = False) -> None:
    c = a.body
    a.shadow(470, 670, 260, 16)
    a.add(
        '<path d="M245,440 C245,120 695,120 695,440" fill="none" stroke="url(#bodyx)" stroke-width="34" stroke-linecap="round"/>',
        f'<path d="M300,236 C380,165 560,165 640,236" fill="none" stroke="{dark(c, 0.45)}" stroke-width="30" stroke-linecap="round"/>',
        f'<rect x="226" y="400" width="38" height="70" rx="12" fill="{dark(c, 0.25)}"/>',
        f'<rect x="676" y="400" width="38" height="70" rx="12" fill="{dark(c, 0.25)}"/>',
        '<rect x="160" y="430" width="160" height="220" rx="74" fill="url(#body)"/>',
        '<rect x="620" y="430" width="160" height="220" rx="74" fill="url(#body)"/>',
        f'<rect x="300" y="448" width="44" height="184" rx="22" fill="{dark(c, 0.55)}"/>',
        f'<rect x="596" y="448" width="44" height="184" rx="22" fill="{dark(c, 0.55)}"/>',
        f'<circle cx="240" cy="540" r="30" fill="{light(c, 0.25)}" opacity=".55"/>',
        f'<circle cx="700" cy="540" r="30" fill="{light(c, 0.25)}" opacity=".55"/>',
    )
    if mic:
        a.add(
            f'<path d="M226,610 C210,700 330,730 392,690" fill="none" stroke="{dark(c, 0.4)}" stroke-width="13" stroke-linecap="round"/>',
            f'<rect x="384" y="672" width="44" height="34" rx="16" fill="{dark(c, 0.55)}"/>',
            f'<circle cx="406" cy="689" r="6" fill="{a.a1}"/>',
            f'<circle cx="240" cy="540" r="14" fill="{a.a1}"/>',
            f'<circle cx="700" cy="540" r="14" fill="{a.a1}"/>',
        )


def earbuds(a: Art) -> None:
    c = a.body
    a.shadow(470, 640, 220, 14)
    a.add(
        '<rect x="300" y="390" width="340" height="230" rx="104" fill="url(#body)"/>',
        f'<path d="M306,462 H634" stroke="{dark(c, 0.18)}" stroke-width="3"/>',
        f'<circle cx="470" cy="574" r="6" fill="{a.a1}"/>',
    )
    for cx, flip in ((372, 1), (568, -1)):
        a.add(
            f'<g transform="translate({cx} 250) scale({flip} 1)">',
            '<rect x="-6" y="20" width="40" height="140" rx="20" fill="url(#body)" transform="rotate(-14)"/>',
            '<circle cx="0" cy="0" r="62" fill="url(#body)"/>',
            f'<ellipse cx="-30" cy="-12" rx="30" ry="34" fill="{dark(c, 0.45)}"/>',
            f'<circle cx="18" cy="14" r="14" fill="{light(c, 0.4)}" opacity=".7"/>',
            "</g>",
        )


def speaker(a: Art) -> None:
    c = a.body
    a.defs.append(f'<pattern id="dots" width="14" height="14" patternUnits="userSpaceOnUse"><circle cx="7" cy="7" r="2.6" fill="{dark(c, 0.35)}"/></pattern>')
    a.shadow(470, 572, 320, 16)
    a.add(
        '<rect x="170" y="300" width="600" height="250" rx="125" fill="url(#body)"/>',
        '<rect x="220" y="322" width="500" height="206" rx="103" fill="url(#dots)"/>',
        f'<rect x="420" y="410" width="100" height="32" rx="16" fill="{light(c, 0.5)}"/>',
        f'<rect x="380" y="290" width="40" height="14" rx="7" fill="{dark(c, 0.3)}"/>',
        f'<rect x="440" y="290" width="60" height="14" rx="7" fill="{a.a1}"/>',
        f'<rect x="520" y="290" width="40" height="14" rx="7" fill="{dark(c, 0.3)}"/>',
        f'<path d="M180,380 C120,380 110,470 180,470" fill="none" stroke="{dark(c, 0.35)}" stroke-width="14" stroke-linecap="round"/>',
    )


def tower_speaker(a: Art) -> None:
    c = a.body
    a.shadow(470, 696, 200, 14)
    a.add(
        '<rect x="320" y="90" width="300" height="590" rx="44" fill="url(#bodyx)"/>',
        f'<circle cx="470" cy="250" r="105" fill="{dark(c, 0.55)}"/>',
        f'<circle cx="470" cy="250" r="112" fill="none" stroke="{a.a1}" stroke-width="8" opacity=".9"/>',
        f'<circle cx="470" cy="250" r="42" fill="{dark(c, 0.3)}"/>',
        f'<circle cx="470" cy="500" r="125" fill="{dark(c, 0.55)}"/>',
        f'<circle cx="470" cy="500" r="133" fill="none" stroke="{a.a2}" stroke-width="8" opacity=".9"/>',
        f'<circle cx="470" cy="500" r="50" fill="{dark(c, 0.3)}"/>',
        f'<rect x="400" y="110" width="140" height="18" rx="9" fill="{dark(c, 0.35)}"/>',
    )


def soundbar(a: Art) -> None:
    c = a.body
    a.defs.append(f'<pattern id="dots" width="12" height="12" patternUnits="userSpaceOnUse"><circle cx="6" cy="6" r="2.2" fill="{dark(c, 0.45)}"/></pattern>')
    a.shadow(400, 470, 340, 12)
    a.shadow(815, 600, 110, 12)
    a.add(
        '<rect x="50" y="370" width="660" height="92" rx="40" fill="url(#body)"/>',
        '<rect x="80" y="384" width="600" height="64" rx="30" fill="url(#dots)"/>',
        f'<circle cx="380" cy="416" r="5" fill="{a.a1}"/>',
        '<rect x="730" y="250" width="170" height="340" rx="26" fill="url(#bodyx)"/>',
        f'<circle cx="815" cy="470" r="62" fill="{dark(c, 0.55)}"/>',
        f'<circle cx="815" cy="470" r="24" fill="{dark(c, 0.3)}"/>',
    )


def _watch_face(a: Art, cx: float, cy: float, r: float, clip_shape: str) -> None:
    clip = a.uid("face")
    a.defs.append(f'<clipPath id="{clip}">{clip_shape}</clipPath>')
    rings = []
    for i, (color, frac) in enumerate(((a.a1, 0.72), (a.a2, 0.55), (light(a.a1, 0.4), 0.85))):
        rr = r * (0.82 - i * 0.14)
        circ = 6.2832 * rr
        rings.append(
            f'<circle cx="{cx}" cy="{cy}" r="{rr}" fill="none" stroke="{color}" stroke-opacity=".22" stroke-width="{r * 0.1}"/>'
            f'<circle cx="{cx}" cy="{cy}" r="{rr}" fill="none" stroke="{color}" stroke-width="{r * 0.1}" stroke-linecap="round" '
            f'stroke-dasharray="{circ * frac} {circ}" transform="rotate(-90 {cx} {cy})"/>'
        )
    a.add(
        f'<g clip-path="url(#{clip})"><rect x="{cx - r * 1.2}" y="{cy - r * 1.2}" width="{r * 2.4}" height="{r * 2.4}" fill="#08090b"/>',
        *rings,
        f'<text x="{cx}" y="{cy + r * 0.1}" text-anchor="middle" font-family="{FONT}" font-size="{r * 0.36}" font-weight="600" fill="#fff">10:09</text>',
        f'<text x="{cx}" y="{cy - r * 0.2}" text-anchor="middle" font-family="{FONT}" font-size="{r * 0.12}" font-weight="600" fill="{a.a1}">WED 17</text>',
        "</g>",
    )


def watch(a: Art, shape: str = "round", band: str | None = None) -> None:
    c = a.body
    band = band or dark(c, 0.15)
    a.shadow(470, 748, 140, 10, 0.12)
    a.add(
        f'<rect x="398" y="40" width="144" height="280" rx="34" fill="{band}"/>',
        f'<rect x="398" y="480" width="144" height="270" rx="34" fill="{band}"/>',
        *[f'<circle cx="470" cy="{600 + i * 34}" r="6" fill="{dark(band, 0.35)}"/>' for i in range(4)],
    )
    if shape == "round":
        a.add(
            '<circle cx="470" cy="400" r="172" fill="url(#body)"/>',
            f'<rect x="632" y="366" width="26" height="66" rx="9" fill="{dark(c, 0.2)}"/>',
            '<circle cx="470" cy="400" r="150" fill="#0c0d10"/>',
        )
        _watch_face(a, 470, 400, 136, '<circle cx="470" cy="400" r="136"/>')
    else:
        a.add(
            '<rect x="316" y="206" width="308" height="388" rx="84" fill="url(#body)"/>',
            f'<rect x="618" y="330" width="24" height="70" rx="9" fill="{dark(c, 0.2)}"/>',
            f'<rect x="621" y="420" width="16" height="60" rx="6" fill="{a.a1}"/>',
            '<rect x="334" y="224" width="272" height="352" rx="66" fill="#0c0d10"/>',
        )
        _watch_face(a, 470, 400, 128, '<rect x="346" y="236" width="248" height="328" rx="56"/>')


def fitness_band(a: Art) -> None:
    c = a.body
    a.shadow(470, 750, 110, 10, 0.12)
    a.add(
        f'<rect x="420" y="40" width="100" height="300" rx="40" fill="{dark(c, 0.1)}"/>',
        f'<rect x="420" y="460" width="100" height="290" rx="40" fill="{dark(c, 0.1)}"/>',
        '<rect x="390" y="220" width="160" height="360" rx="64" fill="url(#body)"/>',
        '<rect x="404" y="236" width="132" height="328" rx="52" fill="#0b0c0f"/>',
        f'<text x="470" y="372" text-anchor="middle" font-family="{FONT}" font-size="22" font-weight="600" fill="{a.a1}">STEPS</text>',
        f'<text x="470" y="420" text-anchor="middle" font-family="{FONT}" font-size="44" font-weight="700" fill="#fff">8,432</text>',
        f'<rect x="424" y="452" width="92" height="10" rx="5" fill="{a.a1}" opacity=".25"/>',
        f'<rect x="424" y="452" width="66" height="10" rx="5" fill="{a.a1}"/>',
        f'<path d="M440,300 l10,-14 l10,20 l10,-26 l10,30 l10,-10 l10,0" fill="none" stroke="{a.a2}" stroke-width="5" stroke-linejoin="round"/>',
    )


def ring(a: Art) -> None:
    c = a.body
    a.shadow(470, 650, 220, 16)
    a.add(
        '<path d="M470,190 a210,210 0 1,0 0.1,0 Z M470,250 a150,150 0 1,1 -0.1,0 Z" fill="url(#bodyx)" fill-rule="evenodd"/>',
        f'<path d="M470,250 a150,150 0 1,1 -0.1,0 Z" fill="none" stroke="{dark(c, 0.35)}" stroke-width="10"/>',
        '<path d="M330,300 A210,210 0 0,1 520,196" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round" opacity=".35"/>',
        f'<rect x="452" y="560" width="36" height="22" rx="8" fill="{a.a1}" opacity=".9"/>',
    )


def tv(a: Art) -> None:
    c = a.body
    a.shadow(470, 640, 220, 12)
    a.add('<rect x="86" y="106" width="768" height="448" rx="14" fill="#0b0c0f"/>')
    a.screen(98, 118, 744, 424, 5, kind="landscape")
    a.add(
        f'<rect x="440" y="554" width="60" height="58" fill="{dark(c, 0.2)}"/>',
        '<rect x="330" y="606" width="280" height="22" rx="11" fill="url(#body)"/>',
    )


def projector(a: Art) -> None:
    c = a.body
    a.shadow(470, 590, 280, 14)
    a.add(
        '<rect x="210" y="300" width="520" height="270" rx="64" fill="url(#body)"/>',
        f'<rect x="210" y="300" width="520" height="40" rx="20" fill="{light(c, 0.3)}" opacity=".6"/>',
        *[f'<rect x="{560 + i * 26}" y="390" width="10" height="110" rx="5" fill="{dark(c, 0.3)}"/>' for i in range(5)],
    )
    a.lens(380, 440, 92)
    a.add(f'<circle cx="640" cy="330" r="7" fill="{a.a1}"/>')


def camera(a: Art, kind: str = "mirrorless") -> None:
    c = a.body
    a.shadow(470, 640, 330, 16)
    if kind == "instant":
        a.add(
            '<rect x="230" y="190" width="480" height="430" rx="76" fill="url(#body)"/>',
            f'<rect x="230" y="190" width="480" height="70" rx="35" fill="{light(c, 0.35)}" opacity=".7"/>',
            f'<rect x="270" y="218" width="90" height="56" rx="14" fill="{light(c, 0.75)}"/>',
            '<rect x="580" y="214" width="76" height="62" rx="14" fill="#14161b"/>',
            f'<rect x="320" y="570" width="300" height="12" rx="6" fill="{dark(c, 0.35)}"/>',
        )
        a.lens(470, 420, 120)
        return
    a.add(
        '<path d="M370,272 L402,196 H578 L610,272 Z" fill="url(#body)"/>',
        f'<rect x="440" y="212" width="100" height="34" rx="8" fill="{dark(c, 0.4)}"/>',
        f'<ellipse cx="258" cy="262" rx="34" ry="12" fill="{dark(c, 0.3)}"/>',
        f'<rect x="300" y="250" width="54" height="22" rx="8" fill="{dark(c, 0.25)}"/>',
        '<rect x="170" y="268" width="600" height="310" rx="42" fill="url(#body)"/>',
        f'<rect x="170" y="268" width="122" height="310" rx="42" fill="{dark(c, 0.22)}"/>',
        f'<rect x="300" y="330" width="460" height="190" fill="{dark(c, 0.12)}" opacity=".7"/>',
    )
    big = kind == "fullframe"
    a.lens(520, 426, 178 if big else 160)
    if big:
        a.add(f'<circle cx="520" cy="426" r="150" fill="none" stroke="{a.a1}" stroke-width="5"/>')


def action_camera(a: Art) -> None:
    c = a.body
    a.shadow(470, 560, 190, 12)
    a.add(
        '<rect x="320" y="260" width="300" height="260" rx="40" fill="url(#body)"/>',
        '<rect x="346" y="290" width="104" height="80" rx="10" fill="#0b0c0f"/>',
    )
    a.screen(352, 296, 92, 68, 6)
    a.lens(530, 400, 74)
    a.add(
        f'<rect x="352" y="248" width="70" height="16" rx="8" fill="{a.a1}"/>',
        f'<rect x="420" y="520" width="100" height="40" rx="10" fill="{dark(c, 0.35)}"/>',
    )


def security_camera(a: Art) -> None:
    c = a.body
    a.shadow(470, 650, 170, 12)
    a.add(
        f'<rect x="452" y="470" width="36" height="150" rx="12" fill="{dark(c, 0.15)}"/>',
        '<rect x="370" y="610" width="200" height="30" rx="15" fill="url(#body)"/>',
        '<circle cx="470" cy="350" r="160" fill="url(#body)"/>',
        '<circle cx="470" cy="360" r="104" fill="#111216"/>',
    )
    a.lens(470, 360, 62)
    a.add(f'<circle cx="540" cy="290" r="8" fill="{a.a1}"/>')


_PAD = (
    "M300,330 C300,290 340,270 380,270 H560 C600,270 640,290 640,330 L700,520 C712,566 680,600 640,590 "
    "C610,582 590,560 570,530 H370 C350,560 330,582 300,590 C260,600 228,566 240,520 Z"
)


def controller(a: Art, scale: float = 1.0, dx: float = 0, dy: float = 0) -> None:
    c = a.body
    if scale == 1.0:
        a.shadow(470, 620, 280, 14)
    a.add(
        f'<g transform="translate({dx} {dy}) scale({scale})">',
        f'<path d="{_PAD}" fill="url(#body)"/>',
        f'<rect x="352" y="356" width="56" height="18" rx="5" fill="{dark(c, 0.5)}"/>',
        f'<rect x="371" y="337" width="18" height="56" rx="5" fill="{dark(c, 0.5)}"/>',
        f'<circle cx="570" cy="340" r="15" fill="{a.a1}"/>',
        f'<circle cx="600" cy="370" r="15" fill="{a.a2}"/>',
        f'<circle cx="540" cy="370" r="15" fill="{light(a.a1, 0.4)}"/>',
        f'<circle cx="570" cy="400" r="15" fill="{light(a.a2, 0.4)}"/>',
        f'<circle cx="420" cy="460" r="40" fill="{dark(c, 0.55)}"/><circle cx="420" cy="460" r="26" fill="{dark(c, 0.3)}"/>',
        f'<circle cx="520" cy="460" r="40" fill="{dark(c, 0.55)}"/><circle cx="520" cy="460" r="26" fill="{dark(c, 0.3)}"/>',
        f'<rect x="445" y="330" width="50" height="14" rx="7" fill="{dark(c, 0.35)}"/>',
        "</g>",
    )


def console(a: Art) -> None:
    c = a.body
    a.shadow(430, 660, 220, 14)
    a.add(
        '<rect x="250" y="90" width="250" height="560" rx="34" fill="url(#bodyx)"/>',
        f'<rect x="470" y="90" width="40" height="560" rx="20" fill="{dark(c, 0.3)}"/>',
        f'<rect x="372" y="130" width="7" height="480" rx="3.5" fill="{a.a1}"/>',
        f'<rect x="300" y="600" width="44" height="10" rx="5" fill="{dark(c, 0.3)}"/>',
    )
    controller(a, scale=0.55, dx=430, dy=330)


def handheld(a: Art) -> None:
    c = a.body
    a.shadow(470, 590, 400, 14)
    a.add(
        '<rect x="80" y="250" width="780" height="320" rx="120" fill="url(#body)"/>',
        '<rect x="236" y="266" width="468" height="288" rx="14" fill="#0b0c0f"/>',
    )
    a.screen(250, 280, 440, 260, 8)
    a.add(
        f'<circle cx="160" cy="340" r="36" fill="{dark(c, 0.5)}"/><circle cx="160" cy="340" r="22" fill="{dark(c, 0.25)}"/>',
        f'<rect x="132" y="440" width="56" height="18" rx="5" fill="{dark(c, 0.5)}"/><rect x="151" y="421" width="18" height="56" rx="5" fill="{dark(c, 0.5)}"/>',
        f'<circle cx="780" cy="470" r="36" fill="{dark(c, 0.5)}"/><circle cx="780" cy="470" r="22" fill="{dark(c, 0.25)}"/>',
        f'<circle cx="780" cy="320" r="14" fill="{a.a1}"/><circle cx="808" cy="348" r="14" fill="{a.a2}"/>',
        f'<circle cx="752" cy="348" r="14" fill="{light(a.a1, 0.4)}"/><circle cx="780" cy="376" r="14" fill="{light(a.a2, 0.4)}"/>',
    )


def charger(a: Art) -> None:
    c = a.body
    a.shadow(450, 600, 230, 14)
    a.add(
        f'<path d="M600,430 C740,430 770,540 680,575 C600,606 610,650 700,650" fill="none" stroke="{light(c, 0.1)}" stroke-width="18" stroke-linecap="round"/>',
        f'<rect x="690" y="632" width="64" height="38" rx="11" fill="{dark(c, 0.15)}"/>',
        '<rect x="746" y="641" width="26" height="20" rx="4" fill="#9aa0a8"/>',
        '<rect x="300" y="160" width="310" height="420" rx="60" fill="url(#body)"/>',
        f'<rect x="408" y="250" width="94" height="28" rx="14" fill="{dark(c, 0.7)}"/>',
        f'<rect x="408" y="306" width="94" height="28" rx="14" fill="{dark(c, 0.7)}"/>',
        f'<rect x="408" y="368" width="94" height="36" rx="10" fill="{dark(c, 0.7)}"/>',
        f'<text x="455" y="490" text-anchor="middle" font-family="{FONT}" font-size="34" font-weight="700" fill="{dark(c, 0.45)}">65W</text>',
    )


def power_bank(a: Art) -> None:
    c = a.body
    a.shadow(470, 610, 240, 14)
    a.add(
        '<rect x="260" y="200" width="420" height="390" rx="50" fill="url(#body)"/>',
        f'<rect x="260" y="200" width="420" height="40" rx="20" fill="{light(c, 0.3)}" opacity=".5"/>',
        *[f'<circle cx="{410 + i * 40}" cy="520" r="9" fill="{a.a1 if i < 3 else dark(c, 0.35)}"/>' for i in range(4)],
        f'<text x="470" y="420" text-anchor="middle" font-family="{FONT}" font-size="56" font-weight="700" fill="{light(c, 0.4)}" opacity=".8">20000</text>',
        f'<text x="470" y="460" text-anchor="middle" font-family="{FONT}" font-size="22" font-weight="600" fill="{light(c, 0.4)}" opacity=".7">mAh</text>',
        f'<rect x="380" y="188" width="70" height="14" rx="7" fill="{dark(c, 0.6)}"/>',
        f'<rect x="490" y="188" width="70" height="14" rx="7" fill="{dark(c, 0.6)}"/>',
    )


def usb_hub(a: Art) -> None:
    c = a.body
    a.shadow(500, 490, 280, 12)
    a.add(
        f'<path d="M240,400 C150,400 120,300 160,250" fill="none" stroke="{dark(c, 0.2)}" stroke-width="18" stroke-linecap="round"/>',
        f'<rect x="138" y="190" width="46" height="70" rx="10" fill="{dark(c, 0.25)}"/>',
        '<rect x="148" y="170" width="26" height="26" rx="4" fill="#9aa0a8"/>',
        '<rect x="230" y="340" width="540" height="130" rx="44" fill="url(#body)"/>',
    )
    for i, kind in enumerate(("hdmi", "usb", "usb", "c", "sd", "c", "usb")):
        x = 290 + i * 66
        w, h = {"hdmi": (46, 22), "usb": (40, 16), "c": (30, 12), "sd": (44, 8)}[kind]
        a.add(f'<rect x="{x - w / 2}" y="{405 - h / 2}" width="{w}" height="{h}" rx="{min(w, h) / 2.5}" fill="{dark(c, 0.7)}"/>')


def keyboard(a: Art) -> None:
    c = a.body
    a.shadow(470, 580, 400, 12)
    a.add('<rect x="80" y="290" width="780" height="270" rx="28" fill="url(#body)"/>')
    key = light(c, 0.12) if c < "#888888" else dark(c, 0.08)
    for row in range(4):
        for col in range(14):
            a.add(f'<rect x="{108 + col * 52.5}" y="{318 + row * 50}" width="44" height="40" rx="8" fill="{key}"/>')
    a.add(
        f'<rect x="108" y="518" width="96" height="30" rx="8" fill="{key}"/>',
        f'<rect x="214" y="518" width="420" height="30" rx="8" fill="{key}"/>',
        f'<rect x="644" y="518" width="186" height="30" rx="8" fill="{key}"/>',
        f'<circle cx="826" cy="306" r="5" fill="{a.a1}"/>',
    )


def mouse(a: Art) -> None:
    c = a.body
    a.shadow(470, 650, 170, 14)
    a.add(
        '<path d="M470,180 C600,180 630,300 630,430 C630,560 560,640 470,640 C380,640 310,560 310,430 C310,300 340,180 470,180 Z" fill="url(#bodyx)"/>',
        f'<path d="M470,184 V340" stroke="{dark(c, 0.3)}" stroke-width="3"/>',
        f'<path d="M314,380 C380,350 560,350 626,380" fill="none" stroke="{dark(c, 0.2)}" stroke-width="3"/>',
        f'<rect x="458" y="250" width="24" height="64" rx="12" fill="{dark(c, 0.55)}"/>',
        f'<circle cx="470" cy="560" r="7" fill="{a.a1}" opacity=".8"/>',
    )


def portable_ssd(a: Art) -> None:
    c = a.body
    a.shadow(470, 640, 200, 14)
    a.add(
        '<rect x="300" y="170" width="340" height="450" rx="40" fill="url(#body)"/>',
        f'<rect x="330" y="200" width="280" height="390" rx="24" fill="{light(c, 0.1)}" opacity=".55"/>',
        f'<text x="470" y="410" text-anchor="middle" font-family="{FONT}" font-size="80" font-weight="700" fill="{light(c, 0.6)}">1TB</text>',
        f'<text x="470" y="452" text-anchor="middle" font-family="{FONT}" font-size="22" font-weight="600" fill="{light(c, 0.5)}">PORTABLE SSD</text>',
        f'<rect x="440" y="160" width="60" height="16" rx="8" fill="{dark(c, 0.6)}"/>',
        f'<circle cx="470" cy="560" r="7" fill="{a.a1}"/>',
    )


def cable(a: Art) -> None:
    c = a.body
    a.shadow(470, 650, 260, 12)
    path = "M250,610 C120,560 160,330 330,320 C520,310 640,520 760,420 C860,340 780,190 650,220 C540,246 560,360 640,370"
    a.add(
        f'<path d="{path}" fill="none" stroke="{c}" stroke-width="24" stroke-linecap="round"/>',
        f'<path d="{path}" fill="none" stroke="{dark(c, 0.35)}" stroke-width="24" stroke-dasharray="5 7" opacity=".5"/>',
        f'<path d="{path}" fill="none" stroke="#fff" stroke-width="5" opacity=".15" transform="translate(-4 -6)"/>',
        f'<rect x="200" y="592" width="80" height="44" rx="12" fill="{dark(c, 0.2)}" transform="rotate(20 240 614)"/>',
        '<rect x="160" y="604" width="48" height="24" rx="8" fill="#a6acb5" transform="rotate(20 240 614)"/>',
        f'<rect x="616" y="350" width="80" height="44" rx="12" fill="{dark(c, 0.2)}" transform="rotate(10 656 372)"/>',
        '<rect x="690" y="360" width="48" height="24" rx="8" fill="#a6acb5" transform="rotate(10 656 372)"/>',
    )


TEMPLATES = {
    "laptop": laptop,
    "gaming_laptop": lambda a: laptop(a, gaming=True),
    "phone": phone,
    "tablet": tablet,
    "tablet_pen": lambda a: tablet(a, pen=True),
    "ereader": ereader,
    "headphones": headphones,
    "headset": lambda a: headphones(a, mic=True),
    "earbuds": earbuds,
    "speaker": speaker,
    "tower_speaker": tower_speaker,
    "soundbar": soundbar,
    "watch_round": lambda a: watch(a, "round"),
    "watch_square": lambda a: watch(a, "square"),
    "fitness_band": fitness_band,
    "ring": ring,
    "tv": tv,
    "projector": projector,
    "mirrorless": lambda a: camera(a, "mirrorless"),
    "fullframe": lambda a: camera(a, "fullframe"),
    "instant_camera": lambda a: camera(a, "instant"),
    "action_camera": action_camera,
    "security_camera": security_camera,
    "controller": controller,
    "console": console,
    "handheld": handheld,
    "charger": charger,
    "power_bank": power_bank,
    "usb_hub": usb_hub,
    "keyboard": keyboard,
    "mouse": mouse,
    "portable_ssd": portable_ssd,
    "cable": cable,
}


def render(template: str, body: str, a1: str, a2: str, title: str) -> str:
    """Uniform placeholder artwork: one outlined card with the brand's orange accent.

    The same drawing is used for every product and category. The stroke is grey and the
    background transparent, so it reads on both the light and dark themes.
    """
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" aria-label="{title}">'
        '<rect x="270" y="234" width="400" height="320" rx="28" fill="none" stroke="#5d616b" stroke-width="6"/>'
        '<circle cx="470" cy="394" r="46" fill="#ff5a1f"/>'
        "</svg>\n"
    )
