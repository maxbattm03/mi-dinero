// Reglas de negocio puras: saldos, resúmenes, ventas y «me deben». Sin DOM ni base de datos.
import { sumarMeses, sumarDias, hoy } from './dinero.js';

export const CUENTAS = {
  efectivo: { nombre: 'Efectivo', icono: '💵' },
  banco: { nombre: 'Banco', icono: '🏦' },
};
export const BOLSAS = {
  personal: { nombre: 'Personal', icono: '🙂' },
  negocio: { nombre: 'Negocio', icono: '💼' },
};

// Categorías del sistema (no se pueden borrar; sí renombrar).
export const CAT_VENTAS = 'ventas';
export const CAT_COSTO = 'costo-venta';
export const CAT_OTROS_ING = 'otros-ingresos';

export const COLORES = ['#E4572E', '#F3A712', '#2E86AB', '#29A36A', '#8E5BD0', '#E86FA8', '#17A2B8', '#8D6E63', '#5C7AEA', '#A3B53A', '#D9534F', '#6C757D'];

const c = (id, nombre, icono, color, tipo, bolsa, sistema = false) => ({ id, nombre, icono, color, tipo, bolsa, sistema, archivada: false });

export function categoriasIniciales() {
  return [
    // Gastos personales
    c('comida', 'Comida', '🍽️', '#E4572E', 'gasto', 'personal'),
    c('super', 'Súper', '🛒', '#F3A712', 'gasto', 'personal'),
    c('transporte', 'Transporte', '🚗', '#2E86AB', 'gasto', 'ambas'),
    c('casa', 'Casa y servicios', '🏠', '#8D6E63', 'gasto', 'personal'),
    c('telefono', 'Teléfono e internet', '📱', '#5C7AEA', 'gasto', 'ambas'),
    c('salud', 'Salud', '💊', '#29A36A', 'gasto', 'personal'),
    c('ropa', 'Ropa', '👕', '#E86FA8', 'gasto', 'personal'),
    c('diversion', 'Salidas y diversión', '🎉', '#8E5BD0', 'gasto', 'personal'),
    c('escuela', 'Escuela', '📚', '#17A2B8', 'gasto', 'personal'),
    c('suscripciones', 'Suscripciones', '🔁', '#D9534F', 'gasto', 'ambas'),
    c('regalos', 'Regalos', '🎁', '#A3B53A', 'gasto', 'personal'),
    c('otros-gastos', 'Otros', '🧩', '#6C757D', 'gasto', 'personal'),
    // Gastos del negocio
    c('material', 'Material', '🧰', '#F3A712', 'gasto', 'negocio'),
    c('software', 'Software y equipo', '💻', '#5C7AEA', 'gasto', 'negocio'),
    c('publicidad', 'Publicidad', '📣', '#E86FA8', 'gasto', 'negocio'),
    c('subcontratos', 'Pagos a terceros', '🤝', '#8E5BD0', 'gasto', 'negocio'),
    c('impuestos', 'Impuestos y comisiones', '🧾', '#D9534F', 'gasto', 'negocio'),
    c(CAT_COSTO, 'Costos de ventas', '📦', '#8D6E63', 'gasto', 'negocio', true),
    c('otros-negocio', 'Otros del negocio', '🧩', '#6C757D', 'gasto', 'negocio'),
    // Ingresos
    c('honorarios', 'Sueldo u honorarios', '💼', '#29A36A', 'ingreso', 'ambas'),
    c(CAT_VENTAS, 'Ventas', '🏷️', '#2E86AB', 'ingreso', 'negocio', true),
    c('regalos-recibidos', 'Regalos recibidos', '🎁', '#E86FA8', 'ingreso', 'personal'),
    c(CAT_OTROS_ING, 'Otros ingresos', '💸', '#6C757D', 'ingreso', 'ambas', true),
  ];
}

/** Cómo mueve un movimiento el dinero: lista de {cuenta, bolsa, delta}. */
export function efectos(m) {
  const base = { cuenta: m.cuenta, bolsa: m.bolsa };
  switch (m.tipo) {
    case 'gasto':
    case 'prestamo':
      return [{ ...base, delta: -m.montoC }];
    case 'ingreso':
    case 'reembolso':
    case 'ajuste': // el ajuste guarda el monto con signo
      return [{ ...base, delta: m.montoC }];
    case 'transferencia':
      return [
        { ...base, delta: -m.montoC },
        { cuenta: m.cuentaDestino, bolsa: m.bolsaDestino, delta: m.montoC },
      ];
    default:
      return [];
  }
}

/** Tipos que mueven dinero pero no son ni gasto ni ingreso. */
export const NEUTROS = new Set(['transferencia', 'prestamo', 'reembolso', 'ajuste']);

export function saldos(movs) {
  const s = { personal: { efectivo: 0, banco: 0 }, negocio: { efectivo: 0, banco: 0 } };
  for (const m of movs) {
    for (const e of efectos(m)) {
      if (s[e.bolsa] && e.cuenta in s[e.bolsa]) s[e.bolsa][e.cuenta] += e.delta;
    }
  }
  return s;
}

export const bolsasDeVista = vista => (vista === 'todo' ? ['personal', 'negocio'] : [vista]);
export const enVista = (bolsa, vista) => vista === 'todo' || bolsa === vista;

export function saldoVista(s, vista) {
  let efectivo = 0, banco = 0;
  for (const b of bolsasDeVista(vista)) {
    efectivo += s[b].efectivo;
    banco += s[b].banco;
  }
  return { efectivo, banco, total: efectivo + banco };
}

/** Cuánto cambia el dinero de la vista con este movimiento (0 si es un cambio interno). */
export function deltaVista(m, vista) {
  return efectos(m).filter(e => enVista(e.bolsa, vista)).reduce((t, e) => t + e.delta, 0);
}

export function tocaVista(m, vista) {
  return vista === 'todo' || efectos(m).some(e => e.bolsa === vista);
}

/** Ingresos, gastos y gasto por categoría de un mes ('AAAA-MM'). */
export function resumenMes(movs, ym, vista = 'todo') {
  let ingresos = 0, gastos = 0;
  const porCat = new Map();
  for (const m of movs) {
    if (!m.fecha?.startsWith(ym) || !enVista(m.bolsa, vista)) continue;
    if (m.tipo === 'ingreso') ingresos += m.montoC;
    else if (m.tipo === 'gasto') {
      gastos += m.montoC;
      porCat.set(m.categoriaId, (porCat.get(m.categoriaId) || 0) + m.montoC);
    }
  }
  const categorias = [...porCat].map(([id, total]) => ({ id, total })).sort((a, b) => b.total - a.total);
  return { ingresos, gastos, neto: ingresos - gastos, categorias };
}

export function serieMeses(movs, ymFin, n, vista = 'todo') {
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const ym = sumarMeses(ymFin, -i);
    const r = resumenMes(movs, ym, vista);
    out.push({ ym, ingresos: r.ingresos, gastos: r.gastos });
  }
  return out;
}

/** Cuántas veces se usó cada categoría en los últimos `dias` (para ordenar las más usadas). */
export function frecuencias(movs, dias = 90, referencia = hoy()) {
  const desde = sumarDias(referencia, -dias);
  const f = new Map();
  for (const m of movs) {
    if (m.categoriaId && m.fecha >= desde) f.set(m.categoriaId, (f.get(m.categoriaId) || 0) + 1);
  }
  return f;
}

// ---------- Ventas ----------

export const costosVenta = v => (v.costos || []).reduce((t, k) => t + (k.montoC || 0), 0);
export const limpioVenta = v => v.totalC - costosVenta(v);

/** Movimientos que genera una venta: el cobro inicial y un gasto por cada costo. */
export function movimientosDeVenta(v) {
  const base = { fecha: v.fecha, bolsa: v.bolsa, cuenta: v.cuenta, ventaId: v.id, origen: 'venta', creado: v.creado };
  const etiqueta = [v.cliente, v.concepto].filter(Boolean).join(' · ');
  const out = [];
  if (v.cobradoC > 0) {
    out.push({ ...base, id: `${v.id}-c`, tipo: 'ingreso', montoC: v.cobradoC, categoriaId: CAT_VENTAS, nota: etiqueta });
  }
  (v.costos || []).forEach((k, i) => {
    if (k.montoC > 0) {
      out.push({ ...base, id: `${v.id}-k${i}`, tipo: 'gasto', montoC: k.montoC, categoriaId: CAT_COSTO, nota: [k.concepto, v.cliente].filter(Boolean).join(' · ') });
    }
  });
  return out;
}

/** «Me deben» que queda de una venta cobrada en parte (o null si se cobró completa). */
export function deudaDeVenta(v, previa = null) {
  const pendiente = v.totalC - v.cobradoC;
  if (pendiente <= 0) return null;
  return {
    id: `${v.id}-d`, persona: v.cliente || 'Cliente', concepto: v.concepto || 'Venta', montoC: pendiente,
    fecha: v.fecha, ventaId: v.id, origen: 'venta', bolsa: v.bolsa, creado: previa?.creado ?? v.creado ?? Date.now(),
  };
}

export function resumenVentas(ventas, ym, vista = 'todo') {
  const lista = ventas.filter(v => v.fecha?.startsWith(ym) && enVista(v.bolsa, vista));
  const totalC = lista.reduce((t, v) => t + v.totalC, 0);
  const costosC = lista.reduce((t, v) => t + costosVenta(v), 0);
  const limpioC = totalC - costosC;
  return { n: lista.length, totalC, costosC, limpioC, margen: totalC > 0 ? limpioC / totalC : 0 };
}

// ---------- Me deben ----------

export function estadoDeuda(d, movs) {
  const abonos = movs.filter(m => m.deudaId === d.id && m.origen === 'abono').sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
  const abonado = abonos.reduce((t, m) => t + m.montoC, 0);
  const pendiente = Math.max(0, d.montoC - abonado);
  return { abonos, abonado, pendiente, pagada: pendiente === 0 };
}

/** Movimiento que registra un pago de quien te debe. Un préstamo que regresa no es ingreso. */
export function movimientoAbono(d, { id, montoC, cuenta, fecha, creado = Date.now() }) {
  const esPrestamo = d.origen === 'prestamo';
  return {
    id, tipo: esPrestamo ? 'reembolso' : 'ingreso', montoC, fecha, cuenta, bolsa: d.bolsa,
    categoriaId: esPrestamo ? null : d.ventaId ? CAT_VENTAS : CAT_OTROS_ING,
    deudaId: d.id, origen: 'abono', nota: `Pago de ${d.persona}`, creado,
  };
}

/** Salida de dinero al prestar (no cuenta como gasto). */
export function movimientoPrestamo(d, cuenta) {
  return {
    id: `${d.id}-p`, tipo: 'prestamo', montoC: d.montoC, fecha: d.fecha, cuenta, bolsa: d.bolsa,
    categoriaId: null, deudaId: d.id, origen: 'deuda', nota: `Préstamo a ${d.persona}`, creado: d.creado,
  };
}

/** Misma persona aunque cambien mayúsculas o espacios ("Luis " = "luis"). */
export const clavePersona = p => String(p ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('es-MX');

/** Junta las deudas por persona: [{ clave, persona, items: [{d, e}], total, abonado, pendiente, pendientes, desde }] */
export function agruparPorPersona(deudas, movs) {
  const grupos = new Map();
  for (const d of deudas) {
    const clave = clavePersona(d.persona);
    if (!grupos.has(clave)) grupos.set(clave, { clave, items: [] });
    grupos.get(clave).items.push({ d, e: estadoDeuda(d, movs) });
  }
  for (const g of grupos.values()) {
    g.items.sort((a, b) => (a.d.fecha === b.d.fecha ? (a.d.creado || 0) - (b.d.creado || 0) : a.d.fecha < b.d.fecha ? -1 : 1));
    g.persona = g.items.at(-1).d.persona.trim();
    g.total = g.items.reduce((t, x) => t + x.d.montoC, 0);
    g.abonado = g.items.reduce((t, x) => t + Math.min(x.e.abonado, x.d.montoC), 0);
    g.pendientes = g.items.filter(x => !x.e.pagada);
    g.pendiente = g.pendientes.reduce((t, x) => t + x.e.pendiente, 0);
    g.desde = g.pendientes[0]?.d.fecha ?? null;
  }
  return [...grupos.values()];
}

/** Reparte un pago entre lo pendiente, empezando por lo más antiguo. items: [{d, e}] ya ordenados. */
export function repartirPago(items, montoC) {
  const out = [];
  let resto = montoC;
  for (const { d, e } of items) {
    if (resto <= 0) break;
    if (e.pendiente <= 0) continue;
    const m = Math.min(resto, e.pendiente);
    out.push({ deuda: d, montoC: m });
    resto -= m;
  }
  return out;
}

export function totalPorCobrar(deudas, movs, vista = 'todo') {
  return deudas.filter(d => enVista(d.bolsa, vista)).reduce((t, d) => t + estadoDeuda(d, movs).pendiente, 0);
}
