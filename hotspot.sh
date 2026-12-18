#!/usr/bin/env bash
# Otevřený Wi-Fi hotspot z tohoto počítače: po připojení telefon sám otevře stránku.
#   ./hotspot.sh start   – zapne hotspot (bez hesla) a spustí server stránky
#   ./hotspot.sh stop    – vypne hotspot, uklidí přesměrování a vrátí původní Wi-Fi
#   ./hotspot.sh status  – ukáže stav
#
# Jak se stránka otevře sama: telefon po připojení k Wi-Fi zkouší kontrolní adresy (Google, Apple,
# Microsoft). Hotspot je přesměruje na tento počítač a server odpoví přesměrováním na stránku,
# takže telefon ukáže okno „přihlásit se k síti“ se stránkou. Ostatní internet jde normálně (přes kabel).
# Nastavení sítě potřebuje sudo – skript se zeptá na heslo k počítači.
#
# Pozor: síť je bez hesla – připojit se může kdokoli v dosahu a uvidí stránku.
set -euo pipefail
cd "$(dirname "$0")"

CON=LEGO-hotspot
SSID=LEGO-dilky
PORT=8765
STATE="${XDG_CACHE_HOME:-$HOME/.cache}/lego-hotspot-predtim"
DNSCONF=/etc/NetworkManager/dnsmasq-shared.d/lego-portal.conf
IF=$(nmcli -t -f DEVICE,TYPE device | awk -F: '$2=="wifi"{print $1; exit}')
[ -n "$IF" ] || { echo "Nenašel jsem Wi-Fi kartu."; exit 1; }

# kontrolní adresy telefonů a počítačů → hotspot
PROBES=(connectivitycheck.gstatic.com connectivitycheck.android.com clients1.google.com clients3.google.com
  captive.apple.com www.appleiphonecell.com www.itools.info www.ibook.info www.airport.us www.thinkdifferent.us
  www.msftconnecttest.com www.msftncsi.com detectportal.firefox.com nmcheck.gnome.org connectivity-check.ubuntu.com)

redirect_rule() { # $1 = -A / -D
  sudo iptables -t nat "$1" PREROUTING -i "$IF" -p tcp --dport 80 -j REDIRECT --to-ports "$PORT"
}

case "${1:-}" in
start)
  nmcli -t -f NAME,DEVICE connection show --active | awk -F: -v d="$IF" -v c="$CON" '$2==d && $1!=c{print $1}' > "$STATE" || true
  echo "Nastavuji přesměrování (sudo)…"
  printf 'address=/%s/10.42.0.1\n' "${PROBES[@]}" | sudo tee "$DNSCONF" >/dev/null
  nmcli connection delete "$CON" >/dev/null 2>&1 || true
  nmcli connection add type wifi ifname "$IF" con-name "$CON" autoconnect no ssid "$SSID" \
    802-11-wireless.mode ap 802-11-wireless.band bg 802-11-wireless.channel 6 \
    ipv4.method shared ipv4.addresses 10.42.0.1/24 ipv6.method ignore >/dev/null
  nmcli connection up "$CON" >/dev/null
  redirect_rule -D 2>/dev/null || true
  redirect_rule -A
  echo
  echo "Hotspot běží: otevřená síť \"$SSID\" (bez hesla)."
  echo "Připoj telefon – stránka se otevře sama. Ručně: http://10.42.0.1:$PORT/"
  if command -v qrencode >/dev/null; then
    echo "Naskenuj telefonem pro připojení k Wi-Fi:"
    qrencode -t ansiutf8 "WIFI:T:nopass;S:$SSID;;"
  fi
  echo "Vypnutí: ./hotspot.sh stop    (server ukončíš Ctrl+C)"
  echo
  exec python3 server.py "$PORT"
  ;;
stop)
  nmcli connection down "$CON" >/dev/null 2>&1 || true
  if [ -f "$DNSCONF" ] || sudo iptables -t nat -C PREROUTING -i "$IF" -p tcp --dport 80 -j REDIRECT --to-ports "$PORT" 2>/dev/null; then
    echo "Uklízím přesměrování (sudo)…"
    sudo rm -f "$DNSCONF"
    redirect_rule -D 2>/dev/null || true
  fi
  PREV=$(cat "$STATE" 2>/dev/null || true)
  if [ -n "$PREV" ]; then
    echo "Vracím připojení k \"$PREV\"…"
    nmcli connection up "$PREV" >/dev/null && echo "Hotovo."
  else
    echo "Hotspot vypnut. Původní síť neznám, připoj se ručně."
  fi
  ;;
status)
  nmcli -t -f NAME,DEVICE connection show --active | grep -q "^$CON:" \
    && echo "Hotspot \"$SSID\" běží na $(nmcli -g IP4.ADDRESS device show "$IF" | head -1)" \
    || echo "Hotspot neběží."
  ;;
*)
  echo "Použití: $0 start | stop | status"; exit 1 ;;
esac
