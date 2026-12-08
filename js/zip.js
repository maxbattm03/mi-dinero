// ZIP mínimo sin dependencias: escribe sin comprimir (las fotos ya vienen comprimidas)
// y lee archivos guardados o comprimidos con deflate.

const TABLA = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = TABLA[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const te = new TextEncoder();

function fechaDos(d) {
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2);
  const date = ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  return { time, date };
}

export function unir(partes) {
  const total = partes.reduce((t, p) => t + p.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of partes) { out.set(p, o); o += p.length; }
  return out;
}

/** archivos: [{ nombre, datos: Uint8Array | string }] → Uint8Array con el ZIP. */
export function crearZip(archivos, fecha = new Date()) {
  const partes = [], central = [];
  let offset = 0;
  const { time, date } = fechaDos(fecha);
  for (const a of archivos) {
    const nombre = te.encode(a.nombre);
    const datos = a.datos instanceof Uint8Array ? a.datos : te.encode(String(a.datos));
    const crc = crc32(datos);

    const local = new Uint8Array(30 + nombre.length);
    const v = new DataView(local.buffer);
    v.setUint32(0, 0x04034b50, true);
    v.setUint16(4, 20, true);
    v.setUint16(6, 0x0800, true); // nombres en UTF-8
    v.setUint16(8, 0, true); // sin compresión
    v.setUint16(10, time, true);
    v.setUint16(12, date, true);
    v.setUint32(14, crc, true);
    v.setUint32(18, datos.length, true);
    v.setUint32(22, datos.length, true);
    v.setUint16(26, nombre.length, true);
    v.setUint16(28, 0, true);
    local.set(nombre, 30);
    partes.push(local, datos);

    const cd = new Uint8Array(46 + nombre.length);
    const w = new DataView(cd.buffer);
    w.setUint32(0, 0x02014b50, true);
    w.setUint16(4, 20, true);
    w.setUint16(6, 20, true);
    w.setUint16(8, 0x0800, true);
    w.setUint16(10, 0, true);
    w.setUint16(12, time, true);
    w.setUint16(14, date, true);
    w.setUint32(16, crc, true);
    w.setUint32(20, datos.length, true);
    w.setUint32(24, datos.length, true);
    w.setUint16(28, nombre.length, true);
    w.setUint32(42, offset, true);
    cd.set(nombre, 46);
    central.push(cd);

    offset += local.length + datos.length;
  }
  const tamCentral = central.reduce((t, x) => t + x.length, 0);
  const fin = new Uint8Array(22);
  const f = new DataView(fin.buffer);
  f.setUint32(0, 0x06054b50, true);
  f.setUint16(8, archivos.length, true);
  f.setUint16(10, archivos.length, true);
  f.setUint32(12, tamCentral, true);
  f.setUint32(16, offset, true);
  return unir([...partes, ...central, fin]);
}

async function inflar(raw) {
  const flujo = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(flujo).arrayBuffer());
}

/** Uint8Array con un ZIP → Map(nombre → Uint8Array). */
export async function leerZip(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let fin = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (v.getUint32(i, true) === 0x06054b50) { fin = i; break; }
  }
  if (fin < 0) throw new Error('El archivo no es un ZIP válido.');
  const n = v.getUint16(fin + 10, true);
  let p = v.getUint32(fin + 16, true);
  const td = new TextDecoder();
  const out = new Map();
  for (let k = 0; k < n; k++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error('El ZIP está dañado.');
    const metodo = v.getUint16(p + 10, true);
    const crc = v.getUint32(p + 16, true);
    const tam = v.getUint32(p + 20, true);
    const ln = v.getUint16(p + 28, true), le = v.getUint16(p + 30, true), lc = v.getUint16(p + 32, true);
    const lo = v.getUint32(p + 42, true);
    const nombre = td.decode(bytes.subarray(p + 46, p + 46 + ln));
    p += 46 + ln + le + lc;
    if (nombre.endsWith('/')) continue;
    const ini = lo + 30 + v.getUint16(lo + 26, true) + v.getUint16(lo + 28, true);
    const raw = bytes.subarray(ini, ini + tam);
    let datos;
    if (metodo === 0) datos = raw.slice();
    else if (metodo === 8) datos = await inflar(raw);
    else throw new Error('El ZIP usa una compresión que no se puede leer.');
    if (crc32(datos) !== crc) throw new Error(`El archivo «${nombre}» del ZIP está dañado.`);
    out.set(nombre, datos);
  }
  return out;
}
