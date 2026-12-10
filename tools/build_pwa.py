"""Construit la version installable (GitHub Pages) dans docs/ à partir de index.html.
Usage : python3 -I tools/build_app.py && python3 -I tools/build_pwa.py
Hors de claude.ai, l'app n'a pas la base de l'artifact : les données restent sur l'appareil (localStorage)."""
import hashlib, json, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "docs")
os.makedirs(OUT, exist_ok=True)
body = open(os.path.join(ROOT, "index.html"), encoding="utf8").read()
ver = hashlib.sha1(body.encode()).hexdigest()[:10]
head = """<!doctype html><html lang="de"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#C2185B">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="apple-mobile-web-app-title" content="Wortwerk">
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<link rel="icon" href="icon-192.png">
<style>body{margin:0;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)}[hidden]{display:none!important}</style>
</head><body>
"""
tail = """
<script>if("serviceWorker" in navigator)addEventListener("load",()=>navigator.serviceWorker.register("sw.js").catch(()=>{}));</script>
</body></html>
"""
open(os.path.join(OUT, "index.html"), "w", encoding="utf8").write(head + body + tail)
json.dump({"name": "Wortwerk", "short_name": "Wortwerk", "lang": "de", "start_url": "./", "scope": "./", "display": "standalone",
           "background_color": "#FFF0F3", "theme_color": "#C2185B",
           "icons": [{"src": "icon-192.png", "sizes": "192x192", "type": "image/png"},
                     {"src": "icon-512.png", "sizes": "512x512", "type": "image/png"},
                     {"src": "icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"}]},
          open(os.path.join(OUT, "manifest.webmanifest"), "w"), ensure_ascii=False, indent=1)
# Réseau d'abord (les mises à jour arrivent dès qu'il y a du réseau), cache sinon (hors ligne).
open(os.path.join(OUT, "sw.js"), "w").write("""const C="wortwerk-%s";
self.addEventListener("install",e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(["./","index.html","manifest.webmanifest","icon-192.png","apple-touch-icon.png"])));self.skipWaiting();});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()));});
self.addEventListener("fetch",e=>{const r=e.request;if(r.method!=="GET")return;const u=new URL(r.url);
  if(u.origin!==location.origin){e.respondWith(caches.match(r).then(m=>m||fetch(r).then(res=>{if(res.ok&&/fonts\\.(googleapis|gstatic)\\.com$/.test(u.hostname)){const cl=res.clone();caches.open(C).then(c=>c.put(r,cl));}return res;})));return;}
  e.respondWith(fetch(r).then(res=>{if(res.ok){const cl=res.clone();caches.open(C).then(c=>c.put(r,cl));}return res;}).catch(()=>caches.match(r).then(m=>m||caches.match("index.html"))));});
""" % ver)
from PIL import Image, ImageDraw, ImageFont
def icon(n, name):
    im = Image.new("RGB", (n, n), "#C2185B"); d = ImageDraw.Draw(im)
    f = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf", int(n * .58))
    b = d.textbbox((0, 0), "W", font=f); d.text(((n - (b[2] - b[0])) / 2 - b[0], (n - (b[3] - b[1])) / 2 - b[1]), "W", font=f, fill="#FFFFFF")
    im.save(os.path.join(OUT, name))
icon(192, "icon-192.png"); icon(512, "icon-512.png"); icon(180, "apple-touch-icon.png")
open(os.path.join(OUT, ".nojekyll"), "w").write("")
print("docs/ prêt, version", ver)
