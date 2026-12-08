// Gráficas en SVG, sin bibliotecas.
import { fmt, nombreMes } from './dinero.js';

const NS = 'http://www.w3.org/2000/svg';
const s = (tag, attrs = {}, ...hijos) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  for (const c of hijos) el.append(c);
  return el;
};

/** Dona: partes [{ valor, color }], texto al centro. */
export function dona(partes, { titulo = '', subtitulo = '', tam = 200 } = {}) {
  const r = 70, grosor = 26, C = 2 * Math.PI * r;
  const total = partes.reduce((t, p) => t + p.valor, 0);
  const svg = s('svg', { viewBox: '0 0 200 200', width: tam, height: tam, class: 'dona', role: 'img', 'aria-label': `${titulo} ${subtitulo}` });
  svg.append(s('circle', { cx: 100, cy: 100, r, fill: 'none', class: 'dona-fondo', 'stroke-width': grosor }));
  if (total > 0) {
    const separacion = partes.length > 1 ? 2 : 0;
    let acumulado = 0;
    for (const p of partes) {
      const largo = (p.valor / total) * C;
      const visible = Math.max(0.5, largo - separacion);
      svg.append(s('circle', {
        cx: 100, cy: 100, r, fill: 'none', stroke: p.color, 'stroke-width': grosor,
        'stroke-dasharray': `${visible} ${C - visible}`, 'stroke-dashoffset': -acumulado,
        transform: 'rotate(-90 100 100)',
      }));
      acumulado += largo;
    }
  }
  svg.append(s('text', { x: 100, y: 96, 'text-anchor': 'middle', class: 'dona-titulo' }, titulo));
  svg.append(s('text', { x: 100, y: 118, 'text-anchor': 'middle', class: 'dona-sub' }, subtitulo));
  return svg;
}

/** Barras dobles por mes: serie [{ ym, ingresos, gastos }]. alTocar(ym) al tocar un mes. */
export function barrasMeses(serie, { seleccionado, alTocar } = {}) {
  const ancho = 320, alto = 150, abajo = 22, arriba = 8;
  const max = Math.max(1, ...serie.flatMap(x => [x.ingresos, x.gastos]));
  const paso = ancho / serie.length;
  const anchoBarra = Math.min(16, paso * 0.28);
  const svg = s('svg', { viewBox: `0 0 ${ancho} ${alto}`, class: 'barras', role: 'img', 'aria-label': 'Entradas y salidas de los últimos meses' });
  const util = alto - abajo - arriba;
  svg.append(s('line', { x1: 0, x2: ancho, y1: alto - abajo, y2: alto - abajo, class: 'eje' }));
  serie.forEach((x, i) => {
    const cx = paso * i + paso / 2;
    const g = s('g', { class: `mes ${x.ym === seleccionado ? 'sel' : ''}` });
    g.append(s('rect', { x: paso * i, y: 0, width: paso, height: alto, fill: 'transparent' }));
    const hI = (x.ingresos / max) * util, hG = (x.gastos / max) * util;
    g.append(s('rect', { x: cx - anchoBarra - 1.5, y: alto - abajo - hI, width: anchoBarra, height: Math.max(hI, x.ingresos ? 2 : 0), rx: 4, class: 'b-ing' }));
    g.append(s('rect', { x: cx + 1.5, y: alto - abajo - hG, width: anchoBarra, height: Math.max(hG, x.gastos ? 2 : 0), rx: 4, class: 'b-gas' }));
    g.append(s('text', { x: cx, y: alto - 6, 'text-anchor': 'middle', class: 'etq' }, nombreMes(x.ym, { corto: true, conAño: false })));
    const titulo = s('title');
    titulo.textContent = `${nombreMes(x.ym)}: entró ${fmt(x.ingresos)}, salió ${fmt(x.gastos)}`;
    g.append(titulo);
    if (alTocar) g.addEventListener('click', () => alTocar(x.ym));
    svg.append(g);
  });
  return svg;
}

/** Barra horizontal de progreso. */
export function barraProgreso(fraccion, color = 'var(--primario)') {
  const p = Math.max(0, Math.min(1, fraccion)) * 100;
  const cont = document.createElement('div');
  cont.className = 'progreso';
  const relleno = document.createElement('div');
  relleno.style.width = `${p}%`;
  relleno.style.background = color;
  cont.append(relleno);
  return cont;
}
