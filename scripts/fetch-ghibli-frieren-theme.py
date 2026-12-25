"""Unduh kurasi tema Ghibli & Frieren dari Wallhaven dan kecilkan ke WebP 1920px.

Semua ID beresolusi >= 3840px pada sumber aslinya, kategori anime, purity SFW.
Hak cipta tetap milik artis/studio masing-masing; tema ini untuk pemakaian
pribadi. Kredit & sumber per foto ada di docs/THEME-CREDITS.md.

Jalankan: python scripts/fetch-ghibli-frieren-theme.py
"""
import io
import json
import urllib.request
from pathlib import Path

from PIL import Image

THEMES = {
    'ghibli': [
        '0pk2yp', '1p2ojg', '6dzvzw', '7pqyqe', '85mk1k', '96lx71',
        '9dz1e8', 'qz1k95', 'r2oy3w', 'vg8mo8', 'x621xo', 'yx5kml',
    ],
    'frieren': [
        '2yj9mx', 'gpl8d3', 'gpvq63', 'lyjvl2', 'o5zrj7', 'ogdrk5',
        'p967oe', 'vq3ykl', '9depzk', 'e8y51o', 'kxmx71', '6dxq67',
    ],
}

HEADERS = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) YuiiTabThemeFetcher/1.0'}


def fetch_json(url: str) -> dict:
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=60) as res:
        return json.loads(res.read().decode('utf-8'))


def fetch_bytes(url: str) -> bytes:
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=300) as res:
        return res.read()


def main() -> None:
    for theme_id, ids in THEMES.items():
        out_dir = Path('public/backgrounds') / theme_id
        out_dir.mkdir(parents=True, exist_ok=True)
        for pid in ids:
            meta = fetch_json(f'https://wallhaven.cc/api/v1/w/{pid}')['data']
            raw = fetch_bytes(meta['path'])
            image = Image.open(io.BytesIO(raw)).convert('RGB')
            image.thumbnail((1920, 1920), Image.LANCZOS)
            out_path = out_dir / f'{pid}.webp'
            image.save(out_path, 'WEBP', quality=82, method=6)
            print(f"{theme_id}/{pid}.webp ({out_path.stat().st_size // 1024} KB) | {meta.get('resolution')} | source={meta.get('source') or '-'} | tags={','.join(t['name'] for t in meta.get('tags', [])[:5])}")


if __name__ == '__main__':
    main()
