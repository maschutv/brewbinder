"""Lädt für die Kartenerkennung die kleinen Vorschaubilder aller gedruckten Karten (rund 1 GB, etwa 10 Minuten) und behält je
Druck nur 32x44 Farbzellen. Danach: node tools/scandaten.js <ordner>

    python tools/scandaten.py <drucke.json aus den Kartendaten> <arbeitsordner>

Braucht numpy und Pillow. Lässt sich abbrechen und fortsetzen. Nötig vor einer Veröffentlichung, wenn neue Sets erschienen sind.
"""
import http.client
import io
import json
import os
import queue
import sys
import threading
import time

import numpy as np
from PIL import Image

drucke, ordner = sys.argv[1:3]
os.makedirs(ordner, exist_ok=True)
pfad = lambda name: os.path.join(ordner, name)
with open(drucke, encoding='utf8') as f:
    ids = [d[0] for d in json.load(f)['drucke'] if d[10]]
if os.path.exists(pfad('ids.json')) and json.load(open(pfad('ids.json'))) != ids:
    sys.exit('Im Arbeitsordner liegen Daten zu einem anderen Kartenstand. Bitte einen leeren Ordner nehmen.')
json.dump(ids, open(pfad('ids.json'), 'w'))
feld = lambda name, form: np.memmap(pfad(name), np.uint8, 'r+' if os.path.exists(pfad(name)) else 'w+', shape=form)
zellen, da = feld('zellen.bin', (len(ids), 44, 32, 3)), feld('da.bin', (len(ids),))
offen = queue.Queue()
for i in range(len(ids)):
    if da[i] == 0:
        offen.put(i)
fehler = []


def arbeite():
    c = None
    while True:
        try:
            i = offen.get_nowait()
        except queue.Empty:
            return
        for versuch in range(4):
            try:
                c = c or http.client.HTTPSConnection('cards.scryfall.io', timeout=30)
                c.request('GET', f'/thumb/front/{ids[i][0]}/{ids[i][1]}/{ids[i]}.webp', headers={'User-Agent': 'Brewbinder-Scandaten/1.0', 'Accept': 'image/*'})
                a = c.getresponse()
                daten = a.read()
                if a.status == 404:
                    da[i] = 2
                    break
                if a.status != 200:
                    raise OSError(a.status)
                zellen[i] = np.asarray(Image.open(io.BytesIO(daten)).convert('RGB').resize((32, 44), Image.BOX))
                da[i] = 1
                break
            except Exception as f:
                c = None
                time.sleep(1.5 * (versuch + 1))
                if versuch == 3:
                    fehler.append((ids[i], repr(f)))


faeden = [threading.Thread(target=arbeite, daemon=True) for _ in range(6)]
for t in faeden:
    t.start()
while any(t.is_alive() for t in faeden):
    time.sleep(5)
    print('offen:', offen.qsize(), 'Fehler:', len(fehler), flush=True)
zellen.flush()
da.flush()
print('fertig:', int((da == 1).sum()), 'ohne Bild:', int((da == 2).sum()), 'Fehler:', fehler[:5])
