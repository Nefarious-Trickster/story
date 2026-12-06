# Pack each assets/*.glb as gzip+base64 text (assets/packed/<name>.txt) so the
# game can be hosted where only text/web types are served. Run from repo root.
import base64, glob, gzip, json, os
os.makedirs('assets/packed', exist_ok=True)
sizes = {}
for f in sorted(glob.glob('assets/*.glb')):
    n = os.path.basename(f)[:-4]
    data = base64.b64encode(gzip.compress(open(f, 'rb').read(), 9, mtime=0))
    open(f'assets/packed/{n}.txt', 'wb').write(data)
    sizes[n] = len(data)
print(json.dumps(sizes))
