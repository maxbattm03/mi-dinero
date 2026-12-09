// Estado en memoria + guardado en IndexedDB, con «deshacer» genérico.
import { todos, escribir, obtener } from './db.js';
import { categoriasIniciales, cuentasIniciales } from './calc.js';
import { hoy, mesDe } from './dinero.js';
import { fijarMonedaBase } from './monedas.js';

export const estado = {
  categorias: [], movimientos: [], ventas: [], deudas: [], viajes: [], cuentas: [], inversiones: [], fijos: [], ajustes: new Map(),
  rev: 0, pestaña: 'inicio', dirDeudas: 'me-deben', mes: mesDe(hoy()), hayActualizacion: false, aplicarActualizacion: null,
};

const oyentes = new Set();
export function alCambiar(fn) { oyentes.add(fn); return () => oyentes.delete(fn); }
export function avisarCambio() { for (const fn of [...oyentes]) fn(); }

export async function cargar() {
  const [categorias, movimientos, ventas, deudas, viajes, cuentas, inversiones, fijos, ajustes] = await Promise.all(['categorias', 'movimientos', 'ventas', 'deudas', 'viajes', 'cuentas', 'inversiones', 'fijos', 'ajustes'].map(todos));
  if (!cuentas.length) {
    // Efectivo y Banco de siempre se vuelven cuentas con nombre (los movimientos no cambian).
    const iniciales = cuentasIniciales();
    await escribir(iniciales.map(c => ({ tienda: 'cuentas', poner: c })));
    cuentas.push(...iniciales);
  }
  if (!categorias.length) {
    const iniciales = categoriasIniciales();
    await escribir(iniciales.map(c => ({ tienda: 'categorias', poner: c })));
    categorias.push(...iniciales);
  } else {
    // Categorías nuevas de la v2.0 para quien ya usaba la app (una sola vez, por si luego las borra).
    const hechas = ajustes.find(a => a.clave === 'categoriasV2')?.valor;
    if (!hechas) {
      const nuevas = categoriasIniciales().filter(c => ['hospedaje', 'paseos', 'tipo-cambio'].includes(c.id) && !categorias.some(x => x.id === c.id));
      await escribir([...nuevas.map(c => ({ tienda: 'categorias', poner: c })), { tienda: 'ajustes', poner: { clave: 'categoriasV2', valor: true } }]);
      categorias.push(...nuevas);
      ajustes.push({ clave: 'categoriasV2', valor: true });
    }
  }
  Object.assign(estado, { categorias, movimientos, ventas, deudas, viajes, cuentas, inversiones, fijos, ajustes: new Map(ajustes.map(a => [a.clave, a.valor])) });
  fijarMonedaBase(ajuste('moneda', 'MXN'));
  estado.rev++;
}

export const ajuste = (clave, def) => (estado.ajustes.has(clave) ? estado.ajustes.get(clave) : def);
export const categoria = id => estado.categorias.find(c => c.id === id);

const LISTAS = new Set(['categorias', 'movimientos', 'ventas', 'deudas', 'viajes', 'cuentas', 'inversiones', 'fijos']);

/** Guarda en la base y actualiza la memoria. ops: [{ tienda, poner } | { tienda, borrar }] */
export async function guardar(ops, { silencioso = false } = {}) {
  await escribir(ops);
  estado.rev++;
  for (const o of ops) {
    if (o.tienda === 'ajustes') {
      if ('borrar' in o) estado.ajustes.delete(o.borrar);
      else estado.ajustes.set(o.poner.clave, o.poner.valor);
      continue;
    }
    if (!LISTAS.has(o.tienda)) continue; // las fotos no se guardan en memoria
    const lista = estado[o.tienda];
    const id = 'borrar' in o ? o.borrar : o.poner.id;
    const i = lista.findIndex(x => x.id === id);
    if ('borrar' in o) { if (i >= 0) lista.splice(i, 1); }
    else if (i >= 0) lista[i] = o.poner;
    else lista.push(o.poner);
  }
  if (!silencioso) avisarCambio();
}

export async function fijarAjuste(clave, valor, { redibujar = false } = {}) {
  await guardar([{ tienda: 'ajustes', poner: { clave, valor } }], { silencioso: !redibujar });
}

/** Operaciones que devuelven todo a como estaba antes de `ops`. */
async function inversas(ops) {
  const inv = [];
  for (const o of ops) {
    const id = 'borrar' in o ? o.borrar : (o.poner.id ?? o.poner.clave);
    let previo;
    if (o.tienda === 'fotos') previo = await obtener('fotos', id);
    else if (o.tienda === 'ajustes') previo = estado.ajustes.has(id) ? { clave: id, valor: estado.ajustes.get(id) } : undefined;
    else previo = estado[o.tienda].find(x => x.id === id);
    inv.unshift(previo ? { tienda: o.tienda, poner: structuredClone(previo) } : { tienda: o.tienda, borrar: id });
  }
  return inv;
}

/** Guarda y devuelve una función que deshace exactamente ese cambio. */
export async function guardarConDeshacer(ops) {
  const inv = await inversas(ops);
  await guardar(ops);
  return () => guardar(inv);
}

export function irA(pestaña) {
  estado.pestaña = pestaña;
  window.scrollTo(0, 0);
  avisarCambio();
}
