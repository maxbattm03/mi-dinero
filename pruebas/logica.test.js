import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aCentavos, fmt, aTextoMonto, conMiles, sumarMeses, diasEntre, fechaAmigable } from '../js/dinero.js';
import {
  saldos, saldoVista, deltaVista, resumenMes, serieMeses, movimientosDeVenta, deudaDeVenta, limpioVenta,
  resumenVentas, estadoDeuda, movimientoAbono, movimientoPrestamo, totalPorCobrar, CAT_VENTAS, CAT_COSTO, categoriasIniciales,
} from '../js/calc.js';

test('convierte texto a centavos sin errores de decimales', () => {
  assert.equal(aCentavos('1,234.50'), 123450);
  assert.equal(aCentavos('$80'), 8000);
  assert.equal(aCentavos('0.1'), 10);
  assert.equal(aCentavos('19.99'), 1999);
  assert.equal(aCentavos('.5'), 50);
  assert.equal(aCentavos('-25'), -2500);
  assert.ok(Number.isNaN(aCentavos('')));
  assert.ok(Number.isNaN(aCentavos('abc')));
  assert.ok(Number.isNaN(aCentavos('1.234')));
  assert.ok(Number.isNaN(aCentavos('.')));
});

test('formatea pesos mexicanos', () => {
  assert.equal(fmt(123450), '$1,234.50');
  assert.equal(fmt(-5000), '−$50.00');
  assert.equal(fmt(5000, { signo: true }), '+$50.00');
  assert.equal(fmt(0, { signo: true }), '$0.00');
  assert.equal(fmt(123456, { corto: true }), '$1,235');
  assert.equal(aTextoMonto(8000), '80');
  assert.equal(aTextoMonto(1250), '12.50');
  assert.equal(conMiles('1234567.8'), '1,234,567.8');
  assert.equal(conMiles('12.'), '12.');
});

test('fechas y meses', () => {
  assert.equal(sumarMeses('2026-12', 1), '2027-01');
  assert.equal(sumarMeses('2026-01', -1), '2025-12');
  assert.equal(sumarMeses('2026-03', -14), '2025-01');
  assert.equal(diasEntre('2026-02-27', '2026-03-01'), 2);
  assert.equal(fechaAmigable('2026-12-07', '2026-12-07'), 'Hoy');
  assert.equal(fechaAmigable('2026-12-06', '2026-12-07'), 'Ayer');
  assert.equal(fechaAmigable('2026-12-01', '2026-12-07'), 'martes 1 de diciembre');
});

const M = (o) => ({ id: Math.random().toString(36), fecha: '2026-12-05', bolsa: 'personal', cuenta: 'efectivo', ...o });

test('saldos por bolsa y cuenta, con movimientos internos neutrales', () => {
  const movs = [
    M({ tipo: 'ajuste', montoC: 100000, nota: 'Saldo inicial' }),
    M({ tipo: 'ajuste', montoC: 500000, cuenta: 'banco', bolsa: 'negocio' }),
    M({ tipo: 'gasto', montoC: 25050, categoriaId: 'comida' }),
    M({ tipo: 'ingreso', montoC: 300000, cuenta: 'banco', bolsa: 'negocio', categoriaId: 'honorarios' }),
    M({ tipo: 'transferencia', montoC: 50000, cuenta: 'banco', bolsa: 'negocio', cuentaDestino: 'efectivo', bolsaDestino: 'personal' }),
    M({ tipo: 'transferencia', montoC: 20000, cuenta: 'banco', bolsa: 'negocio', cuentaDestino: 'efectivo', bolsaDestino: 'negocio' }),
  ];
  const s = saldos(movs);
  assert.deepEqual(s, { personal: { efectivo: 124950, banco: 0 }, negocio: { efectivo: 20000, banco: 730000 } });
  assert.equal(saldoVista(s, 'todo').total, 874950);
  assert.equal(saldoVista(s, 'personal').total, 124950);
  // Un retiro de cajero no cambia el total del negocio; pagarse a sí mismo sí lo cambia por bolsa, pero no en total.
  assert.equal(deltaVista(movs[5], 'negocio'), 0);
  assert.equal(deltaVista(movs[4], 'negocio'), -50000);
  assert.equal(deltaVista(movs[4], 'personal'), 50000);
  assert.equal(deltaVista(movs[4], 'todo'), 0);
  // El resumen solo cuenta ingresos y gastos reales.
  const r = resumenMes(movs, '2026-12', 'todo');
  assert.equal(r.ingresos, 300000);
  assert.equal(r.gastos, 25050);
  assert.deepEqual(r.categorias, [{ id: 'comida', total: 25050 }]);
  assert.equal(resumenMes(movs, '2026-12', 'negocio').gastos, 0);
  assert.equal(serieMeses(movs, '2026-12', 6, 'todo').length, 6);
  assert.equal(serieMeses(movs, '2026-12', 6, 'todo')[5].ingresos, 300000);
});

test('venta con costos y cobro parcial: limpio, movimientos y me deben', () => {
  const v = {
    id: 'v1', fecha: '2026-12-03', cliente: 'Ana', concepto: 'Render', tipoVenta: 'servicio', totalC: 1000000, cobradoC: 400000,
    costos: [{ concepto: 'Impresión', montoC: 50000 }, { concepto: 'Traslado', montoC: 25000 }], cuenta: 'banco', bolsa: 'negocio', creado: 1,
  };
  assert.equal(limpioVenta(v), 925000);
  const movs = movimientosDeVenta(v);
  assert.equal(movs.length, 3);
  assert.equal(movs[0].tipo, 'ingreso');
  assert.equal(movs[0].montoC, 400000);
  assert.equal(movs[0].categoriaId, CAT_VENTAS);
  assert.ok(movs.slice(1).every(m => m.tipo === 'gasto' && m.categoriaId === CAT_COSTO));
  const d = deudaDeVenta(v);
  assert.equal(d.montoC, 600000);
  assert.equal(d.persona, 'Ana');
  assert.equal(deudaDeVenta({ ...v, cobradoC: 1000000 }), null);

  // Abonos: uno parcial y otro que liquida.
  const a1 = movimientoAbono(d, { id: 'a1', montoC: 200000, cuenta: 'efectivo', fecha: '2026-12-10' });
  const a2 = movimientoAbono(d, { id: 'a2', montoC: 400000, cuenta: 'banco', fecha: '2026-12-15' });
  assert.equal(a1.tipo, 'ingreso');
  assert.equal(a1.categoriaId, CAT_VENTAS);
  let todos = [...movs, a1];
  let e = estadoDeuda(d, todos);
  assert.equal(e.pendiente, 400000);
  assert.equal(e.pagada, false);
  todos = [...todos, a2];
  e = estadoDeuda(d, todos);
  assert.equal(e.pagada, true);
  assert.equal(totalPorCobrar([d], todos), 0);

  // Al final, el negocio recibió exactamente el total y pagó los costos.
  const s = saldos(todos);
  assert.equal(s.negocio.banco + s.negocio.efectivo, 1000000 - 75000);
  const rv = resumenVentas([v], '2026-12', 'negocio');
  assert.equal(rv.limpioC, 925000);
  assert.equal(rv.margen, 0.925);
  assert.equal(resumenVentas([v], '2026-12', 'personal').n, 0);
});

test('préstamo: sale y regresa sin contar como gasto ni ingreso', () => {
  const d = { id: 'd1', persona: 'Luis', concepto: 'Préstamo', montoC: 50000, fecha: '2026-12-01', origen: 'prestamo', bolsa: 'personal', creado: 1 };
  const p = movimientoPrestamo(d, 'efectivo');
  const a = movimientoAbono(d, { id: 'x', montoC: 50000, cuenta: 'banco', fecha: '2026-12-08' });
  assert.equal(p.tipo, 'prestamo');
  assert.equal(a.tipo, 'reembolso');
  const movs = [M({ tipo: 'ajuste', montoC: 100000 }), p, a];
  const s = saldos(movs);
  assert.equal(s.personal.efectivo, 50000);
  assert.equal(s.personal.banco, 50000);
  const r = resumenMes(movs, '2026-12');
  assert.equal(r.ingresos, 0);
  assert.equal(r.gastos, 0);
  assert.equal(estadoDeuda(d, movs).pagada, true);
});

test('me deben por persona: suma conceptos y reparte pagos de lo más antiguo a lo más nuevo', async () => {
  const { agruparPorPersona, repartirPago } = await import('../js/calc.js');
  const D = (id, persona, montoC, fecha, origen = 'otro') => ({ id, persona, concepto: id, montoC, fecha, origen, bolsa: 'personal', creado: 1 });
  const deudas = [D('tacos', 'Luis', 30000, '2026-12-01'), D('renta', 'luis ', 200000, '2026-11-15', 'prestamo'), D('render', 'Ana', 500000, '2026-12-02')];
  const movs = [movimientoAbono(deudas[1], { id: 'a', montoC: 50000, cuenta: 'efectivo', fecha: '2026-12-03' })];
  const grupos = agruparPorPersona(deudas, movs);
  assert.equal(grupos.length, 2);
  const luis = grupos.find(g => g.clave === 'luis');
  assert.equal(luis.items.length, 2);
  assert.equal(luis.total, 230000);
  assert.equal(luis.abonado, 50000);
  assert.equal(luis.pendiente, 180000);
  assert.equal(luis.desde, '2026-11-15');
  assert.equal(luis.items[0].d.id, 'renta'); // lo más antiguo primero
  // Pago de $1,600: primero liquida la renta ($1,500 pendientes) y el resto va a los tacos.
  const reparto = repartirPago(luis.pendientes, 160000);
  assert.deepEqual(reparto.map(x => [x.deuda.id, x.montoC]), [['renta', 150000], ['tacos', 10000]]);
  // Pagar todo deja a Luis en cero.
  const pagos = repartirPago(luis.pendientes, luis.pendiente).map((x, i) => movimientoAbono(x.deuda, { id: 'p' + i, montoC: x.montoC, cuenta: 'banco', fecha: '2026-12-08' }));
  const despues = agruparPorPersona(deudas, [...movs, ...pagos]).find(g => g.clave === 'luis');
  assert.equal(despues.pendiente, 0);
  assert.equal(despues.pendientes.length, 0);
  // La renta era préstamo: su pago no cuenta como ingreso; los tacos sí.
  assert.equal(pagos[0].tipo, 'reembolso');
  assert.equal(pagos[1].tipo, 'ingreso');
});

test('categorías iniciales: ids únicos y de sistema presentes', () => {
  const cs = categoriasIniciales();
  assert.equal(new Set(cs.map(c => c.id)).size, cs.length);
  for (const id of [CAT_VENTAS, CAT_COSTO, 'otros-ingresos']) assert.ok(cs.find(c => c.id === id && c.sistema));
});
