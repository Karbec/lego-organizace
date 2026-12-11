#!/usr/bin/env bash
# Wi-Fi hotspot z tohoto počítače pro test stránky na telefonu.
#   ./hotspot.sh start   – zapne hotspot (zeptá se na heslo) a spustí server stránky
#   ./hotspot.sh stop    – vypne hotspot a vrátí původní Wi-Fi
#   ./hotspot.sh status  – ukáže stav
#
# Pozor: Wi-Fi karta neumí současně hotspot a připojení k 5GHz síti, takže po dobu hotspotu
# počítač nemá internet přes Wi-Fi (rozpoznávání dílků přes Brickognize nepůjde, zbytek ano).
set -euo pipefail
cd "$(dirname "$0")"

CON=LEGO-hotspot
SSID=LEGO-dilky
PORT=8765
STATE="${XDG_CACHE_HOME:-$HOME/.cache}/lego-hotspot-predtim"
IF=$(nmcli -t -f DEVICE,TYPE device | awk -F: '$2=="wifi"{print $1; exit}')
[ -n "$IF" ] || { echo "Nenašel jsem Wi-Fi kartu."; exit 1; }

case "${1:-}" in
start)
  # zapamatuj si, k jaké síti byl počítač připojený
  nmcli -t -f NAME,DEVICE connection show --active | awk -F: -v d="$IF" '$2==d && $1!="'"$CON"'"{print $1}' > "$STATE" || true
  read -rsp "Heslo pro hotspot (aspoň 8 znaků): " PW; echo
  [ ${#PW} -ge 8 ] || { echo "Heslo musí mít aspoň 8 znaků."; exit 1; }
  nmcli connection delete "$CON" >/dev/null 2>&1 || true
  nmcli connection add type wifi ifname "$IF" con-name "$CON" autoconnect no ssid "$SSID" \
    802-11-wireless.mode ap 802-11-wireless.band bg 802-11-wireless.channel 6 \
    ipv4.method shared ipv6.method ignore \
    wifi-sec.key-mgmt wpa-psk wifi-sec.proto rsn wifi-sec.pairwise ccmp wifi-sec.group ccmp \
    wifi-sec.psk "$PW" >/dev/null
  nmcli connection up "$CON" >/dev/null
  IP=$(nmcli -g IP4.ADDRESS device show "$IF" | head -1 | cut -d/ -f1)
  echo
  echo "Hotspot běží: síť \"$SSID\", adresa stránky http://$IP:$PORT/"
  if command -v qrencode >/dev/null; then
    echo "Naskenuj telefonem pro připojení k Wi-Fi:"
    qrencode -t ansiutf8 "WIFI:T:WPA;S:$SSID;P:$PW;;"
  fi
  unset PW
  echo "Vypnutí: ./hotspot.sh stop    (server ukončíš Ctrl+C)"
  echo
  exec python3 server.py "$PORT"
  ;;
stop)
  nmcli connection down "$CON" >/dev/null 2>&1 || true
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
