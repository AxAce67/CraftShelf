"""Makes every logo file: python3 branding/build.py (needs Google Chrome, for the PNG).

mark.py draws the mark; wordmark.svg is the name (Work Sans, as outlines).
branding/logo.svg, logo-white.svg   mark and name, for light and for dark backgrounds
public/mark.svg, wordmark.svg       page header, browser tab, link pictures (the page colours the name)
public/icon.png                     the mark on white: phone home screens and small link previews
"""
import re
import subprocess
import tempfile
from pathlib import Path

from mark import mark

HERE = Path(__file__).resolve().parent
PUBLIC = HERE.parent / 'public'
CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

word = (HERE / 'wordmark.svg').read_text()
x, y, w, h = map(float, re.search(r'viewBox="([^"]+)"', word)[1].split())
letters = re.search(r'<svg[^>]*>(.*)</svg>', word, re.S)[1]
art = re.search(r'<svg[^>]*>(.*)</svg>', mark(), re.S)[1]
for name, ink in (('logo', '#18181b'), ('logo-white', '#ffffff')):
    k = 154 / 1024
    (HERE / f'{name}.svg').write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {162 + w:.0f} 154"><g transform="scale({k:.5f})">{art}</g>'
        f'<g fill="{ink}" transform="translate({160 - x:.2f} {77 - y - h / 2:.2f})">{letters}</g></svg>\n')
(PUBLIC / 'mark.svg').write_text(mark())
(PUBLIC / 'wordmark.svg').write_text(word)
with tempfile.TemporaryDirectory() as tmp:
    page = Path(tmp) / 'icon.html'
    page.write_text(f'<body style="margin:0;background:#fff"><div style="width:424px;height:424px;padding:44px">{mark()}</div>')
    subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--hide-scrollbars', f'--user-data-dir={tmp}/profile', '--window-size=512,512',
                    f'--screenshot={PUBLIC / "icon.png"}', page.as_uri()], check=True, capture_output=True, timeout=50)
