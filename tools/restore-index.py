#!/usr/bin/env python3
"""Restore index.html from tools/index.html.b64.part* if current index is truncated/loader."""
import base64, pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
parts = sorted(ROOT.glob('tools/index.html.b64.part*'))
if not parts:
    print('no index b64 parts found')
    sys.exit(0)
idx = ROOT / 'index.html'
cur = idx.read_text(encoding='utf-8', errors='replace') if idx.exists() else ''
if len(cur) > 40000 and 'nh-tile' in cur and 'app.js' in cur:
    print('index.html already complete, skip restore')
    sys.exit(0)
b64 = ''.join(p.read_text().strip() for p in parts)
data = base64.b64decode(b64)
idx.write_bytes(data)
print(f'restored index.html ({len(data)} bytes) from {len(parts)} parts')
