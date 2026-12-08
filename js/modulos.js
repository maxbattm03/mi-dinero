// Secciones que cada quien prende o apaga (Ajustes → Secciones). La app es de uso general.
import { estado, ajuste } from './estado.js';
import { viajeEnCurso } from './calc.js';
import { listaTenencias, valuarDivisas } from './divisas.js';
import { esBase } from './monedas.js';

export const tieneNegocio = () => ajuste('modNegocio', true);
export const usaDeudas = () => ajuste('modDeudas', true);
export const usaViajes = () => ajuste('modViajes', false);
export const usaInversiones = () => ajuste('modInversiones', true);

/** Vista elegida (Todo / Personal / Negocio). Sin negocio siempre es «todo». */
export const vistaActual = () => (tieneNegocio() ? ajuste('vista', 'todo') : 'todo');

export const viajeActual = () => (usaViajes() ? viajeEnCurso(estado.viajes) : null);

/** Valuación de divisas de todos los movimientos (se recalcula solo si cambió algo). */
let memo = { rev: -1, val: null };
export function valuacion() {
  if (memo.rev !== estado.rev || !memo.val) memo = { rev: estado.rev, val: valuarDivisas(estado.movimientos) };
  return memo.val;
}

/** Monedas extra de las cuentas multimoneda (p. ej. una cuenta con pesos y euros). */
export const monedasDeCuentas = (bolsa = null) =>
  [...new Set(estado.cuentas.filter(c => !c.archivada && c.tipo !== 'credito' && (!bolsa || c.bolsa === bolsa)).flatMap(c => c.monedas || []))].filter(m => !esBase(m));

/** Monedas que tiene sentido ofrecer al capturar: las del viaje en curso, las de tus cuentas y las que tienes guardadas. */
export function monedasDisponibles(extra = []) {
  const set = new Set(monedasDeCuentas());
  for (const m of viajeActual()?.monedas || []) set.add(m);
  for (const t of listaTenencias(valuacion())) set.add(t.moneda);
  for (const m of extra) if (m) set.add(m);
  return [...set].filter(m => !esBase(m));
}

/**
 * Pestañas según las secciones prendidas: Inicio y Resumen siempre; en medio, hasta dos de Ventas, Deudas y Viajes.
 * Mientras hay un viaje en curso, Viajes toma el lugar de Ventas (que sigue a un toque desde Inicio).
 */
export function pestañasVisibles() {
  let medio = [tieneNegocio() && 'ventas', usaDeudas() && 'deudas', usaViajes() && 'viajes'].filter(Boolean);
  if (medio.length > 2) medio = viajeActual() ? ['deudas', 'viajes'] : ['ventas', 'deudas'];
  return ['inicio', ...medio, 'resumen'];
}
