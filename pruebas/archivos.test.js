import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crearZip, leerZip, crc32 } from '../js/zip.js';
import { letraColumna, serialExcel, nombreHoja } from '../js/xlsx.js';
import { crearRespaldo, leerRespaldo, crearExcel, hojasExcel } from '../js/archivos.js';
import { categoriasIniciales, movimientosDeVenta, deudaDeVenta } from '../js/calc.js';

test('crc32 conocido', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
});

test('ZIP: lo que se escribe se lee igual (acentos incluidos)', async () => {
  const foto = new Uint8Array(5000).map((_, i) => (i * 7) % 256);
  const zip = crearZip([{ nombre: 'datos.json', datos: '{"ñandú":"sí"}' }, { nombre: 'fotos/a.jpg', datos: foto }]);
  const leido = await leerZip(zip);
  assert.equal(new TextDecoder().decode(leido.get('datos.json')), '{"ñandú":"sí"}');
  assert.deepEqual(leido.get('fotos/a.jpg'), foto);
});

test('ZIP: detecta archivos dañados', async () => {
  const zip = crearZip([{ nombre: 'a.txt', datos: 'hola mundo' }]);
  zip[31 + 'a.txt'.length] ^= 0xff; // altera un byte de los datos
  await assert.rejects(leerZip(zip), /dañado/);
  await assert.rejects(leerZip(new Uint8Array([1, 2, 3])), /ZIP válido/);
});

test('Excel: utilidades', () => {
  assert.equal(letraColumna(0), 'A');
  assert.equal(letraColumna(25), 'Z');
  assert.equal(letraColumna(26), 'AA');
  assert.equal(serialExcel('2026-12-07'), 46363);
  const usados = new Set();
  assert.equal(nombreHoja('Me deben', usados), 'Me deben');
  assert.equal(nombreHoja('Me deben', usados), 'Me deben 2');
  assert.equal(nombreHoja('a/b?c', new Set()), 'a b c');
});

function datosDemo() {
  const v = { id: 'v1', fecha: '2026-12-03', cliente: 'Ana & Co. <test>', concepto: 'Render', tipoVenta: 'servicio', totalC: 1000000, cobradoC: 400000, costos: [{ concepto: 'Impresión', montoC: 50000 }], cuenta: 'banco', bolsa: 'negocio', creado: 1 };
  return {
    categorias: categoriasIniciales(),
    movimientos: [
      { id: 'm1', tipo: 'gasto', montoC: 12345, fecha: '2026-12-01', categoriaId: 'comida', bolsa: 'personal', cuenta: 'efectivo', nota: 'Tacos "al pastor"', fotoId: 'f1' },
      { id: 'm2', tipo: 'transferencia', montoC: 1000, fecha: '2026-12-02', bolsa: 'negocio', cuenta: 'banco', bolsaDestino: 'personal', cuentaDestino: 'efectivo' },
      ...movimientosDeVenta(v),
    ],
    ventas: [v],
    deudas: [deudaDeVenta(v)],
    ajustes: [{ clave: 'vista', valor: 'todo' }, { clave: 'pinHash', valor: 'secreto' }],
  };
}

test('respaldo completo: ida y vuelta con fotos, sin el PIN', async () => {
  const datos = datosDemo();
  const foto = new Uint8Array([255, 216, 255, 1, 2, 3]);
  const zip = crearRespaldo(datos, [{ id: 'f1', tipo: 'image/jpeg', creado: 5, datos: foto.buffer }]);
  const { contenido, faltan } = await leerRespaldo(zip);
  assert.deepEqual(faltan, []);
  assert.deepEqual(contenido.movimientos, datos.movimientos);
  assert.deepEqual(contenido.ventas, datos.ventas);
  assert.deepEqual(contenido.deudas, datos.deudas);
  assert.equal(contenido.ajustes.find(a => a.clave === 'pinHash'), undefined);
  assert.deepEqual(new Uint8Array(contenido.fotos[0].datos), foto);
  await assert.rejects(leerRespaldo(crearZip([{ nombre: 'otra.txt', datos: 'x' }])), /no es un respaldo/);
});

test('Excel: hojas con datos correctos y archivo para revisar con Python', async () => {
  const datos = datosDemo();
  const hojas = hojasExcel(datos);
  assert.deepEqual(hojas.map(h => h.nombre), ['Movimientos', 'Cuentas', 'Ventas', 'Costos de ventas', 'Me deben', 'Resumen por mes', 'Gastos por categoría']);
  const ventas = hojas[2].filas[0];
  assert.equal(ventas[4], 10000); // total en pesos
  assert.equal(ventas[6], 9500); // limpio
  const deben = hojas[4].filas[0];
  assert.equal(deben[7], 6000);
  const xlsx = crearExcel(datos);
  const partes = await leerZip(xlsx);
  assert.ok(partes.has('xl/worksheets/sheet6.xml'));
  const s1 = new TextDecoder().decode(partes.get('xl/worksheets/sheet1.xml'));
  assert.match(s1, /Tacos &quot;al pastor&quot;/);
  const dir = join(tmpdir(), 'mi-dinero-pruebas');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'prueba.xlsx'), xlsx);
});

test('v2: respaldo con viajes y Excel con divisas, «Yo debo» y viajes', async () => {
  const datos = datosDemo();
  datos.viajes = [{ id: 'v1', nombre: 'Viaje de prueba', emoji: '✈️', inicio: '2026-12-10', fin: '2026-12-12', monedas: ['EUR'], bolsa: 'personal', creado: 1 }];
  datos.movimientos.push(
    { id: 'c1', tipo: 'cambio', montoC: 200000, moneda: '', cuenta: 'banco', bolsa: 'personal', monedaDestino: 'EUR', montoDestinoC: 10000, bolsaDestino: 'personal', cuentaDestino: 'efectivo', fecha: '2026-12-10', viajeId: 'v1' },
    { id: 'g1', tipo: 'gasto', moneda: 'EUR', montoC: 2500, cuenta: 'efectivo', bolsa: 'personal', categoriaId: 'comida', fecha: '2026-12-11', viajeId: 'v1' },
  );
  datos.deudas.push({ id: 'y1', direccion: 'yo-debo', origen: 'prestado', persona: 'Ana', concepto: 'Préstamo', montoC: 50000, fecha: '2026-12-01', bolsa: 'personal' });
  const { contenido } = await leerRespaldo(crearRespaldo(datos, []));
  assert.deepEqual(contenido.viajes, datos.viajes);
  const hojas = hojasExcel(datos);
  assert.deepEqual(hojas.map(h => h.nombre), ['Movimientos', 'Cuentas', 'Ventas', 'Costos de ventas', 'Me deben', 'Yo debo', 'Viajes', 'Resumen por mes', 'Gastos por categoría']);
  const g = hojas[0].filas.find(f => f.includes('Viaje de prueba') && f[1] === 'Gasto');
  assert.deepEqual(g.slice(5, 8), ['EUR', 25, 500]); // €25 a $20 = $500
  assert.equal(hojas[6].filas[0][4], 500);
  assert.equal(hojas[5].filas[0][7], 500);
  // Un respaldo viejo (sin viajes) se acepta
  const viejo = crearZip([{ nombre: 'datos.json', datos: JSON.stringify({ app: 'mi-dinero', version: 1, categorias: [], movimientos: [], ventas: [], deudas: [] }) }]);
  assert.deepEqual((await leerRespaldo(viejo)).contenido.viajes, []);
  writeFileSync(join(tmpdir(), 'mi-dinero-pruebas', 'prueba-v2.xlsx'), crearExcel(datos));
});
