// Montos en centavos enteros, fechas 'AAAA-MM-DD' en hora local.
import { formatoMoneda } from './monedas.js';

/** Convierte texto ("1,234.50", "$80", "12.5") a centavos enteros. Devuelve NaN si no es válido. */
export function aCentavos(entrada) {
  if (typeof entrada === 'number') return Number.isFinite(entrada) ? Math.round(entrada * 100) : NaN;
  let s = String(entrada ?? '').trim().replace(/[\s$]/g, '').replace(/,/g, '');
  if (s === '') return NaN;
  const negativo = s.startsWith('-');
  if (negativo) s = s.slice(1);
  if (s === '' || s === '.' || !/^\d*(\.\d{0,2})?$/.test(s)) return NaN;
  const [entero, dec = ''] = s.split('.');
  if (entero.length > 11) return NaN;
  const c = Number(entero || '0') * 100 + Number((dec + '00').slice(0, 2));
  return negativo ? -c : c;
}

/** Centavos → "$1,234.50" en la moneda principal (o en `moneda`). `signo` agrega + a positivos; `corto` quita centavos. */
export function fmt(c, { signo = false, corto = false, moneda } = {}) {
  const v = Number(c) || 0;
  const texto = formatoMoneda(v, moneda, corto);
  if (v < 0) return '−' + texto;
  return (signo && v > 0 ? '+' : '') + texto;
}

/** Centavos → texto editable sin símbolo ("1234.5" → "1234.50", "80"). */
export function aTextoMonto(c) {
  if (!Number.isFinite(c)) return '';
  return c % 100 === 0 ? String(c / 100) : (c / 100).toFixed(2);
}

/** Agrega comas de miles a un texto que se está tecleando ("12345.6" → "12,345.6"). */
export function conMiles(texto) {
  const [ent, dec] = String(texto).split('.');
  const conComas = (ent || '0').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return dec === undefined ? conComas : conComas + '.' + dec;
}

const p2 = n => String(n).padStart(2, '0');

export function hoy(d = new Date()) {
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
}

export const mesDe = f => String(f).slice(0, 7);

export function aFecha(f) {
  const [y, m, d] = String(f).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function sumarMeses(ym, n) {
  let [y, m] = ym.split('-').map(Number);
  m += n;
  y += Math.floor((m - 1) / 12);
  m = ((((m - 1) % 12) + 12) % 12) + 1;
  return `${y}-${p2(m)}`;
}

export function sumarDias(f, n) {
  const d = aFecha(f);
  d.setDate(d.getDate() + n);
  return hoy(d);
}

export function diasEntre(desde, hasta) {
  return Math.round((aFecha(hasta) - aFecha(desde)) / 86400000);
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MESES_C = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

export function nombreMes(ym, { corto = false, conAño = true } = {}) {
  const [y, m] = ym.split('-').map(Number);
  const nombre = (corto ? MESES_C : MESES)[m - 1];
  return conAño ? `${nombre} ${y}` : nombre;
}

/** "Hoy", "Ayer", "lunes 7 de diciembre" (con año si no es el actual). */
export function fechaAmigable(f, referencia = hoy()) {
  const dif = diasEntre(f, referencia);
  if (dif === 0) return 'Hoy';
  if (dif === 1) return 'Ayer';
  const d = aFecha(f);
  const base = `${DIAS[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]}`;
  return d.getFullYear() === aFecha(referencia).getFullYear() ? base : `${base} de ${d.getFullYear()}`;
}

export function fechaCorta(f) {
  const d = aFecha(f);
  return `${d.getDate()} ${MESES_C[d.getMonth()]}${d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : ''}`;
}

export function uid() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

/** Suma meses a una fecha conservando el día (31 ene + 1 mes → 28 o 29 feb). */
export function sumarMesesAFecha(f, n) {
  const [y, m, d] = String(f).split('-').map(Number);
  const ym = sumarMeses(`${y}-${p2(m)}`, n);
  const [y2, m2] = ym.split('-').map(Number);
  const ultimo = new Date(y2, m2, 0).getDate();
  return `${ym}-${p2(Math.min(d, ultimo))}`;
}
