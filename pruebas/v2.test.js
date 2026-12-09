// Pruebas de la v2.0: divisas, viajes, «Yo debo», plazos y dividir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  saldos, resumenMes, deltaVista, deltaDivisa, estadoDeuda, movimientoAbono, movimientoPrestamo, totalPorCobrar, totalQueDebo,
  fechaPlazo, estadoPlazos, proximosPagos, partesIguales, dividirGasto, viajeEnCurso, resumenViaje, CAT_TIPO_CAMBIO,
} from '../js/calc.js';
import { valuarDivisas, valorBase, tasaActual, listaTenencias } from '../js/divisas.js';
import { fmt, sumarMesesAFecha } from '../js/dinero.js';
import { fijarMonedaBase } from '../js/monedas.js';

let n = 0;
const mov = (o) => ({ id: `m${++n}`, fecha: '2026-12-10', bolsa: 'personal', cuenta: 'efectivo', creado: n, ...o });

test('cambio de pesos a euros, gasto en euros y regreso con pérdida', () => {
  const movs = [
    mov({ tipo: 'ajuste', montoC: 1000000, cuenta: 'banco' }), // $10,000 en banco
    mov({ id: 'c1', tipo: 'cambio', montoC: 200000, cuenta: 'banco', monedaDestino: 'EUR', montoDestinoC: 9800, bolsaDestino: 'personal', cuentaDestino: 'efectivo' }),
    mov({ id: 'g1', tipo: 'gasto', moneda: 'EUR', montoC: 1200, categoriaId: 'comida', fecha: '2026-12-12' }),
    mov({ id: 'c2', tipo: 'cambio', moneda: 'EUR', montoC: 8600, monedaDestino: 'MXN', montoDestinoC: 170000, bolsaDestino: 'personal', cuentaDestino: 'banco', fecha: '2026-12-20' }),
  ];
  const val = valuarDivisas(movs);
  // €12 a $20.408163/€ = $244.90
  assert.equal(val.valores.get('g1'), 24490);
  // Los €86 restantes costaron $1,755.10; regresaron $1,700 → pérdida de $55.10
  assert.equal(val.diferencias.get('c2'), -5510);
  const s = saldos(movs);
  assert.equal(s.personal.banco, 1000000 - 200000 + 170000);
  assert.equal(s.personal.efectivo, 0); // los euros no se mezclan con los pesos
  const r = resumenMes(movs, '2026-12');
  assert.equal(r.gastos, 24490 + 5510);
  assert.equal(r.categorias.find(c => c.id === CAT_TIPO_CAMBIO).total, 5510);
  assert.equal(listaTenencias(val).length, 0); // ya no quedan euros
});

test('ganancia al regresar divisas cuenta como ingreso', () => {
  const movs = [
    mov({ id: 'c1', tipo: 'cambio', montoC: 100000, cuenta: 'banco', monedaDestino: 'USD', montoDestinoC: 5000, bolsaDestino: 'personal', cuentaDestino: 'efectivo' }),
    mov({ id: 'c2', tipo: 'cambio', moneda: 'USD', montoC: 5000, monedaDestino: 'MXN', montoDestinoC: 105000, bolsaDestino: 'personal', cuentaDestino: 'banco' }),
  ];
  const r = resumenMes(movs, '2026-12');
  assert.equal(r.ingresos, 5000);
  assert.equal(r.gastos, 0);
});

test('tenencias, tasa y movimientos en divisa', () => {
  const movs = [
    mov({ id: 'c1', tipo: 'cambio', montoC: 200000, cuenta: 'banco', monedaDestino: 'EUR', montoDestinoC: 10000, bolsaDestino: 'personal', cuentaDestino: 'efectivo' }),
    mov({ id: 'c2', tipo: 'cambio', montoC: 220000, cuenta: 'banco', monedaDestino: 'EUR', montoDestinoC: 10000, bolsaDestino: 'personal', cuentaDestino: 'efectivo' }),
    mov({ id: 'g', tipo: 'gasto', moneda: 'EUR', montoC: 5000, categoriaId: 'comida' }),
  ];
  const val = valuarDivisas(movs);
  assert.equal(val.valores.get('g'), 105000); // costo promedio $21/€
  assert.equal(Math.round(tasaActual(val, 'EUR') * 100), 2100);
  const t = listaTenencias(val);
  assert.deepEqual(t.map(x => [x.moneda, x.qty, x.costo]), [['EUR', 15000, 315000]]);
  assert.deepEqual(deltaDivisa(movs[2], 'todo'), { moneda: 'EUR', delta: -5000 });
  assert.equal(deltaVista(movs[0], 'todo'), -200000);
  assert.equal(valorBase({ montoC: 500 }, val), 500);
});

test('pago con tarjeta en el extranjero: gasto en pesos con el monto original', () => {
  const movs = [mov({ id: 't', tipo: 'gasto', montoC: 91850, cuenta: 'banco', categoriaId: 'hospedaje', original: { moneda: 'EUR', montoC: 4500 }, viajeId: 'v1' })];
  assert.equal(resumenMes(movs, '2026-12').gastos, 91850);
  const rv = resumenViaje({ id: 'v1', inicio: '2026-12-10', fin: '2026-12-14' }, movs, null, '2026-12-20');
  assert.deepEqual(rv.monedas.map(x => [x.moneda, x.montoC, x.baseC]), [['EUR', 4500, 91850]]);
  assert.equal(rv.dias, 5);
  assert.equal(rv.promedioDiaC, 18370);
});

test('resumen de viaje con efectivo en divisa y pérdida cambiaria', () => {
  const v = { id: 'v', inicio: '2026-12-10', fin: '2026-12-12' };
  const movs = [
    mov({ id: 'c1', tipo: 'cambio', montoC: 100000, cuenta: 'banco', monedaDestino: 'EUR', montoDestinoC: 5000, bolsaDestino: 'personal', cuentaDestino: 'efectivo', viajeId: 'v' }),
    mov({ id: 'g', tipo: 'gasto', moneda: 'EUR', montoC: 4000, categoriaId: 'comida', viajeId: 'v' }),
    mov({ id: 'c2', tipo: 'cambio', moneda: 'EUR', montoC: 1000, monedaDestino: 'MXN', montoDestinoC: 18000, bolsaDestino: 'personal', cuentaDestino: 'banco', viajeId: 'v' }),
    mov({ id: 'x', tipo: 'gasto', montoC: 999, categoriaId: 'comida' }), // fuera del viaje
  ];
  const rv = resumenViaje(v, movs, null, '2026-12-30');
  assert.equal(rv.gastosC, 80000);
  assert.equal(rv.tipoCambioC, 2000);
  assert.equal(rv.totalC, 82000);
  assert.equal(rv.dias, 3);
  assert.equal(viajeEnCurso([v], '2026-12-11')?.id, 'v');
  assert.equal(viajeEnCurso([v], '2026-12-13'), null);
});

test('yo debo: me prestaron dinero (neutro) y lo devuelvo en partes', () => {
  const d = { id: 'd1', direccion: 'yo-debo', origen: 'prestado', persona: 'Ana', montoC: 300000, fecha: '2026-12-01', bolsa: 'personal' };
  const entra = movimientoPrestamo(d, 'banco');
  assert.equal(entra.tipo, 'prestamo-recibido');
  const pago = movimientoAbono(d, { id: 'a1', montoC: 50000, cuenta: 'banco', fecha: '2026-12-05' });
  assert.equal(pago.tipo, 'pago-prestamo');
  const movs = [entra, pago];
  assert.equal(saldos(movs).personal.banco, 250000);
  assert.equal(resumenMes(movs, '2026-12').gastos, 0);
  assert.equal(resumenMes(movs, '2026-12').ingresos, 0);
  assert.equal(estadoDeuda(d, movs).pendiente, 250000);
  assert.equal(totalQueDebo([d], movs), 250000);
  assert.equal(totalPorCobrar([d], movs), 0);
});

test('yo debo: lo fiado cuenta como gasto de su categoría cuando se paga', () => {
  const d = { id: 'd2', direccion: 'yo-debo', origen: 'fiado', persona: 'Ferretería', concepto: 'Material', categoriaId: 'material', montoC: 120000, fecha: '2026-11-20', bolsa: 'negocio' };
  const pago = movimientoAbono(d, { id: 'a', montoC: 40000, cuenta: 'efectivo', fecha: '2026-12-03' });
  assert.equal(pago.tipo, 'gasto');
  assert.equal(pago.categoriaId, 'material');
  assert.equal(resumenMes([pago], '2026-11').gastos, 0);
  assert.equal(resumenMes([pago], '2026-12').gastos, 40000);
});

test('plazos: fechas, siguiente pago y próximos vencimientos', () => {
  assert.equal(sumarMesesAFecha('2026-01-31', 1), '2026-02-28');
  assert.equal(fechaPlazo({ frecuencia: 'mensual', primerPago: '2026-12-15' }, 2), '2027-02-15');
  assert.equal(fechaPlazo({ frecuencia: 'semanal', primerPago: '2026-12-15' }, 2), '2026-12-29');
  assert.equal(fechaPlazo({ frecuencia: 'quincenal', primerPago: '2026-12-01' }, 3), '2027-01-16');
  const d = { id: 'p', direccion: 'yo-debo', origen: 'fiado', persona: 'Tienda', montoC: 600000, fecha: '2026-11-01', bolsa: 'personal',
    plazos: { n: 6, montoC: 100000, frecuencia: 'mensual', primerPago: '2026-11-15' } };
  const movs = [movimientoAbono(d, { id: 'a', montoC: 100000, cuenta: 'banco', fecha: '2026-11-15' })];
  const ep = estadoPlazos(d, estadoDeuda(d, movs), '2026-12-10');
  assert.equal(ep.pagados, 1);
  assert.deepEqual(ep.siguiente, { numero: 2, fecha: '2026-12-15', montoC: 100000, vencido: false });
  const prox = proximosPagos([d], movs, '2026-12-10');
  assert.equal(prox.length, 1);
  assert.equal(prox[0].numero, 2);
  assert.equal(proximosPagos([d], movs, '2026-12-01').length, 0); // faltan más de 7 días
  const vencida = { ...d, id: 'v', plazos: null, vence: '2026-12-01' };
  assert.equal(proximosPagos([vencida], [], '2026-12-10')[0].vencido, true);
});

test('dividir un gasto en pesos entre 3', () => {
  assert.deepEqual(partesIguales(100, 3), [34, 33, 33]);
  const g = { id: 'g', tipo: 'gasto', montoC: 90000, cuenta: 'banco', bolsa: 'personal', categoriaId: 'comida', fecha: '2026-12-10', nota: 'Cena', creado: 1 };
  const { movs, deudas } = dividirGasto(g, [{ persona: 'Luis', montoC: 30000 }, { persona: 'Ana ', montoC: 30000 }]);
  assert.equal(movs[0].montoC, 30000); // mi parte
  assert.equal(movs[0].tipo, 'gasto');
  assert.deepEqual(movs.slice(1).map(m => [m.tipo, m.montoC, m.deudaId]), [['prestamo', 30000, 'g-a0'], ['prestamo', 30000, 'g-a1']]);
  assert.equal(deudas[1].persona, 'Ana');
  assert.equal(saldos(movs).personal.banco, -90000);
  assert.equal(resumenMes(movs, '2026-12').gastos, 30000);
  assert.equal(totalPorCobrar(deudas, movs), 60000);
  // Cuando Luis paga, regresa como reembolso (no es ingreso)
  const pago = movimientoAbono(deudas[0], { id: 'r', montoC: 30000, cuenta: 'banco', fecha: '2026-12-11' });
  assert.equal(pago.tipo, 'reembolso');
});

test('dividir un gasto en euros en efectivo', () => {
  const g = { id: 'e', tipo: 'gasto', moneda: 'EUR', montoC: 6000, cuenta: 'efectivo', bolsa: 'personal', categoriaId: 'comida', fecha: '2026-12-10', viajeId: 'v', creado: 1 };
  const { movs, deudas } = dividirGasto(g, [{ persona: 'Luis', montoC: 2000 }], 20.5);
  assert.equal(movs[0].montoC, 4000);
  assert.equal(movs[1].moneda, 'EUR');
  assert.equal(deudas[0].montoC, 41000);
  assert.deepEqual(deudas[0].original, { moneda: 'EUR', montoC: 2000 });
  assert.equal(deudas[0].viajeId, 'v');
});

test('dividir un pago con tarjeta (pesos, con monto original en euros)', () => {
  const g = { id: 't', tipo: 'gasto', montoC: 120000, cuenta: 'banco', bolsa: 'personal', original: { moneda: 'EUR', montoC: 6000 }, fecha: '2026-12-10', creado: 1 };
  const { movs, deudas } = dividirGasto(g, [{ persona: 'Luis', montoC: 3000 }]);
  assert.equal(movs[0].montoC, 60000);
  assert.deepEqual(movs[0].original, { moneda: 'EUR', montoC: 3000 });
  assert.equal(deudas[0].montoC, 60000);
  assert.deepEqual(deudas[0].original, { moneda: 'EUR', montoC: 3000 });
});

test('moneda principal distinta: los dólares son la base', () => {
  fijarMonedaBase('USD');
  try {
    assert.equal(fmt(1250), '$12.50');
    assert.equal(fmt(1250, { moneda: 'MXN' }), 'MXN 12.50');
    const movs = [mov({ tipo: 'ingreso', moneda: 'USD', montoC: 1000, categoriaId: 'honorarios' })];
    assert.equal(saldos(movs).personal.efectivo, 1000);
  } finally {
    fijarMonedaBase('MXN');
  }
});

test('v2.1: varias cuentas por bolsa y tarjetas de crédito', async () => {
  const { cuentasIniciales, saldoVista, estadoTarjeta, pagosTarjetas } = await import('../js/calc.js');
  const cuentas = [...cuentasIniciales(), { id: 'personal|oro', cuenta: 'oro', bolsa: 'personal', nombre: 'Oro', tipo: 'credito', limiteC: 3000000, diaCorte: 5, diaPago: 25 },
    { id: 'negocio|b2', cuenta: 'b2', bolsa: 'negocio', nombre: 'Banco 2', tipo: 'debito' }];
  const movs = [
    mov({ tipo: 'ajuste', montoC: 1000000, cuenta: 'banco', fecha: '2026-11-01' }),
    mov({ tipo: 'gasto', montoC: 500000, cuenta: 'oro', categoriaId: 'ropa', fecha: '2026-11-20' }), // antes del corte del 5 dic
    mov({ tipo: 'gasto', montoC: 120000, cuenta: 'oro', categoriaId: 'comida', fecha: '2026-12-07' }), // después del corte
    mov({ tipo: 'transferencia', montoC: 200000, cuenta: 'banco', bolsa: 'personal', cuentaDestino: 'oro', bolsaDestino: 'personal', fecha: '2026-12-08' }), // pago parcial
    mov({ tipo: 'ingreso', montoC: 300000, cuenta: 'b2', bolsa: 'negocio', categoriaId: 'honorarios', fecha: '2026-12-01' }),
  ];
  const s = saldos(movs);
  assert.equal(s.personal.oro, -420000);
  assert.equal(s.negocio.b2, 300000);
  const v = saldoVista(s, 'todo', cuentas);
  assert.equal(v.total, 800000 + 300000); // efectivo + débito; la tarjeta va aparte
  assert.equal(v.deudaTarjetas, 420000);
  assert.equal(resumenMes(movs, '2026-12').gastos, 120000); // pagar la tarjeta no es gasto
  const e = estadoTarjeta(cuentas[4], movs, '2026-12-10');
  assert.equal(e.deuda, 420000);
  assert.equal(e.disponible, 2580000);
  assert.deepEqual(e.pago, { fecha: '2026-12-25', corte: '2026-12-05', deudaAlCorte: 500000, paraNoIntereses: 300000, dias: 15 });
  assert.equal(pagosTarjetas(cuentas, movs, '2026-12-10').length, 0); // faltan más de 7 días
  assert.equal(pagosTarjetas(cuentas, movs, '2026-12-20')[0].e.pago.paraNoIntereses, 300000);
  // Si el día de pago es antes del de corte (corte 20, pago 10), el corte es el del mes anterior.
  const e2 = estadoTarjeta({ ...cuentas[4], diaCorte: 20, diaPago: 10 }, movs, '2026-12-01');
  assert.equal(e2.pago.corte, '2026-11-20');
  assert.equal(e2.pago.fecha, '2026-12-10');
});

test('v2.2: cuenta de débito con pesos y euros (multimoneda)', async () => {
  const { saldoVista } = await import('../js/calc.js');
  const { divisasDeCuenta } = await import('../js/divisas.js');
  fijarMonedaBase('MXN');
  const cuentas = [
    { bolsa: 'personal', cuenta: 'efectivo', tipo: 'efectivo' },
    { bolsa: 'personal', cuenta: 'rev', tipo: 'debito', monedas: ['EUR'] },
  ];
  const movs = [
    mov({ tipo: 'ajuste', cuenta: 'rev', montoC: 500000, nota: 'Saldo inicial' }),
    mov({ tipo: 'ajuste', cuenta: 'rev', moneda: 'EUR', montoC: 20000, tasa: 20.5, nota: 'Saldo inicial' }), // €200 a $20.50
    mov({ tipo: 'cambio', cuenta: 'rev', moneda: '', montoC: 210000, cuentaDestino: 'rev', bolsaDestino: 'personal', monedaDestino: 'EUR', montoDestinoC: 10000 }), // $2,100 → €100
    mov({ tipo: 'gasto', cuenta: 'rev', moneda: 'EUR', montoC: 3000, categoriaId: 'comida' }), // €30
  ];
  const val = valuarDivisas(movs);
  const d = divisasDeCuenta(val, 'personal', 'rev');
  assert.equal(d.length, 1);
  assert.equal(d[0].moneda, 'EUR');
  assert.equal(d[0].qty, 27000); // €270
  // costo promedio: (4100 + 2100) / 300 = 20.6667 por euro; se van €30 → $620
  assert.equal(valorBase(movs[3], val), 62000);
  assert.equal(d[0].costo, 620000 - 62000);
  const s = saldos(movs);
  assert.equal(s.personal.rev, 290000); // $5,000 − $2,100
  const v = saldoVista(s, 'todo', cuentas, val);
  assert.equal(v.divisas, 558000);
  assert.equal(v.total, 290000 + 558000);
  assert.equal(saldoVista(s, 'todo', cuentas).total, 290000); // sin valuación, como antes
  assert.equal(saldoVista(s, 'negocio', cuentas, val).divisas, 0);
});

test('v2.3: inversiones en pesos (desde cuenta y solo anotadas) y en dólares', async () => {
  const { estadoInversion, tasaInversion, resumenInversiones, saldoVista, tocaVista } = await import('../js/calc.js');
  fijarMonedaBase('MXN');
  const cetes = { id: 'cetes', nombre: 'Cetes', bolsa: 'personal', moneda: '' };
  const gbm = { id: 'gbm', nombre: 'GBM', bolsa: 'negocio', moneda: 'USD' };
  const movs = [
    mov({ tipo: 'ajuste', cuenta: 'banco', montoC: 1000000, fecha: '2026-12-01' }),
    mov({ tipo: 'inversion', inversionId: 'cetes', cuenta: 'banco', moneda: '', montoC: 150000, montoInvC: 150000, fecha: '2026-12-02' }), // metes $1,500
    mov({ tipo: 'inversion', inversionId: 'cetes', cuenta: null, moneda: '', montoC: 0, montoInvC: 50000, fecha: '2026-12-02' }), // ya tenías $500 (anotado)
    mov({ tipo: 'valor-inversion', inversionId: 'cetes', montoInvC: 210000, fecha: '2026-12-20' }), // vale $2,100
    mov({ tipo: 'retiro-inversion', inversionId: 'cetes', cuenta: 'efectivo', moneda: '', montoC: 30000, montoInvC: 30000, fecha: '2026-12-21' }), // sacas $300
    mov({ tipo: 'inversion', inversionId: 'gbm', bolsa: 'negocio', cuenta: 'banco', moneda: '', montoC: 200000, montoInvC: 10000, fecha: '2026-12-03' }), // $2,000 → 100 USD
    mov({ tipo: 'valor-inversion', inversionId: 'gbm', bolsa: 'negocio', montoInvC: 11000, fecha: '2026-12-20' }), // vale 110 USD
  ];
  const e = estadoInversion(cetes, movs);
  assert.deepEqual([e.metido, e.sacado, e.neto, e.valor, e.ganancia], [200000, 30000, 170000, 180000, 10000]);
  assert.equal(e.ultimaAct, '2026-12-20');
  // Las cuentas: −1,500 del banco, +300 al efectivo; lo anotado no mueve nada.
  const s = saldos(movs);
  assert.equal(s.personal.banco, 1000000 - 150000);
  assert.equal(s.personal.efectivo, 30000);
  assert.equal(s.negocio.banco, -200000);
  // Ni gasto ni ingreso.
  const r = resumenMes(movs, '2026-12');
  assert.equal(r.gastos, 0); assert.equal(r.ingresos, 0);
  // Dólares: te costaron $20 cada uno.
  assert.equal(tasaInversion(gbm, movs), 20);
  const eg = estadoInversion(gbm, movs);
  assert.equal(eg.ganancia, 1000);
  const ri = resumenInversiones([cetes, gbm], movs, 'todo');
  assert.deepEqual([ri.valor, ri.neto, ri.ganancia, ri.n], [180000 + 220000, 170000 + 200000, 10000 + 20000, 2]);
  assert.equal(resumenInversiones([cetes, gbm], movs, 'personal').valor, 180000);
  // Solo anotada en dólares sin tipo de cambio: no se suma y se avisa.
  const btc = { id: 'btc', bolsa: 'personal', moneda: 'USD' };
  const m2 = [mov({ tipo: 'inversion', inversionId: 'btc', cuenta: null, moneda: '', montoC: 0, montoInvC: 5000 })];
  assert.equal(resumenInversiones([btc], m2).sinTasa, 1);
  assert.equal(resumenInversiones([{ ...btc, tasa: 18 }], m2).valor, 90000);
  assert.equal(resumenInversiones([btc], m2, 'todo', () => 19).valor, 95000);
  // En listas: el valor no aparece; lo anotado aparece en su bolsa.
  assert.equal(tocaVista(movs[3], 'todo'), false);
  assert.equal(tocaVista(movs[2], 'personal'), true);
  assert.equal(tocaVista(movs[2], 'negocio'), false);
  assert.equal(saldoVista(s, 'todo').total, 1000000 - 150000 + 30000 - 200000);
});

test('v2.4: venta con costo que se debe a un proveedor', async () => {
  const { deudasDeCostos, pendientesDeVenta, movimientosDeVenta, deudaDeVenta, resumenVentas } = await import('../js/calc.js');
  fijarMonedaBase('MXN');
  // Vendes en $1,500, te pagan $500; el material ($800) se lo debes a Proveedor; el envío ($100) ya lo pagaste.
  const v = { id: 'v1', fecha: '2026-12-05', cliente: 'Ana', concepto: 'Mesa', totalC: 150000, cobradoC: 50000, cuenta: 'banco', bolsa: 'negocio', creado: 1,
    costos: [{ concepto: 'Material', montoC: 80000, debeA: 'Proveedor' }, { concepto: 'Envío', montoC: 10000 }] };
  const movs = [mov({ tipo: 'ajuste', bolsa: 'negocio', cuenta: 'banco', montoC: 100000, fecha: '2026-12-01' }), ...movimientosDeVenta(v)];
  const deudas = [deudaDeVenta(v), ...deudasDeCostos(v)];
  assert.equal(deudas.length, 2);
  const dp = deudas[1];
  assert.deepEqual([dp.direccion, dp.persona, dp.montoC, dp.origen, dp.ventaId], ['yo-debo', 'Proveedor', 80000, 'costo', 'v1']);
  // El banco: +1,000 inicial +500 cobrado −100 envío; el material no sale de ninguna cuenta todavía.
  assert.equal(saldos(movs).negocio.banco, 100000 + 50000 - 10000);
  // El mes: vendiste 500 (cobrado), costos 900 en la fecha de la venta. La venta: 1,500 − 900 = 600 limpios.
  const r = resumenMes(movs, '2026-12', 'negocio');
  assert.equal(r.gastos, 90000);
  assert.equal(resumenVentas([v], '2026-12').limpioC, 60000);
  let p = pendientesDeVenta(v, deudas, movs);
  assert.deepEqual([p.teDeben, p.debes], [100000, 80000]);
  // Abonas $300 al proveedor desde el banco: no es otro gasto.
  movs.push(movimientoAbono(dp, { id: 'ab1', montoC: 30000, cuenta: 'banco', fecha: '2026-12-06' }));
  assert.equal(movs.at(-1).tipo, 'pago-prestamo');
  assert.equal(resumenMes(movs, '2026-12', 'negocio').gastos, 90000);
  assert.equal(saldos(movs).negocio.banco, 140000 - 30000);
  p = pendientesDeVenta(v, deudas, movs);
  assert.equal(p.debes, 50000);
  // Dos costos al mismo proveedor (aunque cambie mayúsculas) se juntan; al editar se conserva el registro.
  const v2 = { ...v, costos: [{ concepto: 'Madera', montoC: 50000, debeA: 'Proveedor' }, { concepto: 'Barniz', montoC: 20000, debeA: 'proveedor ' }] };
  const d2 = deudasDeCostos(v2, deudas);
  assert.equal(d2.length, 1);
  assert.equal(d2[0].montoC, 70000);
  assert.equal(d2[0].id, dp.id);
});

test('v2.6: compra a meses sin intereses', async () => {
  const { estadoTarjeta, movimientosMSI, avanceMSI } = await import('../js/calc.js');
  const tc = { id: 'personal|tc', bolsa: 'personal', cuenta: 'tc', tipo: 'credito', limiteC: 2000000, diaCorte: 20, diaPago: 10 };
  // Laptop de $12,000 a 12 MSI el 8 de diciembre con la tarjeta (corte 20, pago 10).
  const compra = { id: 'c1', tipo: 'compra-msi', montoC: 1200000, fecha: '2026-12-08', bolsa: 'personal', cuenta: 'tc', categoriaId: 'compras', nota: 'Laptop', msi: { meses: 12 }, creado: 1 };
  const cuotas = movimientosMSI(compra);
  assert.equal(cuotas.length, 12);
  assert.deepEqual(cuotas.slice(0, 3).map(q => q.fecha), ['2026-12-08', '2027-01-08', '2027-02-08']);
  assert.equal(cuotas.reduce((t, q) => t + q.montoC, 0), 1200000);
  const movs = [compra, ...cuotas];
  // Gasto del mes: solo la mensualidad; la compra no cuenta como gasto.
  assert.equal(resumenMes(movs, '2026-12').gastos, 100000);
  assert.equal(resumenMes(movs, '2027-01').gastos, 100000);
  // La tarjeta debe el total (y baja el disponible) pero el corte solo pide la mensualidad.
  let e = estadoTarjeta(tc, movs, '2026-12-21');
  assert.equal(e.deuda, 1200000);
  assert.equal(e.disponible, 800000);
  assert.equal(e.pago.corte, '2026-12-20');
  assert.equal(e.pago.paraNoIntereses, 100000);
  assert.equal(e.msi.porCobrar, 1100000);
  // Pagas la mensualidad el 5 de enero: ya no debes nada para este corte. En el corte de enero, otra mensualidad.
  movs.push({ id: 'p1', tipo: 'transferencia', montoC: 100000, fecha: '2027-01-05', bolsa: 'personal', cuenta: 'banco', bolsaDestino: 'personal', cuentaDestino: 'tc', creado: 99 });
  e = estadoTarjeta(tc, movs, '2027-01-06');
  assert.equal(e.pago.paraNoIntereses, 0);
  e = estadoTarjeta(tc, movs, '2027-01-21');
  assert.equal(e.pago.paraNoIntereses, 100000);
  assert.equal(e.deuda, 1100000);
  // Un gasto normal de contado se suma completo al corte.
  movs.push({ id: 'g1', tipo: 'gasto', montoC: 30000, fecha: '2027-01-15', bolsa: 'personal', cuenta: 'tc', categoriaId: 'comida', creado: 100 });
  assert.equal(estadoTarjeta(tc, movs, '2027-01-21').pago.paraNoIntereses, 130000);
  // Compra el día 31: las mensualidades caen el último día de los meses cortos.
  const c31 = { ...compra, id: 'c2', fecha: '2027-01-31', msi: { meses: 3 }, montoC: 100000 };
  assert.deepEqual(movimientosMSI(c31).map(q => [q.fecha, q.montoC]), [['2027-01-31', 33334], ['2027-02-28', 33333], ['2027-03-31', 33333]]);
  const a = avanceMSI(compra, '2027-01-08');
  assert.deepEqual([a.cobradas, a.falta, a.mensualidad], [2, 1000000, 100000]);
});

test('v2.7: gastos fijos', async () => {
  const { siguienteFijo, fijosPorAvisar, costoMensualFijos, parteFijo } = await import('../js/calc.js');
  const renta = { id: 'f1', nombre: 'Renta', montoC: 800000, bolsa: 'personal', cuenta: 'banco', cadaMeses: 1, dia: 5, proxima: '2026-12-05', division: { personas: ['Roomie'], modo: 'iguales', montos: {} } };
  const luz = { id: 'f2', nombre: 'Luz', montoC: 60000, bolsa: 'personal', cuenta: 'banco', cadaMeses: 2, dia: 31, proxima: '2027-01-31' };
  const spotify = { id: 'f3', nombre: 'Spotify', montoC: 13900, bolsa: 'personal', cuenta: 'tc', cadaMeses: 1, dia: 10, proxima: '2026-12-10' };
  // Siguiente fecha: cada mes el mismo día; la luz cada 2 meses, el 31 o el último día del mes.
  assert.equal(siguienteFijo(renta), '2027-01-05');
  assert.equal(siguienteFijo(luz), '2027-03-31');
  assert.equal(siguienteFijo({ ...luz, proxima: '2026-12-31' }), '2027-02-28');
  // El 8 de diciembre: la renta ya tocaba; Spotify toca en 2 días; la luz todavía no aparece.
  const av = fijosPorAvisar([renta, luz, spotify], '2026-12-08', 3);
  assert.deepEqual(av.map(x => [x.f.id, x.dias, x.pendientes]), [['f1', -3, 1], ['f3', 2, 0]]);
  // Si no abres la app en dos meses, la renta dice cuántas van sin registrar.
  assert.equal(fijosPorAvisar([renta], '2027-01-20', 3)[0].pendientes, 2);
  // Tu parte de la renta dividida con el roomie y el costo mensual (la luz de 2 meses cuenta la mitad).
  assert.equal(parteFijo(renta), 400000);
  assert.equal(parteFijo({ ...renta, division: { personas: ['Roomie'], modo: 'montos', montos: { Roomie: '3000' } } }), 500000);
  assert.equal(costoMensualFijos([renta, luz, spotify]), 400000 + 30000 + 13900);
  assert.equal(costoMensualFijos([{ ...spotify, pausado: true }]), 0);
});
