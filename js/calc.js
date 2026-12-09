// Reglas de negocio puras: saldos, resúmenes, ventas, deudas y viajes. Sin DOM ni base de datos.
import { sumarMeses, sumarDias, hoy, diasEntre, sumarMesesAFecha, mesDe, aCentavos } from './dinero.js';
import { esBase } from './monedas.js';
import { valuarDivisas, valorBase } from './divisas.js';

/** Cuentas de siempre (cada bolsa tiene las suyas). Se pueden renombrar y agregar más en Ajustes. */
export const CUENTAS = {
  efectivo: { nombre: 'Efectivo', icono: '💵' },
  banco: { nombre: 'Banco', icono: '🏦' },
};
export const TIPOS_CUENTA = {
  efectivo: { nombre: 'Efectivo', icono: '💵' },
  debito: { nombre: 'Banco o débito', icono: '🏦' },
  credito: { nombre: 'Tarjeta de crédito', icono: '💳' },
};
export const claveCuenta = (bolsa, cuenta) => `${bolsa}|${cuenta}`;

/** Registros de las cuentas de siempre: el id de cuenta que guardan los movimientos no cambia ('efectivo', 'banco'). */
export function cuentasIniciales(bolsas = ['personal', 'negocio']) {
  return bolsas.flatMap((bolsa, i) => [
    { id: claveCuenta(bolsa, 'efectivo'), cuenta: 'efectivo', bolsa, nombre: 'Efectivo', tipo: 'efectivo', icono: '💵', orden: 0, archivada: false, creado: i * 2 },
    { id: claveCuenta(bolsa, 'banco'), cuenta: 'banco', bolsa, nombre: 'Banco', tipo: 'debito', icono: '🏦', orden: 1, archivada: false, creado: i * 2 + 1 },
  ]);
}
export const BOLSAS = {
  personal: { nombre: 'Personal', icono: '🙂' },
  negocio: { nombre: 'Negocio', icono: '💼' },
};

// Categorías del sistema (no se pueden borrar; sí renombrar).
export const CAT_VENTAS = 'ventas';
export const CAT_COSTO = 'costo-venta';
export const CAT_OTROS_ING = 'otros-ingresos';
export const CAT_TIPO_CAMBIO = 'tipo-cambio';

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
    c('hospedaje', 'Hospedaje', '🏨', '#2E86AB', 'gasto', 'ambas'),
    c('paseos', 'Paseos y entradas', '🎟️', '#E86FA8', 'gasto', 'personal'),
    c(CAT_TIPO_CAMBIO, 'Tipo de cambio', '💱', '#17A2B8', 'gasto', 'ambas', true),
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

/** Cómo mueve un movimiento el dinero: lista de {cuenta, bolsa, moneda, delta}. moneda '' = principal. */
export function efectos(m) {
  if (!m.cuenta) return []; // sin cuenta no mueve dinero (costo que aún debes, inversión solo anotada, valor de inversión)
  const base = { cuenta: m.cuenta, bolsa: m.bolsa, moneda: m.moneda || '' };
  switch (m.tipo) {
    case 'gasto':
    case 'compra-msi': // compra a meses: la tarjeta queda debiendo el total desde ese día
    case 'prestamo':
    case 'pago-prestamo':
      return [{ ...base, delta: -m.montoC }];
    case 'ingreso':
    case 'reembolso':
    case 'prestamo-recibido':
    case 'ajuste': // el ajuste guarda el monto con signo
      return [{ ...base, delta: m.montoC }];
    case 'transferencia':
      return [
        { ...base, delta: -m.montoC },
        { cuenta: m.cuentaDestino, bolsa: m.bolsaDestino, moneda: m.moneda || '', delta: m.montoC },
      ];
    case 'inversion': // meter dinero a una inversión: sale de la cuenta (si no fue «solo anotar»)
      return m.cuenta ? [{ ...base, delta: -m.montoC }] : [];
    case 'retiro-inversion':
      return m.cuenta ? [{ ...base, delta: m.montoC }] : [];
    case 'cambio':
      return [
        { ...base, delta: -m.montoC },
        { cuenta: m.cuentaDestino, bolsa: m.bolsaDestino, moneda: m.monedaDestino || '', delta: m.montoDestinoC },
      ];
    default:
      return [];
  }
}

/** Tipos que mueven dinero pero no son ni gasto ni ingreso. */
export const NEUTROS = new Set(['transferencia', 'prestamo', 'reembolso', 'ajuste', 'cambio', 'prestamo-recibido', 'pago-prestamo', 'inversion', 'retiro-inversion', 'valor-inversion', 'compra-msi']);

/** Saldos en la moneda principal. Las divisas se ven aparte (divisas.js → listaTenencias). */
export function saldos(movs) {
  const s = { personal: { efectivo: 0, banco: 0 }, negocio: { efectivo: 0, banco: 0 } };
  for (const m of movs) {
    for (const e of efectos(m)) {
      if (esBase(e.moneda) && s[e.bolsa] && e.cuenta) s[e.bolsa][e.cuenta] = (s[e.bolsa][e.cuenta] || 0) + e.delta;
    }
  }
  return s;
}

export const bolsasDeVista = vista => (vista === 'todo' ? ['personal', 'negocio'] : [vista]);
export const enVista = (bolsa, vista) => vista === 'todo' || bolsa === vista;

/**
 * Totales de la vista. `total` = lo que tienes (efectivo + débito); las tarjetas de crédito van aparte en `deudaTarjetas`.
 * `cuentas`: registros de cuentas (para saber cuáles son de crédito). Sin ellos, todo cuenta como dinero.
 * `val`: valuación de divisas; si se da, `total` incluye las divisas a lo que te costaron (`divisas`).
 */
export function saldoVista(s, vista, cuentas = [], val = null) {
  const tipo = new Map(cuentas.map(c => [claveCuenta(c.bolsa, c.cuenta), c.tipo]));
  let efectivo = 0, banco = 0, deudaTarjetas = 0, saldoTarjetas = 0, divisas = 0;
  // Divisas guardadas en cuentas (p. ej. euros en una cuenta multimoneda): valen lo que te costaron.
  for (const [k, x] of val?.tenencias ?? []) {
    const [b, cuenta, moneda] = k.split('|');
    if (!moneda || esBase(moneda) || !x.qty || !enVista(b, vista) || tipo.get(claveCuenta(b, cuenta)) === 'credito') continue;
    divisas += x.costo;
  }
  for (const b of bolsasDeVista(vista)) {
    for (const [cuenta, v] of Object.entries(s[b])) {
      const t = tipo.get(claveCuenta(b, cuenta)) ?? (cuenta === 'efectivo' ? 'efectivo' : 'debito');
      if (t === 'credito') { saldoTarjetas += v; deudaTarjetas += Math.max(0, -v); }
      else if (t === 'efectivo') efectivo += v;
      else banco += v;
    }
  }
  return { efectivo, banco, divisas, total: efectivo + banco + divisas, deudaTarjetas, saldoTarjetas };
}

// ---------- Tarjetas de crédito ----------

const p2 = n => String(n).padStart(2, '0');
/** 'AAAA-MM' + día → fecha; si el mes es más corto, el último día. */
export function fechaConDia(ym, dia) {
  const [y, m] = ym.split('-').map(Number);
  return `${ym}-${p2(Math.min(dia, new Date(y, m, 0).getDate()))}`;
}

/**
 * Estado de una tarjeta de crédito: lo que debes, lo disponible y el siguiente pago.
 * «Para no generar intereses» = lo que debías al último corte menos lo que has pagado después del corte.
 */
export function estadoTarjeta(c, movs, referencia = hoy()) {
  const deltas = [];
  for (const m of movs) for (const e of efectos(m)) {
    if (esBase(e.moneda) && e.bolsa === c.bolsa && e.cuenta === c.cuenta) deltas.push({ fecha: m.fecha, delta: e.delta });
  }
  const saldo = deltas.reduce((t, x) => t + x.delta, 0);
  const deuda = Math.max(0, -saldo);
  const out = { saldo, deuda, aFavor: Math.max(0, saldo), disponible: c.limiteC > 0 ? c.limiteC - deuda : null, uso: c.limiteC > 0 ? deuda / c.limiteC : null, pago: null };
  if (c.diaPago >= 1 && c.diaCorte >= 1) {
    let fechaPago = fechaConDia(mesDe(referencia), c.diaPago);
    if (fechaPago < referencia) fechaPago = fechaConDia(sumarMeses(mesDe(referencia), 1), c.diaPago);
    let corte = fechaConDia(mesDe(fechaPago), c.diaCorte);
    if (corte >= fechaPago) corte = fechaConDia(sumarMeses(mesDe(fechaPago), -1), c.diaCorte);
    // Las mensualidades de compras a meses que aún no te cobran no entran en el pago de este corte.
    const alCorte = deltas.filter(x => x.fecha <= corte).reduce((t, x) => t + x.delta, 0) + msiPorCobrar(c, movs, corte);
    const pagadoDespues = deltas.filter(x => x.fecha > corte && x.delta > 0).reduce((t, x) => t + x.delta, 0);
    out.pago = { fecha: fechaPago, corte, deudaAlCorte: Math.max(0, -alCorte), paraNoIntereses: Math.max(0, -alCorte - pagadoDespues), dias: diasEntre(referencia, fechaPago) };
  }
  const compras = comprasMSI(c, movs);
  if (compras.length) out.msi = { porCobrar: msiPorCobrar(c, movs, referencia), compras: compras.map(m => ({ m, ...avanceMSI(m, referencia) })) };
  return out;
}

// ---------- Meses sin intereses ----------
// Una compra a meses se guarda como un movimiento 'compra-msi' (carga el total a la tarjeta; no cuenta como gasto)
// más una mensualidad por mes: tipo 'gasto' sin cuenta (cuenta en el resumen de su mes, pero no mueve dinero).
/** Mensualidades de una compra: la primera el día de la compra y luego el mismo día de cada mes. */
export function cuotasMSI(compra) {
  const dia = Number(compra.fecha.slice(8, 10));
  return partesIguales(compra.montoC, compra.msi.meses)
    .map((montoC, i) => ({ n: i + 1, montoC, fecha: fechaConDia(sumarMeses(mesDe(compra.fecha), i), dia) }));
}
/** Los gastos mensuales que genera una compra a meses. */
export function movimientosMSI(compra) {
  const de = compra.msi.meses;
  return cuotasMSI(compra).map(q => ({
    id: `${compra.id}-m${q.n}`, tipo: 'gasto', montoC: q.montoC, fecha: q.fecha, categoriaId: compra.categoriaId, bolsa: compra.bolsa,
    nota: compra.nota || '', cuenta: null, msi: { id: compra.id, n: q.n, de, cuenta: compra.cuenta },
    ...(compra.viajeId ? { viajeId: compra.viajeId } : {}), creado: (compra.creado || 0) + q.n,
  }));
}
export function comprasMSI(c, movs) {
  return movs.filter(m => m.tipo === 'compra-msi' && m.bolsa === c.bolsa && m.cuenta === c.cuenta);
}
/** Mensualidades que a esa fecha el banco todavía no te cobra (de compras hechas hasta esa fecha). */
export function msiPorCobrar(c, movs, fecha) {
  return comprasMSI(c, movs).filter(m => m.fecha <= fecha)
    .reduce((t, m) => t + cuotasMSI(m).filter(q => q.fecha > fecha).reduce((s, q) => s + q.montoC, 0), 0);
}
export function avanceMSI(compra, referencia = hoy()) {
  const cuotas = cuotasMSI(compra);
  const cobradas = cuotas.filter(q => q.fecha <= referencia);
  return { meses: cuotas.length, cobradas: cobradas.length, falta: cuotas.slice(cobradas.length).reduce((t, q) => t + q.montoC, 0), mensualidad: cuotas[0]?.montoC ?? 0, cuotas };
}

/** Tarjetas con pago en los próximos `dias` y algo por pagar. */
export function pagosTarjetas(cuentas, movs, referencia = hoy(), dias = 7, vista = 'todo') {
  return cuentas.filter(c => c.tipo === 'credito' && !c.archivada && enVista(c.bolsa, vista))
    .map(c => ({ c, e: estadoTarjeta(c, movs, referencia) }))
    .filter(x => x.e.pago && x.e.pago.dias <= dias && x.e.pago.paraNoIntereses > 0)
    .sort((a, b) => (a.e.pago.fecha < b.e.pago.fecha ? -1 : 1));
}

/** Cuánto cambia el dinero (en moneda principal) de la vista con este movimiento (0 si es un cambio interno). */
export function deltaVista(m, vista) {
  return efectos(m).filter(e => esBase(e.moneda) && enVista(e.bolsa, vista)).reduce((t, e) => t + e.delta, 0);
}

/** Lo mismo, pero en la moneda del movimiento si no es la principal: { moneda, delta }. */
export function deltaDivisa(m, vista) {
  const es = efectos(m).filter(e => !esBase(e.moneda) && enVista(e.bolsa, vista));
  if (!es.length) return null;
  return { moneda: es[0].moneda, delta: es.filter(e => e.moneda === es[0].moneda).reduce((t, e) => t + e.delta, 0) };
}

const hayDivisas = movs => movs.some(m => m.tipo === 'cambio' || !esBase(m.moneda));

export function tocaVista(m, vista) {
  if (m.tipo === 'valor-inversion') return false; // actualizar el valor de una inversión no mueve dinero
  if (vista === 'todo') return true;
  const es = efectos(m);
  return es.length ? es.some(e => e.bolsa === vista) : m.bolsa === vista;
}

/** Ingresos, gastos y gasto por categoría de un mes ('AAAA-MM'), en moneda principal. */
export function resumenMes(movs, ym, vista = 'todo', val = null) {
  if (!val && hayDivisas(movs)) val = valuarDivisas(movs);
  let ingresos = 0, gastos = 0;
  const porCat = new Map();
  for (const m of movs) {
    if (!m.fecha?.startsWith(ym) || !enVista(m.bolsa, vista)) continue;
    if (m.tipo === 'ingreso') ingresos += valorBase(m, val);
    else if (m.tipo === 'gasto') {
      const v = valorBase(m, val);
      gastos += v;
      porCat.set(m.categoriaId, (porCat.get(m.categoriaId) || 0) + v);
    } else if (m.tipo === 'cambio' && val?.diferencias.has(m.id)) {
      // Al regresar divisas a la principal: perder es gasto «Tipo de cambio»; ganar es ingreso.
      const dif = val.diferencias.get(m.id);
      if (dif < 0) { gastos += -dif; porCat.set(CAT_TIPO_CAMBIO, (porCat.get(CAT_TIPO_CAMBIO) || 0) - dif); }
      else ingresos += dif;
    }
  }
  const categorias = [...porCat].map(([id, total]) => ({ id, total })).filter(x => x.total !== 0).sort((a, b) => b.total - a.total);
  return { ingresos, gastos, neto: ingresos - gastos, categorias };
}

export function serieMeses(movs, ymFin, n, vista = 'todo', val = null) {
  if (!val && hayDivisas(movs)) val = valuarDivisas(movs);
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const ym = sumarMeses(ymFin, -i);
    const r = resumenMes(movs, ym, vista, val);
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
      // Un costo que aún debes cuenta como costo (gasto) en la fecha de la venta, pero no sale de ninguna cuenta: queda en «Yo debo».
      out.push({ ...base, id: `${v.id}-k${i}`, tipo: 'gasto', montoC: k.montoC, categoriaId: CAT_COSTO, nota: [k.concepto, v.cliente, k.debeA && `lo debes a ${k.debeA}`].filter(Boolean).join(' · '),
        ...(k.debeA ? { cuenta: null, debeA: k.debeA } : {}) });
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

/**
 * «Yo debo» que dejan los costos de una venta que aún no pagas: uno por proveedor (suma sus costos).
 * Pagarlos después no es otro gasto: el costo ya contó el día de la venta.
 */
export function deudasDeCostos(v, previas = []) {
  const porPersona = new Map();
  for (const k of v.costos || []) {
    if (!k.debeA || !(k.montoC > 0)) continue;
    const clave = clavePersona(k.debeA);
    const x = porPersona.get(clave) ?? { persona: k.debeA.trim(), montoC: 0, conceptos: [] };
    x.montoC += k.montoC;
    if (k.concepto) x.conceptos.push(k.concepto);
    porPersona.set(clave, x);
  }
  return [...porPersona].map(([clave, x]) => {
    const id = `${v.id}-p-${clave}`;
    const previa = previas.find(d => d.id === id);
    return {
      ...(previa || {}), id, direccion: 'yo-debo', persona: x.persona, concepto: [x.conceptos.join(', ') || 'Costo', `venta a ${v.cliente || 'cliente'}`].join(' · '),
      montoC: x.montoC, fecha: v.fecha, ventaId: v.id, origen: 'costo', categoriaId: CAT_COSTO, bolsa: v.bolsa, creado: previa?.creado ?? v.creado ?? Date.now(),
    };
  });
}

/** Lo pendiente de una venta: lo que te debe el cliente y lo que debes a proveedores. */
export function pendientesDeVenta(v, deudas, movs) {
  const propias = deudas.filter(d => d.ventaId === v.id);
  const cliente = propias.find(d => !esYoDebo(d)) ?? null;
  const proveedores = propias.filter(d => esYoDebo(d)).map(d => ({ d, e: estadoDeuda(d, movs) }));
  return {
    cliente, teDeben: cliente ? estadoDeuda(cliente, movs).pendiente : 0,
    proveedores, debes: proveedores.reduce((t, x) => t + x.e.pendiente, 0),
  };
}

export function resumenVentas(ventas, ym, vista = 'todo') {
  const lista = ventas.filter(v => v.fecha?.startsWith(ym) && enVista(v.bolsa, vista));
  const totalC = lista.reduce((t, v) => t + v.totalC, 0);
  const costosC = lista.reduce((t, v) => t + costosVenta(v), 0);
  const limpioC = totalC - costosC;
  return { n: lista.length, totalC, costosC, limpioC, margen: totalC > 0 ? limpioC / totalC : 0 };
}

// ---------- Deudas: «Me deben» y «Yo debo» ----------

export const esYoDebo = d => d.direccion === 'yo-debo';
/** Tipos de deuda en los que el dinero solo se presta y regresa (no es gasto ni ingreso). */
const SOLO_PRESTAMO = new Set(['prestamo', 'dividido', 'prestado', 'costo']); // 'costo': ya contó como costo de la venta

export function estadoDeuda(d, movs) {
  const abonos = movs.filter(m => m.deudaId === d.id && m.origen === 'abono').sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
  const abonado = abonos.reduce((t, m) => t + m.montoC, 0);
  const pendiente = Math.max(0, d.montoC - abonado);
  return { abonos, abonado, pendiente, pagada: pendiente === 0 };
}

/**
 * Movimiento que registra un pago de una deuda.
 * Me deben: un préstamo o una parte dividida que regresa no es ingreso; lo demás sí.
 * Yo debo: devolver un préstamo no es gasto; pagar algo fiado es gasto de su categoría el mes en que pagas.
 */
export function movimientoAbono(d, { id, montoC, cuenta, fecha, creado = Date.now() }) {
  const base = { id, montoC, fecha, cuenta, bolsa: d.bolsa, deudaId: d.id, origen: 'abono', creado };
  if (esYoDebo(d)) {
    if (SOLO_PRESTAMO.has(d.origen)) return { ...base, tipo: 'pago-prestamo', categoriaId: null, nota: `Pago a ${d.persona}` };
    const categoriaId = d.categoriaId || (d.bolsa === 'negocio' ? 'otros-negocio' : 'otros-gastos');
    return { ...base, tipo: 'gasto', categoriaId, nota: [`Pago a ${d.persona}`, d.concepto].filter(Boolean).join(' · ') };
  }
  const esPrestamo = SOLO_PRESTAMO.has(d.origen);
  return {
    ...base, tipo: esPrestamo ? 'reembolso' : 'ingreso',
    categoriaId: esPrestamo ? null : d.ventaId ? CAT_VENTAS : CAT_OTROS_ING,
    nota: `Pago de ${d.persona}`,
  };
}

/** Dinero que sale al prestar (me deben) o que entra cuando te prestan (yo debo). No es gasto ni ingreso. */
export function movimientoPrestamo(d, cuenta) {
  const yo = esYoDebo(d);
  return {
    id: `${d.id}-p`, tipo: yo ? 'prestamo-recibido' : 'prestamo', montoC: d.montoC, fecha: d.fecha, cuenta, bolsa: d.bolsa,
    categoriaId: null, deudaId: d.id, origen: 'deuda', nota: yo ? `Préstamo de ${d.persona}` : `Préstamo a ${d.persona}`, creado: d.creado,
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
  return deudas.filter(d => !esYoDebo(d) && enVista(d.bolsa, vista)).reduce((t, d) => t + estadoDeuda(d, movs).pendiente, 0);
}

export function totalQueDebo(deudas, movs, vista = 'todo') {
  return deudas.filter(d => esYoDebo(d) && enVista(d.bolsa, vista)).reduce((t, d) => t + estadoDeuda(d, movs).pendiente, 0);
}

// ---------- Plazos ----------

export const FRECUENCIAS = { semanal: 'cada semana', quincenal: 'cada quincena', mensual: 'cada mes' };

/** Fecha del pago número i (0 = el primero). Quincenal: el mismo día y 15 días después, cada mes. */
export function fechaPlazo(p, i) {
  if (p.frecuencia === 'semanal') return sumarDias(p.primerPago, 7 * i);
  if (p.frecuencia === 'quincenal') {
    const f = sumarMesesAFecha(p.primerPago, Math.floor(i / 2));
    return i % 2 ? sumarDias(f, 15) : f;
  }
  return sumarMesesAFecha(p.primerPago, i);
}

/** { n, pagados, siguiente: { numero, fecha, montoC, vencido } | null } */
export function estadoPlazos(d, e, referencia = hoy()) {
  const p = d.plazos;
  if (!p?.n || !p.montoC) return null;
  if (e.pagada) return { n: p.n, pagados: p.n, siguiente: null };
  const pagados = Math.min(p.n - 1, Math.floor(e.abonado / p.montoC));
  const fecha = fechaPlazo(p, pagados);
  const montoC = Math.min(e.pendiente, Math.max(0, p.montoC * (pagados + 1) - e.abonado) || p.montoC);
  return { n: p.n, pagados, siguiente: { numero: pagados + 1, fecha, montoC, vencido: fecha < referencia } };
}

/** Pagos de «Yo debo» que vencen en los próximos `dias` (o ya vencieron), del más próximo al más lejano. */
export function proximosPagos(deudas, movs, referencia = hoy(), dias = 7, vista = 'todo') {
  const limite = sumarDias(referencia, dias);
  const out = [];
  for (const d of deudas) {
    if (!esYoDebo(d) || !enVista(d.bolsa, vista)) continue;
    const e = estadoDeuda(d, movs);
    if (e.pagada) continue;
    const ep = estadoPlazos(d, e, referencia);
    let item = null;
    if (ep?.siguiente) item = { d, fecha: ep.siguiente.fecha, montoC: ep.siguiente.montoC, numero: ep.siguiente.numero, de: ep.n };
    else if (d.vence) item = { d, fecha: d.vence, montoC: e.pendiente };
    if (item && item.fecha <= limite) out.push({ ...item, vencido: item.fecha < referencia });
  }
  return out.sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
}

// ---------- Dividir un gasto ----------

/** Reparte `total` en `n` partes iguales; los centavos que sobran van a las primeras. */
export function partesIguales(total, n) {
  const base = Math.floor(total / n), resto = total - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < resto ? 1 : 0));
}

/**
 * Divide un gasto que pagaste tú. `g` es el gasto completo (tipo 'gasto', con id, montoC, moneda, cuenta, bolsa…).
 * `amigos`: [{ persona, montoC }] en la misma unidad que capturaste (la divisa o, si fue con tarjeta, la de `g.original`).
 * `tasa`: moneda principal por 1 unidad de la divisa (solo si g.moneda no es la principal).
 * Devuelve { movs, deudas }: tu parte como gasto, y por cada amigo una salida tipo préstamo y un «Me debe».
 */
export function dividirGasto(g, amigos, tasa = 0) {
  const unidadTotal = g.original?.montoC && esBase(g.moneda) ? g.original.montoC : g.montoC;
  const grupoId = g.id;
  const movs = [], deudas = [];
  let usado = 0;
  amigos.forEach((a, i) => {
    const f = unidadTotal > 0 ? a.montoC / unidadTotal : 0;
    const parte = Math.round(g.montoC * f);
    usado += parte;
    const id = `${grupoId}-a${i}`;
    const montoBase = esBase(g.moneda) ? parte : Math.round(parte * tasa);
    const original = !esBase(g.moneda) ? { moneda: g.moneda, montoC: parte } : g.original ? { moneda: g.original.moneda, montoC: a.montoC } : null;
    const d = {
      id, direccion: 'me-deben', origen: 'dividido', persona: a.persona.trim(), concepto: g.nota || 'Gasto dividido',
      montoC: montoBase, fecha: g.fecha, bolsa: g.bolsa, grupoId, creado: g.creado, ...(original ? { original } : {}),
      ...(g.viajeId ? { viajeId: g.viajeId } : {}),
    };
    deudas.push(d);
    movs.push({
      id: `${id}-p`, tipo: 'prestamo', montoC: parte, fecha: g.fecha, cuenta: g.cuenta, bolsa: g.bolsa,
      ...(g.moneda && !esBase(g.moneda) ? { moneda: g.moneda } : {}), categoriaId: null, deudaId: id, origen: 'deuda',
      grupoId, nota: `Parte de ${d.persona}`, creado: g.creado, ...(g.viajeId ? { viajeId: g.viajeId } : {}),
    });
  });
  const mia = { ...g, montoC: g.montoC - usado, grupoId, divididoCon: amigos.map(a => a.persona.trim()) };
  if (g.original?.montoC) mia.original = { ...g.original, montoC: g.original.montoC - amigos.reduce((t, a) => t + a.montoC, 0) };
  movs.unshift(mia);
  return { movs, deudas };
}

// ---------- Viajes ----------

/** El viaje en curso en `fecha` (el que empezó más recientemente). */
export function viajeEnCurso(viajes, fecha = hoy()) {
  return viajes.filter(v => !v.terminado && v.inicio <= fecha && (!v.fin || fecha <= v.fin))
    .sort((a, b) => (a.inicio < b.inicio ? 1 : -1))[0] ?? null;
}

/** Totales de un viaje en moneda principal: por categoría, por moneda y promedio por día. */
export function resumenViaje(v, movs, val = null, referencia = hoy()) {
  const propios = movs.filter(m => m.viajeId === v.id);
  if (!val && hayDivisas(movs)) val = valuarDivisas(movs);
  let gastosC = 0, tipoCambioC = 0;
  const porCat = new Map(), porMoneda = new Map();
  const gastos = [];
  for (const m of propios) {
    if (m.tipo === 'gasto') {
      const valor = valorBase(m, val);
      gastosC += valor;
      gastos.push(m);
      porCat.set(m.categoriaId, (porCat.get(m.categoriaId) || 0) + valor);
      const moneda = !esBase(m.moneda) ? m.moneda : m.original?.moneda || '';
      const enMoneda = !esBase(m.moneda) ? m.montoC : m.original?.montoC ?? m.montoC;
      const x = porMoneda.get(moneda) || { moneda, montoC: 0, baseC: 0, n: 0 };
      x.montoC += enMoneda; x.baseC += valor; x.n++;
      porMoneda.set(moneda, x);
    } else if (m.tipo === 'cambio' && val?.diferencias.has(m.id)) {
      tipoCambioC -= val.diferencias.get(m.id); // pérdida suma al costo del viaje
    }
  }
  const totalC = gastosC + tipoCambioC;
  const hasta = v.fin && v.fin < referencia ? v.fin : referencia;
  const dias = Math.max(1, diasEntre(v.inicio, hasta < v.inicio ? v.inicio : hasta) + 1);
  return {
    totalC, gastosC, tipoCambioC, dias, promedioDiaC: Math.round(totalC / dias),
    categorias: [...porCat].map(([id, total]) => ({ id, total })).sort((a, b) => b.total - a.total),
    monedas: [...porMoneda.values()].sort((a, b) => b.baseC - a.baseC),
    gastos: gastos.sort((a, b) => (a.fecha === b.fecha ? (b.creado || 0) - (a.creado || 0) : a.fecha < b.fecha ? 1 : -1)),
    estimados: gastos.filter(m => m.estimado).length,
  };
}

// ---------- Inversiones ----------
// Movimientos: 'inversion' (metes), 'retiro-inversion' (sacas) y 'valor-inversion' (cuánto vale a esa fecha).
// `montoInvC` va en la moneda de la inversión; `montoC`/`moneda`/`cuenta` son el lado de la cuenta (sin cuenta = solo anotado).

const cronologico = (a, b) => (a.fecha === b.fecha ? (a.creado || 0) - (b.creado || 0) : a.fecha < b.fecha ? -1 : 1);

/** Estado de una inversión, en su moneda: lo que metiste, sacaste, lo que vale hoy y la ganancia. */
export function estadoInversion(inv, movs) {
  const propios = movs.filter(m => m.inversionId === inv.id).sort(cronologico);
  let metido = 0, sacado = 0, valor = 0, ultimaAct = null;
  for (const m of propios) {
    if (m.tipo === 'inversion') { metido += m.montoInvC; valor += m.montoInvC; }
    else if (m.tipo === 'retiro-inversion') { sacado += m.montoInvC; valor -= m.montoInvC; }
    else if (m.tipo === 'valor-inversion') { valor = m.montoInvC; ultimaAct = m.fecha; }
  }
  const neto = metido - sacado;
  const ganancia = valor - neto;
  return { metido, sacado, neto, valor, ganancia, rendimiento: neto > 0 ? ganancia / neto : null, ultimaAct, movs: propios };
}

/**
 * Moneda principal por 1 unidad de la inversión. En pesos, 1.
 * En divisa: lo que te costó meterla desde cuentas en pesos; si no, el tipo de cambio que la app conoce (`tasaConocida`); si no, el que escribiste.
 */
export function tasaInversion(inv, movs, tasaConocida = 0) {
  if (esBase(inv.moneda)) return 1;
  let base = 0, qty = 0;
  for (const m of movs) {
    if (m.inversionId === inv.id && m.tipo === 'inversion' && m.cuenta && esBase(m.moneda) && m.montoInvC > 0) { base += m.montoC; qty += m.montoInvC; }
  }
  if (qty > 0 && base > 0) return base / qty;
  return tasaConocida || inv.tasa || 0;
}

/** Totales de las inversiones de la vista, en moneda principal. `tasaDe(moneda)` da el tipo de cambio conocido. */
export function resumenInversiones(invs, movs, vista = 'todo', tasaDe = () => 0) {
  let valor = 0, neto = 0, sinTasa = 0, n = 0;
  for (const inv of invs) {
    if (inv.archivada || !enVista(inv.bolsa, vista)) continue;
    const e = estadoInversion(inv, movs);
    const t = tasaInversion(inv, movs, esBase(inv.moneda) ? 1 : tasaDe(inv.moneda));
    n++;
    if (!t) { sinTasa++; continue; }
    valor += Math.round(e.valor * t);
    neto += Math.round(e.neto * t);
  }
  return { n, valor, neto, ganancia: valor - neto, sinTasa };
}

// ---------- Gastos fijos (renta, Spotify, luz…) ----------
// Un fijo es una plantilla: { id, nombre, montoC, categoriaId, bolsa, cuenta, cadaMeses, dia, proxima, division, pausado, creado }.
// No mueve dinero por sí solo: cuando toca, la app lo propone y al confirmarlo se registra un gasto normal.
export const CADA_MESES = { 1: 'Cada mes', 2: 'Cada 2 meses', 3: 'Cada 3 meses', 6: 'Cada 6 meses', 12: 'Cada año' };
/** La fecha que sigue a `desde` (por defecto, a la próxima que toca). */
export function siguienteFijo(f, desde = f.proxima) {
  return fechaConDia(sumarMeses(mesDe(desde), f.cadaMeses || 1), f.dia || Number(desde.slice(8, 10)));
}
/** Tu parte de un fijo dividido (o el total si no se divide). */
export function parteFijo(f) {
  const d = f.division;
  if (!d?.personas?.length) return f.montoC;
  if (d.modo === 'iguales') return partesIguales(f.montoC, d.personas.length + 1)[0];
  return f.montoC - d.personas.reduce((t, p) => t + (aCentavos(d.montos?.[p] || '0') || 0), 0);
}
/** Fijos que tocan hasta `referencia` + `dias`, del más atrasado al más lejano. */
export function fijosPorAvisar(fijos, referencia = hoy(), dias = 7, vista = 'todo') {
  return fijos.filter(f => !f.pausado && enVista(f.bolsa, vista)).map(f => {
    let pendientes = 0;
    for (let x = f.proxima; x <= referencia && pendientes < 36; x = siguienteFijo(f, x)) pendientes++;
    return { f, fecha: f.proxima, dias: diasEntre(referencia, f.proxima), pendientes };
  }).filter(x => x.dias <= dias).sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
}
/** Cuánto te cuestan tus fijos al mes (tu parte; los de cada 2 meses o cada año, repartidos). */
export function costoMensualFijos(fijos, vista = 'todo') {
  return Math.round(fijos.filter(f => !f.pausado && enVista(f.bolsa, vista)).reduce((t, f) => t + parteFijo(f) / (f.cadaMeses || 1), 0));
}
