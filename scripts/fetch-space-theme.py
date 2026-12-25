"""Unduh kurasi tema Antariksa dari NASA Images (domain publik) — v2 resolusi ketat.

Versi pertama tidak memeriksa dimensi file sumber, sehingga beberapa foto
hanya ~1024px. Versi ini memilih file JPG terbesar yang masuk akal
(<= 25 MB), lalu **menolak** foto yang lebar aslinya < 2560px.
Foto terpilih dikecilkan ke WebP 1920px untuk bundel extension.

Jalankan: python scripts/fetch-space-theme.py
"""
import io
import json
import urllib.request
from pathlib import Path

from PIL import Image

# Pool kandidat; script menyaring yang lolos >= 2560px.
POOL = [
    'GSFC_20171208_Archive_e001282',
    'GSFC_20171208_Archive_e001465',
    'PIA04216',
    'PIA04921',
    'PIA12348',
    'PIA14417',
    'PIA26276',
    'as08-14-2383',
    'PIA21439',
    'GSFC_20171208_Archive_e000842',
    'GSFC_20171208_Archive_e002076',
    'iss030e119777',
    'GSFC_20171208_Archive_e000053',
    'GSFC_20171208_Archive_e001955',
    'PIA03606',
    'PIA14728',
    'PIA21985',
    'iss040e124583',
    'PIA03153',
    'PIA10035',
    'PIA00451',
]

MIN_WIDTH = 2560
OUT_DIR = Path('public/backgrounds/antariksa')
HEADERS = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) YuiiTabThemeFetcher/1.0'}


def fetch_json(url: str) -> dict:
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=60) as res:
        return json.loads(res.read().decode('utf-8'))


def fetch_bytes(url: str) -> bytes:
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=300) as res:
        return res.read()


def head_size(url: str) -> int:
    req = urllib.request.Request(url, headers=HEADERS, method='HEAD')
    try:
        with urllib.request.urlopen(req, timeout=30) as res:
            value = res.headers.get('Content-Length')
            return int(value) if value else 0
    except Exception:
        return 0


def choose_file(files: list) -> str | None:
    jpgs = [f for f in files if isinstance(f, str) and f.lower().endswith('.jpg')]
    if not jpgs:
        return None
    sized = []
    for f in jpgs:
        size = head_size(f)
        if 0 < size <= 25_000_000:
            sized.append((size, f))
    if sized:
        return max(sized)[1]
    return jpgs[0]


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    passed = []
    for nid in POOL:
        try:
            files = fetch_json(f'https://images-assets.nasa.gov/image/{nid}/collection.json')
        except Exception as e:
            print(f'{nid}: metadata gagal ({e})')
            continue
        chosen = choose_file(files)
        if not chosen:
            print(f'{nid}: tidak ada JPG')
            continue
        try:
            raw = fetch_bytes(chosen)
            image = Image.open(io.BytesIO(raw)).convert('RGB')
        except Exception as e:
            print(f'{nid}: unduhan gagal ({e})')
            continue
        w, h = image.size
        if w < MIN_WIDTH:
            print(f'{nid}: SKIP {w}x{h} (< {MIN_WIDTH}px)')
            continue
        image.thumbnail((1920, 1920), Image.LANCZOS)
        out_path = OUT_DIR / f'{nid}.webp'
        image.save(out_path, 'WEBP', quality=82, method=6)
        passed.append(nid)
        print(f'{nid}: LOLOS asli {w}x{h} -> {out_path} ({out_path.stat().st_size // 1024} KB)')
    print(f'TOTAL LOLOS: {len(passed)}')
    print(','.join(passed))


if __name__ == '__main__':
    main()
