// Pantallas principales: Inicio, Ventas, Deudas, Resumen, más Historial, Ajustes y Bienvenida.
import { h, llenar, abrirHoja, barraHoja, aviso, confirmar, segmentos, vacio, campo, cerrarTodasLasHojas, interruptor } from './ui.js';
import { estado, ajuste, fijarAjuste, categoria, avisarCambio, irA, guardar, cargar } from './estado.js';
import { fmt, aCentavos, hoy, mesDe, nombreMes, sumarMeses, fechaAmigable, fechaCorta, diasEntre, uid } from './dinero.js';
import {
  BOLSAS, COLORES, saldos, saldoVista, estadoTarjeta, pagosTarjetas, bolsasDeVista, deltaVista, tocaVista, enVista, resumenMes, serieMeses, resumenVentas,
  limpioVenta, estadoDeuda, totalPorCobrar, pendientesDeVenta, categoriasIniciales, agruparPorPersona, totalQueDebo, proximosPagos, deltaDivisa, CAT_TIPO_CAMBIO,
} from './calc.js';
import { valorBase, divisasDeCuenta } from './divisas.js';
import { MONEDAS, infoMoneda, monedaBase, fijarMonedaBase, esBase } from './monedas.js';
import { tieneNegocio, usaDeudas, usaViajes, usaInversiones, vistaActual, viajeActual, valuacion, pestañasVisibles } from './modulos.js';
import { abrirInversiones, totalesInversiones, nombreInversion, monedaInversion } from './inversiones.js';
import { tarjetaViaje, tarjetaDivisas } from './viajes.js';
import { seccionFijos, abrirFijos } from './fijos.js';
import { dona, barrasMeses, barraProgreso } from './graficas.js';
import { abrirCaptura, abrirMovimiento, abrirPersona, abrirAjusteSaldo } from './formularios.js';
import { crearRespaldo, leerRespaldo, crearExcel } from './archivos.js';
import { cuentasDe, nombreCuenta, abrirCuentas, abrirTarjeta } from './cuentas.js';
import { todos, vaciarYCargar } from './db.js';
import { configurarPin, quitarPin } from './pin.js';

export const VERSION_APP = '2.7.0';
const GRIS = '#6C757D';

// ---------- Piezas compartidas ----------

function selectorVista() {
  if (!tieneNegocio()) return null;
  return segmentos([['todo', 'Todo'], ['personal', '🙂 Personal'], ['negocio', '💼 Negocio']], vistaActual(),
    v => fijarAjuste('vista', v, { redibujar: true }), 'vista');
}

function navMes() {
  const actual = mesDe(hoy());
  const ir = n => { estado.mes = sumarMeses(estado.mes, n); avisarCambio(); };
  return h('div', { class: 'nav-mes' },
    h('button', { class: 'btn-icono', 'aria-label': 'Mes anterior', onClick: () => ir(-1) }, '‹'),
    h('span', null, nombreMes(estado.mes)),
    h('button', { class: 'btn-icono', 'aria-label': 'Mes siguiente', disabled: estado.mes >= actual, onClick: () => ir(1) }, '›'));
}

function describir(m) {
  const cat = categoria(m.categoriaId);
  const sub = [];
  let icono = '•', color = GRIS, titulo = '';
  const negocio = tieneNegocio();
  if (m.tipo === 'gasto' || m.tipo === 'ingreso') {
    icono = cat?.icono ?? '❔'; color = cat?.color ?? GRIS; titulo = cat?.nombre ?? 'Sin categoría';
    if (m.nota) sub.push(m.nota);
    if (m.original) sub.push(`💳 ${fmt(m.original.montoC, { moneda: m.original.moneda })}${m.estimado ? ' (estimado)' : ''}`);
    if (m.divididoCon?.length) sub.push(`➗ tu parte`);
    if (m.msi) sub.push(`📆 ${m.msi.n}/${m.msi.de}`);
  } else if (m.tipo === 'compra-msi') {
    icono = '💳'; color = cat?.color ?? GRIS;
    titulo = `${m.nota || cat?.nombre || 'Compra'} a ${m.msi.meses} meses`;
    sub.push('sin intereses · se cobra mes a mes');
  } else if (m.tipo === 'transferencia') {
    icono = '🔁';
    titulo = m.bolsa === m.bolsaDestino
      ? `${nombreCuenta(m.bolsa, m.cuenta)} → ${nombreCuenta(m.bolsaDestino, m.cuentaDestino)}`
      : `${BOLSAS[m.bolsa].nombre} → ${BOLSAS[m.bolsaDestino].nombre}`;
    if (m.nota) sub.push(m.nota);
  } else if (m.tipo === 'cambio') {
    icono = '💱'; color = '#17A2B8';
    titulo = `${fmt(m.montoC, { moneda: m.moneda })} → ${fmt(m.montoDestinoC, { moneda: m.monedaDestino })}`;
    if (m.nota) sub.push(m.nota);
  } else if (['prestamo', 'reembolso', 'prestamo-recibido', 'pago-prestamo'].includes(m.tipo)) {
    icono = '🤝';
    titulo = m.nota || { prestamo: 'Préstamo', reembolso: 'Te devolvieron', 'prestamo-recibido': 'Te prestaron', 'pago-prestamo': 'Pagaste un préstamo' }[m.tipo];
  } else if (m.tipo === 'ajuste') {
    icono = '⚖️'; titulo = m.nota || 'Ajuste de saldo';
  } else if (m.tipo === 'inversion' || m.tipo === 'retiro-inversion') {
    icono = '📈'; color = '#29A36A';
    titulo = `${m.tipo === 'inversion' ? 'Metiste a' : 'Sacaste de'} ${nombreInversion(m.inversionId)}`;
    if (!m.cuenta) sub.push('solo anotado');
  }
  if (negocio && (m.tipo !== 'transferencia' || m.bolsa === m.bolsaDestino)) sub.push(BOLSAS[m.bolsa]?.nombre);
  if (m.tipo !== 'transferencia' && m.tipo !== 'cambio') sub.push(nombreCuenta(m.bolsa, m.msi?.cuenta ?? m.cuenta));
  if (m.viajeId) sub.push(estado.viajes.find(v => v.id === m.viajeId)?.emoji || '✈️');
  return { icono, color, titulo, sub: sub.filter(Boolean).join(' · ') + (m.fotoId ? ' · 📎' : '') };
}

function filaMovimiento(m, vista, val) {
  const info = describir(m);
  const clase = m.tipo === 'gasto' ? 'neg' : m.tipo === 'ingreso' ? 'pos' : 'neutro';
  let monto, equiv = null;
  if (!esBase(m.moneda) && m.tipo !== 'cambio') {
    const dd = deltaDivisa(m, vista);
    const signo = m.tipo === 'gasto' ? '−' : m.tipo === 'ingreso' ? '+' : dd && dd.delta < 0 ? '−' : '';
    monto = signo + fmt(m.montoC, { moneda: m.moneda });
    const vb = valorBase(m, val);
    if (vb) equiv = `≈ ${fmt(vb)}`;
  } else if (m.tipo === 'cambio') {
    monto = fmt(m.montoDestinoC, { moneda: m.monedaDestino });
    const dif = val?.diferencias.get(m.id);
    if (dif) equiv = `${dif > 0 ? 'ganaste' : 'perdiste'} ${fmt(Math.abs(dif))}`;
  } else if (m.tipo === 'inversion' || m.tipo === 'retiro-inversion') {
    const mi = monedaInversion(m.inversionId);
    monto = (m.cuenta ? (m.tipo === 'inversion' ? '−' : '+') : '') + fmt(m.montoInvC, { moneda: mi });
    if (m.cuenta && (m.moneda || '') !== mi) equiv = fmt(m.montoC, { moneda: m.moneda });
  } else {
    const d = deltaVista(m, vista);
    monto = m.tipo === 'gasto' ? '−' + fmt(m.montoC) : m.tipo === 'ingreso' ? '+' + fmt(m.montoC) : d === 0 ? fmt(Math.abs(m.montoC)) : fmt(d, { signo: true });
  }
  return h('button', { class: 'fila-mov', onClick: () => abrirMovimiento(m) },
    h('span', { class: 'icono-cat', style: { background: info.color + '22' } }, info.icono),
    h('span', { class: 'fila-texto' }, h('span', { class: 'fila-titulo' }, info.titulo), h('span', { class: 'fila-sub' }, info.sub)),
    h('span', { class: `fila-monto ${clase}` }, monto, equiv && h('small', { class: 'tenue equiv' }, equiv)));
}

const ordenRecientes = (a, b) => (a.fecha === b.fecha ? (b.creado || 0) - (a.creado || 0) : a.fecha < b.fecha ? 1 : -1);

export function listaMovimientos(movs, vista) {
  const val = valuacion();
  const grupos = new Map();
  for (const m of movs) {
    if (!grupos.has(m.fecha)) grupos.set(m.fecha, []);
    grupos.get(m.fecha).push(m);
  }
  return h('div', { class: 'lista' }, [...grupos].map(([fecha, lista]) => [
    h('h3', { class: 'dia' }, fechaAmigable(fecha)),
    h('div', { class: 'grupo' }, lista.map(m => filaMovimiento(m, vista, val))),
  ]));
}

function tarjetaDato(etq, valor, clase = '', alTocar = null) {
  return h(alTocar ? 'button' : 'div', { class: `dato ${clase}`, onClick: alTocar }, h('span', { class: 'etq' }, etq), h('span', { class: 'valor' }, valor));
}

const esIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const estaInstalada = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

function banner(icono, titulo, texto, boton = null, clase = '') {
  return h('div', { class: `banner ${clase}` }, h('span', { class: 'banner-icono' }, icono),
    h('div', { class: 'banner-texto' }, h('strong', null, titulo), texto && h('span', null, texto)), boton);
}

function avisosInicio() {
  const out = [];
  if (estado.hayActualizacion) {
    out.push(banner('✨', 'Hay una versión nueva', 'Se actualiza en un segundo; tus datos no se tocan.', h('button', { class: 'btn chico primario', onClick: () => estado.aplicarActualizacion?.() }, 'Actualizar')));
  }
  if (!estaInstalada()) {
    out.push(banner('📲', 'Instálala en tu pantalla de inicio',
      esIOS() ? 'En Safari toca Compartir (el cuadro con flecha ⬆️) y luego «Agregar a inicio». Así tus datos no se borran.' : 'En el menú del navegador elige «Instalar app» o «Agregar a pantalla principal».', null, 'aviso-fuerte'));
  }
  const ult = ajuste('ultimoRespaldo', null);
  const dias = ult ? diasEntre(ult, hoy()) : null;
  const registrados = estado.movimientos.filter(m => m.tipo !== 'ajuste').length;
  if (registrados >= 5 && (ult === null || dias >= 7)) {
    // A partir de 14 días (o sin ningún respaldo y ya con 20 movimientos) el aviso se pone rojo: el teléfono es la única copia.
    const urgente = ult ? dias >= 14 : registrados >= 20;
    out.push(banner('💾', ult ? `Tu último respaldo fue hace ${dias} días` : 'Aún no tienes respaldo',
      urgente ? 'Tus datos solo están en este teléfono. Si lo pierdes o se borra Safari, se pierden. Respalda ahora en iCloud Drive.' : 'Guárdalo en iCloud Drive para no perder nada si cambias de teléfono.',
      h('button', { class: `btn chico ${urgente ? 'primario' : ''}`, onClick: hacerRespaldo }, 'Respaldar'), urgente ? 'aviso-fuerte' : ''));
  }
  return out;
}

function saludo() {
  const hora = new Date().getHours();
  return hora < 12 ? 'Buenos días' : hora < 19 ? 'Buenas tardes' : 'Buenas noches';
}

// ---------- Inicio ----------

const NOMBRE_SECCION = { ventas: ['🏷️', 'Ventas'], deudas: ['🤝', 'Deudas'], viajes: ['✈️', 'Viajes'], inversiones: ['📈', 'Inversiones'], fijos: ['📌', 'Fijos'] };

/** Pagos de «Yo debo» que vencen pronto. */
function avisoPagos(vista) {
  const prox = usaDeudas() ? proximosPagos(estado.deudas, estado.movimientos, hoy(), 7, vista) : [];
  const tarjetas = pagosTarjetas(estado.cuentas, estado.movimientos, hoy(), 7, vista);
  if (!prox.length && !tarjetas.length) return null;
  const filaTarjeta = ({ c, e }) => h('button', { class: 'fila-mov', onClick: () => abrirTarjeta(c) },
    h('span', { class: 'icono-cat', style: { background: e.pago.dias <= 2 ? '#cf4f3322' : '#F3A71222' } }, c.icono || '💳'),
    h('span', { class: 'fila-texto' },
      h('span', { class: 'fila-titulo' }, `${c.nombre} · para no generar intereses`),
      h('span', { class: `fila-sub ${e.pago.dias <= 2 ? 'neg' : ''}` }, `Paga antes del ${fechaCorta(e.pago.fecha)} (${e.pago.dias === 0 ? 'hoy' : e.pago.dias === 1 ? 'mañana' : `en ${e.pago.dias} días`})`)),
    h('span', { class: 'fila-monto neg' }, fmt(e.pago.paraNoIntereses)));
  return h('section', { class: 'tarjeta proximos' },
    h('h2', null, prox.some(p => p.vencido) ? '⏰ Pagos atrasados o por vencer' : '🗓️ Pagos de esta semana'),
    h('div', { class: 'lista' }, tarjetas.map(filaTarjeta), prox.slice(0, 4).map(p => h('button', { class: 'fila-mov', onClick: () => { estado.dirDeudas = 'yo-debo'; abrirPersona(clavePersonaDe(p.d), 'yo-debo'); } },
      h('span', { class: 'icono-cat', style: { background: p.vencido ? '#cf4f3322' : '#F3A71222' } }, p.vencido ? '⚠️' : '🗓️'),
      h('span', { class: 'fila-texto' },
        h('span', { class: 'fila-titulo' }, `${p.d.persona}${p.d.concepto ? ` · ${p.d.concepto}` : ''}`),
        h('span', { class: `fila-sub ${p.vencido ? 'neg' : ''}` }, [p.numero ? `Pago ${p.numero} de ${p.de}` : null, `${p.vencido ? 'venció' : 'vence'} ${fechaAmigable(p.fecha).toLowerCase()}`].filter(Boolean).join(' · '))),
      h('span', { class: 'fila-monto neg' }, fmt(p.montoC))))));
}
/** Una fila por cuenta de la vista: efectivo y bancos con su saldo; tarjetas con lo que debes y lo disponible. */
function filasCuentas(sb, vista) {
  const bolsas = tieneNegocio() ? bolsasDeVista(vista) : ['personal'];
  const conTitulo = bolsas.length > 1;
  const fila = c => {
    const v = sb[c.bolsa]?.[c.cuenta] ?? 0;
    if (c.tipo === 'credito') {
      const e = estadoTarjeta(c, estado.movimientos);
      return h('button', { class: 'cuenta-fila credito', onClick: () => abrirTarjeta(c) },
        h('span', { class: 'cuenta-nombre' }, `${c.icono} ${c.nombre}`),
        h('span', { class: 'cuenta-valor' }, h('strong', null, e.deuda ? `Debes ${fmt(e.deuda)}` : e.aFavor ? `A favor ${fmt(e.aFavor)}` : 'Sin deuda'),
          e.disponible != null && h('small', null, `Disponible ${fmt(e.disponible)}`)),
        h('span', { class: 'chevron' }, '›'));
    }
    // Cuenta con varias monedas: total aproximado (las divisas a lo que te costaron) y cada moneda abajo.
    const div = divisasDeCuenta(valuacion(), c.bolsa, c.cuenta);
    const monedas = [...new Set([...(c.monedas || []), ...div.map(d => d.moneda)])];
    if (monedas.length) {
      const costo = div.reduce((t, d) => t + d.costo, 0);
      const partes = [fmt(v), ...monedas.map(m => fmt(div.find(d => d.moneda === m)?.qty ?? 0, { moneda: m }))];
      return h('div', { class: 'cuenta-fila' }, h('span', { class: 'cuenta-nombre' }, `${c.icono} ${c.nombre}`),
        h('span', { class: 'cuenta-valor' }, h('strong', { class: v + costo < 0 ? 'neg' : '' }, `${div.length ? '≈ ' : ''}${fmt(v + costo)}`), h('small', null, partes.join(' · '))));
    }
    return h('div', { class: 'cuenta-fila' }, h('span', { class: 'cuenta-nombre' }, `${c.icono} ${c.nombre}`), h('strong', { class: `cuenta-valor ${v < 0 ? 'neg' : ''}` }, fmt(v)));
  };
  return h('div', { class: 'saldo-cuentas lista-cuentas' }, bolsas.map(b => {
    const lista = estado.cuentas.filter(c => c.bolsa === b && (!c.archivada || (sb[b]?.[c.cuenta] ?? 0) !== 0))
      .sort((x, y) => (x.orden ?? 99) - (y.orden ?? 99) || (x.creado || 0) - (y.creado || 0));
    return [conTitulo && h('span', { class: 'cuenta-bolsa' }, `${BOLSAS[b].icono} ${BOLSAS[b].nombre}`), lista.map(fila)];
  }));
}
const clavePersonaDe = d => String(d.persona ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('es-MX');

export function pantallaInicio() {
  const vista = vistaActual();
  const sb = saldos(estado.movimientos);
  const s = saldoVista(sb, vista, estado.cuentas, valuacion());
  const mes = mesDe(hoy());
  const r = resumenMes(estado.movimientos, mes, vista, valuacion());
  const deudas = usaDeudas();
  const porCobrar = deudas ? totalPorCobrar(estado.deudas, estado.movimientos, vista) : 0;
  const debo = deudas ? totalQueDebo(estado.deudas, estado.movimientos, vista) : 0;
  const recientes = estado.movimientos.filter(m => m.fecha <= hoy() && tocaVista(m, vista)).sort(ordenRecientes).slice(0, 20); // sin mensualidades futuras
  const viaje = viajeActual();
  const tabs = pestañasVisibles();
  const atajos = Object.keys(NOMBRE_SECCION).filter(t => ({ ventas: tieneNegocio(), deudas, viajes: usaViajes(), inversiones: usaInversiones(), fijos: true })[t] && !tabs.includes(t));
  const inv = usaInversiones() ? totalesInversiones(vista) : { n: 0 };
  const irDeudas = dir => { estado.dirDeudas = dir; irA('deudas'); };
  return h('div', { class: 'pantalla inicio' },
    h('header', { class: 'encabezado' },
      h('div', null, h('p', { class: 'saludo' }, saludo()), h('h1', null, 'Mi dinero')),
      h('button', { class: 'btn-icono redondo', 'aria-label': 'Ajustes', onClick: abrirAjustes }, '⚙️')),
    selectorVista(),
    ...avisosInicio(),
    h('section', { class: 'tarjeta saldo' },
      h('p', { class: 'etq' }, vista === 'todo' ? 'Tienes en total' : `Tienes en ${BOLSAS[vista].nombre}`),
      h('p', { class: `saldo-total ${s.total < 0 ? 'neg' : ''}` }, fmt(s.total)),
      filasCuentas(sb, vista),
      s.divisas > 0 && h('p', { class: 'saldo-tarjetas' }, `Incluye ${fmt(s.divisas)} en otras monedas, a lo que te costaron`),
      s.deudaTarjetas > 0 && h('p', { class: 'saldo-tarjetas' }, `Debes en tarjetas ${fmt(s.deudaTarjetas)} (no se resta arriba)`),
      inv.n > 0 && h('div', { class: 'saldo-cuentas lista-cuentas' },
        h('button', { class: 'cuenta-fila credito', onClick: abrirInversiones },
          h('span', { class: 'cuenta-nombre' }, '📈 Invertido'),
          h('span', { class: 'cuenta-valor' }, h('strong', null, fmt(inv.valor)),
            inv.ganancia !== 0 && h('small', null, `${inv.ganancia > 0 ? 'ganas' : 'pierdes'} ${fmt(Math.abs(inv.ganancia))}`)),
          h('span', { class: 'chevron' }, '›'))),
      inv.n > 0 && h('p', { class: 'saldo-tarjetas' }, `Con inversiones: ${fmt(s.total + inv.valor)}`)),
    avisoPagos(vista),
    seccionFijos(vista),
    viaje && tarjetaViaje(viaje),
    h('section', { class: 'datos' },
      tarjetaDato(`Entró en ${nombreMes(mes, { conAño: false })}`, fmt(r.ingresos), 'pos', () => irA('resumen')),
      tarjetaDato(`Salió en ${nombreMes(mes, { conAño: false })}`, fmt(r.gastos), 'neg', () => irA('resumen'))),
    (porCobrar > 0 || debo > 0) && h('section', { class: 'datos' },
      porCobrar > 0 && tarjetaDato('Te deben', fmt(porCobrar), 'azul', () => irDeudas('me-deben')),
      debo > 0 && tarjetaDato('Debes', fmt(debo), 'neg', () => irDeudas('yo-debo'))),
    usaViajes() && !viaje && tarjetaDivisas(),
    atajos.length > 0 && h('div', { class: 'rapidos envolver atajos' }, atajos.map(t => h('button', { class: 'chip', onClick: () => (t === 'inversiones' ? abrirInversiones() : t === 'fijos' ? abrirFijos() : irA(t)) }, `${NOMBRE_SECCION[t][0]} ${NOMBRE_SECCION[t][1]}`))),
    h('section', null,
      h('div', { class: 'titulo-seccion' }, h('h2', null, 'Últimos movimientos'),
        estado.movimientos.length > 0 && h('button', { class: 'btn-texto', onClick: abrirHistorial }, 'Ver todo')),
      recientes.length ? listaMovimientos(recientes, vista)
        : vacio('🪙', 'Aún no hay movimientos', 'Toca el botón + de abajo para registrar tu primer gasto o ingreso.')));
}

// ---------- Ventas ----------

export function pantallaVentas() {
  const ym = estado.mes, vista = vistaActual();
  const rv = resumenVentas(estado.ventas, ym, vista);
  const lista = estado.ventas.filter(v => v.fecha.startsWith(ym) && enVista(v.bolsa, vista)).sort((a, b) => (a.fecha === b.fecha ? b.creado - a.creado : a.fecha < b.fecha ? 1 : -1));
  const porCobrar = totalPorCobrar(estado.deudas.filter(d => d.origen === 'venta'), estado.movimientos, vista);
  const aProveedores = totalQueDebo(estado.deudas.filter(d => d.origen === 'costo'), estado.movimientos, vista);
  return h('div', { class: 'pantalla' },
    h('header', { class: 'encabezado' }, h('h1', null, 'Ventas'), h('button', { class: 'btn chico primario', onClick: () => abrirCaptura('venta') }, '＋ Venta')),
    navMes(),
    h('section', { class: 'tarjeta ventas-resumen' },
      h('div', { class: 'fila-3' },
        tarjetaDato('Cobraste', fmt(rv.totalC, { corto: true })),
        tarjetaDato('Te costó', fmt(rv.costosC, { corto: true }), 'neg'),
        tarjetaDato('Limpio', fmt(rv.limpioC, { corto: true }), 'pos fuerte')),
      rv.totalC > 0 && h('div', { class: 'margen' }, barraProgreso(rv.margen, 'var(--verde)'),
        h('small', null, `De cada $100 que cobraste te quedaron $${Math.round(rv.margen * 100)} · ${rv.n} venta${rv.n === 1 ? '' : 's'}`)),
      porCobrar > 0 && h('button', { class: 'pendiente-nota', onClick: () => { estado.dirDeudas = 'me-deben'; irA('deudas'); } }, `Te deben ${fmt(porCobrar)} de ventas →`),
      aProveedores > 0 && h('button', { class: 'pendiente-nota error', onClick: () => { estado.dirDeudas = 'yo-debo'; irA('deudas'); } }, `Debes ${fmt(aProveedores)} a proveedores →`)),
    lista.length
      ? h('div', { class: 'lista grupo' }, lista.map(filaVenta))
      : vacio('🏷️', `Sin ventas en ${nombreMes(ym, { conAño: false })}`, 'Registra lo que cobras y lo que te cuesta cada trabajo para saber cuánto te queda limpio.',
        h('button', { class: 'btn primario', onClick: () => abrirCaptura('venta') }, 'Registrar una venta')));
}

function filaVenta(v) {
  const p = pendientesDeVenta(v, estado.deudas, estado.movimientos);
  const limpio = limpioVenta(v);
  return h('button', { class: 'fila-mov', onClick: () => abrirCaptura('venta', v) },
    h('span', { class: 'icono-cat', style: { background: '#2E86AB22' } }, v.tipoVenta === 'reventa' ? '📦' : '🛠️'),
    h('span', { class: 'fila-texto' },
      h('span', { class: 'fila-titulo' }, v.cliente),
      h('span', { class: 'fila-sub' }, [v.concepto, fechaCorta(v.fecha)].filter(Boolean).join(' · ')),
      (p.teDeben > 0 || p.debes > 0) && h('span', { class: 'etiquetas-pend' },
        p.teDeben > 0 && h('span', { class: 'etiqueta-pend' }, `Te deben ${fmt(p.teDeben)}`),
        p.debes > 0 && h('span', { class: 'etiqueta-pend debes' }, `Debes ${fmt(p.debes)}`))),
    h('span', { class: 'fila-monto' }, h('span', { class: 'tenue chico' }, fmt(v.totalC)), h('span', { class: limpio >= 0 ? 'pos' : 'neg' }, `${fmt(limpio)} limpio`)));
}

// ---------- Me deben ----------

function hace(fecha) {
  const d = Math.max(0, diasEntre(fecha, hoy()));
  return d === 0 ? 'desde hoy' : d === 1 ? 'desde ayer' : `hace ${d} días`;
}

export function pantallaDeudas() {
  const vista = vistaActual();
  const dir = estado.dirDeudas === 'yo-debo' ? 'yo-debo' : 'me-deben';
  const yo = dir === 'yo-debo';
  const grupos = agruparPorPersona(estado.deudas.filter(d => (d.direccion ?? 'me-deben') === dir && enVista(d.bolsa, vista)), estado.movimientos);
  const conDeuda = grupos.filter(g => g.pendiente > 0).sort((a, b) => b.pendiente - a.pendiente);
  const alCorriente = grupos.filter(g => g.pendiente === 0).sort((a, b) => (a.items.at(-1).d.fecha < b.items.at(-1).d.fecha ? 1 : -1));
  const total = conDeuda.reduce((t, g) => t + g.pendiente, 0);
  const prox = yo ? proximosPagos(estado.deudas, estado.movimientos, hoy(), 7, vista) : [];
  const fila = g => {
    const pagado = g.pendiente === 0;
    const n = g.pendientes.length;
    const urgente = prox.find(p => clavePersonaDe(p.d) === g.clave);
    const sub = pagado
      ? `${g.items.length} cosa${g.items.length === 1 ? '' : 's'} · todo pagado`
      : urgente ? `${urgente.vencido ? '⚠️ venció' : '🗓️ vence'} ${fechaAmigable(urgente.fecha).toLowerCase()} · ${fmt(urgente.montoC)}`
        : n === 1 ? `${g.pendientes[0].d.concepto || 'Sin concepto'} · ${hace(g.desde)}` : `${n} cosas · ${hace(g.desde)}`;
    return h('button', { class: `fila-mov ${pagado ? 'pagada' : ''}`, onClick: () => abrirPersona(g.clave, dir) },
      h('span', { class: `icono-cat avatar ${pagado ? 'pagado' : ''} ${yo ? 'rojo' : ''}` }, pagado ? '✅' : (g.persona[0] || '?').toLocaleUpperCase('es-MX')),
      h('span', { class: 'fila-texto' },
        h('span', { class: 'fila-titulo' }, g.persona),
        h('span', { class: `fila-sub ${urgente?.vencido ? 'neg' : ''}` }, sub),
        !pagado && g.abonado > 0 && barraProgreso(g.abonado / g.total, 'var(--verde)')),
      h('span', { class: `fila-monto ${pagado ? 'tenue' : yo ? 'neg' : 'azul'}` }, fmt(pagado ? g.total : g.pendiente)),
      h('span', { class: 'chevron' }, '›'));
  };
  return h('div', { class: 'pantalla' },
    h('header', { class: 'encabezado' }, h('h1', null, 'Deudas'), h('button', { class: 'btn chico primario', onClick: () => abrirCaptura('deuda', null, { direccion: dir }) }, '＋ Anotar')),
    segmentos([['me-deben', '🙋 Me deben'], ['yo-debo', '🫵 Yo debo']], dir, x => { estado.dirDeudas = x; avisarCambio(); }, 'deudas-dir'),
    selectorVista(),
    h('section', { class: `tarjeta saldo ${yo ? 'rojo' : 'azul'}` },
      h('p', { class: 'etq' }, yo ? 'Debes en total' : 'Te deben en total'),
      h('p', { class: 'saldo-total' }, fmt(total)),
      h('p', { class: 'etq' }, total
        ? `${conDeuda.length} persona${conDeuda.length === 1 ? '' : 's'} · toca una para ver ${yo ? 'qué le debes o registrar un pago' : 'qué te debe o anotarle algo más'}`
        : yo ? 'No le debes nada a nadie 🙌' : 'Nadie te debe nada 🙌')),
    conDeuda.length ? h('div', { class: 'lista grupo' }, conDeuda.map(fila))
      : yo ? vacio('🫶', 'Sin deudas', 'Si alguien te presta, compras fiado o pagas algo a plazos, anótalo aquí y la app te recuerda los pagos.')
        : vacio('🤝', 'Todo cobrado', 'Cuando prestes dinero, dividas un gasto o alguien te quede a deber, anótalo aquí.'),
    alCorriente.length > 0 && h('details', { class: 'pagadas' }, h('summary', null, `${yo ? 'Ya pagué' : 'Ya me pagaron'} (${alCorriente.length})`), h('div', { class: 'lista grupo' }, alCorriente.slice(0, 50).map(fila))));
}

// ---------- Resumen ----------

export function pantallaResumen() {
  const ym = estado.mes, vista = vistaActual();
  const val = valuacion();
  const r = resumenMes(estado.movimientos, ym, vista, val);
  const ant = resumenMes(estado.movimientos, sumarMeses(ym, -1), vista, val);
  const partes = r.categorias.map(x => ({ ...x, cat: categoria(x.id) }));
  // El mes elegido se ve con contexto: hasta 2 meses después, sin pasar del mes actual.
  const fin = sumarMeses(ym, 2) > mesDe(hoy()) ? mesDe(hoy()) : sumarMeses(ym, 2);
  const serie = serieMeses(estado.movimientos, fin, 6, vista, val);

  let comparacion = null;
  if (ant.gastos > 0 && r.gastos > 0) {
    const cambio = Math.round(((r.gastos - ant.gastos) / ant.gastos) * 100);
    comparacion = cambio === 0 ? `Gastaste lo mismo que en ${nombreMes(sumarMeses(ym, -1), { conAño: false })}.`
      : `Gastaste ${Math.abs(cambio)}% ${cambio > 0 ? 'más' : 'menos'} que en ${nombreMes(sumarMeses(ym, -1), { conAño: false })}.`;
  }

  const negocio = tieneNegocio() && (vista === 'todo' || vista === 'negocio') && (() => {
    const rn = resumenMes(estado.movimientos, ym, 'negocio', val);
    const rv = resumenVentas(estado.ventas, ym, 'negocio');
    if (!rn.ingresos && !rn.gastos && !rv.n) return null;
    return h('section', { class: 'tarjeta' },
      h('h2', null, '💼 Tu negocio este mes'),
      h('div', { class: 'fila-3' },
        tarjetaDato('Entró', fmt(rn.ingresos, { corto: true }), 'pos'),
        tarjetaDato('Salió', fmt(rn.gastos, { corto: true }), 'neg'),
        tarjetaDato('Ganancia', fmt(rn.neto, { corto: true }), rn.neto >= 0 ? 'pos fuerte' : 'neg fuerte')),
      rv.n > 0 && h('p', { class: 'tenue' }, `${rv.n} venta${rv.n === 1 ? '' : 's'} por ${fmt(rv.totalC)}, ${fmt(rv.limpioC)} limpio (${Math.round(rv.margen * 100)}%).`),
      h('small', { class: 'tenue' }, '«Ganancia» es lo que de verdad entró menos lo que salió; lo que te deben aún no cuenta.'));
  })();

  return h('div', { class: 'pantalla' },
    h('header', { class: 'encabezado' }, h('h1', null, 'Resumen')),
    selectorVista(),
    navMes(),
    h('section', { class: 'datos' },
      tarjetaDato('Entró', fmt(r.ingresos), 'pos'),
      tarjetaDato('Salió', fmt(r.gastos), 'neg'),
      tarjetaDato('Te quedó', fmt(r.neto), r.neto >= 0 ? 'fuerte' : 'neg fuerte')),
    h('section', { class: 'tarjeta' },
      h('h2', null, '¿A dónde se fue tu dinero?'),
      partes.length ? [
        h('div', { class: 'dona-cont' }, dona(partes.map(p => ({ valor: p.total, color: p.cat?.color ?? GRIS })), { titulo: fmt(r.gastos, { corto: true }), subtitulo: 'gastaste' })),
        h('p', { class: 'insight' }, `Lo que más se llevó tu dinero: ${partes[0].cat?.icono ?? ''} ${partes[0].cat?.nombre ?? 'Sin categoría'} (${Math.round((partes[0].total / r.gastos) * 100)}%).`, comparacion && ' ' + comparacion),
        h('div', { class: 'leyenda' }, partes.map(p => h('button', { class: 'leyenda-fila', onClick: () => abrirCategoriaMes(p.id, ym, vista) },
          h('span', { class: 'icono-cat', style: { background: (p.cat?.color ?? GRIS) + '22' } }, p.cat?.icono ?? '❔'),
          h('span', { class: 'leyenda-texto' },
            h('span', { class: 'fila-titulo' }, p.cat?.nombre ?? 'Sin categoría'),
            barraProgreso(p.total / partes[0].total, p.cat?.color ?? GRIS)),
          h('span', { class: 'leyenda-monto' }, h('strong', null, fmt(p.total)), h('small', null, `${Math.round((p.total / r.gastos) * 100)}%`))))),
      ] : vacio('📊', 'Sin gastos este mes', 'Cuando registres gastos verás aquí a dónde se va tu dinero.')),
    h('section', { class: 'tarjeta' },
      h('h2', null, 'Últimos 6 meses'),
      h('div', { class: 'leyenda-barras' }, h('span', { class: 'punto ing' }), 'Entró', h('span', { class: 'punto gas' }), 'Salió'),
      barrasMeses(serie, { seleccionado: ym, alTocar: x => { estado.mes = x; avisarCambio(); } }),
      h('small', { class: 'tenue' }, 'Toca un mes para verlo.')),
    negocio);
}

function abrirCategoriaMes(id, ym, vista) {
  const cat = categoria(id);
  const val = valuacion();
  const movs = estado.movimientos.filter(m => m.fecha.startsWith(ym) && enVista(m.bolsa, vista)
    && ((m.categoriaId === id && m.tipo === 'gasto') || (id === CAT_TIPO_CAMBIO && m.tipo === 'cambio' && val.diferencias.get(m.id) < 0))).sort(ordenRecientes);
  const total = movs.reduce((t, m) => t + (m.tipo === 'cambio' ? -val.diferencias.get(m.id) : valorBase(m, val)), 0);
  abrirHoja(cerrar => h('div', null,
    barraHoja(`${cat?.icono ?? ''} ${cat?.nombre ?? 'Sin categoría'}`, cerrar),
    h('p', { class: 'tenue centro' }, `${nombreMes(ym)} · ${movs.length} movimiento${movs.length === 1 ? '' : 's'} · ${fmt(total)}`),
    id === CAT_TIPO_CAMBIO && h('p', { class: 'tenue centro' }, 'Lo que perdiste al regresar divisas a un precio menor del que te costaron.'),
    listaMovimientos(movs, vista)), { completa: true });
}

// ---------- Historial ----------

function abrirHistorial() {
  let ym = mesDe(hoy());
  let filtro = '';
  abrirHoja(cerrar => {
    const vista = vistaActual();
    const lista = h('div');
    const titulo = h('span');
    const buscar = h('input', { type: 'search', placeholder: 'Buscar por nota o categoría', onInput: e => { filtro = e.target.value.trim().toLowerCase(); pintar(); } });
    const pintar = () => {
      titulo.textContent = nombreMes(ym);
      const movs = estado.movimientos
        .filter(m => m.fecha.startsWith(ym) && tocaVista(m, vista))
        .filter(m => !filtro || `${m.nota ?? ''} ${categoria(m.categoriaId)?.nombre ?? ''}`.toLowerCase().includes(filtro))
        .sort(ordenRecientes);
      lista.replaceChildren(movs.length ? listaMovimientos(movs, vista) : vacio('🔎', 'Nada por aquí', filtro ? 'Prueba con otra palabra.' : 'No hay movimientos en este mes.'));
    };
    pintar();
    return h('div', null,
      barraHoja('Historial', cerrar),
      h('div', { class: 'nav-mes' },
        h('button', { class: 'btn-icono', 'aria-label': 'Mes anterior', onClick: () => { ym = sumarMeses(ym, -1); pintar(); } }, '‹'),
        titulo,
        h('button', { class: 'btn-icono', 'aria-label': 'Mes siguiente', onClick: () => { if (ym < mesDe(hoy())) { ym = sumarMeses(ym, 1); pintar(); } } }, '›')),
      h('div', { class: 'buscar' }, buscar),
      lista);
  }, { completa: true });
}

// ---------- Archivos (respaldo, restaurar, Excel) ----------

const tamaño = b => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);

async function entregarArchivo(blob, nombre) {
  const archivo = new File([blob], nombre, { type: blob.type });
  if (navigator.canShare?.({ files: [archivo] }) && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ files: [archivo], title: nombre }); return 'compartido'; }
    catch (e) { if (e.name === 'AbortError') return 'cancelado'; }
  }
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: nombre, hidden: true });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return 'descargado';
}

/** El archivo se prepara primero; el botón lo entrega (iPhone exige un toque directo para compartir). */
function ofrecerArchivo(blob, nombre, titulo, texto, alEntregar) {
  abrirHoja(cerrar => h('div', { class: 'confirmar' },
    h('div', { class: 'vacio-icono' }, '📦'),
    h('h2', null, titulo),
    h('p', null, texto),
    h('p', { class: 'tenue' }, `${nombre} · ${tamaño(blob.size)}`),
    h('button', {
      class: 'btn primario',
      onClick: async () => {
        const r = await entregarArchivo(blob, nombre);
        if (r === 'cancelado') return;
        cerrar();
        await alEntregar?.();
        aviso(r === 'compartido' ? 'Listo ✅' : 'Archivo descargado ✅');
      },
    }, 'Guardar archivo'),
    h('button', { class: 'btn secundario', onClick: cerrar }, 'Cancelar')));
}

export async function hacerRespaldo() {
  try {
    const fotos = await todos('fotos');
    const ajustes = [...estado.ajustes].map(([clave, valor]) => ({ clave, valor }));
    const zip = crearRespaldo({ categorias: estado.categorias, movimientos: estado.movimientos, ventas: estado.ventas, deudas: estado.deudas, viajes: estado.viajes, cuentas: estado.cuentas, inversiones: estado.inversiones, fijos: estado.fijos, ajustes }, fotos);
    ofrecerArchivo(new Blob([zip], { type: 'application/zip' }), `respaldo-mi-dinero-${hoy()}.zip`, 'Tu respaldo está listo',
      esIOS() ? 'Toca «Guardar archivo», elige «Guardar en Archivos» y ponlo en iCloud Drive. Así recuperas todo si cambias o pierdes el teléfono.'
        : 'Guárdalo en tu nube o mándatelo por correo. Así recuperas todo si cambias o pierdes el teléfono.',
      () => fijarAjuste('ultimoRespaldo', hoy(), { redibujar: true }));
  } catch (e) {
    aviso('No se pudo preparar el respaldo: ' + e.message);
  }
}

function restaurarRespaldo() {
  const input = h('input', { type: 'file', accept: '.zip,application/zip', hidden: true });
  input.addEventListener('change', async () => {
    const archivo = input.files[0];
    input.remove();
    if (!archivo) return;
    try {
      const { contenido, exportado, faltan } = await leerRespaldo(new Uint8Array(await archivo.arrayBuffer()));
      const ok = await confirmar('¿Restaurar este respaldo?',
        `Es del ${fechaCorta(hoy(new Date(exportado)))} y tiene ${contenido.movimientos.length} movimientos y ${contenido.ventas.length} ventas. Reemplaza TODO lo que hay ahora en la app.`,
        { si: 'Sí, restaurar', peligro: true });
      if (!ok) return;
      const pin = ['pinHash', 'pinSal'].filter(k => estado.ajustes.has(k)).map(k => ({ clave: k, valor: estado.ajustes.get(k) }));
      contenido.ajustes = [...contenido.ajustes.filter(a => !a.clave.startsWith('pin')), ...pin];
      await vaciarYCargar(contenido);
      await cargar();
      cerrarTodasLasHojas();
      avisarCambio();
      aviso(faltan.length ? `Restaurado, pero faltaron ${faltan.length} fotos` : 'Respaldo restaurado ✅');
    } catch (e) {
      aviso(e.message || 'No se pudo leer el respaldo.');
    }
  });
  document.body.append(input);
  input.click();
}

function exportarExcel() {
  const bytes = crearExcel(estado);
  ofrecerArchivo(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `mi-dinero-${hoy()}.xlsx`,
    'Tu Excel está listo', 'Trae tus movimientos, deudas, resumen por mes y gastos por categoría (y ventas o viajes si los usas). Las fotos no van en el Excel; para eso está el respaldo.');
}

// ---------- Ajustes ----------

function opcion(icono, titulo, sub, alTocar, clase = '') {
  return h('button', { class: `opcion ${clase}`, onClick: alTocar },
    h('span', { class: 'opcion-icono' }, icono),
    h('span', { class: 'fila-texto' }, h('span', { class: 'fila-titulo' }, titulo), sub && h('span', { class: 'fila-sub' }, sub)),
    h('span', { class: 'chevron' }, '›'));
}

export function abrirAjustes() {
  abrirHoja(cerrar => {
    const cont = h('div');
    const espacio = h('span', null, 'Calculando…');
    const pintar = async () => {
      const ult = ajuste('ultimoRespaldo', null);
      llenar(cont,
        barraHoja('Ajustes', cerrar),
        h('h3', { class: 'titulo-chico' }, 'Respaldo y Excel'),
        h('div', { class: 'grupo' },
          opcion('💾', 'Hacer respaldo', ult ? `Último: ${fechaAmigable(ult).toLowerCase()}` : 'Nunca has respaldado', hacerRespaldo),
          opcion('📂', 'Restaurar un respaldo', 'Recupera todo desde un ZIP', restaurarRespaldo),
          opcion('📊', 'Exportar a Excel', 'Todas tus cuentas en hojas', exportarExcel)),
        h('h3', { class: 'titulo-chico' }, 'Tu dinero'),
        h('div', { class: 'grupo' },
          opcion('💳', 'Cuentas y tarjetas', 'Tus bancos, tarjetas de crédito y efectivo', abrirCuentas),
          opcion('📌', 'Gastos fijos', 'Renta, Spotify, la luz… la app te los recuerda', abrirFijos),
          opcion('⚖️', 'Ajustar un saldo', 'Si la app no cuadra con lo que tienes', abrirAjusteSaldo),
          opcion('🏷️', 'Categorías', 'Cambia nombres, íconos y colores', abrirCategorias),
          opcion(infoMoneda(monedaBase()).bandera, 'Moneda principal', `${monedaBase()} · ${infoMoneda(monedaBase()).nombre}`, () => elegirMonedaBase(pintar))),
        h('h3', { class: 'titulo-chico' }, 'Secciones'),
        h('div', { class: 'grupo interruptores' },
          interruptor('💼 Negocio y ventas', tieneNegocio(), v => cambiarSeccion('modNegocio', v, pintar), 'Separa dinero personal y del negocio; registra ventas con sus costos'),
          interruptor('🤝 Deudas', usaDeudas(), v => cambiarSeccion('modDeudas', v, pintar), 'Me deben y Yo debo, con pagos a plazos'),
          interruptor('✈️ Viajes y monedas', usaViajes(), v => cambiarSeccion('modViajes', v, pintar), 'Gastos en otras monedas, cambios de dinero y dividir gastos'),
          interruptor('📈 Inversiones', usaInversiones(), v => cambiarSeccion('modInversiones', v, pintar), 'Cuánto tienes invertido, cuánto vale hoy y cuánto ganas')),
        h('small', { class: 'tenue bloque' }, 'Apagar una sección solo la oculta: tus datos no se borran.'),
        h('h3', { class: 'titulo-chico' }, 'Seguridad'),
        h('div', { class: 'grupo' },
          ajuste('pinHash', null)
            ? opcion('🔒', 'PIN activado', 'Toca para quitarlo', async () => { if (await confirmar('¿Quitar el PIN?', 'La app abrirá sin pedir código.', { si: 'Quitar PIN' })) { await quitarPin(); pintar(); } })
            : opcion('🔓', 'Poner un PIN', 'Pide un código de 4 números al abrir', () => configurarPin(pintar))),
        h('h3', { class: 'titulo-chico' }, 'Este teléfono'),
        h('div', { class: 'grupo info' },
          h('p', null, '📱 Tus datos viven solo en este teléfono. La app no los manda a ningún lado.'),
          h('p', null, estaInstalada() ? '✅ La app está instalada.' : '⚠️ La app no está instalada: instálala para que Safari no borre tus datos.'),
          h('p', null, 'Espacio usado: ', espacio),
          h('button', { class: 'btn-texto', onClick: pedirPersistencia }, 'Pedir al teléfono que no borre mis datos')),
        h('h3', { class: 'titulo-chico' }, 'Zona peligrosa'),
        h('div', { class: 'grupo' }, opcion('🗑️', 'Borrar todo', 'Deja la app como nueva', borrarTodo, 'peligro-texto')),
        h('p', { class: 'tenue centro' }, `Mi Dinero ${VERSION_APP}`));
      try {
        const est = await navigator.storage?.estimate?.();
        const persiste = await navigator.storage?.persisted?.();
        espacio.textContent = est ? `${tamaño(est.usage || 0)}${persiste ? ' · protegido contra borrado ✅' : ''}` : 'no disponible';
      } catch { espacio.textContent = 'no disponible'; }
    };
    pintar();
    return cont;
  }, { completa: true });
}

async function cambiarSeccion(clave, valor, repintar) {
  await fijarAjuste(clave, valor, { redibujar: true });
  repintar();
}

function elegirMonedaBase(repintar) {
  const hayDatos = estado.movimientos.length > 0;
  abrirHoja(cerrar => h('div', null,
    barraHoja('Moneda principal', cerrar),
    h('p', { class: 'tenue' }, hayDatos
      ? 'Cambiarla solo cambia el símbolo: tus montos NO se convierten. Úsalo si te equivocaste al empezar; para un viaje, mejor prende «Viajes y monedas».'
      : 'Es la moneda en la que ves tus saldos y resúmenes.'),
    h('div', { class: 'grupo' }, MONEDAS.map(([c, nombre, bandera]) => h('button', {
      class: `opcion ${c === monedaBase() ? 'sel' : ''}`,
      onClick: async () => {
        if (c === monedaBase()) return cerrar();
        if (hayDatos && !await confirmar(`¿Cambiar a ${c}?`, 'Tus montos no se convierten; solo cambia el símbolo.', { si: `Usar ${c}` })) return;
        await fijarAjuste('moneda', c);
        fijarMonedaBase(c);
        estado.rev++;
        cerrar();
        avisarCambio();
        repintar();
        aviso(`Moneda principal: ${c}`);
      },
    }, h('span', { class: 'opcion-icono' }, bandera), h('span', { class: 'fila-texto' }, h('span', { class: 'fila-titulo' }, c), h('span', { class: 'fila-sub' }, nombre)),
    c === monedaBase() && h('span', { class: 'chevron' }, '✓'))))), { completa: true });
}

async function pedirPersistencia() {
  const ok = await navigator.storage?.persist?.();
  aviso(ok ? 'Listo: el teléfono protegerá tus datos ✅' : 'El teléfono no lo aceptó todavía. Instalar la app y usarla seguido ayuda; haz respaldos.');
}

async function borrarTodo() {
  if (!await confirmar('¿Borrar TODO?', 'Se borran movimientos, ventas, deudas, viajes y fotos. No se puede deshacer.', { si: 'Sí, borrar todo', peligro: true })) return;
  if (!await confirmar('¿Segurísimo?', '¿Ya hiciste un respaldo? Esta es la última pregunta.', { si: 'Borrar todo', peligro: true })) return;
  const conservar = ['moneda', 'modNegocio', 'modDeudas', 'modViajes', 'modInversiones', 'recordarCuenta', 'pinHash', 'pinSal'].filter(k => estado.ajustes.has(k)).map(k => ({ clave: k, valor: estado.ajustes.get(k) }));
  await vaciarYCargar({ categorias: categoriasIniciales(), ajustes: [{ clave: 'bienvenidaVista', valor: true }, { clave: 'categoriasV2', valor: true }, ...conservar] });
  await cargar();
  cerrarTodasLasHojas();
  avisarCambio();
  aviso('Listo, la app quedó como nueva');
}

// ---------- Categorías ----------

function abrirCategorias() {
  abrirHoja(cerrar => {
    const cont = h('div');
    const pintar = () => {
      const grupo = tipo => h('div', { class: 'grupo' }, estado.categorias.filter(c => c.tipo === tipo).map(c =>
        h('button', { class: `opcion ${c.archivada ? 'archivada' : ''}`, onClick: () => editarCategoria(c, tipo, pintar) },
          h('span', { class: 'opcion-icono', style: { background: c.color + '22' } }, c.icono),
          h('span', { class: 'fila-texto' }, h('span', { class: 'fila-titulo' }, c.nombre),
            h('span', { class: 'fila-sub' }, [c.bolsa === 'ambas' ? 'Personal y negocio' : BOLSAS[c.bolsa].nombre, c.archivada && 'oculta'].filter(Boolean).join(' · '))),
          h('span', { class: 'chevron' }, '›'))));
      cont.replaceChildren(
        barraHoja('Categorías', cerrar),
        h('div', { class: 'titulo-seccion' }, h('h3', { class: 'titulo-chico' }, 'Gastos'), h('button', { class: 'btn-texto', onClick: () => editarCategoria(null, 'gasto', pintar) }, '＋ Nueva')),
        grupo('gasto'),
        h('div', { class: 'titulo-seccion' }, h('h3', { class: 'titulo-chico' }, 'Ingresos'), h('button', { class: 'btn-texto', onClick: () => editarCategoria(null, 'ingreso', pintar) }, '＋ Nueva')),
        grupo('ingreso'));
    };
    pintar();
    return cont;
  }, { completa: true });
}

function editarCategoria(c, tipo, alTerminar) {
  const ed = !!c;
  let color = c?.color ?? COLORES[estado.categorias.length % COLORES.length];
  let bolsa = c?.bolsa ?? 'personal';
  abrirHoja(cerrar => {
    const icono = h('input', { type: 'text', class: 'icono-input', value: c?.icono ?? '⭐', maxlength: 4, 'aria-label': 'Ícono (emoji)' });
    const nombre = h('input', { type: 'text', value: c?.nombre ?? '', placeholder: 'Ej. Mascotas', maxlength: 30 });
    const paleta = h('div', { class: 'paleta' });
    const pintarPaleta = () => paleta.replaceChildren(...COLORES.map(x => h('button', {
      type: 'button', class: `color ${x === color ? 'sel' : ''}`, style: { background: x }, 'aria-label': `Color ${x}`, onClick: () => { color = x; pintarPaleta(); },
    })));
    pintarPaleta();
    const usada = ed && estado.movimientos.some(m => m.categoriaId === c.id);
    async function alGuardar() {
      if (!nombre.value.trim()) return aviso('Ponle un nombre.');
      const cat = { ...(c || { id: uid(), tipo, sistema: false, archivada: false }), nombre: nombre.value.trim(), icono: icono.value.trim() || '⭐', color, bolsa };
      await guardar([{ tienda: 'categorias', poner: cat }]);
      cerrar();
      alTerminar();
    }
    return h('div', { class: 'form' },
      barraHoja(ed ? 'Editar categoría' : `Nueva categoría de ${tipo}`, cerrar),
      h('div', { class: 'fila-controles' }, campo('Ícono', icono), campo('Nombre', nombre)),
      h('small', { class: 'tenue' }, 'Para el ícono toca el campo y elige un emoji del teclado 😀.'),
      campo('Color', paleta),
      h('div', { class: 'campo' }, h('span', { class: 'etiqueta' }, '¿Dónde aparece?'),
        segmentos([['personal', 'Personal'], ['negocio', 'Negocio'], ['ambas', 'Las dos']], bolsa, x => { bolsa = x; })),
      h('div', { class: 'acciones' },
        ed && !c.sistema && (usada
          ? h('button', { class: 'btn secundario', onClick: async () => { await guardar([{ tienda: 'categorias', poner: { ...c, archivada: !c.archivada } }]); cerrar(); alTerminar(); } }, c.archivada ? 'Mostrar' : 'Ocultar')
          : h('button', { class: 'btn secundario peligro-texto', onClick: async () => { await guardar([{ tienda: 'categorias', borrar: c.id }]); cerrar(); alTerminar(); } }, 'Borrar')),
        h('button', { class: 'btn primario grande', onClick: alGuardar }, 'Guardar')));
  });
}

// ---------- Bienvenida ----------

export function abrirBienvenida() {
  let moneda = 'MXN', negocio = false, deudas = true, viajes = false, inversiones = false;
  abrirHoja(cerrar => {
    const cont = h('div', { class: 'bienvenida' });
    const campos = {};
    const selMoneda = h('select', { class: 'select', onChange: e => { moneda = e.target.value; pintar(); } },
      MONEDAS.map(([c, nombre, bandera]) => h('option', { value: c, selected: c === moneda }, `${bandera} ${c} · ${nombre}`)));
    const entrada = clave => {
      campos[clave] ??= h('input', { type: 'text', inputmode: 'decimal', placeholder: '0', autocomplete: 'off' });
      return campos[clave];
    };
    const bloque = bolsa => h('div', { class: 'campo' }, negocio && h('span', { class: 'etiqueta' }, `${BOLSAS[bolsa].icono} ${BOLSAS[bolsa].nombre}`),
      h('div', { class: 'fila-controles' }, ...['efectivo', 'banco'].map(cuenta => h('label', { class: 'campo mini' },
        h('small', null, cuenta === 'efectivo' ? '💵 Efectivo' : '🏦 Banco'),
        h('div', { class: 'campo-dinero' }, h('span', null, infoSimbolo(moneda)), entrada(`${bolsa}-${cuenta}`))))));
    async function empezar() {
      const ops = [];
      for (const [clave, input] of Object.entries(campos)) {
        if (!input.value.trim() || (!negocio && clave.startsWith('negocio'))) continue;
        const c = aCentavos(input.value);
        if (Number.isNaN(c)) return aviso('Revisa las cantidades: solo números.');
        const [bolsa, cuenta] = clave.split('-');
        if (c !== 0) ops.push({ tienda: 'movimientos', poner: { id: uid(), tipo: 'ajuste', montoC: c, fecha: hoy(), bolsa, cuenta, nota: 'Saldo inicial', creado: Date.now() } });
      }
      for (const [clave, valor] of [['moneda', moneda], ['modNegocio', negocio], ['modDeudas', deudas], ['modViajes', viajes], ['modInversiones', inversiones], ['bienvenidaVista', true]]) {
        ops.push({ tienda: 'ajustes', poner: { clave, valor } });
      }
      fijarMonedaBase(moneda);
      await guardar(ops);
      cerrar();
      aviso('¡Listo! Ya puedes registrar tus movimientos 🎉');
    }
    const pintar = () => llenar(cont,
      h('div', { class: 'bienvenida-logo' }, '💰'),
      h('h1', null, 'Mi Dinero'),
      h('ul', { class: 'puntos' },
        h('li', null, '🔒 ', h('span', null, 'Tus datos se guardan solo en este teléfono. Funciona sin internet.')),
        h('li', null, '📲 ', h('span', null, esIOS() ? 'Instálala: en Safari toca Compartir ⬆️ → «Agregar a inicio». Si no, Safari podría borrar tus datos.' : 'Instálala desde el menú del navegador.')),
        h('li', null, '💾 ', h('span', null, 'Haz un respaldo cada semana (Ajustes → Hacer respaldo).'))),
      h('h2', null, 'Arma tu app'),
      campo('¿En qué moneda manejas tu dinero?', selMoneda),
      h('div', { class: 'grupo interruptores' },
        interruptor('💼 Tengo un negocio o vendo cosas', negocio, v => { negocio = v; pintar(); }, 'Separa tu dinero personal del negocio y registra ventas con lo que te cuestan'),
        interruptor('🤝 Deudas', deudas, v => { deudas = v; }, 'Lo que te deben y lo que debes, con pagos a plazos'),
        interruptor('✈️ Viajes y otras monedas', viajes, v => { viajes = v; }, 'Gastos en otras monedas, cambios de dinero y dividir gastos con amigos'),
        interruptor('📈 Inversiones', inversiones, v => { inversiones = v; }, 'Lo que tienes invertido y cuánto vale hoy')),
      h('small', { class: 'tenue bloque' }, 'Todo esto se cambia después en Ajustes.'),
      h('h2', null, '¿Cuánto tienes hoy?'),
      h('p', { class: 'tenue' }, 'Opcional. Así los saldos empiezan bien. Puedes ajustarlos después.'),
      bloque('personal'),
      negocio && bloque('negocio'),
      h('small', { class: 'tenue bloque' }, '¿Tienes varias cuentas o tarjetas de crédito? Agrégalas después en Ajustes → Cuentas y tarjetas.'),
      h('div', { class: 'acciones' }, h('button', { class: 'btn primario grande', onClick: empezar }, 'Empezar')));
    pintar();
    return cont;
  }, { completa: true });
}

/** Símbolo de una moneda aunque todavía no sea la principal (en la bienvenida). */
function infoSimbolo(codigo) {
  try {
    return new Intl.NumberFormat('es-MX', { style: 'currency', currency: codigo, currencyDisplay: 'narrowSymbol' }).formatToParts(0).find(p => p.type === 'currency')?.value ?? codigo;
  } catch { return codigo; }
}
