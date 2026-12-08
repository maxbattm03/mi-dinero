// Pantallas principales: Inicio, Ventas, Me deben, Resumen, más Historial y Ajustes.
import { h, llenar, abrirHoja, barraHoja, aviso, confirmar, segmentos, vacio, campo, cerrarTodasLasHojas } from './ui.js';
import { estado, ajuste, fijarAjuste, categoria, avisarCambio, irA, guardar, cargar } from './estado.js';
import { fmt, aCentavos, hoy, mesDe, nombreMes, sumarMeses, fechaAmigable, fechaCorta, diasEntre, uid } from './dinero.js';
import {
  CUENTAS, BOLSAS, COLORES, saldos, saldoVista, deltaVista, tocaVista, enVista, resumenMes, serieMeses, resumenVentas,
  limpioVenta, estadoDeuda, totalPorCobrar, categoriasIniciales, agruparPorPersona,
} from './calc.js';
import { dona, barrasMeses, barraProgreso } from './graficas.js';
import { abrirCaptura, abrirMovimiento, abrirPersona, abrirAjusteSaldo } from './formularios.js';
import { crearRespaldo, leerRespaldo, crearExcel } from './archivos.js';
import { todos, vaciarYCargar } from './db.js';
import { configurarPin, quitarPin } from './pin.js';

export const VERSION_APP = '1.1.0';
const GRIS = '#6C757D';

// ---------- Piezas compartidas ----------

function selectorVista() {
  return segmentos([['todo', 'Todo'], ['personal', '🙂 Personal'], ['negocio', '💼 Negocio']], ajuste('vista', 'todo'),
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
  if (m.tipo === 'gasto' || m.tipo === 'ingreso') {
    icono = cat?.icono ?? '❔'; color = cat?.color ?? GRIS; titulo = cat?.nombre ?? 'Sin categoría';
    if (m.nota) sub.push(m.nota);
  } else if (m.tipo === 'transferencia') {
    icono = '🔁';
    titulo = m.bolsa === m.bolsaDestino
      ? `${CUENTAS[m.cuenta].nombre} → ${CUENTAS[m.cuentaDestino].nombre}`
      : `${BOLSAS[m.bolsa].nombre} → ${BOLSAS[m.bolsaDestino].nombre}`;
    if (m.nota) sub.push(m.nota);
  } else if (m.tipo === 'prestamo' || m.tipo === 'reembolso') {
    icono = '🤝'; titulo = m.nota || (m.tipo === 'prestamo' ? 'Préstamo' : 'Te devolvieron');
  } else if (m.tipo === 'ajuste') {
    icono = '⚖️'; titulo = m.nota || 'Ajuste de saldo';
  }
  if (m.tipo !== 'transferencia' || m.bolsa === m.bolsaDestino) sub.push(BOLSAS[m.bolsa]?.nombre);
  if (m.tipo !== 'transferencia') sub.push(CUENTAS[m.cuenta]?.nombre);
  return { icono, color, titulo, sub: sub.filter(Boolean).join(' · ') + (m.fotoId ? ' · 📎' : '') };
}

function filaMovimiento(m, vista) {
  const info = describir(m);
  const d = deltaVista(m, vista);
  const clase = m.tipo === 'gasto' ? 'neg' : m.tipo === 'ingreso' ? 'pos' : 'neutro';
  const monto = m.tipo === 'gasto' ? '−' + fmt(m.montoC) : m.tipo === 'ingreso' ? '+' + fmt(m.montoC) : d === 0 ? fmt(Math.abs(m.montoC)) : fmt(d, { signo: true });
  return h('button', { class: 'fila-mov', onClick: () => abrirMovimiento(m) },
    h('span', { class: 'icono-cat', style: { background: info.color + '22' } }, info.icono),
    h('span', { class: 'fila-texto' }, h('span', { class: 'fila-titulo' }, info.titulo), h('span', { class: 'fila-sub' }, info.sub)),
    h('span', { class: `fila-monto ${clase}` }, monto));
}

const ordenRecientes = (a, b) => (a.fecha === b.fecha ? (b.creado || 0) - (a.creado || 0) : a.fecha < b.fecha ? 1 : -1);

function listaMovimientos(movs, vista) {
  const grupos = new Map();
  for (const m of movs) {
    if (!grupos.has(m.fecha)) grupos.set(m.fecha, []);
    grupos.get(m.fecha).push(m);
  }
  return h('div', { class: 'lista' }, [...grupos].map(([fecha, lista]) => [
    h('h3', { class: 'dia' }, fechaAmigable(fecha)),
    h('div', { class: 'grupo' }, lista.map(m => filaMovimiento(m, vista))),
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
    out.push(banner('💾', ult ? `Tu último respaldo fue hace ${dias} días` : 'Aún no tienes respaldo', 'Guárdalo en iCloud Drive para no perder nada si cambias de teléfono.',
      h('button', { class: 'btn chico', onClick: hacerRespaldo }, 'Respaldar')));
  }
  return out;
}

function saludo() {
  const hora = new Date().getHours();
  return hora < 12 ? 'Buenos días' : hora < 19 ? 'Buenas tardes' : 'Buenas noches';
}

// ---------- Inicio ----------

export function pantallaInicio() {
  const vista = ajuste('vista', 'todo');
  const s = saldoVista(saldos(estado.movimientos), vista);
  const mes = mesDe(hoy());
  const r = resumenMes(estado.movimientos, mes, vista);
  const porCobrar = totalPorCobrar(estado.deudas, estado.movimientos, vista);
  const recientes = estado.movimientos.filter(m => tocaVista(m, vista)).sort(ordenRecientes).slice(0, 20);
  return h('div', { class: 'pantalla inicio' },
    h('header', { class: 'encabezado' },
      h('div', null, h('p', { class: 'saludo' }, saludo()), h('h1', null, 'Mi dinero')),
      h('button', { class: 'btn-icono redondo', 'aria-label': 'Ajustes', onClick: abrirAjustes }, '⚙️')),
    selectorVista(),
    ...avisosInicio(),
    h('section', { class: 'tarjeta saldo' },
      h('p', { class: 'etq' }, vista === 'todo' ? 'Tienes en total' : `Tienes en ${BOLSAS[vista].nombre}`),
      h('p', { class: `saldo-total ${s.total < 0 ? 'neg' : ''}` }, fmt(s.total)),
      h('div', { class: 'saldo-cuentas' },
        h('div', null, h('span', null, '💵 Efectivo'), h('strong', null, fmt(s.efectivo))),
        h('div', null, h('span', null, '🏦 Banco'), h('strong', null, fmt(s.banco))))),
    h('section', { class: 'datos' },
      tarjetaDato(`Entró en ${nombreMes(mes, { conAño: false })}`, fmt(r.ingresos), 'pos', () => irA('resumen')),
      tarjetaDato(`Salió en ${nombreMes(mes, { conAño: false })}`, fmt(r.gastos), 'neg', () => irA('resumen')),
      porCobrar > 0 && tarjetaDato('Te deben', fmt(porCobrar), 'azul', () => irA('deudas'))),
    h('section', null,
      h('div', { class: 'titulo-seccion' }, h('h2', null, 'Últimos movimientos'),
        estado.movimientos.length > 0 && h('button', { class: 'btn-texto', onClick: abrirHistorial }, 'Ver todo')),
      recientes.length ? listaMovimientos(recientes, vista)
        : vacio('🪙', 'Aún no hay movimientos', 'Toca el botón + de abajo para registrar tu primer gasto o ingreso.')));
}

// ---------- Ventas ----------

export function pantallaVentas() {
  const ym = estado.mes, vista = ajuste('vista', 'todo');
  const rv = resumenVentas(estado.ventas, ym, vista);
  const lista = estado.ventas.filter(v => v.fecha.startsWith(ym) && enVista(v.bolsa, vista)).sort((a, b) => (a.fecha === b.fecha ? b.creado - a.creado : a.fecha < b.fecha ? 1 : -1));
  const porCobrar = totalPorCobrar(estado.deudas.filter(d => d.origen === 'venta'), estado.movimientos, vista);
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
      porCobrar > 0 && h('button', { class: 'pendiente-nota', onClick: () => irA('deudas') }, `Te deben ${fmt(porCobrar)} de ventas →`)),
    lista.length
      ? h('div', { class: 'lista grupo' }, lista.map(filaVenta))
      : vacio('🏷️', `Sin ventas en ${nombreMes(ym, { conAño: false })}`, 'Registra lo que cobras y lo que te cuesta cada trabajo para saber cuánto te queda limpio.',
        h('button', { class: 'btn primario', onClick: () => abrirCaptura('venta') }, 'Registrar una venta')));
}

function filaVenta(v) {
  const deuda = estado.deudas.find(d => d.ventaId === v.id);
  const pend = deuda ? estadoDeuda(deuda, estado.movimientos).pendiente : 0;
  const limpio = limpioVenta(v);
  return h('button', { class: 'fila-mov', onClick: () => abrirCaptura('venta', v) },
    h('span', { class: 'icono-cat', style: { background: '#2E86AB22' } }, v.tipoVenta === 'reventa' ? '📦' : '🛠️'),
    h('span', { class: 'fila-texto' },
      h('span', { class: 'fila-titulo' }, v.cliente),
      h('span', { class: 'fila-sub' }, [v.concepto, fechaCorta(v.fecha)].filter(Boolean).join(' · ')),
      pend > 0 && h('span', { class: 'etiqueta-pend' }, `Te deben ${fmt(pend)}`)),
    h('span', { class: 'fila-monto' }, h('span', { class: 'tenue chico' }, fmt(v.totalC)), h('span', { class: limpio >= 0 ? 'pos' : 'neg' }, `${fmt(limpio)} limpio`)));
}

// ---------- Me deben ----------

function hace(fecha) {
  const d = Math.max(0, diasEntre(fecha, hoy()));
  return d === 0 ? 'desde hoy' : d === 1 ? 'desde ayer' : `hace ${d} días`;
}

export function pantallaDeudas() {
  const vista = ajuste('vista', 'todo');
  const grupos = agruparPorPersona(estado.deudas.filter(d => enVista(d.bolsa, vista)), estado.movimientos);
  const conDeuda = grupos.filter(g => g.pendiente > 0).sort((a, b) => b.pendiente - a.pendiente);
  const alCorriente = grupos.filter(g => g.pendiente === 0).sort((a, b) => (a.items.at(-1).d.fecha < b.items.at(-1).d.fecha ? 1 : -1));
  const total = conDeuda.reduce((t, g) => t + g.pendiente, 0);
  const fila = g => {
    const pagado = g.pendiente === 0;
    const n = g.pendientes.length;
    const sub = pagado
      ? `${g.items.length} cosa${g.items.length === 1 ? '' : 's'} · todo pagado`
      : n === 1 ? `${g.pendientes[0].d.concepto || 'Sin concepto'} · ${hace(g.desde)}` : `${n} cosas · ${hace(g.desde)}`;
    return h('button', { class: `fila-mov ${pagado ? 'pagada' : ''}`, onClick: () => abrirPersona(g.clave) },
      h('span', { class: `icono-cat avatar ${pagado ? 'pagado' : ''}` }, pagado ? '✅' : (g.persona[0] || '?').toLocaleUpperCase('es-MX')),
      h('span', { class: 'fila-texto' },
        h('span', { class: 'fila-titulo' }, g.persona),
        h('span', { class: 'fila-sub' }, sub),
        !pagado && g.abonado > 0 && barraProgreso(g.abonado / g.total, 'var(--verde)')),
      h('span', { class: `fila-monto ${pagado ? 'tenue' : 'azul'}` }, fmt(pagado ? g.total : g.pendiente)),
      h('span', { class: 'chevron' }, '›'));
  };
  return h('div', { class: 'pantalla' },
    h('header', { class: 'encabezado' }, h('h1', null, 'Me deben'), h('button', { class: 'btn chico primario', onClick: () => abrirCaptura('deuda') }, '＋ Anotar')),
    selectorVista(),
    h('section', { class: 'tarjeta saldo azul' },
      h('p', { class: 'etq' }, 'Te deben en total'),
      h('p', { class: 'saldo-total' }, fmt(total)),
      h('p', { class: 'etq' }, total ? `${conDeuda.length} persona${conDeuda.length === 1 ? '' : 's'} · toca una para ver qué te debe o anotarle algo más` : 'Nadie te debe nada 🙌')),
    conDeuda.length ? h('div', { class: 'lista grupo' }, conDeuda.map(fila))
      : vacio('🤝', 'Todo cobrado', 'Cuando prestes dinero o alguien te quede a deber, anótalo aquí.'),
    alCorriente.length > 0 && h('details', { class: 'pagadas' }, h('summary', null, `Ya me pagaron (${alCorriente.length})`), h('div', { class: 'lista grupo' }, alCorriente.slice(0, 50).map(fila))));
}

// ---------- Resumen ----------

export function pantallaResumen() {
  const ym = estado.mes, vista = ajuste('vista', 'todo');
  const r = resumenMes(estado.movimientos, ym, vista);
  const ant = resumenMes(estado.movimientos, sumarMeses(ym, -1), vista);
  const partes = r.categorias.map(x => ({ ...x, cat: categoria(x.id) }));
  // El mes elegido se ve con contexto: hasta 2 meses después, sin pasar del mes actual.
  const fin = sumarMeses(ym, 2) > mesDe(hoy()) ? mesDe(hoy()) : sumarMeses(ym, 2);
  const serie = serieMeses(estado.movimientos, fin, 6, vista);

  let comparacion = null;
  if (ant.gastos > 0 && r.gastos > 0) {
    const cambio = Math.round(((r.gastos - ant.gastos) / ant.gastos) * 100);
    comparacion = cambio === 0 ? `Gastaste lo mismo que en ${nombreMes(sumarMeses(ym, -1), { conAño: false })}.`
      : `Gastaste ${Math.abs(cambio)}% ${cambio > 0 ? 'más' : 'menos'} que en ${nombreMes(sumarMeses(ym, -1), { conAño: false })}.`;
  }

  const negocio = (vista === 'todo' || vista === 'negocio') && (() => {
    const rn = resumenMes(estado.movimientos, ym, 'negocio');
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
  const movs = estado.movimientos.filter(m => m.categoriaId === id && m.tipo === 'gasto' && m.fecha.startsWith(ym) && enVista(m.bolsa, vista)).sort(ordenRecientes);
  abrirHoja(cerrar => h('div', null,
    barraHoja(`${cat?.icono ?? ''} ${cat?.nombre ?? 'Sin categoría'}`, cerrar),
    h('p', { class: 'tenue centro' }, `${nombreMes(ym)} · ${movs.length} gasto${movs.length === 1 ? '' : 's'} · ${fmt(movs.reduce((t, m) => t + m.montoC, 0))}`),
    listaMovimientos(movs, vista)), { completa: true });
}

// ---------- Historial ----------

function abrirHistorial() {
  let ym = mesDe(hoy());
  let filtro = '';
  abrirHoja(cerrar => {
    const vista = ajuste('vista', 'todo');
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
    const zip = crearRespaldo({ categorias: estado.categorias, movimientos: estado.movimientos, ventas: estado.ventas, deudas: estado.deudas, ajustes }, fotos);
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
    'Tu Excel está listo', 'Trae hojas de movimientos, ventas, costos, me deben, resumen por mes y gastos por categoría. Las fotos no van en el Excel; para eso está el respaldo.');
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
          opcion('⚖️', 'Ajustar un saldo', 'Si la app no cuadra con lo que tienes', abrirAjusteSaldo),
          opcion('🏷️', 'Categorías', 'Cambia nombres, íconos y colores', abrirCategorias)),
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

async function pedirPersistencia() {
  const ok = await navigator.storage?.persist?.();
  aviso(ok ? 'Listo: el teléfono protegerá tus datos ✅' : 'El teléfono no lo aceptó todavía. Instalar la app y usarla seguido ayuda; haz respaldos.');
}

async function borrarTodo() {
  if (!await confirmar('¿Borrar TODO?', 'Se borran movimientos, ventas, «me deben» y fotos. No se puede deshacer.', { si: 'Sí, borrar todo', peligro: true })) return;
  if (!await confirmar('¿Segurísimo?', '¿Ya hiciste un respaldo? Esta es la última pregunta.', { si: 'Borrar todo', peligro: true })) return;
  await vaciarYCargar({ categorias: categoriasIniciales(), ajustes: [{ clave: 'bienvenidaVista', valor: true }] });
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
  abrirHoja(cerrar => {
    const campos = {};
    const bloque = (bolsa) => h('div', { class: 'campo' }, h('span', { class: 'etiqueta' }, `${BOLSAS[bolsa].icono} ${BOLSAS[bolsa].nombre}`),
      h('div', { class: 'fila-controles' }, ...['efectivo', 'banco'].map(cuenta => {
        const input = h('input', { type: 'text', inputmode: 'decimal', placeholder: '0', autocomplete: 'off' });
        campos[`${bolsa}-${cuenta}`] = input;
        return h('label', { class: 'campo mini' }, h('small', null, `${CUENTAS[cuenta].icono} ${CUENTAS[cuenta].nombre}`), h('div', { class: 'campo-dinero' }, h('span', null, '$'), input));
      })));
    async function empezar() {
      const ops = [];
      for (const [clave, input] of Object.entries(campos)) {
        if (!input.value.trim()) continue;
        const c = aCentavos(input.value);
        if (Number.isNaN(c)) return aviso('Revisa las cantidades: solo números.');
        const [bolsa, cuenta] = clave.split('-');
        if (c !== 0) ops.push({ tienda: 'movimientos', poner: { id: uid(), tipo: 'ajuste', montoC: c, fecha: hoy(), bolsa, cuenta, nota: 'Saldo inicial', creado: Date.now() } });
      }
      ops.push({ tienda: 'ajustes', poner: { clave: 'bienvenidaVista', valor: true } });
      await guardar(ops);
      cerrar();
      aviso('¡Listo! Ya puedes registrar tus movimientos 🎉');
    }
    return h('div', { class: 'bienvenida' },
      h('div', { class: 'bienvenida-logo' }, '💰'),
      h('h1', null, 'Mi Dinero'),
      h('ul', { class: 'puntos' },
        h('li', null, '🔒 ', h('span', null, 'Tus datos se guardan solo en este teléfono. Funciona sin internet.')),
        h('li', null, '📲 ', h('span', null, esIOS() ? 'Instálala: en Safari toca Compartir ⬆️ → «Agregar a inicio». Si no, Safari podría borrar tus datos.' : 'Instálala desde el menú del navegador.')),
        h('li', null, '💾 ', h('span', null, 'Haz un respaldo cada semana (Ajustes → Hacer respaldo).'))),
      h('h2', null, '¿Cuánto tienes hoy?'),
      h('p', { class: 'tenue' }, 'Opcional. Así los saldos empiezan bien. Puedes ajustarlos después.'),
      bloque('personal'),
      bloque('negocio'),
      h('div', { class: 'acciones' }, h('button', { class: 'btn primario grande', onClick: empezar }, 'Empezar')));
  }, { completa: true });
}
