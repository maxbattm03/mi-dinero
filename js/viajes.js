// Viajes: cuánto cuesta cada viaje, en cualquier moneda, con cambios de dinero y gastos divididos.
import { h, llenar, abrirHoja, barraHoja, aviso, confirmar, campo, campoDinero, vacio } from './ui.js';
import { estado, guardar, guardarConDeshacer, categoria, alCambiar, fijarAjuste } from './estado.js';
import { fmt, aCentavos, aTextoMonto, hoy, uid, fechaCorta, diasEntre, sumarDias } from './dinero.js';
import { resumenViaje, BOLSAS, CAT_TIPO_CAMBIO } from './calc.js';
import { nombreCuenta } from './cuentas.js';
import { listaTenencias } from './divisas.js';
import { infoMoneda, monedaBase } from './monedas.js';
import { valuacion, viajeActual, tieneNegocio } from './modulos.js';
import { abrirCaptura, selectMoneda } from './formularios.js';
import { listaMovimientos } from './pantallas.js';
import { dona, barraProgreso } from './graficas.js';
import { segmentos } from './ui.js';

const GRIS = '#6C757D';

function textoFechas(v) {
  const rango = v.fin && v.fin !== v.inicio ? `${fechaCorta(v.inicio)} – ${fechaCorta(v.fin)}` : fechaCorta(v.inicio);
  const h0 = hoy();
  if (v.inicio > h0) {
    const faltan = diasEntre(h0, v.inicio);
    return `${rango} · ${faltan === 1 ? 'mañana' : `en ${faltan} días`}`;
  }
  if (!v.terminado && (!v.fin || h0 <= v.fin)) {
    const dia = diasEntre(v.inicio, h0) + 1;
    return `${rango} · día ${dia}${v.fin ? ` de ${diasEntre(v.inicio, v.fin) + 1}` : ''}`;
  }
  return rango;
}

const monedasTexto = v => (v.monedas || []).map(m => `${infoMoneda(m).bandera} ${m}`).join('  ');

function botonesViaje(v) {
  return h('div', { class: 'rapidos envolver' },
    h('button', { class: 'chip', onClick: e => { e.stopPropagation(); abrirCaptura('gasto', null, { viajeId: v.id }); } }, '＋ Gasto'),
    h('button', { class: 'chip', onClick: e => { e.stopPropagation(); abrirCaptura('cambio', null, { viajeId: v.id }); } }, '💱 Cambié dinero'),
    h('button', { class: 'chip', onClick: e => { e.stopPropagation(); abrirCaptura('gasto', null, { viajeId: v.id, dividir: true }); } }, '➗ Dividir un gasto'));
}

/** Tarjeta grande del viaje (en Inicio y arriba en Viajes). */
export function tarjetaViaje(v) {
  const r = resumenViaje(v, estado.movimientos, valuacion());
  const pres = v.presupuestoC > 0 ? r.totalC / v.presupuestoC : null;
  return h('section', { class: 'tarjeta viaje', role: 'button', tabindex: 0, onClick: () => abrirViaje(v.id) },
    h('div', { class: 'viaje-cabeza' },
      h('span', { class: 'viaje-emoji' }, v.emoji || '✈️'),
      h('div', { class: 'fila-texto' }, h('strong', null, v.nombre), h('span', { class: 'fila-sub' }, textoFechas(v)))),
    h('p', { class: 'viaje-total' }, fmt(r.totalC), h('small', null, ` · ${fmt(r.promedioDiaC, { corto: true })} por día`)),
    pres !== null && [barraProgreso(Math.min(1, pres), pres > 1 ? 'var(--rojo)' : 'var(--verde)'),
      h('small', { class: pres > 1 ? 'neg' : 'tenue' }, pres > 1 ? `Te pasaste ${fmt(r.totalC - v.presupuestoC)} del presupuesto` : `Llevas ${Math.round(pres * 100)}% de tu presupuesto de ${fmt(v.presupuestoC, { corto: true })}`)],
    botonesViaje(v));
}

function filaViaje(v) {
  const r = resumenViaje(v, estado.movimientos, valuacion());
  return h('button', { class: 'fila-mov', onClick: () => abrirViaje(v.id) },
    h('span', { class: 'icono-cat', style: { background: '#2E86AB22' } }, v.emoji || '✈️'),
    h('span', { class: 'fila-texto' }, h('span', { class: 'fila-titulo' }, v.nombre), h('span', { class: 'fila-sub' }, [textoFechas(v), monedasTexto(v)].filter(Boolean).join(' · '))),
    h('span', { class: 'fila-monto' }, fmt(r.totalC, { corto: true })),
    h('span', { class: 'chevron' }, '›'));
}

/** Lo que tienes en monedas extranjeras, valuado a lo que te costó. */
export function tarjetaDivisas() {
  const ten = listaTenencias(valuacion());
  if (!ten.length) return null;
  return h('section', { class: 'tarjeta' },
    h('div', { class: 'titulo-seccion' }, h('h2', null, '💱 Tus divisas'), h('button', { class: 'btn-texto', onClick: () => abrirCaptura('cambio') }, 'Cambiar')),
    h('div', { class: 'lista' }, ten.map(t => h('div', { class: 'fila-divisa' },
      h('span', null, `${infoMoneda(t.moneda).bandera} `, h('strong', null, fmt(t.qty, { moneda: t.moneda }))),
      h('span', { class: 'tenue' }, [nombreCuenta(t.bolsa, t.cuenta), tieneNegocio() && BOLSAS[t.bolsa]?.nombre].filter(Boolean).join(' · ')),
      h('span', { class: 'tenue' }, `≈ ${fmt(t.costo)}`)))),
    h('small', { class: 'tenue' }, 'Valen lo que te costaron. No se suman a tus saldos en ' + monedaBase() + '.'));
}

export function pantallaViajes() {
  const enCurso = viajeActual();
  const h0 = hoy();
  const lista = [...estado.viajes].sort((a, b) => (a.inicio < b.inicio ? 1 : -1));
  const proximos = lista.filter(v => v !== enCurso && !v.terminado && v.inicio > h0).reverse();
  const anteriores = lista.filter(v => v !== enCurso && !proximos.includes(v));
  return h('div', { class: 'pantalla' },
    h('header', { class: 'encabezado' }, h('h1', null, 'Viajes'), h('button', { class: 'btn chico primario', onClick: () => abrirFormViaje() }, '＋ Viaje')),
    enCurso && tarjetaViaje(enCurso),
    tarjetaDivisas(),
    proximos.length > 0 && [h('h3', { class: 'titulo-chico' }, 'Próximos'), h('div', { class: 'lista grupo' }, proximos.map(filaViaje))],
    anteriores.length > 0 && [h('h3', { class: 'titulo-chico' }, 'Anteriores'), h('div', { class: 'lista grupo' }, anteriores.map(filaViaje))],
    !estado.viajes.length && vacio('✈️', 'Sin viajes todavía',
      'Crea un viaje y anota ahí tus gastos en cualquier moneda, lo que cambias y lo que divides con amigos. Al final ves cuánto te costó todo en ' + monedaBase() + '.',
      h('button', { class: 'btn primario', onClick: () => abrirFormViaje() }, 'Crear un viaje')));
}

/** Detalle del viaje: total, por moneda, por categoría y sus gastos. */
export function abrirViaje(id) {
  abrirHoja(cerrar => {
    const cont = h('div', { class: 'detalle-viaje' });
    const pintar = () => {
      const v = estado.viajes.find(x => x.id === id);
      if (!v) { cerrar(); return; }
      const r = resumenViaje(v, estado.movimientos, valuacion());
      const cambios = estado.movimientos.filter(m => m.viajeId === v.id && m.tipo === 'cambio').sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
      const partes = r.categorias.map(x => ({ ...x, cat: categoria(x.id) }));
      if (r.tipoCambioC > 0) partes.push({ id: CAT_TIPO_CAMBIO, total: r.tipoCambioC, cat: categoria(CAT_TIPO_CAMBIO) });
      const pres = v.presupuestoC > 0 ? r.totalC / v.presupuestoC : null;
      llenar(cont,
        barraHoja(`${v.emoji || '✈️'} ${v.nombre}`, cerrar, h('button', { class: 'btn-texto', onClick: () => abrirFormViaje(v) }, 'Editar')),
        h('div', { class: 'deuda-cabeza' },
          h('p', { class: 'grande' }, fmt(r.totalC)),
          h('p', { class: 'tenue' }, `${textoFechas(v)} · ${r.dias} día${r.dias === 1 ? '' : 's'} · ${fmt(r.promedioDiaC)} por día`),
          pres !== null && [barraProgreso(Math.min(1, pres), pres > 1 ? 'var(--rojo)' : 'var(--verde)'),
            h('p', { class: pres > 1 ? 'neg' : 'tenue' }, pres > 1 ? `Te pasaste ${fmt(r.totalC - v.presupuestoC)} del presupuesto de ${fmt(v.presupuestoC)}` : `Te quedan ${fmt(v.presupuestoC - r.totalC)} de ${fmt(v.presupuestoC)}`)]),
        botonesViaje(v),
        r.estimados > 0 && h('p', { class: 'pendiente-nota' }, `${r.estimados} pago${r.estimados === 1 ? '' : 's'} con tarjeta ${r.estimados === 1 ? 'tiene' : 'tienen'} el cobro estimado. Cuando veas tu estado de cuenta, ábrelo${r.estimados === 1 ? '' : 's'} y pon lo que te cobraron.`),
        r.monedas.length > 0 && h('section', { class: 'tarjeta' },
          h('h2', null, 'Por moneda'),
          h('div', { class: 'lista' }, r.monedas.map(x => h('div', { class: 'fila-divisa' },
            h('span', null, `${infoMoneda(x.moneda || monedaBase()).bandera} `, h('strong', null, fmt(x.montoC, { moneda: x.moneda }))),
            h('span', { class: 'tenue' }, `${x.n} gasto${x.n === 1 ? '' : 's'}`),
            h('span', null, `≈ ${fmt(x.baseC)}`))))),
        partes.length > 0 && h('section', { class: 'tarjeta' },
          h('h2', null, '¿En qué se fue?'),
          h('div', { class: 'dona-cont' }, dona(partes.map(p => ({ valor: p.total, color: p.cat?.color ?? GRIS })), { titulo: fmt(r.totalC, { corto: true }), subtitulo: 'en total' })),
          h('div', { class: 'leyenda' }, partes.map(p => h('div', { class: 'leyenda-fila' },
            h('span', { class: 'icono-cat', style: { background: (p.cat?.color ?? GRIS) + '22' } }, p.cat?.icono ?? '❔'),
            h('span', { class: 'leyenda-texto' }, h('span', { class: 'fila-titulo' }, p.cat?.nombre ?? 'Sin categoría'), barraProgreso(p.total / partes[0].total, p.cat?.color ?? GRIS)),
            h('span', { class: 'leyenda-monto' }, h('strong', null, fmt(p.total)), h('small', null, `${Math.round((p.total / r.totalC) * 100)}%`)))))),
        h('h3', { class: 'titulo-chico' }, 'Gastos del viaje'),
        r.gastos.length ? listaMovimientos(r.gastos, 'todo') : h('p', { class: 'tenue centro' }, 'Aún no hay gastos en este viaje.'),
        cambios.length > 0 && [h('h3', { class: 'titulo-chico' }, 'Cambios de dinero'), listaMovimientos(cambios, 'todo')],
        h('small', { class: 'tenue centro bloque' }, 'Lo que pagaste por tus amigos no cuenta aquí: está en Deudas → Me deben.'),
        h('button', {
          class: 'btn-texto centro-bloque',
          onClick: async () => { await guardar([{ tienda: 'viajes', poner: { ...v, terminado: !v.terminado } }]); aviso(v.terminado ? 'Viaje reabierto' : 'Viaje terminado: los gastos nuevos ya no se marcan solos'); },
        }, v.terminado ? 'Reabrir viaje' : 'Terminar viaje'));
    };
    const quitar = alCambiar(() => { if (cont.isConnected) pintar(); else quitar(); });
    pintar();
    return cont;
  }, { completa: true });
}

const COMUNES = ['USD', 'EUR', 'GBP', 'CHF', 'CAD', 'JPY'];

export function abrirFormViaje(v = null) {
  const ed = !!v;
  let monedas = [...(v?.monedas || [])];
  let bolsa = v?.bolsa ?? 'personal';
  abrirHoja(cerrar => {
    const nombre = h('input', { type: 'text', value: v?.nombre ?? '', placeholder: 'Ej. Vacaciones de verano', maxlength: 40 });
    const emoji = h('input', { type: 'text', class: 'icono-input', value: v?.emoji ?? '✈️', maxlength: 4, 'aria-label': 'Ícono (emoji)' });
    const inicio = h('input', { type: 'date', class: 'input-fecha', value: v?.inicio ?? hoy() });
    const fin = h('input', { type: 'date', class: 'input-fecha', value: v?.fin ?? sumarDias(hoy(), 7) });
    const presupuesto = campoDinero(v?.presupuestoC ? aTextoMonto(v.presupuestoC) : '');
    const cajaMonedas = h('div', { class: 'rapidos envolver' });
    const pintarMonedas = () => llenar(cajaMonedas,
      monedas.map(m => h('button', { type: 'button', class: 'chip activo-chip', 'aria-label': `Quitar ${m}`, onClick: () => { monedas = monedas.filter(x => x !== m); pintarMonedas(); } }, `${infoMoneda(m).bandera} ${m} ✕`)),
      COMUNES.filter(m => !monedas.includes(m) && m !== monedaBase()).slice(0, 4).map(m => h('button', { type: 'button', class: 'chip', onClick: () => { monedas.push(m); pintarMonedas(); } }, `＋ ${m}`)),
      selectMoneda('', x => { if (x && !monedas.includes(x)) monedas.push(x); pintarMonedas(); }, [], 'chip select-moneda otra'));
    pintarMonedas();
    async function alGuardar() {
      if (!nombre.value.trim()) return aviso('Ponle un nombre al viaje.');
      if (!inicio.value) return aviso('Elige cuándo empieza.');
      if (fin.value && fin.value < inicio.value) return aviso('El fin no puede ser antes del inicio.');
      const p = presupuesto.input.value.trim() ? aCentavos(presupuesto.input.value) : 0;
      if (Number.isNaN(p) || p < 0) return aviso('Revisa el presupuesto.');
      const viaje = {
        ...(v || {}), id: v?.id ?? uid(), nombre: nombre.value.trim(), emoji: emoji.value.trim() || '✈️', inicio: inicio.value, fin: fin.value || '',
        monedas, bolsa: tieneNegocio() ? bolsa : 'personal', presupuestoC: p, creado: v?.creado ?? Date.now(),
      };
      await guardar([{ tienda: 'viajes', poner: viaje }]);
      if (monedas[0]) fijarAjuste('ultimaMonedaViaje', monedas[0]);
      cerrar();
      aviso(ed ? 'Viaje actualizado' : `Viaje creado ${viaje.emoji}`);
      if (!ed) abrirViaje(viaje.id);
    }
    async function borrar() {
      const ligados = estado.movimientos.filter(m => m.viajeId === v.id);
      const ok = await confirmar(`¿Borrar «${v.nombre}»?`, ligados.length ? `Tus ${ligados.length} movimientos NO se borran: solo dejan de estar marcados como de este viaje.` : null, { si: 'Borrar viaje', peligro: true });
      if (!ok) return;
      const ops = [{ tienda: 'viajes', borrar: v.id }, ...ligados.map(m => { const { viajeId: _x, ...resto } = m; return { tienda: 'movimientos', poner: resto }; })];
      const deshacer = await guardarConDeshacer(ops);
      cerrar();
      aviso('Viaje borrado', { accion: 'Deshacer', alAccion: deshacer });
    }
    return h('div', { class: 'form' },
      barraHoja(ed ? 'Editar viaje' : 'Nuevo viaje', cerrar),
      h('div', { class: 'fila-controles' }, campo('Ícono', emoji), campo('Nombre', nombre)),
      h('div', { class: 'fila-controles' }, campo('Empieza', inicio), campo('Termina', fin)),
      h('div', { class: 'campo' }, h('span', { class: 'etiqueta' }, '¿Qué monedas vas a usar?'),
        h('small', null, `Además de ${monedaBase()}. Puedes poner varias o ninguna si es un viaje sin cambiar dinero.`), cajaMonedas),
      campo('Presupuesto (opcional)', presupuesto.nodo, `En ${monedaBase()}. Te avisa cuánto llevas.`),
      tieneNegocio() && h('div', { class: 'campo' }, h('span', { class: 'etiqueta' }, '¿Es personal o de trabajo?'),
        segmentos([['personal', '🙂 Personal'], ['negocio', '💼 Negocio']], bolsa, x => { bolsa = x; })),
      h('p', { class: 'tenue' }, 'Mientras el viaje esté en curso, cada gasto nuevo se marca solo como del viaje (lo puedes quitar al capturarlo).'),
      h('div', { class: 'acciones' }, ed && h('button', { class: 'btn secundario peligro-texto', onClick: borrar }, 'Borrar'),
        h('button', { class: 'btn primario grande', onClick: alGuardar }, ed ? 'Guardar cambios' : 'Crear viaje')));
  }, { completa: true });
}
