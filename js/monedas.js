// Monedas: lista, nombres y formato. Los montos siempre se guardan en centésimos de la moneda.

export const MONEDAS = [
  ['MXN', 'Peso mexicano', '🇲🇽'], ['USD', 'Dólar estadounidense', '🇺🇸'], ['EUR', 'Euro', '🇪🇺'],
  ['GBP', 'Libra esterlina', '🇬🇧'], ['CHF', 'Franco suizo', '🇨🇭'], ['CAD', 'Dólar canadiense', '🇨🇦'],
  ['JPY', 'Yen japonés', '🇯🇵'], ['CNY', 'Yuan chino', '🇨🇳'], ['KRW', 'Won surcoreano', '🇰🇷'],
  ['COP', 'Peso colombiano', '🇨🇴'], ['ARS', 'Peso argentino', '🇦🇷'], ['CLP', 'Peso chileno', '🇨🇱'],
  ['PEN', 'Sol peruano', '🇵🇪'], ['BRL', 'Real brasileño', '🇧🇷'], ['UYU', 'Peso uruguayo', '🇺🇾'],
  ['GTQ', 'Quetzal', '🇬🇹'], ['CRC', 'Colón costarricense', '🇨🇷'], ['DOP', 'Peso dominicano', '🇩🇴'],
  ['CZK', 'Corona checa', '🇨🇿'], ['PLN', 'Esloti polaco', '🇵🇱'], ['HUF', 'Forinto húngaro', '🇭🇺'],
  ['SEK', 'Corona sueca', '🇸🇪'], ['NOK', 'Corona noruega', '🇳🇴'], ['DKK', 'Corona danesa', '🇩🇰'],
  ['ISK', 'Corona islandesa', '🇮🇸'], ['TRY', 'Lira turca', '🇹🇷'], ['MAD', 'Dírham marroquí', '🇲🇦'],
  ['EGP', 'Libra egipcia', '🇪🇬'], ['AED', 'Dírham de Emiratos', '🇦🇪'], ['THB', 'Baht tailandés', '🇹🇭'],
  ['INR', 'Rupia india', '🇮🇳'], ['AUD', 'Dólar australiano', '🇦🇺'], ['NZD', 'Dólar neozelandés', '🇳🇿'],
  ['ZAR', 'Rand sudafricano', '🇿🇦'],
];

const MAPA = new Map(MONEDAS.map(([codigo, nombre, bandera]) => [codigo, { codigo, nombre, bandera }]));

export function esCodigoValido(codigo) {
  if (!/^[A-Z]{3}$/.test(String(codigo))) return false;
  try { new Intl.NumberFormat('es-MX', { style: 'currency', currency: codigo }); return true; } catch { return false; }
}

export function infoMoneda(codigo) {
  return MAPA.get(codigo) ?? { codigo, nombre: codigo, bandera: '💱' };
}

let BASE = 'MXN';
export const monedaBase = () => BASE;
export function fijarMonedaBase(codigo) { if (esCodigoValido(codigo)) BASE = codigo; }
/** Base = sin moneda (datos viejos) o la moneda principal. */
export const esBase = moneda => !moneda || moneda === BASE;

const cache = new Map();
function formateador(codigo, corto) {
  const clave = `${codigo}|${corto}|${BASE}`;
  if (!cache.has(clave)) {
    const narrow = new Intl.NumberFormat('es-MX', { style: 'currency', currency: codigo, currencyDisplay: 'narrowSymbol' });
    const simboloAngosto = narrow.formatToParts(0).find(p => p.type === 'currency')?.value ?? codigo;
    // La moneda principal usa su símbolo corto ($). Las otras también, salvo que se confunda con «$».
    const usarAngosto = codigo === BASE || !/^\$|^[A-Z]{0,2}\$$/.test(simboloAngosto);
    const opciones = { style: 'currency', currency: codigo, currencyDisplay: usarAngosto ? 'narrowSymbol' : 'code' };
    if (corto) { opciones.maximumFractionDigits = 0; opciones.minimumFractionDigits = 0; }
    cache.set(clave, new Intl.NumberFormat('es-MX', opciones));
  }
  return cache.get(clave);
}

/** Centésimos → texto en esa moneda (por defecto la principal). */
export function formatoMoneda(centesimos, codigo = BASE, corto = false) {
  return formateador(codigo || BASE, corto).format(Math.abs(centesimos) / 100).replace(/ /g, ' ');
}

export function simbolo(codigo = BASE) {
  return formateador(codigo, false).formatToParts(0).find(p => p.type === 'currency')?.value ?? codigo;
}

/** Texto de tipo de cambio: «1 EUR = $20.41». tasa = principal por 1 unidad. */
export function textoTasa(moneda, tasa) {
  if (!tasa) return '';
  return `1 ${moneda} = ${formatoMoneda(Math.round(tasa * 100), BASE)}`;
}
