# LEGO Organizace dílků

Webová stránka (navržená hlavně pro telefon) pro evidenci LEGO dílků: hledání, 3D náhled každého dílku,
počty podle vlastněných sad, krabičky se seznamem obsahu, QR štítky 30 × 20 mm a rozpoznání dílku z fotky.

**Sady v katalogu:** LEGO Education EV3 Core Set 45544, EV3 Expansion Set 45560, Mindstorms EV3 31313
a soutěžní sady FIRST LEGO League Challenge 2021–2025 (CARGO CONNECT 45816, SUPERPOWERED 45820,
MASTERPIECE 45823, SUBMERGED 45826, UNEARTHED 45829). K tomu katalog ~800 dalších Technic dílků.

## Spuštění

### GitHub Pages (doporučeno pro telefon)
1. Nahraj obsah složky do repozitáře na GitHubu.
2. *Settings → Pages → Deploy from a branch → `main` / root*.
3. Stránka poběží na `https://<uživatel>.github.io/<repozitář>/`. Díky HTTPS funguje i živá kamera
   a sdílení štítku rovnou do aplikace Katasymbol.

Evidence (počty, krabičky, poznámky) se na GitHub Pages ukládá v prohlížeči daného zařízení.
Mezi zařízeními ji přeneseš přes *⋯ → Export / Import*.

### Sdílená evidence (soukromý GitHub repozitář)
Evidence (počty, krabice, poznámky, vlastněné sady) se ukládá jako `evidence.json` do druhého, **soukromého**
repozitáře. Každé zařízení se připojí tokenem, data nejsou veřejná.

1. Na GitHubu založ soukromý repozitář, např. `lego-data` (stačí prázdný).
2. *Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token*:
   *Repository access: Only select repositories → `lego-data`*, *Permissions → Contents: Read and write*.
3. Na stránce *⋯ → Sdílená evidence* zadej `tvuj-ucet/lego-data` a token a dej *Připojit*.
   Evidence z tohoto zařízení se nahraje (pokud je repozitář prázdný).
4. Do telefonu: *⋯ → Přenést do telefonu* a naskenuj QR kód.

Změny se ukládají po pár sekundách; při souběžných úpravách z více zařízení se slučují po jednotlivých dílcích.
Název repozitáře lze předvyplnit v `config.js` (`dataRepo`).

### Heslo
```bash
python3 build/set_password.py        # nastaví heslo (uloží se jen jeho hash do config.js)
python3 build/set_password.py --off  # heslo zruší
```
Je to jednoduchá zábrana proti náhodným návštěvníkům, ne zabezpečení: soubory na GitHub Pages jsou veřejné.
Zařízení si přihlášení pamatuje, odhlásit se jde v *⋯*.

### Doma na počítači (sdílená evidence pro PC i telefon)
```bash
./spustit.sh
```
Spustí `server.py` na portu 8765. Evidence se ukládá do `evidence.json` a telefon ve stejné Wi-Fi
ji vidí na adrese, kterou server vypíše. QR kódy na štítcích pak vedou na tuto adresu.

### Hotspot z počítače (telefon se připojí a stránka se otevře sama)
```bash
./hotspot.sh start
```
Vytvoří **otevřenou** Wi-Fi síť `LEGO-dilky` (bez hesla, 2,4 GHz) a spustí server. Po připojení telefon sám
otevře okno se stránkou (jako přihlášení v hotelové Wi-Fi). V okně klepni na *Pokračovat v prohlížeči* a otevři
`http://10.42.0.1:8765/` v Chrome/Safari – tam funguje kamera i instalace aplikace.
Skript potřebuje sudo (přesměrování kontrolních adres telefonu). Internet má počítač i telefon přes kabel.
Síť je bez hesla – připojit se může kdokoli v dosahu. `./hotspot.sh stop` vše vypne a vrátí původní Wi-Fi.

## Aplikace v telefonu a offline
Na GitHub Pages jde stránku nainstalovat jako aplikaci (*⋯ → Nainstalovat aplikaci*, na iPhonu
*Sdílet → Přidat na plochu*). Funguje pak i bez internetu: dílky, evidence, krabičky a štítky.
3D modely se ukládají, jak je prohlížíš, nebo všechny najednou tlačítkem *Stáhnout 3D modely pro offline* (~30 MB).
Rozpoznávání dílků potřebuje internet.

## Krabice, přihrádky a třídění
Místo dílku má dvě úrovně: **krabice** (kufr, přepravka) a **přihrádka**. Štítek jde vytisknout pro obojí;
QR kód otevře obsah. *Krabice → Návrh třídění* rozdělí dílky, které ještě nemají místo, podle osvědčeného
schématu (kufr na osy a průchodky, kufr na kolíky po barvách/typech, spojky, přepravky na nosníky, rámy, panely, kola).
U každého dílku i u rozpoznaného dílku stránka ukáže, **kam s ním**: kde už leží, kde leží stejný dílek v jiné barvě,
nebo kam patří podle návrhu.

## Obsah přihrádky
V okně *Rozpoznat → Obsah přihrádky* vyfoť plnou přihrádku shora. Fotka se rozřeže na výřezy, každý se rozpozná
a výsledky se sečtou – vyjde seznam dílků v přihrádce seřazený podle četnosti. Jedním tlačítkem se uloží jako obsah
zvolené přihrádky (u tvaru se standardně berou všechny barvy, které máš).

## Hromadné rozpoznání
V okně *Rozpoznat* přepni na *Více dílků najednou*, rozlož dílky na světlý jednobarevný podklad tak, aby se
nedotýkaly, a vyfoť shora. Stránka dílky na fotce najde, každý rozpozná zvlášť a všechny je jedním tlačítkem
přidá do evidence – volitelně rovnou do zvolené krabičky.

## Štítky (Katasymbol T50M Pro)
Štítek se generuje jako černobílé PNG 240 × 160 px = přesně 30 × 20 mm při 203 dpi.
V aplikaci Katasymbol vlož obrázek na štítek 30 × 20 mm. QR kód otevře obsah krabičky nebo detail dílku.

## Rozpoznání dílku
Fotka se pošle službě [Brickognize](https://brickognize.com), která vrátí nejpravděpodobnější dílky a odhad barvy.
Stránka podle barvy rovnou vybere správnou barevnou variantu dílku a dílky, které máš ve sbírce, posune výš.
Při nejistém výsledku přidej *pohled z jiné strany* – víc fotek téhož dílku zvyšuje přesnost.

## Hlídání minima a nákupy
U dílku nastav *Minimum*. Dílky pod minimem mají červený odznak a jsou ve filtru *Doobjednat*.
V *⋯ → Nákupy* se stáhne BrickLink Wanted List (XML, jde nahrát na BrickLink) nebo tabulka CSV.

## Úprava dat
Inventáře sad jsou v `build/sets/*.json`. Po změně spusť:
```bash
python3 build/build.py
```
Skript si stáhne knihovnu [LDraw](https://library.ldraw.org) (~140 MB, do `build/.cache`), zkopíruje
3D modely potřebných dílků do `ldraw/parts` a vygeneruje `data/parts.js`.

## Zdroje a licence
- 3D modely: knihovna LDraw, licence CC BY 4.0 (viz `ldraw/LDConfig.ldr` a [ldraw.org](https://www.ldraw.org)).
- Inventáře sad: [Brickset](https://brickset.com) (data LEGO). Obrázky dílků: [Rebrickable](https://rebrickable.com).
- 3D zobrazení: [three.js](https://threejs.org) (MIT), QR kódy: qrcode-generator (MIT).
- LEGO® je ochranná známka skupiny LEGO, která tento projekt nesponzoruje ani neschvaluje.
