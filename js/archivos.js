// Respaldo (ZIP con datos y fotos) y exportación a Excel. Funciones puras: reciben datos y devuelven bytes.
import { crearZip, leerZip } from './zip.js';
import { crearXlsx } from './xlsx.js';
import { CUENTAS, BOLSAS, costosVenta, limpioVenta, estadoDeuda, resumenMes, deltaVista } from './calc.js';
import { mesDe } from './dinero.js';

export const APP = 'mi-dinero';
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

/** datos: { categorias, movimientos, ventas, deudas, ajustes: [{clave, valor}] }, fotos: [{ id, tipo, datos: ArrayBuffer }] */
export function crearRespaldo(datos, fotos, ahora = new Date()) {
  const ajustes = (datos.ajustes || []).filter(a => !a.clave.startsWith('pin'));
  const json = {
    app: APP, version: 1, exportado: ahora.toISOString(),
    categorias: datos.categorias, movimientos: datos.movimientos, ventas: datos.ventas, deudas: datos.deudas, ajustes,
    fotos: fotos.map(f => ({ id: f.id, tipo: f.tipo, creado: f.creado, archivo: `fotos/${f.id}.${EXT[f.tipo] || 'bin'}` })),
  };
  return crearZip([
    { nombre: 'datos.json', datos: JSON.stringify(json, null, 1) },
    { nombre: 'LEEME.txt', datos: 'Respaldo de Mi Dinero. Para recuperarlo: abre la app > Ajustes > Restaurar respaldo y elige este archivo ZIP. No lo descomprimas.\n' },
    ...fotos.map(f => ({ nombre: `fotos/${f.id}.${EXT[f.tipo] || 'bin'}`, datos: new Uint8Array(f.datos) })),
  ], ahora);
}

/** Lee un ZIP de respaldo y devuelve el contenido listo para cargar en la base. */
export async function leerRespaldo(bytes) {
  const archivos = await leerZip(bytes);
  const crudo = archivos.get('datos.json');
  if (!crudo) throw new Error('Este ZIP no es un respaldo de Mi Dinero (falta datos.json).');
  let json;
  try { json = JSON.parse(new TextDecoder().decode(crudo)); } catch { throw new Error('El respaldo está dañado (datos.json ilegible).'); }
  if (json.app !== APP) throw new Error('Este archivo no es un respaldo de Mi Dinero.');
  for (const t of ['categorias', 'movimientos', 'ventas', 'deudas']) {
    if (!Array.isArray(json[t])) throw new Error(`El respaldo está incompleto (falta ${t}).`);
  }
  const fotos = [];
  const faltan = [];
  for (const f of json.fotos || []) {
    const b = archivos.get(f.archivo);
    if (!b) { faltan.push(f.id); continue; }
    fotos.push({ id: f.id, tipo: f.tipo, creado: f.creado, datos: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) });
  }
  return {
    contenido: { categorias: json.categorias, movimientos: json.movimientos, ventas: json.ventas, deudas: json.deudas, ajustes: json.ajustes || [], fotos },
    exportado: json.exportado, faltan,
  };
}

const TIPO_MOV = { gasto: 'Gasto', ingreso: 'Ingreso', transferencia: 'Movimiento entre cuentas', prestamo: 'Préstamo dado', reembolso: 'Préstamo devuelto', ajuste: 'Ajuste de saldo' };
const nomCuenta = c => CUENTAS[c]?.nombre ?? '';
const nomBolsa = b => BOLSAS[b]?.nombre ?? '';
const pesos = c => Math.round(c) / 100;

/** Arma las hojas del Excel a partir de los datos en memoria. */
export function hojasExcel({ categorias, movimientos, ventas, deudas }) {
  const cat = new Map(categorias.map(c => [c.id, c]));
  const movs = [...movimientos].sort((a, b) => (a.fecha === b.fecha ? (a.creado || 0) - (b.creado || 0) : a.fecha < b.fecha ? -1 : 1));

  const hMovs = {
    nombre: 'Movimientos',
    columnas: [
      { titulo: 'Fecha', tipo: 'fecha', ancho: 12 }, { titulo: 'Tipo', ancho: 22 }, { titulo: 'Categoría', ancho: 22 },
      { titulo: 'Bolsa', ancho: 11 }, { titulo: 'Cuenta', ancho: 11 }, { titulo: 'Monto', tipo: 'dinero', ancho: 14 },
      { titulo: 'Efecto en tu dinero', tipo: 'dinero', ancho: 18 }, { titulo: 'Destino', ancho: 22 }, { titulo: 'Nota', ancho: 36 }, { titulo: 'Foto', ancho: 7 },
    ],
    filas: movs.map(m => [
      m.fecha, TIPO_MOV[m.tipo] || m.tipo, cat.get(m.categoriaId)?.nombre ?? '', nomBolsa(m.bolsa), nomCuenta(m.cuenta),
      pesos(Math.abs(m.montoC)), pesos(deltaVista(m, 'todo')),
      m.tipo === 'transferencia' ? `${nomBolsa(m.bolsaDestino)} · ${nomCuenta(m.cuentaDestino)}` : '', m.nota || '', m.fotoId ? 'Sí' : '',
    ]),
  };

  const vs = [...ventas].sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
  const hVentas = {
    nombre: 'Ventas',
    columnas: [
      { titulo: 'Fecha', tipo: 'fecha', ancho: 12 }, { titulo: 'Cliente o proyecto', ancho: 24 }, { titulo: 'Concepto', ancho: 28 },
      { titulo: 'Tipo', ancho: 11 }, { titulo: 'Total', tipo: 'dinero' }, { titulo: 'Costos', tipo: 'dinero' },
      { titulo: 'Limpio', tipo: 'dinero' }, { titulo: 'Margen', tipo: 'porcentaje', ancho: 10 },
      { titulo: 'Cobrado al momento', tipo: 'dinero', ancho: 18 }, { titulo: 'Bolsa', ancho: 11 }, { titulo: 'Cuenta', ancho: 11 }, { titulo: 'Nota', ancho: 30 },
    ],
    filas: vs.map(v => [
      v.fecha, v.cliente, v.concepto, v.tipoVenta === 'reventa' ? 'Reventa' : 'Servicio', pesos(v.totalC), pesos(costosVenta(v)),
      pesos(limpioVenta(v)), v.totalC > 0 ? limpioVenta(v) / v.totalC : 0, pesos(v.cobradoC), nomBolsa(v.bolsa), nomCuenta(v.cuenta), v.nota || '',
    ]),
  };

  const hCostos = {
    nombre: 'Costos de ventas',
    columnas: [{ titulo: 'Fecha', tipo: 'fecha', ancho: 12 }, { titulo: 'Cliente o proyecto', ancho: 24 }, { titulo: 'Venta', ancho: 28 }, { titulo: 'Costo', ancho: 28 }, { titulo: 'Monto', tipo: 'dinero' }],
    filas: vs.flatMap(v => (v.costos || []).map(k => [v.fecha, v.cliente, v.concepto, k.concepto, pesos(k.montoC)])),
  };

  const ds = [...deudas].sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
  const hDeudas = {
    nombre: 'Me deben',
    columnas: [
      { titulo: 'Fecha', tipo: 'fecha', ancho: 12 }, { titulo: 'Quién', ancho: 22 }, { titulo: 'Concepto', ancho: 28 }, { titulo: 'Origen', ancho: 14 },
      { titulo: 'Monto', tipo: 'dinero' }, { titulo: 'Ya pagó', tipo: 'dinero' }, { titulo: 'Falta', tipo: 'dinero' }, { titulo: 'Estado', ancho: 11 },
    ],
    filas: ds.map(d => {
      const e = estadoDeuda(d, movimientos);
      return [d.fecha, d.persona, d.concepto, { venta: 'Venta', prestamo: 'Préstamo', otro: 'Otro' }[d.origen] || '', pesos(d.montoC), pesos(e.abonado), pesos(e.pendiente), e.pagada ? 'Pagada' : 'Pendiente'];
    }),
  };

  const meses = [...new Set(movs.map(m => mesDe(m.fecha)))].sort();
  const hMes = {
    nombre: 'Resumen por mes',
    columnas: [{ titulo: 'Mes', ancho: 10 }, { titulo: 'Bolsa', ancho: 11 }, { titulo: 'Entró', tipo: 'dinero' }, { titulo: 'Salió', tipo: 'dinero' }, { titulo: 'Te quedó', tipo: 'dinero' }],
    filas: meses.flatMap(ym => ['personal', 'negocio'].map(b => {
      const r = resumenMes(movimientos, ym, b);
      return [ym, nomBolsa(b), pesos(r.ingresos), pesos(r.gastos), pesos(r.neto)];
    })),
  };

  const hCat = {
    nombre: 'Gastos por categoría',
    columnas: [{ titulo: 'Mes', ancho: 10 }, { titulo: 'Bolsa', ancho: 11 }, { titulo: 'Categoría', ancho: 24 }, { titulo: 'Monto', tipo: 'dinero' }],
    filas: meses.flatMap(ym => ['personal', 'negocio'].flatMap(b =>
      resumenMes(movimientos, ym, b).categorias.map(x => [ym, nomBolsa(b), cat.get(x.id)?.nombre ?? 'Sin categoría', pesos(x.total)]))),
  };

  return [hMovs, hVentas, hCostos, hDeudas, hMes, hCat];
}

export const crearExcel = datos => crearXlsx(hojasExcel(datos));
