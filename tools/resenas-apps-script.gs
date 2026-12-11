/**
 * Despensa Luna · Reseñas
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
 */
const HOJA = 'Reseñas';
const ZONA = 'America/Argentina/Buenos_Aires';

// La página pide las reseñas aprobadas
function doGet() {
  const sh = SpreadsheetApp.getActive().getSheetByName(HOJA);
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
    SpreadsheetApp.getActive().getSheetByName(HOJA).appendRow([new Date(), nombre, barrio, estrellas, texto, '']);
  } finally { lock.releaseLock(); }
  return json({ ok: true });
}

function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
