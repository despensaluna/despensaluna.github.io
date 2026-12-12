/**
 * Despensa Luna · Reseñas y pedidos de la página
 * Pegá TODO este código en la planilla "Reseñas Despensa Luna":
 *   Extensiones → Apps Script → borrá lo que haya → pegá esto → Guardar.
 * Después: Implementar → Nueva implementación → Tipo: App web
 *   Ejecutar como: Yo · Quién tiene acceso: Cualquier persona → Implementar.
 * Copiá la URL que termina en /exec y pasásela a Claude.
 *
 * Cómo funciona:
 *  - Cuando un cliente deja una reseña en la página, se agrega una fila acá
 *    con la columna "¿Publicar?" vacía.
 *  - Solo se muestran en la página las filas donde "¿Publicar?" dice "sí".
 *  - Cuando un cliente toca "Enviar pedido", el pedido se anota en la hoja
 *    "Pedidos" con Estado "nuevo". La tarea automática lo descuenta del stock
 *    y cambia el Estado a "cargado". Si un pedido no se hace, poné "sí" en
 *    "¿Cancelar?" y la tarea devuelve el stock.
 */
const PLANILLA = '1FU9j9W_F8CUqegbikUK7x6n1pTjOsafXDk7GD5R_6DU';
const HOJA = 'Reseñas';
const ZONA = 'America/Argentina/Buenos_Aires';

// La página pide las reseñas aprobadas
function doGet() {
  const sh = SpreadsheetApp.openById(PLANILLA).getSheetByName(HOJA);
  const filas = sh.getDataRange().getValues().slice(1);
  const aprobada = v => String(v).trim().toLowerCase().replace('í', 'i') === 'si';
  const out = filas
    .filter(r => aprobada(r[5]) && r[1] && r[4])
    .map(r => ({
      fecha: r[0] instanceof Date ? Utilities.formatDate(r[0], ZONA, 'yyyy-MM-dd') : String(r[0]).slice(0, 10),
      nombre: String(r[1]),
      barrio: String(r[2]),
      estrellas: Math.max(1, Math.min(5, Number(r[3]) || 5)),
      texto: String(r[4])
    }))
    .reverse(); // las más nuevas primero
  return json(out);
}

// La página manda una reseña nueva
function doPost(e) {
  const p = (e && e.parameter) || {};
  if (p.web) return json({ ok: true }); // campo trampa para robots
  const limpiar = (s, n) => {
    let t = String(s || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
    if (/^[=+\-@]/.test(t)) t = "'" + t; // que la planilla no lo tome como fórmula
    return t;
  };
  if (p.tipo === 'pedido') return pedido(p, limpiar);
  const nombre = limpiar(p.nombre, 40), barrio = limpiar(p.barrio, 40), texto = limpiar(p.texto, 400);
  const estrellas = parseInt(p.estrellas, 10);
  if (!nombre || !(estrellas >= 1 && estrellas <= 5)) return json({ ok: false });

  // freno anti-spam: como mucho 30 reseñas por hora
  const cache = CacheService.getScriptCache();
  const clave = 'n' + Utilities.formatDate(new Date(), 'GMT', 'yyyyMMddHH');
  const n = Number(cache.get(clave) || 0);
  if (n >= 30) return json({ ok: false });
  cache.put(clave, String(n + 1), 3700);

  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    SpreadsheetApp.openById(PLANILLA).getSheetByName(HOJA).appendRow([new Date(), nombre, barrio, estrellas, texto, '']);
  } finally { lock.releaseLock(); }
  return json({ ok: true });
}

// La página manda un pedido
function pedido(p, limpiar) {
  let items;
  try { items = JSON.parse(p.detalle || '[]'); } catch (err) { return json({ ok: false }); }
  if (!Array.isArray(items) || !items.length || items.length > 60) return json({ ok: false });
  items = items.map(x => ({ id: String(x.id || '').replace(/[^a-z0-9-]/gi, '').slice(0, 60), n: Number(x.n) || 0, sub: Math.round(Number(x.sub) || 0), peso: !!x.peso }))
    .filter(x => x.id && x.n > 0 && x.n <= 100000);
  if (!items.length) return json({ ok: false });
  const codigo = limpiar(p.codigo, 12);
  // freno anti-spam: como mucho 40 pedidos por hora
  const cache = CacheService.getScriptCache();
  const clave = 'p' + Utilities.formatDate(new Date(), 'GMT', 'yyyyMMddHH');
  const n = Number(cache.get(clave) || 0);
  if (n >= 40) return json({ ok: false });
  cache.put(clave, String(n + 1), 3700);
  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    const sh = SpreadsheetApp.openById(PLANILLA).getSheetByName('Pedidos');
    if (codigo && sh.getLastRow() > 1 && sh.getRange(2, 2, sh.getLastRow() - 1, 1).getValues().some(r => r[0] === codigo)) return json({ ok: true }); // ya estaba
    sh.appendRow([new Date(), codigo, limpiar(p.nombre, 60), limpiar(p.barrio, 60), limpiar(p.dir, 120), limpiar(p.pago, 40),
      limpiar(p.productos, 2000), Math.round(Number(p.total) || 0), Math.round(Number(p.envio) || 0), JSON.stringify(items), 'nuevo', '']);
  } finally { lock.releaseLock(); }
  return json({ ok: true });
}

function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
