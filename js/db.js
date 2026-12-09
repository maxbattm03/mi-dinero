// Almacenamiento local en IndexedDB. Todo vive solo en este teléfono.
const NOMBRE = 'mi-dinero';
const VERSION = 5; // 2: tienda «viajes»; 3: tienda «cuentas»; 4: tienda «inversiones»; 5: tienda «fijos»
export const TIENDAS = ['categorias', 'movimientos', 'ventas', 'deudas', 'viajes', 'cuentas', 'inversiones', 'fijos', 'fotos', 'ajustes'];

let promesa = null;

function abrir() {
  promesa ??= new Promise((resolver, rechazar) => {
    const r = indexedDB.open(NOMBRE, VERSION);
    r.onupgradeneeded = () => {
      const db = r.result;
      for (const t of TIENDAS) {
        if (!db.objectStoreNames.contains(t)) db.createObjectStore(t, { keyPath: t === 'ajustes' ? 'clave' : 'id' });
      }
    };
    r.onsuccess = () => {
      const db = r.result;
      db.onversionchange = () => db.close();
      resolver(db);
    };
    r.onerror = () => rechazar(r.error);
    r.onblocked = () => rechazar(new Error('Cierra otras pestañas de la app e inténtalo de nuevo.'));
  });
  return promesa;
}

const comoPromesa = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const fin = tx => new Promise((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error || new Error('Se canceló el guardado.')); });

export async function todos(tienda) {
  const db = await abrir();
  return comoPromesa(db.transaction(tienda).objectStore(tienda).getAll());
}

export async function obtener(tienda, id) {
  const db = await abrir();
  return comoPromesa(db.transaction(tienda).objectStore(tienda).get(id));
}

/** Aplica varias operaciones en una sola transacción: [{ tienda, poner: obj } | { tienda, borrar: id }]. */
export async function escribir(ops) {
  if (!ops.length) return;
  const db = await abrir();
  const tx = db.transaction([...new Set(ops.map(o => o.tienda))], 'readwrite');
  for (const o of ops) {
    const s = tx.objectStore(o.tienda);
    if ('borrar' in o) s.delete(o.borrar);
    else s.put(o.poner);
  }
  return fin(tx);
}

export async function vaciarYCargar(contenido) {
  const db = await abrir();
  const tx = db.transaction(TIENDAS, 'readwrite');
  for (const t of TIENDAS) {
    const s = tx.objectStore(t);
    s.clear();
    for (const obj of contenido[t] || []) s.put(obj);
  }
  return fin(tx);
}
