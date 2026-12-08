// PIN opcional de 4 números. Es un candado de pantalla: tapa la app, no cifra los datos.
import { h, abrirHoja, aviso, vibrar } from './ui.js';
import { ajuste, guardar } from './estado.js';
import { uid } from './dinero.js';

async function hashPin(pin, sal) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${sal}:${pin}`));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}

/** Teclado de PIN; llama alCompletar(pin) con 4 dígitos. Devuelve { nodo, limpiar, error }. */
function tecladoPin(titulo, alCompletar) {
  let pin = '';
  const tituloEl = h('h2', null, titulo);
  const puntos = h('div', { class: 'pin-puntos' });
  const pintar = () => puntos.replaceChildren(...[0, 1, 2, 3].map(i => h('span', { class: i < pin.length ? 'lleno' : '' })));
  const tecla = t => {
    vibrar(5);
    if (t === '⌫') pin = pin.slice(0, -1);
    else if (t && pin.length < 4) pin += t;
    pintar();
    if (pin.length === 4) { const p = pin; setTimeout(() => alCompletar(p), 120); }
  };
  pintar();
  const nodo = h('div', { class: 'pin' }, h('div', { class: 'pin-candado' }, '🔒'), tituloEl, puntos,
    h('div', { class: 'teclado pin-teclado' }, ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map(t =>
      t ? h('button', { type: 'button', class: 'tecla', 'aria-label': t === '⌫' ? 'Borrar' : t, onClick: () => tecla(t) }, t) : h('span'))));
  return {
    nodo,
    limpiar: (nuevoTitulo) => { pin = ''; pintar(); if (nuevoTitulo) tituloEl.textContent = nuevoTitulo; },
    error: (texto) => { pin = ''; pintar(); tituloEl.textContent = texto; puntos.classList.remove('sacudir'); void puntos.offsetWidth; puntos.classList.add('sacudir'); vibrar(80); },
  };
}

export const hayPin = () => !!ajuste('pinHash', null);

let bloqueado = false;
/** Tapa la app hasta que se escriba el PIN correcto. */
export function bloquear() {
  if (!hayPin() || bloqueado) return;
  bloqueado = true;
  const capa = h('div', { class: 'capa-pin' });
  const t = tecladoPin('Escribe tu PIN', async pin => {
    if (await hashPin(pin, ajuste('pinSal', '')) === ajuste('pinHash', null)) {
      bloqueado = false;
      capa.classList.add('saliendo');
      setTimeout(() => capa.remove(), 200);
    } else t.error('PIN incorrecto, intenta otra vez');
  });
  capa.append(t.nodo, h('p', { class: 'tenue' }, '¿Lo olvidaste? Borra la app y restaura tu último respaldo (el respaldo no guarda el PIN).'));
  document.body.append(capa);
}

export function configurarPin(alTerminar) {
  abrirHoja(cerrar => {
    let primero = null;
    const t = tecladoPin('Elige un PIN de 4 números', async pin => {
      if (!primero) { primero = pin; t.limpiar('Escríbelo otra vez'); return; }
      if (pin !== primero) { primero = null; t.error('No coinciden. Elige un PIN de nuevo'); return; }
      const sal = uid();
      await guardar([{ tienda: 'ajustes', poner: { clave: 'pinSal', valor: sal } }, { tienda: 'ajustes', poner: { clave: 'pinHash', valor: await hashPin(pin, sal) } }], { silencioso: true });
      cerrar();
      aviso('PIN activado 🔒');
      alTerminar?.();
    });
    return h('div', null, h('div', { class: 'barra-hoja' }, h('button', { class: 'btn-texto', onClick: cerrar }, 'Cancelar'), h('h2', null, 'PIN'), h('span', { class: 'espacio-btn' })), t.nodo);
  }, { completa: true });
}

export async function quitarPin() {
  await guardar([{ tienda: 'ajustes', borrar: 'pinHash' }, { tienda: 'ajustes', borrar: 'pinSal' }], { silencioso: true });
  aviso('PIN quitado');
}
