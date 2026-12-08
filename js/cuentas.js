// Cuentas con nombre (efectivo, débito/banco y tarjetas de crédito) por bolsa: selector y Ajustes → Cuentas y tarjetas.
import { h, llenar, abrirHoja, barraHoja, aviso, confirmar, segmentos, campo, campoDinero, interruptor } from './ui.js';
import { estado, ajuste, guardar, guardarConDeshacer, fijarAjuste, alCambiar, categoria } from './estado.js';
import { CUENTAS, BOLSAS, TIPOS_CUENTA, claveCuenta, saldos, estadoTarjeta } from './calc.js';
import { fmt, aCentavos, aTextoMonto, hoy, uid, fechaCorta } from './dinero.js';
import { tieneNegocio, valuacion } from './modulos.js';
import { MONEDAS, infoMoneda, monedaBase, esBase } from './monedas.js';
import { tasaActual, divisasDeCuenta } from './divisas.js';
import { barraProgreso } from './graficas.js';

const porOrden = (a, b) => (a.orden ?? 99) - (b.orden ?? 99) || (a.creado || 0) - (b.creado || 0);

/** Cuentas visibles de una bolsa (sin las ocultas, salvo `incluir`). */
export function cuentasDe(bolsa, { incluir = null, tipos = null } = {}) {
  return estado.cuentas.filter(c => c.bolsa === bolsa && (!c.archivada || c.cuenta === incluir) && (!tipos || tipos.includes(c.tipo))).sort(porOrden);
}

export function infoCuenta(bolsa, cuenta) {
  const c = estado.cuentas.find(x => x.bolsa === bolsa && x.cuenta === cuenta);
  if (c) return c;
  const base = CUENTAS[cuenta];
  return { bolsa, cuenta, nombre: base?.nombre ?? 'Cuenta', icono: base?.icono ?? '🏦', tipo: cuenta === 'efectivo' ? 'efectivo' : 'debito' };
}
export const nombreCuenta = (bolsa, cuenta) => (cuenta ? infoCuenta(bolsa, cuenta).nombre : '');
export const etiquetaCuenta = (bolsa, cuenta) => { const c = infoCuenta(bolsa, cuenta); return `${c.icono} ${c.nombre}`; };

/**
 * Cuenta con la que empieza un formulario. Si la bolsa tiene una sola cuenta, esa.
 * Si no: la última usada solo cuando la persona pidió «recordar la última cuenta»; si no, ninguna (se pregunta).
 */
export function cuentaInicial(bolsa, ultimaClave = 'ultimaCuenta', { tipos = null } = {}) {
  const lista = cuentasDe(bolsa, { tipos });
  if (lista.length === 1) return lista[0].cuenta;
  if (ajuste('recordarCuenta', false)) {
    const ult = ajuste(ultimaClave, null);
    if (lista.some(c => c.cuenta === ult)) return ult;
  }
  return null;
}

/**
 * Fila de botones con las cuentas de la bolsa. `opciones`: lista propia [{ valor, etiqueta }] (para divisas).
 * Devuelve el nodo con .fijar(valor) y .cambiarBolsa(bolsa).
 */
export function selectorCuenta(bolsa, valor, alCambiarCuenta, { tipos = null, opciones = null, clase = '', etiqueta = null } = {}) {
  const cont = h('div', { class: `chips selector-cuenta ${clase}`, role: 'radiogroup', 'aria-label': etiqueta ?? 'Cuenta' });
  let actual = valor;
  const pintar = () => {
    const lista = opciones ?? cuentasDe(bolsa, { incluir: actual, tipos }).map(c => ({ valor: c.cuenta, etiqueta: `${c.icono} ${c.nombre}` }));
    cont.classList.toggle('falta', !actual);
    llenar(cont, etiqueta && h('span', { class: 'selector-etiqueta' }, etiqueta), lista.map(o => h('button', {
      type: 'button', role: 'radio', 'aria-checked': String(o.valor === actual), class: `chip chip-cuenta ${o.valor === actual ? 'activo-chip' : ''}`,
      onClick: () => { actual = o.valor; pintar(); alCambiarCuenta(o.valor); },
    }, o.etiqueta)));
  };
  pintar();
  cont.fijar = v => { actual = v; pintar(); };
  cont.cambiarBolsa = (b, v = null) => { bolsa = b; actual = v; pintar(); };
  cont.cambiarOpciones = (o, v) => { opciones = o; actual = v; pintar(); };
  return cont;
}

// ---------- Ajustes → Cuentas y tarjetas ----------

function textoSaldo(c, s, movs) {
  if (c.tipo === 'credito') {
    const e = estadoTarjeta(c, movs);
    return { valor: e.deuda ? `Debes ${fmt(e.deuda)}` : e.aFavor ? `A favor ${fmt(e.aFavor)}` : 'Sin deuda', sub: e.disponible != null ? `Disponible ${fmt(e.disponible)} de ${fmt(c.limiteC)}` : null, e };
  }
  const div = divisasDeCuenta(valuacion(), c.bolsa, c.cuenta);
  return { valor: fmt(s[c.bolsa]?.[c.cuenta] ?? 0), sub: div.length ? div.map(d => fmt(d.qty, { moneda: d.moneda })).join(' · ') : null };
}

export function abrirCuentas() {
  abrirHoja(cerrar => {
    const cont = h('div');
    const pintar = () => {
      const s = saldos(estado.movimientos);
      const bolsas = tieneNegocio() ? ['personal', 'negocio'] : ['personal'];
      const fila = c => {
        const t = textoSaldo(c, s, estado.movimientos);
        return h('button', { class: `opcion ${c.archivada ? 'archivada' : ''}`, onClick: () => editarCuenta(c, c.bolsa) },
          h('span', { class: 'opcion-icono' }, c.icono),
          h('span', { class: 'fila-texto' }, h('span', { class: 'fila-titulo' }, c.nombre),
            h('span', { class: 'fila-sub' }, [TIPOS_CUENTA[c.tipo]?.nombre, t.sub, c.archivada && 'oculta'].filter(Boolean).join(' · '))),
          h('span', { class: `fila-monto ${c.tipo === 'credito' && t.e?.deuda ? 'neg' : ''}` }, t.valor),
          h('span', { class: 'chevron' }, '›'));
      };
      llenar(cont,
        barraHoja('Cuentas y tarjetas', cerrar),
        h('p', { class: 'tenue' }, 'Agrega tus tarjetas y cuentas con su nombre. Comprar con tarjeta de crédito cuenta como gasto ese día; pagarla después es «Mover» (no es otro gasto).'),
        bolsas.map(b => [
          h('div', { class: 'titulo-seccion' }, h('h3', { class: 'titulo-chico' }, tieneNegocio() ? `${BOLSAS[b].icono} ${BOLSAS[b].nombre}` : 'Tus cuentas'),
            h('button', { class: 'btn-texto', onClick: () => editarCuenta(null, b) }, '＋ Nueva')),
          h('div', { class: 'grupo' }, estado.cuentas.filter(c => c.bolsa === b).sort(porOrden).map(fila)),
        ]),
        h('div', { class: 'grupo interruptores', style: { marginTop: '16px' } },
          interruptor('Recordar la última cuenta', ajuste('recordarCuenta', false), v => fijarAjuste('recordarCuenta', v),
            'Apagado: cada gasto te pregunta de qué cuenta sale.')));
    };
    const quitar = alCambiar(() => { if (cont.isConnected) pintar(); else quitar(); });
    pintar();
    return cont;
  }, { completa: true });
}

const ICONOS_TIPO = { efectivo: '💵', debito: '🏦', credito: '💳' };

export function editarCuenta(c, bolsaInicial = 'personal') {
  const ed = !!c;
  const usada = ed && estado.movimientos.some(m => (m.bolsa === c.bolsa && m.cuenta === c.cuenta) || (m.bolsaDestino === c.bolsa && m.cuentaDestino === c.cuenta));
  let tipo = c?.tipo ?? 'debito';
  let bolsa = c?.bolsa ?? bolsaInicial;
  abrirHoja(cerrar => {
    const cont = h('div', { class: 'form' });
    const nombre = h('input', { type: 'text', value: c?.nombre ?? '', placeholder: 'Ej. BBVA nómina, Nu, Tarjeta Oro', maxlength: 30 });
    const icono = h('input', { type: 'text', class: 'icono-input', value: c?.icono ?? ICONOS_TIPO[tipo], maxlength: 4, 'aria-label': 'Ícono (emoji)' });
    const saldo = campoDinero('');
    const limite = campoDinero(c?.limiteC ? aTextoMonto(c.limiteC) : '');
    const dia = (v, ph) => h('input', { type: 'number', inputmode: 'numeric', min: 1, max: 31, value: v ?? '', placeholder: ph, class: 'input-num' });
    const corte = dia(c?.diaCorte, 'Ej. 5');
    const pago = dia(c?.diaPago, 'Ej. 25');
    // Otras monedas de la cuenta (p. ej. Revolut con pesos y euros). Las nuevas piden saldo y a cuánto te costó.
    const monedas = [...(c?.monedas ?? [])];
    const nuevas = new Map();
    const campoNueva = m => {
      if (!nuevas.has(m)) nuevas.set(m, { monto: campoDinero('', {}, m), tasa: campoDinero(tasaActual(valuacion(), m) ? tasaActual(valuacion(), m).toFixed(2) : '') });
      return nuevas.get(m);
    };
    const selOtra = () => h('select', { class: 'chip select-moneda otra', 'aria-label': 'Agregar moneda', onChange: e => { const m = e.target.value; if (m && !monedas.includes(m)) monedas.push(m); pintar(); } },
      h('option', { value: '' }, '＋ Moneda'),
      MONEDAS.map(x => x[0]).filter(m => !esBase(m) && !monedas.includes(m)).map(m => h('option', { value: m }, `${infoMoneda(m).bandera} ${m} · ${infoMoneda(m).nombre}`)));
    const quitarMoneda = m => {
      const tiene = divisasDeCuenta(valuacion(), bolsa, c?.cuenta ?? '').find(d => d.moneda === m);
      if (tiene) return aviso(`Aún tiene ${fmt(tiene.qty, { moneda: m })}. Gástalo, cámbialo o ajústalo a 0 antes de quitarla.`);
      monedas.splice(monedas.indexOf(m), 1); nuevas.delete(m); pintar();
    };
    const bloqueMonedas = () => h('div', { class: 'campo' },
      h('span', { class: 'etiqueta' }, 'Otras monedas en esta cuenta (opcional)'),
      h('small', { class: 'tenue' }, `Por si en la misma cuenta tienes, por ejemplo, ${monedaBase()} y euros. Cada gasto lo registras en su moneda.`),
      h('div', { class: 'chips', style: { justifyContent: 'flex-start' } },
        monedas.map(m => h('span', { class: 'chip activo-chip' }, `${infoMoneda(m).bandera} ${m}`,
          h('button', { type: 'button', class: 'btn-icono mini', 'aria-label': `Quitar ${m}`, onClick: () => quitarMoneda(m) }, '✕'))),
        selOtra()),
      monedas.filter(m => !c?.monedas?.includes(m)).map(m => {
        const x = campoNueva(m);
        return h('div', { class: 'fila-controles moneda-inicial' },
          campo(`¿Cuánto tiene en ${m} hoy?`, x.monto.nodo),
          campo(`1 ${m} te costó (${monedaBase()})`, x.tasa.nodo));
      }));
    const pintar = () => {
      const credito = tipo === 'credito';
      llenar(cont,
        barraHoja(ed ? 'Editar cuenta' : 'Nueva cuenta', cerrar),
        h('div', { class: 'fila-controles' }, campo('Ícono', icono), campo('Nombre', nombre)),
        h('div', { class: 'campo' }, h('span', { class: 'etiqueta' }, '¿Qué es?'),
          segmentos([['efectivo', '💵 Efectivo'], ['debito', '🏦 Banco o débito'], ['credito', '💳 Crédito']], tipo, x => {
            if (!ed && Object.values(ICONOS_TIPO).includes(icono.value)) icono.value = ICONOS_TIPO[x];
            tipo = x; pintar();
          })),
        !ed && tieneNegocio() && h('div', { class: 'campo' }, h('span', { class: 'etiqueta' }, '¿De quién es?'),
          segmentos([['personal', '🙂 Personal'], ['negocio', '💼 Negocio']], bolsa, x => { bolsa = x; })),
        !ed && campo(credito ? '¿Cuánto le debes hoy? (opcional)' : '¿Cuánto tiene hoy? (opcional)', saldo.nodo, credito ? 'Lo que ya gastaste con ella y no has pagado.' : null),
        credito && campo('Límite de crédito (opcional)', limite.nodo),
        credito && h('div', { class: 'fila-controles' }, campo('Día de corte', corte), campo('Día límite de pago', pago)),
        credito && h('small', { class: 'tenue' }, 'Vienen en tu estado de cuenta. Con ellos la app te avisa cuánto pagar para no generar intereses.'),
        !credito && bloqueMonedas(),
        ed && h('small', { class: 'tenue' }, 'Para corregir su saldo usa Ajustes → «Ajustar un saldo».'),
        h('div', { class: 'acciones' },
          ed && c.cuenta !== 'efectivo' && (usada
            ? h('button', { class: 'btn secundario', onClick: () => alternarOculta(c, cerrar) }, c.archivada ? 'Mostrar' : 'Ocultar')
            : h('button', { class: 'btn secundario peligro-texto', onClick: () => borrarCuenta(c, cerrar) }, 'Borrar')),
          h('button', { class: 'btn primario grande', onClick: alGuardar }, ed ? 'Guardar' : 'Agregar')));
    };
    async function alGuardar() {
      if (!nombre.value.trim()) return aviso('Ponle un nombre.');
      const lim = limite.input.value.trim() ? aCentavos(limite.input.value) : 0;
      if (Number.isNaN(lim) || lim < 0) return aviso('Revisa el límite.');
      const dc = parseInt(corte.value, 10), dp = parseInt(pago.value, 10);
      if (tipo === 'credito' && (corte.value || pago.value) && !(dc >= 1 && dc <= 31 && dp >= 1 && dp <= 31)) return aviso('Los días de corte y de pago van del 1 al 31.');
      const id = c?.cuenta ?? uid().slice(0, 8);
      const reg = {
        ...(c || {}), id: claveCuenta(bolsa, id), cuenta: id, bolsa, nombre: nombre.value.trim(), icono: icono.value.trim() || ICONOS_TIPO[tipo], tipo,
        archivada: c?.archivada ?? false, orden: c?.orden ?? estado.cuentas.filter(x => x.bolsa === bolsa).length, creado: c?.creado ?? Date.now(),
      };
      if (tipo === 'credito') Object.assign(reg, { limiteC: lim, diaCorte: dc || null, diaPago: dp || null });
      else { delete reg.limiteC; delete reg.diaCorte; delete reg.diaPago; }
      if (tipo !== 'credito' && monedas.length) reg.monedas = [...monedas]; else delete reg.monedas;
      const ops = [{ tienda: 'cuentas', poner: reg }];
      if (tipo !== 'credito') {
        for (const m of monedas.filter(x => nuevas.has(x))) {
          const { monto, tasa } = nuevas.get(m);
          if (!monto.input.value.trim()) continue;
          const q = aCentavos(monto.input.value), t = aCentavos(tasa.input.value) / 100;
          if (Number.isNaN(q) || q < 0) return aviso(`Revisa cuánto tiene en ${m}.`);
          if (q > 0 && !(t > 0)) return aviso(`Escribe a cuánto te costó cada ${m} (en ${monedaBase()}).`);
          if (q > 0) ops.push({ tienda: 'movimientos', poner: { id: uid(), tipo: 'ajuste', moneda: m, montoC: q, tasa: t, fecha: hoy(), bolsa, cuenta: id, nota: 'Saldo inicial', creado: Date.now() } });
        }
      }
      const ini = saldo.input.value.trim() ? aCentavos(saldo.input.value) : 0;
      if (Number.isNaN(ini)) return aviso('Revisa el saldo.');
      if (!ed && ini) ops.push({ tienda: 'movimientos', poner: { id: uid(), tipo: 'ajuste', montoC: tipo === 'credito' ? -Math.abs(ini) : ini, fecha: hoy(), bolsa, cuenta: id, nota: 'Saldo inicial', creado: Date.now() } });
      await guardar(ops);
      cerrar();
      aviso(ed ? 'Cuenta guardada' : `Cuenta «${reg.nombre}» agregada`);
    }
    pintar();
    return cont;
  });
}

async function alternarOculta(c, cerrar) {
  await guardar([{ tienda: 'cuentas', poner: { ...c, archivada: !c.archivada } }]);
  cerrar();
  aviso(c.archivada ? 'La cuenta se ve otra vez' : 'Cuenta oculta: sus movimientos se conservan');
}

async function borrarCuenta(c, cerrar) {
  if (!await confirmar(`¿Borrar «${c.nombre}»?`, 'No tiene movimientos, así que no se pierde nada.', { si: 'Borrar', peligro: true })) return;
  const deshacer = await guardarConDeshacer([{ tienda: 'cuentas', borrar: c.id }]);
  cerrar();
  aviso('Cuenta borrada', { accion: 'Deshacer', alAccion: deshacer });
}

/** Detalle de una tarjeta de crédito (desde Inicio). */
export function abrirTarjeta(c) {
  abrirHoja(cerrar => {
    const cont = h('div', { class: 'detalle-deuda' });
    const pintar = () => {
      const reg = estado.cuentas.find(x => x.id === c.id) ?? c;
      const e = estadoTarjeta(reg, estado.movimientos);
      llenar(cont,
        barraHoja(`${reg.icono} ${reg.nombre}`, cerrar, h('button', { class: 'btn-texto', onClick: () => editarCuenta(reg) }, 'Editar')),
        h('div', { class: 'deuda-cabeza' },
          h('p', { class: `grande ${e.deuda ? 'neg' : 'pos'}` }, e.deuda ? `Debes ${fmt(e.deuda)}` : e.aFavor ? `A favor ${fmt(e.aFavor)}` : 'No debes nada'),
          e.disponible != null && [barraProgreso(Math.min(1, e.uso), e.uso > 0.8 ? 'var(--rojo)' : 'var(--azul)'), h('p', { class: 'tenue' }, `Disponible ${fmt(e.disponible)} de ${fmt(reg.limiteC)}`)],
          e.pago && h('p', { class: e.pago.dias <= 3 && e.pago.paraNoIntereses ? 'neg' : 'tenue' },
            e.pago.paraNoIntereses ? `Para no generar intereses paga ${fmt(e.pago.paraNoIntereses)} antes del ${fechaCorta(e.pago.fecha)} (corte del ${fechaCorta(e.pago.corte)}).`
              : `Ya cubriste tu corte del ${fechaCorta(e.pago.corte)}. Siguiente pago: ${fechaCorta(e.pago.fecha)}.`),
          !e.pago && h('p', { class: 'tenue' }, 'Pon el día de corte y de pago (Editar) para saber cuánto pagar y cuándo.'),
          e.msi?.porCobrar > 0 && h('p', { class: 'tenue' }, `De lo que debes, ${fmt(e.msi.porCobrar)} son mensualidades que aún no te cobran.`)),
        e.msi && h('h3', { class: 'titulo-chico' }, '📆 Meses sin intereses'),
        e.msi && h('div', { class: 'lista grupo' }, e.msi.compras.filter(x => x.falta > 0).concat(e.msi.compras.filter(x => x.falta === 0)).map(x => h('button', {
          class: 'fila-mov', onClick: () => import('./formularios.js').then(f => f.abrirCompraMSI(x.m)),
        }, h('span', { class: 'fila-texto' }, h('span', { class: 'fila-titulo' }, x.m.nota || categoria(x.m.categoriaId)?.nombre || 'Compra'),
          h('span', { class: 'fila-sub' }, x.falta ? `${x.cobradas} de ${x.meses} · ${fmt(x.mensualidad)} al mes` : `Terminada (${x.meses} meses)`)),
        h('span', { class: `fila-monto ${x.falta ? 'neg' : 'tenue'}` }, x.falta ? `faltan ${fmt(x.falta)}` : fmt(x.m.montoC))))),
        e.deuda > 0 && h('button', { class: 'btn primario ancho', onClick: () => import('./formularios.js').then(f => f.abrirCaptura('mover', null, { pagarTarjeta: reg, fijo: true, titulo: 'Pagar tarjeta' })) }, '💳 Pagar la tarjeta'));
    };
    const quitar = alCambiar(() => { if (cont.isConnected) pintar(); else quitar(); });
    pintar();
    return cont;
  }, { completa: true });
}
