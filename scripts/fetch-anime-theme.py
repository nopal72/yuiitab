"""Unduh kurasi tema Anime 4K dari Wallhaven dan kecilkan ke WebP 1920px.

Sumber: Wallhaven API (https://wallhaven.cc/api/v1). Semua ID di bawah
berkategori anime, purity SFW, dan beresolusi >= 3840px pada sumber aslinya.
Hak cipta tetap milik artis masing-masing; repo ini untuk pemakaian pribadi.
Daftar sumber/credit per foto dicatat di docs/THEME-CREDITS.md.

Jalankan: python scripts/fetch-anime-theme.py
"""
import io
import json
import urllib.request
from pathlib import Path

from PIL import Image

IDS = [
    '9mjoy1', 'x6128o', '571998', 'gpzve7', 'yjk6ml', '72vwpo',
    '72yzje', '96l5xd', 'wy6vqx', 'gwdvxq', 'w55m8x', 'oxv6gl',
]

OUT_DIR = Path('public/backgrounds/anime')
HEADERS = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) YuiiTabThemeFetcher/1.0'}


def fetch_json(url: str) -> dict:
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=60) as res:
        return json.loads(res.read().decode('utf-8'))


def fetch_bytes(url: str) -> bytes:
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=120) as res:
        return res.read()


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for pid in IDS:
        meta = fetch_json(f'https://wallhaven.cc/api/v1/w/{pid}')['data']
        raw = fetch_bytes(meta['path'])
        image = Image.open(io.BytesIO(raw)).convert('RGB')
        image.thumbnail((1920, 1920), Image.LANCZOS)
        out_path = OUT_DIR / f'{pid}.webp'
        image.save(out_path, 'WEBP', quality=80, method=6)
        size_kb = out_path.stat().st_size // 1024
        print(f"{pid} | {meta.get('resolution')} | {out_path} ({size_kb} KB) | source={meta.get('source') or '-'} | tags={','.join(t['name'] for t in meta.get('tags', [])[:5])}")


if __name__ == '__main__':
    main()
