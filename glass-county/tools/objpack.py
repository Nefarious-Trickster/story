# python3 -I tools/objpack.py <obj dir> <out.txt> Name1 Name2 ...  -> base64(gzip(json)) of flat-shaded meshes per material
import sys, os, json, gzip, base64
D, OUT = sys.argv[1], sys.argv[2]
def mtl(path):
    m, cur = {}, None
    for l in open(path):
        p = l.split()
        if not p: continue
        if p[0] == 'newmtl': cur = p[1]; m[cur] = [0.6, 0.6, 0.6]
        elif p[0] == 'Kd' and cur: m[cur] = [round(float(x), 3) for x in p[1:4]]
    return m
res = {}
for name in sys.argv[3:]:
    obj = os.path.join(D, name + '.obj'); mats = mtl(os.path.join(D, name + '.mtl')) if os.path.exists(os.path.join(D, name + '.mtl')) else {}
    V, groups, cur = [], {}, 'default'
    for l in open(obj):
        p = l.split()
        if not p: continue
        if p[0] == 'v': V.append([float(x) for x in p[1:4]])
        elif p[0] == 'usemtl': cur = p[1]
        elif p[0] == 'f':
            idx = [int(t.split('/')[0]) - 1 for t in p[1:]]
            for i in range(1, len(idx) - 1):
                groups.setdefault(cur, []).extend(c for k in (idx[0], idx[i], idx[i + 1]) for c in V[k])
    res[name] = [{'c': mats.get(k, [0.5, 0.5, 0.5]), 'p': [round(x, 4) for x in v]} for k, v in groups.items()]
    print(name, sum(len(g['p']) // 9 for g in res[name]), 'tris', list(groups))
open(OUT, 'wb').write(base64.b64encode(gzip.compress(json.dumps(res, separators=(',', ':')).encode(), 9)))
print(os.path.getsize(OUT) // 1024, 'KB')
