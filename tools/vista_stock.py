#!/usr/bin/env python3
"""Le da más vista en la página a lo que hay mucho y se vende poco (excluye helados).

Uso:  python3 tools/vista_stock.py productos.json ventas.json
  productos.json: lista [{id, data:{stock, vendidos, costo, precio, cat, peso, libre}}] de la app de stock.
  ventas.json:    lista [{data:{fecha, items:[{id, n}]}}] de la app de stock.

Qué hace (solo visibilidad, nunca toca precios ni promos):
- Elige hasta config.vista.max productos "parados": stock >= 4, poca rotación
  (vendidos / (vendidos + stock) <= 0.35) y como mucho 1 unidad vendida por la página en 10 días.
  Ordena por plata inmovilizada (stock x costo). Siempre suma los de config.vista.fijos que tengan stock >= 3.
- Los marca destacado + destacadoPrimero + autoVista. A los que había marcado antes y ya no
  califican les saca esas marcas. No toca los destacados que puso Fran a mano (sin autoVista).
- Imprime el resumen y sugerencias de promo para que Fran decida (no las aplica).
"""
import json, sys, datetime

prods = {r['id']: r['data'] for r in json.load(open(sys.argv[1]))}
ventas = [r['data'] for r in json.load(open(sys.argv[2]))]
d = json.load(open('data.json'))
cfg = d['config'].setdefault('vista', {})
fijos = cfg.get('fijos', []); sin_oferta = set(cfg.get('sinOferta', [])) | set(cfg.get('noSugerir', [])); maximo = cfg.get('max', 6)
AR = datetime.timezone(datetime.timedelta(hours=-3))
hoy = datetime.datetime.now(AR)
web10 = {}
for v in ventas:
    try: f = datetime.datetime.fromisoformat(v['fecha'])
    except Exception: continue
    if (hoy - f).days <= 10:
        for it in v.get('items', []): web10[it['id']] = web10.get(it['id'], 0) + (it.get('n') or 0)

def promo_activa(p):
    pr = p.get('promo')
    return bool(pr) and (not pr.get('hasta') or pr['hasta'] >= hoy.strftime('%Y-%m-%d'))

cands = []
for p in d['productos']:
    a = prods.get(p['id'])
    if not a or p.get('c') == 'helados' or p.get('agotado') or p.get('soloCombo'): continue
    if a.get('peso') or a.get('libre') or a.get('cat') == 'cigarrillos': continue
    st, vd = a.get('stock') or 0, a.get('vendidos') or 0
    if st < 4: continue
    rot = vd / (vd + st)
    if rot > 0.35 or web10.get(p['id'], 0) > 1: continue
    cands.append((st * (a.get('costo') or p['precio'] * 0.6), p['id']))
elegidos = [i for i in fijos if (prods.get(i, {}).get('stock') or 0) >= 3]
for _, i in sorted(cands, reverse=True):
    if len(elegidos) >= maximo + len([f for f in fijos if f in elegidos]): break
    if i not in elegidos: elegidos.append(i)

P = {p['id']: p for p in d['productos']}
sacados = []
for p in d['productos']:
    if p.get('autoVista') and p['id'] not in elegidos:
        p['destacado'] = False; p.pop('destacadoPrimero', None); p.pop('autoVista', None); sacados.append(p['n'])
nuevos = []
for i in elegidos:
    p = P[i]
    if p.get('destacado') and not p.get('autoVista'): continue  # destacado a mano por Fran
    if not p.get('autoVista'): nuevos.append(p['n'])
    p['destacado'] = True; p['destacadoPrimero'] = True; p['autoVista'] = True

# "Nuevo" dura config.vista.diasNuevo días desde la fecha de ingreso (campo ingreso AAAA-MM-DD)
dias = cfg.get('diasNuevo', 14); vencidos = []
for p in d['productos']:
    if p.get('nuevo') and p.get('ingreso'):
        try: edad = (hoy.date() - datetime.date.fromisoformat(p['ingreso'])).days
        except Exception: continue
        if edad > dias: p['nuevo'] = False; vencidos.append(p['n'])
json.dump(d, open('data.json', 'w'), ensure_ascii=False, indent=1)
fmt = lambda n: '$' + f"{int(n):,}".replace(',', '.')
print('Con más vista ahora:')
for i in elegidos:
    a, p = prods[i], P[i]
    print(f"  {p['n']}: stock {a.get('stock')}, vendidos {a.get('vendidos', 0)}" + (' (oferta activa)' if promo_activa(p) else ''))
print('Nuevos en destacados:', ', '.join(nuevos) or 'ninguno')
print('Salieron de destacados:', ', '.join(sacados) or 'ninguno')
print('Dejaron de ser "nuevo":', ', '.join(vencidos) or 'ninguno')
print('Sugerencias de promo (NO aplicadas, las decide Fran):')
hay = False
for i in elegidos:
    a, p = prods[i], P[i]
    if promo_activa(p) or i in sin_oferta or not a.get('costo'): continue
    c, pr = a['costo'], p['precio']
    uno = max(int(pr * 0.9 // 100 * 100), int(-(-c * 1.3 // 100) * 100))
    paso = 500 if 2 * pr >= 5000 else 100
    dos = max(int(2 * pr * 0.85 // paso * paso), int(-(-2 * c * 1.3 // paso) * paso))
    if uno < pr: hay = True; print(f"  {p['n']} (hoy {fmt(pr)}, te sale {fmt(c)}): a {fmt(uno)} o 2 por {fmt(dos)}")
if not hay: print('  ninguna')
