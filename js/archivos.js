// Respaldo (ZIP con datos y fotos) y exportación a Excel. Funciones puras: reciben datos y devuelven bytes.
import { crearZip, leerZip } from './zip.js';
import { crearXlsx } from './xlsx.js';
import { CUENTAS, BOLSAS, TIPOS_CUENTA, claveCuenta, estadoTarjeta, saldos, costosVenta, limpioVenta, estadoDeuda, resumenMes, deltaVista, esYoDebo, estadoPlazos, resumenViaje, FRECUENCIAS, estadoInversion, tasaInversion, CADA_MESES, parteFijo } from './calc.js';
import { valuarDivisas, valorBase, divisasDeCuenta, tasaActual } from './divisas.js';
import { monedaBase, esBase } from './monedas.js';
import { mesDe } from './dinero.js';

export const APP = 'mi-dinero';
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

/** datos: { categorias, movimientos, ventas, deudas, viajes, ajustes: [{clave, valor}] }, fotos: [{ id, tipo, datos: ArrayBuffer }] */
export function crearRespaldo(datos, fotos, ahora = new Date()) {
  const ajustes = (datos.ajustes || []).filter(a => !a.clave.startsWith('pin'));
  const json = {
    app: APP, version: 2, exportado: ahora.toISOString(),
    categorias: datos.categorias, movimientos: datos.movimientos, ventas: datos.ventas, deudas: datos.deudas, viajes: datos.viajes || [], cuentas: datos.cuentas || [], inversiones: datos.inversiones || [], fijos: datos.fijos || [], ajustes,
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
    contenido: { categorias: json.categorias, movimientos: json.movimientos, ventas: json.ventas, deudas: json.deudas, viajes: json.viajes || [], cuentas: json.cuentas || [], inversiones: json.inversiones || [], fijos: json.fijos || [], ajustes: json.ajustes || [], fotos },
    exportado: json.exportado, faltan,
  };
}

const TIPO_MOV = {
  gasto: 'Gasto', ingreso: 'Ingreso', transferencia: 'Movimiento entre cuentas', prestamo: 'Préstamo dado', reembolso: 'Préstamo devuelto',
  ajuste: 'Ajuste de saldo', cambio: 'Cambio de moneda', 'prestamo-recibido': 'Préstamo recibido', 'pago-prestamo': 'Pago de préstamo',
  inversion: 'Dinero a inversión', 'retiro-inversion': 'Retiro de inversión', 'compra-msi': 'Compra a meses (cargo a la tarjeta)',
};
const ORIGEN_DEUDA = { venta: 'Venta', prestamo: 'Préstamo', otro: 'Otro', dividido: 'Gasto dividido', prestado: 'Me prestaron', fiado: 'Fiado o proveedor', costo: 'Costo de una venta' };
let nombresCuenta = new Map();
const nomCuenta = (c, b = 'personal') => nombresCuenta.get(claveCuenta(b, c)) ?? CUENTAS[c]?.nombre ?? c ?? '';
const nomBolsa = b => BOLSAS[b]?.nombre ?? '';
const pesos = c => Math.round(c) / 100;
const porFecha = (a, b) => (a.fecha === b.fecha ? (a.creado || 0) - (b.creado || 0) : a.fecha < b.fecha ? -1 : 1);

/** Arma las hojas del Excel a partir de los datos en memoria. Las hojas sin datos (ventas, yo debo, viajes) no se incluyen. */
export function hojasExcel({ categorias, movimientos, ventas, deudas, viajes = [], cuentas = [], inversiones = [], fijos = [] }) {
  const B = monedaBase();
  nombresCuenta = new Map(cuentas.map(c => [claveCuenta(c.bolsa, c.cuenta), c.nombre]));
  const cat = new Map(categorias.map(c => [c.id, c]));
  const viaje = new Map(viajes.map(v => [v.id, v]));
  const movs = [...movimientos].sort(porFecha);
  const inversion = new Map(inversiones.map(i => [i.id, i]));
  const val = valuarDivisas(movs);
  const hayDivisas = movs.some(m => !esBase(m.moneda) || m.tipo === 'cambio' || m.original);

  const destino = m => {
    if (m.tipo === 'transferencia') return `${nomBolsa(m.bolsaDestino)} · ${nomCuenta(m.cuentaDestino, m.bolsaDestino)}`;
    if (m.tipo === 'cambio') return `${pesos(m.montoDestinoC)} ${m.monedaDestino || B} · ${nomBolsa(m.bolsaDestino)} · ${nomCuenta(m.cuentaDestino, m.bolsaDestino)}`;
    if (m.tipo === 'inversion' || m.tipo === 'retiro-inversion') return `${inversion.get(m.inversionId)?.nombre ?? 'Inversión'} · ${pesos(m.montoInvC)} ${inversion.get(m.inversionId)?.moneda || B}${m.cuenta ? '' : ' (solo anotado)'}`;
    return '';
  };
  const hMovs = {
    nombre: 'Movimientos',
    columnas: [
      { titulo: 'Fecha', tipo: 'fecha', ancho: 12 }, { titulo: 'Tipo', ancho: 22 }, { titulo: 'Categoría', ancho: 22 },
      { titulo: 'Bolsa', ancho: 11 }, { titulo: 'Cuenta', ancho: 11 },
      ...(hayDivisas ? [{ titulo: 'Moneda', ancho: 8 }, { titulo: 'Monto en su moneda', tipo: 'numero', ancho: 16 }] : []),
      { titulo: `Monto (${B})`, tipo: 'dinero', ancho: 14 }, { titulo: `Efecto en tu dinero (${B})`, tipo: 'dinero', ancho: 22 },
      { titulo: 'Destino', ancho: 26 }, { titulo: 'Viaje', ancho: 16 }, { titulo: 'Nota', ancho: 36 }, { titulo: 'Foto', ancho: 7 },
    ],
    filas: movs.filter(m => m.tipo !== 'valor-inversion').map(m => {
      const divisa = !esBase(m.moneda) ? [m.moneda, pesos(Math.abs(m.montoC))] : m.original ? [m.original.moneda, pesos(m.original.montoC)] : [B, pesos(Math.abs(m.montoC))];
      const enBase = m.tipo === 'cambio' ? (esBase(m.moneda) ? m.montoC : val.valores.get(m.id) ?? 0) : valorBase(m, val);
      const nota = [m.nota, m.estimado ? 'cobro estimado' : '', m.msi?.n ? `mensualidad ${m.msi.n} de ${m.msi.de}` : '', m.msi?.meses ? `${m.msi.meses} meses sin intereses` : ''].filter(Boolean).join(' · ');
      return [
        m.fecha, TIPO_MOV[m.tipo] || m.tipo, cat.get(m.categoriaId)?.nombre ?? '', nomBolsa(m.bolsa), nomCuenta(m.msi?.cuenta ?? m.cuenta, m.bolsa),
        ...(hayDivisas ? divisa : []), pesos(Math.abs(enBase)), pesos(deltaVista(m, 'todo')),
        destino(m), viaje.get(m.viajeId)?.nombre ?? '', nota, m.fotoId ? 'Sí' : '',
      ];
    }),
  };

  const s = saldos(movs);
  const hojas = [hMovs, {
    nombre: 'Cuentas',
    columnas: [{ titulo: 'Cuenta', ancho: 22 }, { titulo: 'Tipo', ancho: 18 }, { titulo: 'Bolsa', ancho: 11 }, { titulo: `Saldo (${B})`, tipo: 'dinero', ancho: 14 },
      { titulo: 'Límite', tipo: 'dinero', ancho: 12 }, { titulo: 'Disponible', tipo: 'dinero', ancho: 12 }, { titulo: 'Corte', tipo: 'numero', ancho: 7 }, { titulo: 'Pago', tipo: 'numero', ancho: 7 }, { titulo: 'Otras monedas', ancho: 22 }],
    filas: cuentas.filter(c => !c.archivada || s[c.bolsa]?.[c.cuenta]).map(c => {
      const e = c.tipo === 'credito' ? estadoTarjeta(c, movs) : null;
      return [c.nombre, TIPOS_CUENTA[c.tipo]?.nombre ?? '', nomBolsa(c.bolsa), pesos(s[c.bolsa]?.[c.cuenta] ?? 0),
        c.limiteC ? pesos(c.limiteC) : '', e?.disponible != null ? pesos(e.disponible) : '', c.diaCorte || '', c.diaPago || '',
        divisasDeCuenta(val, c.bolsa, c.cuenta).map(d => `${(d.qty / 100).toFixed(2)} ${d.moneda}`).join(' · ')];
    }),
  }];
  if (inversiones.length) {
    hojas.push({
      nombre: 'Inversiones',
      columnas: [{ titulo: 'Inversión', ancho: 22 }, { titulo: 'Bolsa', ancho: 11 }, { titulo: 'Moneda', ancho: 8 }, { titulo: 'Metiste', tipo: 'numero', ancho: 12 },
        { titulo: 'Sacaste', tipo: 'numero', ancho: 12 }, { titulo: 'Vale hoy', tipo: 'numero', ancho: 12 }, { titulo: 'Ganancia', tipo: 'numero', ancho: 12 },
        { titulo: 'Rendimiento %', tipo: 'numero', ancho: 13 }, { titulo: 'Actualizado', tipo: 'fecha', ancho: 12 }, { titulo: `Vale hoy aprox. (${B})`, tipo: 'dinero', ancho: 18 }, { titulo: 'Estado', ancho: 10 }],
      filas: inversiones.map(i => {
        const e = estadoInversion(i, movs);
        const t = tasaInversion(i, movs, esBase(i.moneda) ? 1 : tasaActual(val, i.moneda));
        return [i.nombre, nomBolsa(i.bolsa), i.moneda || B, pesos(e.metido), pesos(e.sacado), pesos(e.valor), pesos(e.ganancia),
          e.rendimiento == null ? '' : Math.round(e.rendimiento * 1000) / 10, e.ultimaAct ?? '', t ? pesos(Math.round(e.valor * t)) : '', i.archivada ? 'Oculta' : 'Activa'];
      }),
    });
  }
  if (fijos.length) {
    hojas.push({
      nombre: 'Gastos fijos',
      columnas: [{ titulo: 'Gasto fijo', ancho: 24 }, { titulo: 'Categoría', ancho: 20 }, { titulo: 'Bolsa', ancho: 11 }, { titulo: 'Cuenta', ancho: 14 },
        { titulo: `Monto (${B})`, tipo: 'dinero', ancho: 14 }, { titulo: `Tu parte (${B})`, tipo: 'dinero', ancho: 14 }, { titulo: 'Cada cuánto', ancho: 14 },
        { titulo: 'Día', tipo: 'numero', ancho: 6 }, { titulo: 'Próximo', tipo: 'fecha', ancho: 12 }, { titulo: 'Dividido con', ancho: 22 }],
      filas: [...fijos].sort((a, b) => (a.proxima < b.proxima ? -1 : 1)).map(f => [f.nombre || cat.get(f.categoriaId)?.nombre || '', cat.get(f.categoriaId)?.nombre ?? '', nomBolsa(f.bolsa),
        nomCuenta(f.cuenta, f.bolsa), pesos(f.montoC), pesos(parteFijo(f)), CADA_MESES[f.cadaMeses || 1], f.dia, f.proxima, (f.division?.personas || []).join(', ')]),
    });
  }
  const vs = [...ventas].sort(porFecha);
  if (vs.length) {
    hojas.push({
      nombre: 'Ventas',
      columnas: [
        { titulo: 'Fecha', tipo: 'fecha', ancho: 12 }, { titulo: 'Cliente o proyecto', ancho: 24 }, { titulo: 'Concepto', ancho: 28 },
        { titulo: 'Tipo', ancho: 11 }, { titulo: 'Total', tipo: 'dinero' }, { titulo: 'Costos', tipo: 'dinero' },
        { titulo: 'Limpio', tipo: 'dinero' }, { titulo: 'Margen', tipo: 'porcentaje', ancho: 10 },
        { titulo: 'Cobrado al momento', tipo: 'dinero', ancho: 18 }, { titulo: 'Bolsa', ancho: 11 }, { titulo: 'Cuenta', ancho: 11 }, { titulo: 'Nota', ancho: 30 },
      ],
      filas: vs.map(v => [
        v.fecha, v.cliente, v.concepto, v.tipoVenta === 'reventa' ? 'Reventa' : 'Servicio', pesos(v.totalC), pesos(costosVenta(v)),
        pesos(limpioVenta(v)), v.totalC > 0 ? limpioVenta(v) / v.totalC : 0, pesos(v.cobradoC), nomBolsa(v.bolsa), nomCuenta(v.cuenta, v.bolsa), v.nota || '',
      ]),
    }, {
      nombre: 'Costos de ventas',
      columnas: [{ titulo: 'Fecha', tipo: 'fecha', ancho: 12 }, { titulo: 'Cliente o proyecto', ancho: 24 }, { titulo: 'Venta', ancho: 28 }, { titulo: 'Costo', ancho: 28 }, { titulo: 'Monto', tipo: 'dinero' }, { titulo: 'Se debe a', ancho: 22 }],
      filas: vs.flatMap(v => (v.costos || []).map(k => [v.fecha, v.cliente, v.concepto, k.concepto, pesos(k.montoC), k.debeA || ''])),
    });
  }

  const ds = [...deudas].sort(porFecha);
  const columnasDeuda = quien => [
    { titulo: 'Fecha', tipo: 'fecha', ancho: 12 }, { titulo: quien, ancho: 22 }, { titulo: 'Concepto', ancho: 28 }, { titulo: 'Tipo', ancho: 16 },
    { titulo: 'Bolsa', ancho: 11 }, { titulo: 'Monto', tipo: 'dinero' }, { titulo: 'Ya pagado', tipo: 'dinero' }, { titulo: 'Falta', tipo: 'dinero' },
    { titulo: 'Estado', ancho: 11 }, { titulo: 'Plazos', ancho: 30 },
  ];
  const filaDeuda = d => {
    const e = estadoDeuda(d, movimientos);
    const ep = estadoPlazos(d, e);
    const plazos = d.plazos?.n ? `${d.plazos.n} pagos de ${pesos(d.plazos.montoC)} ${FRECUENCIAS[d.plazos.frecuencia] || ''}${ep?.siguiente ? ` · siguiente ${ep.siguiente.fecha}` : ''}` : d.vence ? `vence ${d.vence}` : '';
    return [d.fecha, d.persona, d.concepto, ORIGEN_DEUDA[d.origen] || '', nomBolsa(d.bolsa), pesos(d.montoC), pesos(e.abonado), pesos(e.pendiente), e.pagada ? 'Pagada' : 'Pendiente', plazos];
  };
  hojas.push({ nombre: 'Me deben', columnas: columnasDeuda('Quién'), filas: ds.filter(d => !esYoDebo(d)).map(filaDeuda) });
  const yo = ds.filter(esYoDebo);
  if (yo.length) hojas.push({ nombre: 'Yo debo', columnas: columnasDeuda('A quién'), filas: yo.map(filaDeuda) });

  if (viajes.length) {
    const vjs = [...viajes].sort((a, b) => (a.inicio < b.inicio ? -1 : 1));
    hojas.push({
      nombre: 'Viajes',
      columnas: [
        { titulo: 'Viaje', ancho: 22 }, { titulo: 'Inicio', tipo: 'fecha', ancho: 12 }, { titulo: 'Fin', tipo: 'fecha', ancho: 12 }, { titulo: 'Monedas', ancho: 14 },
        { titulo: `Gastos (${B})`, tipo: 'dinero', ancho: 14 }, { titulo: `Tipo de cambio (${B})`, tipo: 'dinero', ancho: 18 }, { titulo: `Total (${B})`, tipo: 'dinero', ancho: 14 },
        { titulo: 'Días', tipo: 'numero', ancho: 7 }, { titulo: `Promedio por día (${B})`, tipo: 'dinero', ancho: 20 }, { titulo: `Presupuesto (${B})`, tipo: 'dinero', ancho: 16 },
      ],
      filas: vjs.map(v => {
        const r = resumenViaje(v, movs, val, v.fin || undefined);
        return [v.nombre, v.inicio, v.fin || '', (v.monedas || []).join(', '), pesos(r.gastosC), pesos(r.tipoCambioC), pesos(r.totalC), r.dias, pesos(r.promedioDiaC), v.presupuestoC ? pesos(v.presupuestoC) : ''];
      }),
    });
  }

  const meses = [...new Set(movs.map(m => mesDe(m.fecha)))].sort();
  const bolsas = movs.some(m => m.bolsa === 'negocio') ? ['personal', 'negocio'] : ['personal'];
  hojas.push({
    nombre: 'Resumen por mes',
    columnas: [{ titulo: 'Mes', ancho: 10 }, { titulo: 'Bolsa', ancho: 11 }, { titulo: `Entró (${B})`, tipo: 'dinero' }, { titulo: `Salió (${B})`, tipo: 'dinero' }, { titulo: `Te quedó (${B})`, tipo: 'dinero' }],
    filas: meses.flatMap(ym => bolsas.map(b => {
      const r = resumenMes(movs, ym, b, val);
      return [ym, nomBolsa(b), pesos(r.ingresos), pesos(r.gastos), pesos(r.neto)];
    })),
  }, {
    nombre: 'Gastos por categoría',
    columnas: [{ titulo: 'Mes', ancho: 10 }, { titulo: 'Bolsa', ancho: 11 }, { titulo: 'Categoría', ancho: 24 }, { titulo: `Monto (${B})`, tipo: 'dinero' }],
    filas: meses.flatMap(ym => bolsas.flatMap(b =>
      resumenMes(movs, ym, b, val).categorias.map(x => [ym, nomBolsa(b), cat.get(x.id)?.nombre ?? 'Sin categoría', pesos(x.total)]))),
  });
  return hojas;
}

export const crearExcel = datos => crearXlsx(hojasExcel(datos));
