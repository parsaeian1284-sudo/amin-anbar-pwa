#!/usr/bin/env python3
"""tools/design.src.css  ->  design.css
در لایهٔ @layer ds هر تعریف باید !important باشد تا بر قانون‌های !important قدیمی غلبه کند
(در لایه‌ها اولویت !important برعکس می‌شود). این اسکریپت آن را خودکار اضافه می‌کند.
اجرا:  python3 tools/build-design.py            (ساخت design.css)
      python3 tools/build-design.py --check    (بررسی هم‌خوانی بدون نوشتن)"""
import re, pathlib, sys
root = pathlib.Path(__file__).resolve().parent.parent

def restore_src_from_gz_b64():
    import base64, gzip
    single = root / "tools" / "design.src.css.gz.b64"
    parts = sorted((root / "tools").glob("design.src.css.gz.b64.part*"))
    if parts:
        b64 = "".join(p.read_text(encoding="ascii").strip() for p in parts)
    elif single.exists():
        b64 = single.read_text(encoding="ascii").strip()
    else:
        return False
    data = gzip.decompress(base64.b64decode(b64.encode("ascii")))
    (root / "tools" / "design.src.css").write_bytes(data)
    print(f"restored tools/design.src.css from gz.b64 ({len(data)} bytes)")
    return True

restore_src_from_gz_b64()

def assemble_src_from_parts():
    parts_dir = root / "tools" / "design_src_parts"
    if not parts_dir.is_dir():
        return
    parts = sorted(parts_dir.glob("part_*.css"))
    if not parts:
        return
    text = "".join(p.read_text(encoding="utf8") for p in parts)
    (root / "tools" / "design.src.css").write_text(text, encoding="utf8")
    print(f"assembled tools/design.src.css from {len(parts)} parts ({len(text)} chars)")

assemble_src_from_parts()

src = (root / 'tools' / 'design.src.css').read_text(encoding='utf8')

def split_decls(body):
    out, cur, depth = [], '', 0
    for ch in body:
        if ch == '(':
            depth += 1
        elif ch == ')':
            depth -= 1
        if ch == ';' and depth == 0:
            out.append(cur); cur = ''
        else:
            cur += ch
    if cur.strip():
        out.append(cur)
    return out

def fix_block(body):
    parts = []
    for d in split_decls(body):
        s = d.strip()
        if not s:
            continue
        if '!important' in s or s.startswith('/*') or ':' not in s:
            parts.append(d.rstrip())
        else:
            parts.append(d.rstrip() + ' !important')
    return ';'.join(parts) + (';' if parts else '')

res, i, n = [], 0, len(src)
stack = []
buf = ''
while i < n:
    ch = src[i]
    if src.startswith('/*', i):
        j = src.index('*/', i) + 2
        res.append(src[i:j]); i = j; continue
    if ch == '{':
        head = buf; buf = ''
        h = head.strip()
        if h.startswith('@keyframes'):
            kind = 'kf'
        elif h.startswith('@'):
            kind = 'at'
        else:
            kind = 'rule'
        res.append(head + '{')
        stack.append(kind)
        if kind in ('rule',):
            depth, j = 1, i + 1
            while depth:
                if src[j] == '{': depth += 1
                elif src[j] == '}': depth -= 1
                j += 1
            body = src[i+1:j-1]
            res.append(fix_block(body) + '}')
            stack.pop(); i = j; continue
        if kind == 'kf':
            depth, j = 1, i + 1
            while depth:
                if src[j] == '{': depth += 1
                elif src[j] == '}': depth -= 1
                j += 1
            res.append(src[i+1:j]); stack.pop(); i = j; continue
        i += 1; continue
    if ch == '}':
        res.append(buf + '}'); buf = ''; stack.pop(); i += 1; continue
    buf += ch; i += 1
res.append(buf)
out = ''.join(res)
if '--check' in sys.argv:
    current = (root / 'design.css').read_text(encoding='utf8') if (root / 'design.css').exists() else ''
    if current == out:
        print('design.css matches tools/design.src.css')
        sys.exit(0)
    print('design.css is OUT OF DATE — run: python3 tools/build-design.py')
    sys.exit(1)
(root / 'design.css').write_text(out, encoding='utf8')
print('design.css written:', len(out), 'bytes;', out.count('!important'), 'important declarations')
