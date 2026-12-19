"""Regenerate the checked-in website WebPs with Python and Pillow 13.0.0."""

from pathlib import Path

from PIL import Image


ROOT = Path(__file__).resolve().parents[1]
ICONS = ROOT / "public" / "icons"
DESTINATION = ROOT / "projects" / "site" / "public" / "img"


def main() -> None:
    DESTINATION.mkdir(parents=True, exist_ok=True)
    for name, icon_size, widths in (
        ("hero", 512, (220, 440, 660)),
        ("logo", 192, (32, 64, 96)),
    ):
        with Image.open(ICONS / f"icon-{icon_size}x{icon_size}.png") as source:
            for width in widths:
                image = source.resize((width, width), Image.Resampling.LANCZOS)
                image.save(DESTINATION / f"{name}-{width}.webp", quality=85, method=6)

    # Firefox can fetch the website's touch icon in addition to the page images.
    with Image.open(ICONS / "icon-192x192.png") as source:
        touch_icon = source.quantize(colors=256, method=Image.Quantize.FASTOCTREE)
        touch_icon.save(DESTINATION / "apple-touch-icon.png", optimize=True)


if __name__ == "__main__":
    main()
