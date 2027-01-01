"""Makes Android's icon from src/icon.png (512 px, transparent). Run again after changing it: python3 make-icon.py"""
from PIL import Image

icon = Image.open("src/icon.png").convert("RGBA")
icon = icon.crop(icon.getbbox())
# Android may cut the 108 dp square down to a circle of 66 dp: keep inside that.
icon.thumbnail((232, 232), Image.LANCZOS)
out = Image.new("RGBA", (432, 432), (0, 0, 0, 0))
out.alpha_composite(icon, ((432 - icon.width) // 2, (432 - icon.height) // 2))
out.save("android/app/src/main/res/drawable-nodpi/icon_foreground.png", optimize=True)
