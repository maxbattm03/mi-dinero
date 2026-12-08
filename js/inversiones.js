// Inversiones: cuánto metiste, cuánto vale hoy y cuánto ganaste. Personales o del negocio, en cualquier moneda.
// No cuentan como gasto ni ingreso: meter o sacar dinero es mover dinero; actualizar el valor solo cambia la ganancia.
import { h, llenar, abrirHoja, barraHoja, aviso, confirmar, segmentos, campo, campoDinero, vacio, vibrar } from './ui.js';
import { estado, guardar, guardarConDeshacer, fijarAjuste, alCambiar } from './estado.js';
import { BOLSAS, estadoInversion, tasaInversion, resumenInversiones, bolsasDeVista } from './calc.js';
import { fmt, aCentavos, hoy, uid, fechaAmigable } from './dinero.js';
import { infoMoneda, monedaBase, esBase } from './monedas.js';
import { tasaActual } from './divisas.js';
import { tieneNegocio, vistaActual, valuacion } from './modulos.js';
import { cuentaInicial, selectorCuenta, infoCuenta, nombreCuenta } from './cuentas.js';
import { selectMoneda, chipFecha } from './formularios.js';

const SIN_CREDITO = { tipos: ['efectivo', 'debito'] };
const tasaDe = moneda => tasaActual(valuacion(), moneda);
const tasaDeInv = inv => tasaInversion(inv, estado.movimientos, esBase(inv.moneda) ? 1 : tasaDe(inv.moneda));
const pct = r => (r == null ? '' : ` (${r >= 0 ? '+' : '−'}${Math.abs(r * 100).toFixed(1)} %)`);
const actualizado = f => `actualizado ${fechaAmigable(f).toLowerCase()}`;
const claseGanancia = g => (g > 0 ? 'pos' : g < 0 ? 'neg' : 'tenue');
const textoGanancia = (g, moneda) => (g === 0 ? 'Sin ganancia aún' : `${g > 0 ? 'Ganas' : 'Pierdes'} ${fmt(Math.abs(g), { moneda })}`);

/** Totales de la vista para Inicio (en moneda principal). */
export const totalesInversiones = (vista = vistaActual()) => resumenInversiones(estado.inversiones, estado.movimientos, vista, tasaDe);

// ---------- Lista ----------

export function abrirInversiones() {
  abrirHoja(cerrar => {
    const cont = h('div', { class: 'detalle-deuda' });
    const fila = inv => {
      const e = estadoInversion(inv, estado.movimientos);
      const m = inv.moneda || '';
      return h('button', { class: `fila-mov ${inv.archivada ? 'pagada' : ''}`, onClick: () => abrirInversion(inv.id) },
        h('span', { class: 'icono-cat', style: { background: '#29A36A22' } }, inv.icono || '📈'),
        h('span', { class: 'fila-texto' },
          h('span', { class: 'fila-titulo' }, inv.nombre),
          h('span', { class: 'fila-sub' }, [`Metiste ${fmt(e.neto, { moneda: m })}`, e.ultimaAct ? actualizado(e.ultimaAct) : 'sin actualizar'].join(' · '))),
        h('span', { class: 'fila-monto' }, fmt(e.valor, { moneda: m }), h('small', { class: `equiv ${claseGanancia(e.ganancia)}` }, e.ganancia ? fmt(e.ganancia, { signo: true, moneda: m }) : '')));
    };
    const pintar = () => {
      const vista = vistaActual();
      const t = totalesInversiones(vista);
      const bolsas = tieneNegocio() ? bolsasDeVista(vista) : ['personal'];
      const activas = b => estado.inversiones.filter(i => i.bolsa === b && !i.archivada).sort((a, z) => (a.creado || 0) - (z.creado || 0));
      const ocultas = estado.inversiones.filter(i => i.archivada && bolsas.includes(i.bolsa));
      llenar(cont,
        barraHoja('Inversiones', cerrar, h('button', { class: 'btn-texto', onClick: () => editarInversion(null) }, '＋ Nueva')),
        t.n === 0 && !ocultas.length
          ? vacio('📈', 'Aún no tienes inversiones', 'Anota cuánto tienes invertido (Cetes, una cajita, acciones, cripto…) y ve actualizando su valor. No cuenta como gasto.',
            h('button', { class: 'btn primario', onClick: () => editarInversion(null) }, '＋ Agregar inversión'))
          : [
            h('div', { class: 'deuda-cabeza' },
              h('p', { class: 'tenue' }, 'Vale hoy'),
              h('p', { class: 'grande' }, fmt(t.valor)),
              h('p', { class: claseGanancia(t.ganancia) }, `${textoGanancia(t.ganancia)}${t.ganancia ? pct(t.neto > 0 ? t.ganancia / t.neto : null) : ''} · metiste ${fmt(t.neto)}`),
              t.sinTasa > 0 && h('small', { class: 'tenue' }, `${t.sinTasa} en otra moneda sin tipo de cambio: no se suma${t.sinTasa === 1 ? '' : 'n'} (ponlo en Editar).`)),
            bolsas.map(b => activas(b).length > 0 && [
              bolsas.length > 1 && h('h3', { class: 'titulo-chico' }, `${BOLSAS[b].icono} ${BOLSAS[b].nombre}`),
              h('div', { class: 'lista grupo' }, activas(b).map(fila)),
            ]),
            ocultas.length > 0 && h('details', { class: 'pagadas' }, h('summary', null, `Ocultas (${ocultas.length})`), h('div', { class: 'lista grupo' }, ocultas.map(fila))),
            h('p', { class: 'tenue centro' }, 'Actualiza el valor cuando veas tu app del banco o la plataforma. La ganancia no se suma a lo que entró en el mes.'),
          ]);
    };
    const quitar = alCambiar(() => { if (cont.isConnected) pintar(); else quitar(); });
    pintar();
    return cont;
  }, { completa: true });
}

// ---------- Detalle ----------

const ICONO_MOV = { inversion: '➕', 'retiro-inversion': '➖', 'valor-inversion': '📈' };

export function abrirInversion(id) {
  abrirHoja(cerrar => {
    const cont = h('div', { class: 'detalle-deuda' });
    const pintar = () => {
      const inv = estado.inversiones.find(x => x.id === id);
      if (!inv) { cerrar(); return; }
      const m = inv.moneda || '';
      const e = estadoInversion(inv, estado.movimientos);
      const t = tasaDeInv(inv);
      const filaMov = x => h('div', { class: 'fila-mov estatica' },
        h('span', { class: 'icono-cat' }, ICONO_MOV[x.tipo]),
        h('span', { class: 'fila-texto' },
          h('span', { class: 'fila-titulo' }, x.tipo === 'inversion' ? 'Metiste' : x.tipo === 'retiro-inversion' ? 'Sacaste' : 'Valía'),
          h('span', { class: 'fila-sub' }, [fechaAmigable(x.fecha),
            x.tipo !== 'valor-inversion' && (x.cuenta ? `${x.tipo === 'inversion' ? 'de' : 'a'} ${nombreCuenta(x.bolsa, x.cuenta)}` : 'solo anotado'),
            x.cuenta && x.moneda !== m && x.montoC ? fmt(x.montoC, { moneda: x.moneda }) : null, x.nota].filter(Boolean).join(' · '))),
        h('span', { class: `fila-monto ${x.tipo === 'valor-inversion' ? '' : x.tipo === 'inversion' ? 'azul' : 'pos'}` }, fmt(x.montoInvC, { moneda: m })),
        h('button', {
          class: 'btn-icono', 'aria-label': 'Borrar',
          onClick: async () => { const deshacer = await guardarConDeshacer([{ tienda: 'movimientos', borrar: x.id }]); aviso('Borrado', { accion: 'Deshacer', alAccion: deshacer }); },
        }, '✕'));
      llenar(cont,
        barraHoja(`${inv.icono || '📈'} ${inv.nombre}`, cerrar, h('button', { class: 'btn-texto', onClick: () => editarInversion(inv) }, 'Editar')),
        h('div', { class: 'deuda-cabeza' },
          h('p', { class: 'tenue' }, e.ultimaAct ? `Vale (${actualizado(e.ultimaAct)})` : 'Vale (lo que metiste; aún no actualizas su valor)'),
          h('p', { class: 'grande' }, fmt(e.valor, { moneda: m })),
          !esBase(m) && (t ? h('small', { class: 'tenue' }, `≈ ${fmt(Math.round(e.valor * t))} · 1 ${m} = ${fmt(Math.round(t * 100))}`) : h('small', { class: 'tenue' }, `Sin tipo de cambio para ${m}: ponlo en Editar para sumarla en pesos.`)),
          h('p', { class: claseGanancia(e.ganancia) }, textoGanancia(e.ganancia, m) + (e.ganancia ? pct(e.rendimiento) : '')),
          h('p', { class: 'tenue' }, `Metiste ${fmt(e.metido, { moneda: m })}${e.sacado ? ` · sacaste ${fmt(e.sacado, { moneda: m })}` : ''}${tieneNegocio() ? ` · ${BOLSAS[inv.bolsa].nombre}` : ''}`)),
        h('button', { class: 'btn primario ancho', onClick: () => hojaValor(inv) }, '📈 Actualizar valor'),
        h('div', { class: 'acciones dobles' },
          h('button', { class: 'btn secundario', onClick: () => hojaFlujo(inv, 'inversion') }, '➕ Meter dinero'),
          h('button', { class: 'btn secundario', onClick: () => hojaFlujo(inv, 'retiro-inversion') }, '➖ Sacar dinero')),
        h('h3', { class: 'titulo-chico' }, 'Historial'),
        e.movs.length ? h('div', { class: 'lista grupo' }, [...e.movs].reverse().map(filaMov)) : h('p', { class: 'tenue centro' }, 'Sin movimientos.'));
    };
    const quitar = alCambiar(() => { if (cont.isConnected) pintar(); else quitar(); });
    pintar();
    return cont;
  }, { completa: true });
}

// ---------- Meter / sacar dinero ----------

/**
 * Campos para meter o sacar dinero: monto en la moneda de la inversión, de/a qué cuenta (o solo anotar)
 * y, si la cuenta maneja otra moneda, cuánto salió o entró en la cuenta.
 * Devuelve { nodo, leer() → { mov } | { error } }.
 */
function camposFlujo(inv, tipo, { inicial = false } = {}) {
  const meter = tipo === 'inversion';
  const m = () => inv.moneda || '';
  let origen = inicial ? 'anotar' : 'cuenta';
  let cuenta = cuentaInicial(inv.bolsa, 'ultimaCuenta', SIN_CREDITO);
  let fecha = hoy();
  const monto = campoDinero('', {}, m());
  const montoCuenta = campoDinero('');
  const cont = h('div', { class: 'form-sub' });
  // La cuenta maneja la moneda de la inversión (p. ej. Revolut con dólares)? Entonces sale de esa moneda, sin conversión.
  const ladoCuenta = () => (esBase(m()) || infoCuenta(inv.bolsa, cuenta ?? '').monedas?.includes(m()) ? m() : '');
  const pide2 = () => origen === 'cuenta' && !!cuenta && ladoCuenta() !== m();
  const pintar = () => {
    monto.fijarMoneda(m());
    llenar(cont,
      campo(meter ? (inicial ? '¿Cuánto tienes ahí hoy? (opcional)' : '¿Cuánto metiste?') : '¿Cuánto sacaste?', monto.nodo),
      segmentos(meter ? [['cuenta', '🏦 Salió de una cuenta'], ['anotar', inicial ? '📝 Ya lo tenía' : '📝 Solo anotar']] : [['cuenta', '🏦 Entró a una cuenta'], ['anotar', '📝 Solo anotar']],
        origen, x => { origen = x; pintar(); }, 'mini'),
      origen === 'cuenta' && selectorCuenta(inv.bolsa, cuenta, x => { cuenta = x; pintar(); }, { ...SIN_CREDITO, etiqueta: meter ? 'Sale de' : 'Entra a' }),
      pide2() && campo(meter ? `¿Cuánto salió de tu cuenta? (${monedaBase()})` : `¿Cuánto entró a tu cuenta? (${monedaBase()})`, montoCuenta.nodo),
      origen === 'anotar' && h('small', { class: 'tenue' }, meter ? 'No mueve ninguna cuenta: sirve para lo que ya tenías invertido antes de usar la app.' : 'No mueve ninguna cuenta.'),
      !inicial && h('div', { class: 'fila-controles' }, chipFecha(fecha, x => { fecha = x; })));
  };
  pintar();
  cont.leer = () => {
    const q = monto.input.value.trim() ? aCentavos(monto.input.value) : 0;
    if (Number.isNaN(q) || q < 0) return { error: 'Revisa el monto.' };
    if (!q) return { mov: null };
    const mov = { id: uid(), tipo, inversionId: inv.id, bolsa: inv.bolsa, montoInvC: q, fecha, creado: Date.now() };
    if (origen === 'anotar') return { mov: { ...mov, cuenta: null, moneda: '', montoC: 0 } };
    if (!cuenta) return { error: meter ? '¿De qué cuenta salió?' : '¿A qué cuenta entró?' };
    const mc = ladoCuenta();
    let montoC = q;
    if (pide2()) {
      montoC = aCentavos(montoCuenta.input.value);
      if (!(montoC > 0)) return { error: meter ? `Escribe cuánto salió de tu cuenta en ${monedaBase()}.` : `Escribe cuánto entró a tu cuenta en ${monedaBase()}.` };
    }
    fijarAjuste('ultimaCuenta', cuenta);
    return { mov: { ...mov, cuenta, moneda: mc, montoC } };
  };
  return cont;
}

function hojaFlujo(inv, tipo) {
  const meter = tipo === 'inversion';
  abrirHoja(cerrar => {
    const campos = camposFlujo(inv, tipo);
    async function alGuardar() {
      const r = campos.leer();
      if (r.error) return aviso(r.error);
      if (!r.mov) return aviso('Escribe el monto.');
      const e = estadoInversion(inv, estado.movimientos);
      if (!meter && r.mov.montoInvC > e.valor && !await confirmar('¿Sacas más de lo que vale?', `Según la app vale ${fmt(e.valor, { moneda: inv.moneda })}. Si creció, actualiza su valor antes.`, { si: 'Sí, guardar' })) return;
      const deshacer = await guardarConDeshacer([{ tienda: 'movimientos', poner: r.mov }]);
      cerrar();
      vibrar(15);
      aviso(`${meter ? 'Metiste' : 'Sacaste'} ${fmt(r.mov.montoInvC, { moneda: inv.moneda })}${meter ? ` a ${inv.nombre}` : ` de ${inv.nombre}`}`, { accion: 'Deshacer', alAccion: deshacer });
    }
    return h('div', { class: 'form' },
      barraHoja(meter ? `Meter dinero a ${inv.nombre}` : `Sacar dinero de ${inv.nombre}`, cerrar),
      campos,
      h('p', { class: 'tenue' }, 'No cuenta como gasto ni como ingreso.'),
      h('div', { class: 'acciones' }, h('button', { class: 'btn primario grande', onClick: alGuardar }, 'Guardar')));
  });
}

// ---------- Actualizar valor ----------

function hojaValor(inv) {
  abrirHoja(cerrar => {
    const m = inv.moneda || '';
    const e = estadoInversion(inv, estado.movimientos);
    const valor = campoDinero('', { placeholder: (e.valor / 100).toFixed(2) }, m);
    let fecha = hoy();
    const efecto = h('p', { class: 'tenue' });
    valor.input.addEventListener('input', () => {
      const v = aCentavos(valor.input.value);
      efecto.textContent = v >= 0 ? `${textoGanancia(v - e.neto, m)} en total${pct(e.neto > 0 ? (v - e.neto) / e.neto : null)}` : '';
      efecto.className = v >= 0 ? claseGanancia(v - e.neto) : 'tenue';
    });
    async function alGuardar() {
      const v = aCentavos(valor.input.value);
      if (Number.isNaN(v) || v < 0) return aviso('Escribe cuánto vale hoy.');
      const mov = { id: uid(), tipo: 'valor-inversion', inversionId: inv.id, bolsa: inv.bolsa, montoInvC: v, montoC: 0, fecha, creado: Date.now() };
      const deshacer = await guardarConDeshacer([{ tienda: 'movimientos', poner: mov }]);
      cerrar();
      vibrar(15);
      const dif = v - e.valor;
      aviso(dif === 0 ? 'Valor guardado, sin cambios' : `${inv.nombre}: ${dif > 0 ? 'subió' : 'bajó'} ${fmt(Math.abs(dif), { moneda: m })}`, { accion: 'Deshacer', alAccion: deshacer });
    }
    setTimeout(() => valor.input.focus(), 300);
    return h('div', { class: 'form' },
      barraHoja(`¿Cuánto vale ${inv.nombre}?`, cerrar),
      h('p', { class: 'tenue' }, `La app dice ${fmt(e.valor, { moneda: m })}. Escribe lo que ves hoy en tu banco o plataforma (con lo que ganó o perdió).`),
      campo('Vale hoy', valor.nodo),
      efecto,
      h('div', { class: 'fila-controles' }, chipFecha(fecha, x => { fecha = x; })),
      h('div', { class: 'acciones' }, h('button', { class: 'btn primario grande', onClick: alGuardar }, 'Guardar valor')));
  });
}

// ---------- Nueva / editar ----------

export function editarInversion(inv) {
  const ed = !!inv;
  const usada = ed && estado.movimientos.some(m => m.inversionId === inv.id);
  let bolsa = inv?.bolsa ?? (tieneNegocio() && vistaActual() === 'negocio' ? 'negocio' : 'personal');
  let moneda = inv?.moneda ?? '';
  abrirHoja(cerrar => {
    const cont = h('div', { class: 'form' });
    const nombre = h('input', { type: 'text', value: inv?.nombre ?? '', placeholder: 'Ej. Cetes, GBM, cajita Nu, Bitcoin', maxlength: 30 });
    const icono = h('input', { type: 'text', class: 'icono-input', value: inv?.icono ?? '📈', maxlength: 4, 'aria-label': 'Ícono (emoji)' });
    const tasa = campoDinero(inv?.tasa ? inv.tasa.toFixed(2) : '');
    // Lo que ya tiene al crearla: se arma con el borrador de la inversión (bolsa y moneda actuales).
    const borrador = { id: inv?.id ?? uid(), get bolsa() { return bolsa; }, get moneda() { return moneda; } };
    let inicial = null;
    const pintar = () => {
      const sinTasa = !esBase(moneda) && !tasaDe(moneda);
      if (!ed) inicial = camposFlujo(borrador, 'inversion', { inicial: true });
      llenar(cont,
        barraHoja(ed ? 'Editar inversión' : 'Nueva inversión', cerrar),
        h('div', { class: 'fila-controles' }, campo('Ícono', icono), campo('Nombre', nombre)),
        !ed && tieneNegocio() && h('div', { class: 'campo' }, h('span', { class: 'etiqueta' }, '¿De quién es?'),
          segmentos([['personal', '🙂 Personal'], ['negocio', '💼 Negocio']], bolsa, x => { bolsa = x; pintar(); })),
        (!ed || !usada) && campo('Moneda', selectMoneda(moneda, x => { moneda = x; pintar(); }, ['USD', 'EUR'], 'select select-moneda')),
        ed && usada && h('p', { class: 'tenue' }, `Moneda: ${infoMoneda(moneda || monedaBase()).bandera} ${moneda || monedaBase()}`),
        !esBase(moneda) && campo(`1 ${moneda} = (${monedaBase()}) ${sinTasa ? '' : '(opcional)'}`, tasa.nodo,
          sinTasa ? `La app aún no sabe a cuánto está el ${moneda}: escríbelo para sumarla en ${monedaBase()}.` : 'Solo se usa si la metes sin una cuenta en pesos.'),
        !ed && inicial,
        h('div', { class: 'acciones' },
          ed && (usada
            ? h('button', { class: 'btn secundario', onClick: () => alternarOculta(inv, cerrar) }, inv.archivada ? 'Mostrar' : 'Ocultar')
            : h('button', { class: 'btn secundario peligro-texto', onClick: () => borrarInversion(inv, cerrar) }, 'Borrar')),
          h('button', { class: 'btn primario grande', onClick: alGuardar }, ed ? 'Guardar' : 'Agregar')));
    };
    async function alGuardar() {
      if (!nombre.value.trim()) return aviso('Ponle un nombre.');
      const t = tasa.input.value.trim() ? aCentavos(tasa.input.value) / 100 : 0;
      if (Number.isNaN(t) || t < 0) return aviso('Revisa el tipo de cambio.');
      const reg = { ...(inv || {}), id: borrador.id, nombre: nombre.value.trim(), icono: icono.value.trim() || '📈', bolsa, moneda, archivada: inv?.archivada ?? false, creado: inv?.creado ?? Date.now() };
      if (!esBase(moneda) && t > 0) reg.tasa = t; else delete reg.tasa;
      const ops = [{ tienda: 'inversiones', poner: reg }];
      if (!ed) {
        const r = inicial.leer();
        if (r.error) return aviso(r.error);
        if (r.mov) ops.push({ tienda: 'movimientos', poner: r.mov });
      }
      await guardar(ops);
      cerrar();
      aviso(ed ? 'Inversión guardada' : `Inversión «${reg.nombre}» agregada`);
      if (!ed) abrirInversion(reg.id);
    }
    pintar();
    return cont;
  });
}

async function alternarOculta(inv, cerrar) {
  await guardar([{ tienda: 'inversiones', poner: { ...inv, archivada: !inv.archivada } }]);
  cerrar();
  aviso(inv.archivada ? 'La inversión se ve otra vez' : 'Inversión oculta: su historial se conserva');
}

async function borrarInversion(inv, cerrar) {
  if (!await confirmar(`¿Borrar «${inv.nombre}»?`, 'No tiene movimientos, así que no se pierde nada.', { si: 'Borrar', peligro: true })) return;
  const deshacer = await guardarConDeshacer([{ tienda: 'inversiones', borrar: inv.id }]);
  cerrar();
  aviso('Inversión borrada', { accion: 'Deshacer', alAccion: deshacer });
}

/** Para la lista de movimientos: nombre de la inversión. */
export const nombreInversion = id => estado.inversiones.find(i => i.id === id)?.nombre ?? 'Inversión';
export const monedaInversion = id => estado.inversiones.find(i => i.id === id)?.moneda ?? '';
