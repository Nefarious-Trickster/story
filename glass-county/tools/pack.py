# python3 -I tools/pack.py <raw dir> <out dir> name1.gltf name2.glb ...
# Packs glTF (external .bin + PNG textures) into one GLB with textures shrunk for the web,
# then writes <out>/<stem>.txt = base64(gzip(glb)) because the artifact host does not serve .glb.
import sys, os, json, struct, io, gzip, base64
from PIL import Image

RAW, OUT = sys.argv[1], sys.argv[2]
MAX = {k: int(os.environ.get('PACKMAX', v)) for k, v in {'normal': 1024, 'orm': 512, 'rough': 512, 'base': 1024}.items()}

def kind(n):
    n = n.lower()
    if 'normal' in n: return 'normal'
    if 'orm' in n: return 'orm'
    if 'rough' in n: return 'rough'
    return 'base'

def find(uri):
    for c in (uri, uri.replace('_png.png', '.png')):
        p = os.path.join(RAW, c)
        if os.path.exists(p): return p
    raise FileNotFoundError(uri)

def shrink(path):
    im = Image.open(path)
    k = kind(os.path.basename(path)); m = MAX[k]
    if max(im.size) > m: im = im.resize((m, m * im.size[1] // im.size[0]), Image.LANCZOS)
    alpha = im.mode in ('RGBA', 'LA') and im.getchannel('A').getextrema()[0] < 250
    b = io.BytesIO()
    if alpha: im.save(b, 'PNG', optimize=True); return b.getvalue(), 'image/png'
    im.convert('RGB').save(b, 'JPEG', quality=88 if k == 'base' else 92); return b.getvalue(), 'image/jpeg'

def glb(j, blob):
    js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); blob += b'\0' * (-len(blob) % 4)
    return b'glTF' + struct.pack('<II', 2, 12 + 8 + len(js) + 8 + len(blob)) + struct.pack('<I', len(js)) + b'JSON' + js + struct.pack('<I', len(blob)) + b'BIN\0' + blob

def pack_gltf(path):
    j = json.load(open(path)); base = os.path.dirname(path)
    assert len(j['buffers']) == 1
    bin_ = open(os.path.join(base, j['buffers'][0]['uri']), 'rb').read()
    blob = bytearray(bin_); blob += b'\0' * (-len(blob) % 4)
    cache = {}
    for im in j.get('images', []):
        u = im.pop('uri')
        if u not in cache:
            data, mime = shrink(find(u)); off = len(blob); blob += data; blob += b'\0' * (-len(blob) % 4)
            j['bufferViews'].append({'buffer': 0, 'byteOffset': off, 'byteLength': len(data)})
            cache[u] = (len(j['bufferViews']) - 1, mime)
        im['bufferView'], im['mimeType'] = cache[u]
    j['buffers'] = [{'byteLength': len(blob)}]
    return glb(j, bytes(blob))

os.makedirs(OUT, exist_ok=True)
for n in sys.argv[3:]:
    p = os.path.join(RAW, n)
    data = open(p, 'rb').read() if n.endswith('.glb') else pack_gltf(p)
    stem = os.path.splitext(n)[0]
    txt = base64.b64encode(gzip.compress(data, 9))
    open(os.path.join(OUT, stem + '.txt'), 'wb').write(txt)
    print(f'{stem}: glb {len(data)//1024} KB -> {len(txt)//1024} KB')
