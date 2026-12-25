"""Unduh kurasi tema Kota Malam & Minimal dari Lorem Picsum (Unsplash).

ID dipilih dari contact sheet (2389+ potret tidak dipakai); semua foto
berlisensi Unsplash melalui Lorem Picsum. Kredit per foto ada di
src/data/themes.ts dan docs/THEME-CREDITS.md.

Jalankan: python scripts/fetch-city-minimal-theme.py
"""
import io
import urllib.request
from pathlib import Path

from PIL import Image

THEMES = {
    'kota': ['1029', '1033', '1047', '1048', '1054', '1065', '1067', '1071', '1075', '1078', '1081', '1063'],
    'minimal': ['1031', '1049', '1051', '1052', '1055', '1056', '1064', '1068', '1073', '1076', '1079', '1082'],
}

HEADERS = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) YuiiTabThemeFetcher/1.0'}


def fetch_bytes(url: str) -> bytes:
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=120) as res:
        return res.read()


def main() -> None:
    for theme_id, ids in THEMES.items():
        out_dir = Path('public/backgrounds') / theme_id
        out_dir.mkdir(parents=True, exist_ok=True)
        for pid in ids:
            raw = fetch_bytes(f'https://picsum.photos/id/{pid}/1920/1080')
            image = Image.open(io.BytesIO(raw)).convert('RGB')
            image.thumbnail((1920, 1920), Image.LANCZOS)
            out_path = out_dir / f'{pid}.webp'
            image.save(out_path, 'WEBP', quality=80, method=6)
            print(f"{theme_id}/{pid}.webp ({out_path.stat().st_size // 1024} KB)")


if __name__ == '__main__':
    main()
