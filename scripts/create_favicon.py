"""Create the StudyBuddy browser favicon from the existing branded logo."""

from pathlib import Path

from PIL import Image, ImageDraw


PROJECT_ROOT = Path(__file__).resolve().parents[1]
SOURCE = PROJECT_ROOT / "frontend" / "public" / "assets" / "StudyBuddy.png"
OUTPUT_DIR = PROJECT_ROOT / "frontend" / "public"
PNG_OUTPUT = OUTPUT_DIR / "favicon.png"
ICO_OUTPUT = OUTPUT_DIR / "favicon.ico"


def create_favicon() -> None:
    """Crop the owl mark, apply rounded transparent corners, and export PNG/ICO variants."""
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    source = Image.open(SOURCE).convert("RGBA")
    # The upper square contains the owl emblem and supporting academic symbols;
    # the lower wordmark and descriptive tagline are intentionally excluded.
    mark = source.crop((220, 150, 1030, 960))
    mark = mark.resize((512, 512), Image.Resampling.LANCZOS)

    # Keep the logo's white background while making the favicon corners transparent.
    alpha = Image.new("L", (512, 512), 0)
    ImageDraw.Draw(alpha).rounded_rectangle((2, 2, 509, 509), radius=74, fill=255)
    mark.putalpha(alpha)

    mark.save(PNG_OUTPUT, format="PNG", optimize=True)
    mark.save(
        ICO_OUTPUT,
        format="ICO",
        sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
    )
    print(f"Created {PNG_OUTPUT}")
    print(f"Created {ICO_OUTPUT}")


if __name__ == "__main__":
    create_favicon()
