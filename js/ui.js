// Ayudantes de interfaz: crear elementos, hojas deslizables, avisos y confirmaciones.
import { simbolo } from './monedas.js';

const PROPIEDADES = new Set(['value', 'checked', 'disabled', 'selected', 'hidden', 'textContent']);

/** h('div', { class: 'x', onClick }, hijos...) */
export function h(tag, props, ...hijos) {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') {
        for (const [p, x] of Object.entries(v)) {
          if (p.startsWith('--')) el.style.setProperty(p, x); // variables CSS (Object.assign no las aplica)
          else el.style[p] = x;
        }
      }
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'html') el.innerHTML = v; // solo para SVG generado por la app
      else if (PROPIEDADES.has(k)) el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  for (const c of hijos.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : String(c));
  }
  return el;
}

/** Reemplaza el contenido de `el` ignorando hijos vacíos (null, undefined, false). */
export function llenar(el, ...hijos) {
  el.replaceChildren(...hijos.flat(Infinity).filter(c => c !== null && c !== undefined && c !== false));
}

const pilaHojas = [];

/** Abre una hoja desde abajo. Devuelve { cerrar, hoja }. */
export function abrirHoja(contenido, { completa = false, alCerrar, clase = '' } = {}) {
  const hoja = h('div', { class: `hoja ${completa ? 'completa' : ''} ${clase}`, role: 'dialog', 'aria-modal': 'true' });
  const fondo = h('div', { class: 'hoja-fondo' }, hoja);
  let cerrada = false;
  const cerrar = () => {
    if (cerrada) return;
    cerrada = true;
    fondo.classList.remove('abierta');
    pilaHojas.splice(pilaHojas.indexOf(cerrar), 1);
    if (!pilaHojas.length) document.body.classList.remove('con-hoja');
    setTimeout(() => fondo.remove(), 260);
    alCerrar?.();
  };
  const nodo = typeof contenido === 'function' ? contenido(cerrar) : contenido;
  hoja.append(nodo);
  fondo.addEventListener('click', e => { if (e.target === fondo) cerrar(); });
  document.body.append(fondo);
  document.body.classList.add('con-hoja');
  pilaHojas.push(cerrar);
  requestAnimationFrame(() => requestAnimationFrame(() => fondo.classList.add('abierta')));
  return { cerrar, hoja };
}

export function cerrarTodasLasHojas() {
  while (pilaHojas.length) pilaHojas[pilaHojas.length - 1]();
}

/** Encabezado estándar de hoja: [Cancelar]  Título  [acción] */
export function barraHoja(titulo, cerrar, accion = null) {
  return h('div', { class: 'barra-hoja' },
    h('button', { class: 'btn-texto', onClick: cerrar }, 'Cerrar'),
    h('h2', null, titulo),
    accion || h('span', { class: 'espacio-btn' }));
}

let avisoActual = null;
/** Aviso breve abajo, con acción opcional (p. ej. «Deshacer»). */
export function aviso(texto, { accion, alAccion, ms = 4500 } = {}) {
  avisoActual?.remove();
  const el = h('div', { class: 'aviso', role: 'status' }, h('span', null, texto),
    accion && h('button', { onClick: () => { el.remove(); alAccion?.(); } }, accion));
  document.body.append(el);
  avisoActual = el;
  requestAnimationFrame(() => el.classList.add('visible'));
  setTimeout(() => { el.classList.remove('visible'); setTimeout(() => el.remove(), 300); }, ms);
}

/** Pregunta sí/no en una hoja. Devuelve una promesa con true/false. */
export function confirmar(titulo, mensaje, { si = 'Sí', no = 'Cancelar', peligro = false } = {}) {
  return new Promise(resolver => {
    let respondido = false;
    const responder = (v, cerrar) => { respondido = true; cerrar(); resolver(v); };
    abrirHoja(cerrar => h('div', { class: 'confirmar' },
      h('h2', null, titulo),
      mensaje && h('p', null, mensaje),
      h('button', { class: `btn ${peligro ? 'peligro' : 'primario'}`, onClick: () => responder(true, cerrar) }, si),
      h('button', { class: 'btn secundario', onClick: () => responder(false, cerrar) }, no)),
    { alCerrar: () => { if (!respondido) resolver(false); } });
  });
}

/** Control segmentado. opciones: [[valor, etiqueta]] */
export function segmentos(opciones, valor, alCambiar, clase = '') {
  const cont = h('div', { class: `segmentos ${clase}`, role: 'tablist' });
  const pintar = v => {
    for (const b of cont.children) b.classList.toggle('activo', b.dataset.valor === v);
  };
  for (const [v, etiqueta] of opciones) {
    cont.append(h('button', { type: 'button', 'data-valor': v, role: 'tab', onClick: () => { pintar(v); alCambiar(v); } }, etiqueta));
  }
  pintar(valor);
  cont.fijar = pintar;
  return cont;
}

/** Campo de dinero con el símbolo de la moneda delante y teclado decimal. `fijarMoneda` cambia el símbolo. */
export function campoDinero(valor = '', props = {}, moneda = '') {
  const input = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: '0.00', value: valor, ...props });
  const sim = h('span', null, simbolo(moneda || undefined));
  return { input, nodo: h('div', { class: 'campo-dinero' }, sim, input), fijarMoneda: m => { sim.textContent = simbolo(m || undefined); } };
}

/** Interruptor sí/no con texto. */
export function interruptor(etiqueta, valor, alCambiar, ayuda = null) {
  const input = h('input', { type: 'checkbox', role: 'switch', checked: !!valor, onChange: e => alCambiar(e.target.checked) });
  return h('label', { class: 'interruptor' },
    h('span', { class: 'fila-texto' }, h('span', { class: 'fila-titulo' }, etiqueta), ayuda && h('span', { class: 'fila-sub' }, ayuda)),
    input, h('span', { class: 'interruptor-pista', 'aria-hidden': 'true' }));
}

export function campo(etiqueta, control, ayuda = null) {
  return h('label', { class: 'campo' }, h('span', { class: 'etiqueta' }, etiqueta), control, ayuda && h('small', null, ayuda));
}

export function vacio(icono, titulo, texto, boton = null) {
  return h('div', { class: 'vacio' }, h('div', { class: 'vacio-icono' }, icono), h('h3', null, titulo), texto && h('p', null, texto), boton);
}

export function vibrar(ms = 10) {
  try { navigator.vibrate?.(ms); } catch { /* sin vibración */ }
}
