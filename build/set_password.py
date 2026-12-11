#!/usr/bin/env python3
"""Nastaví heslo pro vstup na stránku (uloží jen jeho SHA-256 do config.js).

Použití:  python3 build/set_password.py         – zeptá se na nové heslo
          python3 build/set_password.py --off   – heslo zruší

Pozor: je to jen jednoduchá zábrana pro náhodné návštěvníky. Soubory stránky
(na GitHub Pages veřejné) jde stáhnout i bez hesla.
"""
import getpass, hashlib, os, re, sys

SALT = 'lego-organizace:'
CONFIG = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'config.js')

if '--off' in sys.argv:
    value = 'null'
else:
    pw = getpass.getpass('Nové heslo: ')
    if len(pw) < 4:
        sys.exit('Heslo musí mít aspoň 4 znaky.')
    if getpass.getpass('Heslo znovu: ') != pw:
        sys.exit('Hesla se neshodují.')
    value = "'" + hashlib.sha256((SALT + pw).encode()).hexdigest() + "'"

text = open(CONFIG, encoding='utf-8').read()
text = re.sub(r'passwordHash:\s*(null|\'[0-9a-f]*\')', 'passwordHash: ' + value, text)
open(CONFIG, 'w', encoding='utf-8').write(text)
print('Heslo zrušeno.' if value == 'null' else 'Heslo nastaveno. Po nahrání na GitHub se změna projeví všem.')
