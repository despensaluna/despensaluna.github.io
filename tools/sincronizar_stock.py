#!/usr/bin/env python3
"""Sincroniza precios y stock de la tienda (data.json) con la app de stock.

Uso:  python3 tools/sincronizar_stock.py stock.csv [--con-stock]
      Por defecto solo copia PRECIOS. Con --con-stock también marca agotados según el stock
      (Fran dejó de cargar el stock en la app, así que no se usa).
stock.csv: columnas id,precio,stock (una fila por producto de la app de stock).

- Copia el precio de la app de stock al producto con el mismo id.
- Marca agotado = true cuando stock <= 0 (y false cuando vuelve a haber).
- No toca fotos, nombres, combos ni promos. No crea ni borra productos.
- Imprime un resumen de los cambios.
"""
import csv, json, sys, datetime
src = sys.argv[1]
con_stock = '--con-stock' in sys.argv[2:]
d = json.load(open('data.json'))
st = {}
for r in csv.DictReader(open(src)):
    try: st[r['id'].strip()] = (float(r['precio']), float(r['stock']))
    except (ValueError, KeyError): pass
cambios, agot, vuelve, sin_dato = [], [], [], []
for p in d['productos']:
    if p['id'] not in st: sin_dato.append(p['id']); continue
    precio, stock = st[p['id']]
    precio = int(round(precio))
    if precio > 0 and precio != p['precio']:
        cambios.append(f"{p['n']}: ${p['precio']:,} -> ${precio:,}".replace(',', '.')); p['precio'] = precio
        if p.get('promo') and p['promo'].get('precio', 0) >= precio: p['promo'] = None
    if not con_stock: continue
    nuevo_ag = stock <= 0
    if nuevo_ag != bool(p.get('agotado')):
        (agot if nuevo_ag else vuelve).append(p['n']); p['agotado'] = nuevo_ag
d['config']['stockSincronizado'] = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=-3))).strftime('%Y-%m-%d %H:%M')
json.dump(d, open('data.json', 'w'), ensure_ascii=False, indent=1)
print(f"Precios cambiados ({len(cambios)}):", *cambios, sep="\n  ")
print(f"Sin stock ahora ({len(agot)}):", *agot, sep="\n  ")
print(f"Volvieron a tener stock ({len(vuelve)}):", *vuelve, sep="\n  ")
print(f"Productos de la tienda que no están en la app de stock ({len(sin_dato)}):", *sin_dato, sep="\n  ")
