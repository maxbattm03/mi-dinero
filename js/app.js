// Arranque: carga datos, arma la estructura, registra el modo sin internet.
import { h, aviso } from './ui.js';
import { estado, cargar, alCambiar, avisarCambio, irA, ajuste } from './estado.js';
import { pantallaInicio, pantallaVentas, pantallaDeudas, pantallaResumen, abrirBienvenida, estaInstalada } from './pantallas.js';
import { pantallaViajes } from './viajes.js';
import { abrirCaptura } from './formularios.js';
import { tieneNegocio, usaDeudas, usaViajes, pestañasVisibles } from './modulos.js';
import { bloquear, hayPin } from './pin.js';

const ICONOS = {
  inicio: '<path d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  ventas: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
  deudas: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0"/><path d="M17 8h5m-2-2 2 2-2 2"/>',
  resumen: '<path d="M21 12A9 9 0 1 1 12 3v9z"/><path d="M15 3.3A9 9 0 0 1 20.7 9H15z"/>',
  viajes: '<path d="M2 16.5 21 9a1.6 1.6 0 0 0-1.2-2.9L15 7.5 8.5 3 6.6 3.8l3.9 4.9-4 1.4-2.4-1.6-1.6.6 2.2 3.4z"/><path d="M3 21h18"/>',
  mas: '<path d="M12 5v14M5 12h14"/>',
};
const svg = d => h('span', { class: 'svg-icono', html: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>` });

const PANTALLAS = { inicio: pantallaInicio, ventas: pantallaVentas, deudas: pantallaDeudas, resumen: pantallaResumen, viajes: pantallaViajes };
const NOMBRES = { inicio: 'Inicio', ventas: 'Ventas', deudas: 'Deudas', resumen: 'Resumen', viajes: 'Viajes' };

const main = h('main', { id: 'vista' });
const barra = h('nav', { class: 'barra-tabs', 'aria-label': 'Secciones' });
let firmaBarra = '';

function pintarBarra(tabs) {
  const firma = tabs.join();
  if (firma === firmaBarra) return;
  firmaBarra = firma;
  const mitad = Math.ceil(tabs.length / 2);
  const boton = t => h('button', { class: 'tab', 'data-tab': t, onClick: () => irA(t) }, svg(ICONOS[t]), h('span', null, NOMBRES[t]));
  barra.style.gridTemplateColumns = `repeat(${tabs.length + 1}, 1fr)`;
  barra.replaceChildren(...tabs.slice(0, mitad).map(boton),
    h('button', { class: 'tab-mas', 'aria-label': 'Registrar', onClick: () => abrirCaptura('gasto') }, svg(ICONOS.mas)),
    ...tabs.slice(mitad).map(boton));
}

function render() {
  const tabs = pestañasVisibles();
  if (!PANTALLAS[estado.pestaña] || (estado.pestaña !== 'inicio' && !tabs.includes(estado.pestaña) && !seccionPrendida(estado.pestaña))) estado.pestaña = 'inicio';
  pintarBarra(tabs);
  try {
    main.replaceChildren(PANTALLAS[estado.pestaña]());
  } catch (e) {
    console.error(e);
    main.replaceChildren(h('div', { class: 'vacio' }, h('h3', null, 'Algo salió mal al mostrar esta pantalla'), h('p', null, String(e.message || e))));
  }
  for (const b of barra.querySelectorAll('.tab')) b.classList.toggle('activo', b.dataset.tab === estado.pestaña);
}

/** Una sección fuera de las pestañas (p. ej. Ventas durante un viaje) se puede abrir desde Inicio si está prendida. */
function seccionPrendida(t) {
  return { ventas: tieneNegocio(), deudas: usaDeudas(), viajes: usaViajes(), resumen: true }[t];
}

function registrarModoSinInternet() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('./sw.js').then(reg => {
    const revisar = () => {
      if (reg.waiting && navigator.serviceWorker.controller) {
        estado.hayActualizacion = true;
        estado.aplicarActualizacion = () => reg.waiting?.postMessage('activar');
        avisarCambio();
      }
    };
    revisar();
    reg.addEventListener('updatefound', () => reg.installing?.addEventListener('statechange', revisar));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch(err => console.warn('Sin modo sin internet:', err));
  let recargando = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (recargando || !estado.hayActualizacion) return;
    recargando = true;
    location.reload();
  });
}

async function iniciar() {
  const raiz = document.getElementById('app');
  try {
    await cargar();
  } catch (e) {
    raiz.replaceChildren(h('div', { class: 'vacio' }, h('h3', null, 'No se pudo abrir tu información'), h('p', null, String(e.message || e)),
      h('p', null, 'Si estás en modo privado de Safari, ábrela en modo normal.')));
    return;
  }
  raiz.replaceChildren(main, barra);
  alCambiar(render);
  render();
  if (hayPin()) bloquear();
  if (!ajuste('bienvenidaVista', false) && estado.movimientos.length === 0) abrirBienvenida();

  // Volver a pedir el PIN si la app estuvo en segundo plano más de un minuto.
  let oculta = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') oculta = Date.now();
    else if (oculta && Date.now() - oculta > 60000) bloquear();
  });

  // Pedir que el teléfono no borre los datos (Safari lo concede más fácil si está instalada).
  if (estaInstalada()) navigator.storage?.persist?.().catch(() => {});

  registrarModoSinInternet();
}

window.addEventListener('unhandledrejection', e => { console.error(e.reason); aviso('Algo falló: ' + (e.reason?.message || 'error desconocido')); });
iniciar();
