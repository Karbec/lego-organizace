#!/usr/bin/env bash
# Spustí stránku na http://localhost:8765 (i pro telefon ve stejné Wi-Fi)
cd "$(dirname "$0")"
(sleep 1; xdg-open http://localhost:8765/ >/dev/null 2>&1) &
python3 server.py 8765
