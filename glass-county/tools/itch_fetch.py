# python3 itch.py <game-url> [outdir]: itch.io's free-download flow ("No thanks, just take me to the downloads")
import sys, re, json, os, urllib.request, urllib.parse, http.cookiejar
G = sys.argv[1].rstrip('/'); out = sys.argv[2] if len(sys.argv) > 2 else '.'
cj = http.cookiejar.CookieJar(); op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
op.addheaders = [('User-Agent', 'Mozilla/5.0')]
def get(u): return op.open(u, timeout=60).read().decode('utf8', 'replace')
def post(u, d): return op.open(urllib.request.Request(u, data=urllib.parse.urlencode(d).encode()), timeout=60).read().decode()
csrf = lambda h: re.search(r'"csrf_token" value="([^"]+)"', h).group(1)
p = get(G); durl = json.loads(post(G + '/download_url', {'csrf_token': csrf(p)}))['url']
d = get(durl); key = urllib.parse.unquote(durl.rsplit('/', 1)[1]); c2 = csrf(d)
files = re.findall(r'data-upload_id="(\d+)".*?class="name" title="([^"]+)"', d, re.S)
for uid, name in files:
    raw = post(f'{G}/file/{uid}?' + urllib.parse.urlencode({'source': 'game_download', 'after_download_lightbox': '1', 'as_props': '1'}), {'csrf_token': c2}); r = json.loads(raw)
    print('GET', name, flush=True)
    with op.open(r['url'], timeout=900) as resp, open(os.path.join(out, name), 'wb') as f:
        while True:
            b = resp.read(1 << 20)
            if not b: break
            f.write(b)
    print('  ', os.path.getsize(os.path.join(out, name)), 'bytes')
