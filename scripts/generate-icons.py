from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent


def draw_icon(size: int, output_path: Path) -> None:
    scale = size / 128.0
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    def sc(v: float) -> int:
        return round(v * scale)

    # Outer dark navy rounded background
    draw.rounded_rectangle(
        [0, 0, size - 1, size - 1],
        radius=sc(28),
        fill=(15, 23, 42, 255),
    )

    # Calendar card body
    draw.rounded_rectangle(
        [sc(16), sc(22), sc(112), sc(110)],
        radius=sc(16),
        fill=(255, 255, 255, 255),
    )

    # Ice cyan top header (#92E6F7)
    draw.rounded_rectangle(
        [sc(16), sc(22), sc(112), sc(50)],
        radius=sc(16),
        fill=(146, 230, 247, 255),
    )
    draw.rectangle(
        [sc(16), sc(38), sc(112), sc(50)],
        fill=(146, 230, 247, 255),
    )

    # Calendar rings
    draw.rounded_rectangle(
        [sc(38), sc(14), sc(48), sc(32)],
        radius=sc(5),
        fill=(148, 163, 184, 255),
    )
    draw.rounded_rectangle(
        [sc(80), sc(14), sc(90), sc(32)],
        radius=sc(5),
        fill=(148, 163, 184, 255),
    )

    # 4 scale blocks: A, B, C, D
    blocks = [
        (26, 58, 60, 78, (240, 146, 148, 255), "A"),
        (68, 58, 102, 78, (146, 230, 247, 255), "B"),
        (26, 83, 60, 103, (212, 170, 250, 255), "C"),
        (68, 83, 102, 103, (45, 195, 250, 255), "D"),
    ]

    try:
        title_font = ImageFont.truetype("arialbd.ttf", sc(14))
        cell_font = ImageFont.truetype("arialbd.ttf", sc(13))
    except OSError:
        title_font = ImageFont.load_default()
        cell_font = ImageFont.load_default()

    draw.text((sc(64), sc(36)), "EMS", fill=(15, 23, 42, 255), font=title_font, anchor="mm")

    for x1, y1, x2, y2, color, letter in blocks:
        draw.rounded_rectangle(
            [sc(x1), sc(y1), sc(x2), sc(y2)],
            radius=sc(6),
            fill=color,
        )
        cx = sc((x1 + x2) / 2.0)
        cy = sc((y1 + y2) / 2.0)
        draw.text((cx, cy), letter, fill=(15, 23, 42, 255), font=cell_font, anchor="mm")

    img.save(output_path, format="PNG")


if __name__ == "__main__":
    draw_icon(192, ROOT / "icon-192.png")
    draw_icon(512, ROOT / "icon-512.png")
    print("Generated icon-192.png and icon-512.png")
