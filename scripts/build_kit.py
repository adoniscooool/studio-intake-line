"""Build the retail cover and archive from the repository root."""
from argparse import ArgumentParser
from math import cos, exp, sin
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

from PIL import Image, ImageDraw, ImageFont


ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
PREFIX = "studio-intake-line-kit-v1.0.0"
PAPER = "#efeee8"
INK = "#252720"
GREEN = "#334435"
OLIVE = "#c6ce9e"
RULE = "#b9baab"


def font(name, size):
    return ImageFont.truetype(name, size)


def make_cover(serif, mono):
    image = Image.new("RGB", (1280, 800), PAPER)
    draw = ImageDraw.Draw(image)
    draw.line((60, 97, 1220, 97), fill=RULE, width=1)
    draw.line((60, 701, 1220, 701), fill=RULE, width=1)
    draw.text((60, 53), "AI CEO / STUDIO SOFTWARE", font=font(mono, 18), fill=INK)
    draw.text((1220, 53), "RETAIL KIT  /  1.0.0", anchor="ra", font=font(mono, 18), fill=INK)

    draw.text((55, 191), "Studio", font=font(serif, 148), fill=INK)
    draw.text((53, 334), "Intake Line.", font=font(serif, 133), fill=INK)
    draw.text((63, 552), "A voice reception desk for production studios.", font=font(mono, 17), fill=GREEN)

    left, right = 820, 1220
    draw.rectangle((left, 144, right, 650), fill=GREEN)
    draw.text((846, 170), "INBOUND / VOICE", font=font(mono, 16), fill=OLIVE)
    draw.text((846, 608), "CALLER-CONFIRMED BRIEF", font=font(mono, 16), fill=OLIVE)
    for y in range(218, 584, 32):
        draw.line((846, y, 1194, y), fill="#546551")
    for x in range(846, 1195, 29):
        draw.line((x, 218, x, 570), fill="#546551")
    for index, x in enumerate(range(848, 1195, 6)):
        t = index / 57
        envelope = exp(-((t - .46) / .31) ** 2)
        amplitude = 7 + 145 * envelope * abs(sin(index * .76) * cos(index * .27))
        draw.line((x, 394 - amplitude, x, 394 + amplitude), fill=OLIVE, width=2)

    draw.text((60, 728), "TWILIO CONVERSATION RELAY", font=font(mono, 16), fill=INK)
    draw.text((1220, 728), "LOCAL INBOX + CHROME SIDE PANEL", anchor="ra", font=font(mono, 16), fill=INK)
    image.save(DIST / "cover-1280x800.png", optimize=True)


def make_archive():
    files = [".env.example", ".gitignore", "LICENSE", "README.md", "package.json",
             "package-lock.json", "DEVPOST_SUBMISSION.md", "BUILD_REPORT.md", "dist/cover-1280x800.png"]
    for folder in ("server", "dashboard", "extension", "tests", "scripts"):
        files.extend(str(path.relative_to(ROOT)) for path in (ROOT / folder).iterdir() if path.is_file())
    with ZipFile(DIST / f"{PREFIX}.zip", "w", compression=ZIP_DEFLATED) as archive:
        for name in sorted(files):
            entry = ZipInfo(f"{PREFIX}/{name}", date_time=(2026, 12, 4, 0, 0, 0))
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, (ROOT / name).read_bytes(), compress_type=ZIP_DEFLATED)


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--serif", default="/System/Library/Fonts/Supplemental/Georgia.ttf")
    parser.add_argument("--mono", default="/System/Library/Fonts/Menlo.ttc")
    args = parser.parse_args()
    DIST.mkdir(exist_ok=True)
    make_cover(args.serif, args.mono)
    make_archive()
