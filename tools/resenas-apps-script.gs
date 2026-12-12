/**
 * Despensa Luna · Reseñas y pedidos de la página
 * Proyecto de Apps Script "Despensa Luna - Reseñas y pedidos" (app web, acceso: Cualquiera).
 * En la copia implementada, CLAVE tiene la clave real del panel; acá no se publica.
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
const CLAVE = 'PONÉ_ACÁ_TU_CLAVE'; // clave del panel de Fran (no la compartas)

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
  if (p.tipo === 'cancelar') return cancelarPedido(p);
  if (p.tipo === 'listar') return pedidosPanel(p.clave);
  if (p.tipo === 'responder') return responderPedido(p);
  if (p.tipo === 'resenas') return resenasPanel(p.clave);
  if (p.tipo === 'moderar') return moderarResena(p);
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

// ---- Panel privado de Fran: ver y cancelar pedidos (con clave) ----
function claveOk(clave) {
  const cache = CacheService.getScriptCache();
  const k = 'f' + Utilities.formatDate(new Date(), 'GMT', 'yyyyMMddHH');
  const fallos = Number(cache.get(k) || 0);
  if (fallos >= 20) return false; // freno si prueban claves
  if (String(clave || '') === CLAVE && CLAVE.indexOf('PONÉ') !== 0) return true;
  cache.put(k, String(fallos + 1), 3700);
  return false;
}
function pedidosPanel(clave) {
  if (!claveOk(clave)) return json({ ok: false, error: 'clave' });
  const sh = SpreadsheetApp.openById(PLANILLA).getSheetByName('Pedidos');
  if (sh.getLastRow() < 2) return json({ ok: true, pedidos: [] });
  const desde = Math.max(2, sh.getLastRow() - 199);
  const filas = sh.getRange(desde, 1, sh.getLastRow() - desde + 1, 13).getValues();
  const out = filas.map(r => ({
    fecha: r[0] instanceof Date ? Utilities.formatDate(r[0], ZONA, "yyyy-MM-dd'T'HH:mm") : String(r[0]),
    codigo: String(r[1]), nombre: String(r[2]), barrio: String(r[3]), dir: String(r[4]), pago: String(r[5]),
    productos: String(r[6]), total: Number(r[7]) || 0, envio: Number(r[8]) || 0, estado: String(r[10]), cancelar: String(r[11]), respuesta: String(r[12] || '')
  })).filter(x => x.codigo || x.nombre).reverse();
  return json({ ok: true, pedidos: out });
}
function responderPedido(p) {
  if (!claveOk(p.clave)) return json({ ok: false, error: 'clave' });
  const codigo = String(p.codigo || ''), r = String(p.respuesta || '');
  if (r !== 'aceptado' && r !== 'rechazado') return json({ ok: false });
  const sh = SpreadsheetApp.openById(PLANILLA).getSheetByName('Pedidos');
  if (!codigo || sh.getLastRow() < 2) return json({ ok: false });
  const cods = sh.getRange(2, 2, sh.getLastRow() - 1, 1).getValues();
  const i = cods.findIndex(x => String(x[0]) === codigo);
  if (i < 0) return json({ ok: false });
  sh.getRange(i + 2, 13).setValue(r);
  if (r === 'rechazado') sh.getRange(i + 2, 12).setValue('sí'); // se devuelve el stock
  return json({ ok: true });
}
function resenasPanel(clave) {
  if (!claveOk(clave)) return json({ ok: false, error: 'clave' });
  const sh = SpreadsheetApp.openById(PLANILLA).getSheetByName(HOJA);
  if (sh.getLastRow() < 2) return json({ ok: true, resenas: [] });
  const filas = sh.getRange(2, 1, sh.getLastRow() - 1, 6).getValues();
  const out = filas.map((r, i) => ({
    fila: i + 2, fecha: r[0] instanceof Date ? Utilities.formatDate(r[0], ZONA, "yyyy-MM-dd'T'HH:mm") : String(r[0]),
    nombre: String(r[1]), barrio: String(r[2]), estrellas: Number(r[3]) || 0, texto: String(r[4]), publicar: String(r[5])
  })).filter(x => x.nombre || x.texto).reverse();
  return json({ ok: true, resenas: out });
}
function moderarResena(p) {
  if (!claveOk(p.clave)) return json({ ok: false, error: 'clave' });
  const fila = parseInt(p.fila, 10), v = String(p.publicar || '');
  if (!(fila >= 2) || (v !== 'sí' && v !== 'no')) return json({ ok: false });
  const sh = SpreadsheetApp.openById(PLANILLA).getSheetByName(HOJA);
  if (fila > sh.getLastRow() || String(sh.getRange(fila, 2).getValue()) !== String(p.nombre || '')) return json({ ok: false, error: 'cambio' });
  sh.getRange(fila, 6).setValue(v);
  return json({ ok: true });
}
function cancelarPedido(p) {
  if (!claveOk(p.clave)) return json({ ok: false, error: 'clave' });
  const codigo = String(p.codigo || '');
  const sh = SpreadsheetApp.openById(PLANILLA).getSheetByName('Pedidos');
  if (!codigo || sh.getLastRow() < 2) return json({ ok: false });
  const cods = sh.getRange(2, 2, sh.getLastRow() - 1, 1).getValues();
  const i = cods.findIndex(r => String(r[0]) === codigo);
  if (i < 0) return json({ ok: false });
  sh.getRange(i + 2, 12).setValue('sí');
  return json({ ok: true });
}

function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
