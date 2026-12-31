"""Abre el Globo en esta PC: python servidor.py  (Ctrl+C para cerrar)"""
import threading, webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class Pagina(SimpleHTTPRequestHandler):
    # Windows a veces tiene mal el tipo de estos archivos y el navegador los rechaza.
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      ".js": "text/javascript", ".wasm": "application/wasm"}

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def log_message(self, *_):
        pass


class Servidor(ThreadingHTTPServer):
    allow_reuse_address = False  # en Windows permitiría dos programas en el mismo puerto


carpeta = partial(Pagina, directory=Path(__file__).parent)
for puerto in range(8010, 8020):
    try:
        servidor = Servidor(("127.0.0.1", puerto), carpeta)  # solo esta PC
        break
    except OSError:
        continue
else:
    raise SystemExit("No hay un puerto libre entre 8010 y 8019.")
url = f"http://localhost:{puerto}"
print(f"Globo abierto en {url}\nDeja esta ventana abierta. Ctrl+C para cerrar.")
threading.Timer(1, webbrowser.open, [url]).start()
try:
    servidor.serve_forever()
except KeyboardInterrupt:
    pass
