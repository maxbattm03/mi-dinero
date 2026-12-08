// Valuación de divisas sin internet: cada moneda extranjera vale lo que te costó (costo promedio).
// Ejemplo: cambias $2,000 por €98 → cada euro te costó $20.41; si gastas €12 en efectivo, el gasto vale $244.90.
import { esBase } from './monedas.js';

const ordenCronologico = (a, b) => (a.fecha === b.fecha ? (a.creado || 0) - (b.creado || 0) : a.fecha < b.fecha ? -1 : 1);
export const claveTenencia = (bolsa, cuenta, moneda) => `${bolsa}|${cuenta}|${moneda}`;

/**
 * Recorre los movimientos en orden y calcula:
 * - valores: id del movimiento en divisa → su valor en moneda principal (centavos).
 * - diferencias: id de un cambio de regreso a la principal → ganancia (+) o pérdida (−) por tipo de cambio.
 * - tenencias: clave «bolsa|cuenta|moneda» → { qty (centésimos de la divisa), costo (centavos de la principal) }.
 * - tasas: moneda → principal por 1 unidad (la última conocida).
 */
export function valuarDivisas(movs) {
  const tenencias = new Map();
  const tasas = new Map();
  const valores = new Map();
  const diferencias = new Map();
  const t = k => { if (!tenencias.has(k)) tenencias.set(k, { qty: 0, costo: 0 }); return tenencias.get(k); };
  const tasaDe = (k, moneda) => {
    const x = t(k);
    if (x.qty > 0 && x.costo > 0) return x.costo / x.qty;
    return tasas.get(moneda) ?? 0;
  };
  const sacar = (k, moneda, qty, valor = null) => {
    const x = t(k);
    const v = valor ?? Math.round(qty * tasaDe(k, moneda));
    x.qty -= qty;
    x.costo -= v;
    if (x.qty <= 0) x.costo = Math.round(x.qty * (tasas.get(moneda) ?? 0)); // sin saldo: no arrastrar costos raros
    return v;
  };
  const meter = (k, qty, valor) => { const x = t(k); x.qty += qty; x.costo += valor; };

  for (const m of [...movs].sort(ordenCronologico)) {
    if (m.tipo === 'cambio') {
      const deBase = esBase(m.moneda), aBase = esBase(m.monedaDestino);
      if (deBase && aBase) continue;
      const costo = deBase ? m.montoC : sacar(claveTenencia(m.bolsa, m.cuenta, m.moneda), m.moneda, m.montoC);
      if (aBase) {
        diferencias.set(m.id, m.montoDestinoC - costo);
        if (m.montoC > 0) tasas.set(m.moneda, m.montoDestinoC / m.montoC);
      } else {
        meter(claveTenencia(m.bolsaDestino, m.cuentaDestino, m.monedaDestino), m.montoDestinoC, costo);
        if (m.montoDestinoC > 0) tasas.set(m.monedaDestino, costo / m.montoDestinoC);
      }
      valores.set(m.id, costo);
      continue;
    }
    if (esBase(m.moneda)) continue;
    const k = claveTenencia(m.bolsa, m.cuenta, m.moneda);
    const explicito = m.tasa > 0 ? Math.round(m.montoC * m.tasa) : null;
    if ((m.tipo === 'inversion' || m.tipo === 'retiro-inversion') && !m.cuenta) continue; // solo anotado
    switch (m.tipo) {
      case 'gasto':
      case 'prestamo':
      case 'pago-prestamo':
      case 'inversion':
        valores.set(m.id, sacar(k, m.moneda, m.montoC, explicito));
        break;
      case 'ingreso':
      case 'reembolso':
      case 'prestamo-recibido':
      case 'retiro-inversion': {
        const v = explicito ?? Math.round(m.montoC * (tasas.get(m.moneda) ?? 0));
        meter(k, m.montoC, v);
        if (m.tasa > 0) tasas.set(m.moneda, m.tasa);
        valores.set(m.id, v);
        break;
      }
      case 'ajuste': {
        if (m.montoC >= 0) { const v = explicito ?? Math.round(m.montoC * (tasas.get(m.moneda) ?? 0)); meter(k, m.montoC, v); valores.set(m.id, v); }
        else valores.set(m.id, -sacar(k, m.moneda, -m.montoC));
        break;
      }
      case 'transferencia': {
        const v = sacar(k, m.moneda, m.montoC);
        meter(claveTenencia(m.bolsaDestino, m.cuentaDestino, m.moneda), m.montoC, v);
        valores.set(m.id, v);
        break;
      }
      default: break;
    }
  }
  return { valores, diferencias, tenencias, tasas };
}

/** Valor en moneda principal de un movimiento (centavos). */
export function valorBase(m, val) {
  if (esBase(m.moneda)) return m.montoC;
  return val?.valores.get(m.id) ?? 0;
}

/** Principal por 1 unidad de `moneda`: costo promedio de lo que tienes, o el último cambio conocido. */
export function tasaActual(val, moneda) {
  let qty = 0, costo = 0;
  for (const [k, x] of val.tenencias) {
    if (k.endsWith(`|${moneda}`) && x.qty > 0) { qty += x.qty; costo += x.costo; }
  }
  if (qty > 0 && costo > 0) return costo / qty;
  return val.tasas.get(moneda) ?? 0;
}

/** Lo que tienes en divisas: [{ moneda, bolsa, cuenta, qty, costo }] con saldo distinto de cero. */
export function listaTenencias(val, vista = 'todo') {
  const out = [];
  for (const [k, x] of val.tenencias) {
    const [bolsa, cuenta, moneda] = k.split('|');
    if (x.qty === 0 || esBase(moneda)) continue;
    if (vista !== 'todo' && bolsa !== vista) continue;
    out.push({ moneda, bolsa, cuenta, qty: x.qty, costo: x.costo });
  }
  return out.sort((a, b) => b.costo - a.costo);
}

/** Divisas que tiene una cuenta: [{ moneda, qty, costo }] (solo las que tienen saldo). */
export function divisasDeCuenta(val, bolsa, cuenta) {
  return listaTenencias(val).filter(t => t.bolsa === bolsa && t.cuenta === cuenta).map(({ moneda, qty, costo }) => ({ moneda, qty, costo }));
}
