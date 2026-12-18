#!/usr/bin/env python3
"""Místní server pro LEGO organizaci.

Servíruje stránku a ukládá evidenci do evidence.json, takže počítač i telefon
(ve stejné Wi-Fi) vidí stejná data. Spuštění: python3 server.py [port]
"""
import base64, json, os, re, socket, subprocess, sys, threading, time, urllib.request
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler

ROOT = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(ROOT, 'evidence.json')
FEEDBACK = os.path.join(ROOT, 'feedback')
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
lock = threading.Lock()

# Hotspot jako „přihlašovací síť“: telefon po připojení zkouší tyto adresy; dokud odpovídáme přesměrováním,
# sám otevře okno se stránkou. Po „Pokračovat v prohlížeči“ už odpovídáme jako běžný internet.
PROBE_OK = {
    '/generate_204': (204, ''), '/gen_204': (204, ''),
    '/hotspot-detect.html': (200, '<HTML><HEAD><TITLE>Success</TITLE></HEAD><BODY>Success</BODY></HTML>'),
    '/library/test/success.html': (200, '<HTML><HEAD><TITLE>Success</TITLE></HEAD><BODY>Success</BODY></HTML>'),
    '/connecttest.txt': (200, 'Microsoft Connect Test'), '/ncsi.txt': (200, 'Microsoft NCSI'),
    '/success.txt': (200, 'success\n'), '/canonical.html': (200, '<meta http-equiv="refresh" content="0;url=https://support.mozilla.org/kb/captive-portal"/>'),
    '/check_network_status.txt': (200, 'NetworkManager is online\n'),
}
portal_done = {}  # IP telefonu → čas, kdy ukončil přihlašovací okno


def lan_ip():
    """Adresa, na které počítač vidí telefon (Wi-Fi, hotspot 10.42.0.1, kabel)."""
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(('192.168.0.1', 1))  # nic se neposílá, jen zjistí výchozí rozhraní
        ip = s.getsockname()[0]
    except OSError:
        ip = '127.0.0.1'
    finally:
        s.close()
    if not ip.startswith('127.'):
        return ip
    # bez výchozí cesty (např. běží jen hotspot) – vezmi první soukromou adresu, ne Tailscale 100.x
    try:
        ips = subprocess.run(['hostname', '-I'], capture_output=True, text=True).stdout.split()
    except OSError:
        ips = []
    private = [i for i in ips if i.startswith(('10.', '192.168.')) or i.startswith(tuple(f'172.{n}.' for n in range(16, 32)))]
    return (private or ['127.0.0.1'])[0]


def load():
    try:
        with open(DATA, encoding='utf-8') as f:
            d = json.load(f)
    except (OSError, ValueError):
        d = {}
    d.setdefault('items', {})
    d.setdefault('custom', {})
    d.setdefault('meta', {})
    return d


def save(d):
    tmp = DATA + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(d, f, ensure_ascii=False, indent=1)
    os.replace(tmp, DATA)


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def log_message(self, fmt, *args):
        if '/api/' in (args[0] if args else ''):
            super().log_message(fmt, *args)

    def send_json(self, obj, code=200):
        body = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def captive(self):
        """Požadavek na cizí adresu (kontrola připojení telefonu přesměrovaná hotspotem)?"""
        host = self.headers.get('Host', '').split(':')[0].lower()
        if not host or host == 'localhost' or re.fullmatch(r'[\d.]+', host):
            return False
        ip = self.client_address[0]
        path = self.path.split('?')[0]
        done = time.time() - portal_done.get(ip, 0) < 12 * 3600
        print(f'Kontrola připojení z {ip}: {host}{path} → {"síť v pořádku" if done and path in PROBE_OK else "přesměrování na stránku"}', flush=True)
        if done and path in PROBE_OK:
            code, body = PROBE_OK[path]
            data = body.encode()
            self.send_response(code)
            self.send_header('Content-Type', 'text/html' if body.startswith('<') else 'text/plain')
            self.send_header('Content-Length', str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return True
        local = self.connection.getsockname()[0]  # adresa, na kterou se telefon připojil (10.42.0.1)
        self.send_response(302)
        self.send_header('Location', f'http://{local}:{PORT}/?portal=1')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Length', '0')
        self.end_headers()
        return True

    def do_GET(self):
        if self.captive():
            return
        if self.path == '/api/store':
            with lock:
                return self.send_json(load())
        if self.path == '/api/info':
            return self.send_json({'lan': f'http://{lan_ip()}:{PORT}/'})
        if self.path.startswith('/api/'):
            return self.send_json({'error': 'not found'}, 404)
        return super().do_GET()

    def save_feedback(self):
        # POST /api/feedback – JSON z telefonu; obrázky (data URL) se uloží jako samostatné soubory
        n = int(self.headers.get('Content-Length', 0))
        if n > 40 * 1024 * 1024:
            return self.send_json({'error': 'too large'}, 413)
        try:
            d = json.loads(self.rfile.read(n))
        except ValueError:
            return self.send_json({'error': 'bad request'}, 400)
        os.makedirs(FEEDBACK, exist_ok=True)
        stamp = time.strftime('%Y%m%d-%H%M%S')
        images = 0

        def extract(o):
            nonlocal images
            if isinstance(o, dict):
                return {k: extract(v) for k, v in o.items()}
            if isinstance(o, list):
                return [extract(v) for v in o]
            m = re.match(r'data:image/(\w+);base64,(.*)', o, re.S) if isinstance(o, str) and len(o) > 200 else None
            if m:
                images += 1
                name = f'{stamp}-img{images}.{m.group(1).replace("jpeg", "jpg")}'
                with open(os.path.join(FEEDBACK, name), 'wb') as f:
                    f.write(base64.b64decode(m.group(2)))
                return 'feedback/' + name
            return o

        d = extract(d)
        d['received'] = time.strftime('%Y-%m-%d %H:%M:%S')
        d['client_ip'] = self.client_address[0]
        with open(os.path.join(FEEDBACK, f'{stamp}.json'), 'w', encoding='utf-8') as f:
            json.dump(d, f, ensure_ascii=False, indent=1)
        print(f'Zpětná vazba uložena: feedback/{stamp}.json ({images} obrázků)')
        return self.send_json({'ok': True, 'id': stamp})

    def proxy_recognize(self):
        # POST /api/recognize – záloha, když telefon nedosáhne na Brickognize přímo
        body = self.rfile.read(int(self.headers.get('Content-Length', 0)))
        qs = self.path.split('?', 1)[1] if '?' in self.path else ''
        req = urllib.request.Request('https://api.brickognize.com/predict/parts/' + ('?' + qs if qs else ''), data=body, method='POST',
                                     headers={'Content-Type': self.headers.get('Content-Type', '')})
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                data = r.read()
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(data)))
            self.end_headers()
            self.wfile.write(data)
        except Exception as e:  # noqa: BLE001 – chybu jen předáme telefonu
            return self.send_json({'error': str(e)}, 502)

    def do_POST(self):
        if self.path == '/api/portal-done':
            portal_done[self.client_address[0]] = time.time()
            return self.send_json({'ok': True})
        if self.path == '/api/feedback':
            return self.save_feedback()
        if self.path.split('?')[0] == '/api/recognize':
            return self.proxy_recognize()
        # POST /api/items  {"id": ..., "value": {...} | null}  (stejně /api/custom, /api/meta)
        kind = {'/api/items': 'items', '/api/custom': 'custom', '/api/meta': 'meta'}.get(self.path)
        if not kind:
            return self.send_json({'error': 'not found'}, 404)
        try:
            n = int(self.headers.get('Content-Length', 0))
            msg = json.loads(self.rfile.read(n))
            key, value = str(msg['id']), msg.get('value')
        except (ValueError, KeyError, TypeError):
            return self.send_json({'error': 'bad request'}, 400)
        with lock:
            d = load()
            if value is None:
                d[kind].pop(key, None)
            else:
                d[kind][key] = value
            save(d)
        return self.send_json({'ok': True})

    def do_PUT(self):
        # PUT /api/store – nahradí celou evidenci (import ze souboru)
        if self.path != '/api/store':
            return self.send_json({'error': 'not found'}, 404)
        try:
            d = json.loads(self.rfile.read(int(self.headers.get('Content-Length', 0))))
            assert isinstance(d, dict)
        except (ValueError, AssertionError):
            return self.send_json({'error': 'bad request'}, 400)
        with lock:
            save({'items': d.get('items', {}), 'custom': d.get('custom', {}), 'meta': d.get('meta', {})})
        return self.send_json({'ok': True})


if __name__ == '__main__':
    srv = ThreadingHTTPServer(('0.0.0.0', PORT), Handler)
    print(f'Počítač: http://localhost:{PORT}/')
    print(f'Telefon (stejná Wi-Fi): http://{lan_ip()}:{PORT}/')
    srv.serve_forever()
