// Formularios de captura: gasto, ingreso, venta, me deben, mover dinero, abonos y ajustes.
import { h, llenar, abrirHoja, barraHoja, aviso, confirmar, segmentos, campoDinero, campo, vibrar } from './ui.js';
import { estado, guardarConDeshacer, ajuste, fijarAjuste, categoria, alCambiar } from './estado.js';
import { aCentavos, fmt, aTextoMonto, conMiles, hoy, uid, fechaAmigable, fechaCorta, diasEntre } from './dinero.js';
import {
  CUENTAS, BOLSAS, frecuencias, movimientosDeVenta, deudaDeVenta, estadoDeuda, movimientoAbono, movimientoPrestamo, saldos,
  agruparPorPersona, clavePersona, repartirPago, enVista,
} from './calc.js';
import { prepararFoto, urlDeFoto } from './foto.js';
import { obtener } from './db.js';
import { barraProgreso } from './graficas.js';

const TIPOS = [['gasto', 'Gasto'], ['ingreso', 'Ingreso'], ['venta', 'Venta'], ['deuda', 'Me deben'], ['mover', 'Mover']];
const TITULOS_EDITAR = { gasto: 'Editar gasto', ingreso: 'Editar ingreso', venta: 'Editar venta', deuda: 'Editar «me deben»', mover: 'Editar movimiento' };
const OPC_BOLSA = [['personal', '🙂 Personal'], ['negocio', '💼 Negocio']];
const OPC_CUENTA = [['efectivo', '💵 Efectivo'], ['banco', '🏦 Banco']];

// ---------- Piezas compartidas ----------

const etiquetaFecha = f => {
  const d = diasEntre(f, hoy());
  return d === 0 ? 'Hoy' : d === 1 ? 'Ayer' : fechaCorta(f);
};

function chipFecha(valor, alCambiarFecha) {
  const etiqueta = h('span', null, etiquetaFecha(valor));
  const input = h('input', {
    type: 'date', value: valor, 'aria-label': 'Fecha',
    onChange: e => { if (e.target.value) { alCambiarFecha(e.target.value); etiqueta.textContent = etiquetaFecha(e.target.value); } },
  });
  return h('label', { class: 'chip chip-fecha' }, '📅 ', etiqueta, input);
}

export function verFoto(datos) {
  const url = urlDeFoto(datos);
  abrirHoja(cerrar => h('div', { class: 'ver-foto', onClick: cerrar }, h('img', { src: url, alt: 'Foto del ticket' }), h('p', null, 'Toca para cerrar')),
    { completa: true, clase: 'oscura', alCerrar: () => setTimeout(() => URL.revokeObjectURL(url), 400) });
}

/** Selector de foto. `foto` es { id, nueva, quitada } y se modifica en su lugar. */
function chipFoto(foto) {
  const cont = h('div', { class: 'foto-chip' });
  const input = h('input', {
    type: 'file', accept: 'image/*', hidden: true,
    onChange: async e => {
      const archivo = e.target.files[0];
      if (!archivo) return;
      cont.classList.add('cargando');
      try { foto.nueva = await prepararFoto(archivo); foto.quitada = false; }
      catch (err) { aviso(err.message); }
      finally { cont.classList.remove('cargando'); input.value = ''; pintar(); }
    },
  });
  async function pintar() {
    const datos = foto.nueva ?? (!foto.quitada && foto.id ? await obtener('fotos', foto.id) : null);
    if (datos) {
      cont.replaceChildren(
        h('button', { type: 'button', class: 'chip miniatura', 'aria-label': 'Ver foto', onClick: () => verFoto(datos) }, h('img', { src: urlDeFoto(datos), alt: '' })),
        h('button', { type: 'button', class: 'chip quitar', 'aria-label': 'Quitar foto', onClick: () => { foto.nueva = null; foto.quitada = true; pintar(); } }, '✕'),
        input);
    } else {
      cont.replaceChildren(h('button', { type: 'button', class: 'chip', onClick: () => input.click() }, '📷 Ticket'), input);
    }
  }
  pintar();
  return cont;
}

function opsFoto(foto) {
  const ops = [];
  let fotoId = foto.id;
  if (foto.nueva) {
    ops.push({ tienda: 'fotos', poner: foto.nueva });
    if (foto.id) ops.push({ tienda: 'fotos', borrar: foto.id });
    fotoId = foto.nueva.id;
  } else if (foto.quitada && foto.id) {
    ops.push({ tienda: 'fotos', borrar: foto.id });
    fotoId = null;
  }
  return { fotoId, ops };
}

const listaPersonas = () => [...new Set([...estado.ventas.map(v => v.cliente), ...estado.deudas.map(d => d.persona)].filter(Boolean))].sort();
const datalistPersonas = id => h('datalist', { id }, listaPersonas().map(p => h('option', { value: p })));

// ---------- Hoja de captura ----------

export function abrirCaptura(tipo = 'gasto', existente = null, opciones = {}) {
  abrirHoja(cerrar => {
    const cuerpo = h('div', { class: 'captura-cuerpo' });
    const cont = h('div', { class: 'captura' });
    const pintar = t => { cont.dataset.tipo = t; cuerpo.replaceChildren(FORMULARIOS[t](existente, cerrar, t === tipo ? opciones : {})); };
    cont.append(
      h('div', { class: 'barra-hoja' },
        h('button', { class: 'btn-texto', onClick: cerrar }, 'Cerrar'),
        h('h2', null, existente ? TITULOS_EDITAR[tipo] : 'Registrar'),
        h('span', { class: 'espacio-btn' })),
      !existente && segmentos(TIPOS, tipo, pintar, 'tipos'),
      cuerpo);
    pintar(tipo);
    return cont;
  }, { completa: true });
}

/** Abre lo que corresponda al tocar un movimiento de la lista. */
export function abrirMovimiento(m) {
  if (m.ventaId) {
    const v = estado.ventas.find(x => x.id === m.ventaId);
    if (v) return abrirCaptura('venta', v);
  }
  if (m.deudaId && estado.deudas.some(d => d.id === m.deudaId)) return abrirDeuda(m.deudaId);
  if (m.tipo === 'transferencia') return abrirCaptura('mover', m);
  if (m.tipo === 'ajuste') return abrirAjusteExistente(m);
  if (m.tipo === 'gasto' || m.tipo === 'ingreso') return abrirCaptura(m.tipo, m);
  return abrirAjusteExistente(m);
}

// ---------- Gasto / ingreso (teclado numérico, 3 toques) ----------

function formRapido(tipo) {
  return (existente, cerrar) => {
    const ed = !!existente;
    let texto = ed ? aTextoMonto(existente.montoC) : '';
    let bolsa = existente?.bolsa ?? ajuste('ultimaBolsa', 'personal');
    let cuenta = existente?.cuenta ?? ajuste('ultimaCuenta', 'efectivo');
    let fecha = existente?.fecha ?? hoy();
    let categoriaId = existente?.categoriaId ?? null;
    const foto = { id: existente?.fotoId ?? null, nueva: null, quitada: false };

    const monto = h('div', { class: `monto-grande ${tipo}`, 'aria-live': 'polite' });
    const guardarBtn = h('button', { class: 'btn primario grande', onClick: alGuardar }, ed ? 'Guardar cambios' : `Guardar ${tipo}`);
    const nota = h('input', { type: 'text', class: 'nota', placeholder: tipo === 'gasto' ? 'Nota: ¿en qué fue? (opcional)' : 'Nota: ¿de qué fue? (opcional)', value: existente?.nota ?? '', maxlength: 120, enterkeyhint: 'done' });
    const grid = h('div', { class: 'cats' });

    function pintarMonto() {
      monto.textContent = '$' + conMiles(texto || '0');
      const c = aCentavos(texto || '0');
      guardarBtn.disabled = !(c > 0 && categoriaId);
    }
    function pintarCats() {
      const frec = frecuencias(estado.movimientos);
      const lista = estado.categorias
        .filter(c => c.tipo === tipo && !c.archivada && (c.bolsa === 'ambas' || c.bolsa === bolsa))
        .sort((a, b) => (frec.get(b.id) || 0) - (frec.get(a.id) || 0));
      if (categoriaId && !lista.some(c => c.id === categoriaId)) {
        const actual = categoria(categoriaId);
        if (ed && actual && actual.id === existente.categoriaId) lista.unshift(actual);
        else categoriaId = null;
      }
      grid.replaceChildren(...lista.map(c => h('button', {
        type: 'button', class: `cat ${c.id === categoriaId ? 'sel' : ''}`, style: { '--c': c.color },
        onClick: () => { categoriaId = c.id; vibrar(); pintarCats(); pintarMonto(); },
      }, h('span', { class: 'cat-icono' }, c.icono), h('span', { class: 'cat-nombre' }, c.nombre))));
    }
    function teclear(t) {
      vibrar(5);
      if (t === '⌫') texto = texto.slice(0, -1);
      else if (t === '.') { if (!texto.includes('.')) texto = (texto || '0') + '.'; }
      else {
        const [e, d] = texto.split('.');
        if (d !== undefined) { if (d.length < 2) texto += t; }
        else if (e.length < 9) texto = texto === '0' ? t : texto + t;
      }
      pintarMonto();
    }
    async function alGuardar() {
      const montoC = aCentavos(texto || '0');
      if (!(montoC > 0)) return aviso('Escribe el monto.');
      if (!categoriaId) return aviso('Elige una categoría.');
      guardarBtn.disabled = true;
      const { fotoId, ops } = opsFoto(foto);
      const m = { ...(existente || {}), id: existente?.id ?? uid(), tipo, montoC, fecha, categoriaId, bolsa, cuenta, nota: nota.value.trim(), fotoId, creado: existente?.creado ?? Date.now() };
      ops.push({ tienda: 'movimientos', poner: m });
      const deshacer = await guardarConDeshacer(ops);
      fijarAjuste('ultimaBolsa', bolsa);
      fijarAjuste('ultimaCuenta', cuenta);
      cerrar();
      vibrar(15);
      aviso(ed ? 'Cambios guardados' : `${tipo === 'gasto' ? 'Gasto' : 'Ingreso'} de ${fmt(montoC)} guardado`, { accion: 'Deshacer', alAccion: deshacer });
    }
    async function borrar() {
      const ops = [{ tienda: 'movimientos', borrar: existente.id }];
      if (existente.fotoId) ops.push({ tienda: 'fotos', borrar: existente.fotoId });
      const deshacer = await guardarConDeshacer(ops);
      cerrar();
      aviso('Movimiento borrado', { accion: 'Deshacer', alAccion: deshacer });
    }

    const teclado = h('div', { class: 'teclado' }, ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'].map(t =>
      h('button', { type: 'button', class: 'tecla', 'aria-label': t === '⌫' ? 'Borrar' : t, onClick: () => teclear(t) }, t)));

    const cont = h('div', { class: 'form-rapido' },
      monto,
      h('div', { class: 'chips' },
        segmentos(OPC_BOLSA, bolsa, v => { bolsa = v; pintarCats(); pintarMonto(); }, 'mini'),
        segmentos([['efectivo', '💵'], ['banco', '🏦']], cuenta, v => { cuenta = v; }, 'mini'),
        chipFecha(fecha, v => { fecha = v; }),
        chipFoto(foto)),
      grid,
      nota,
      teclado,
      h('div', { class: 'acciones' }, ed && h('button', { class: 'btn secundario peligro-texto', onClick: borrar }, 'Borrar'), guardarBtn));

    // Teclado físico (útil en computadora).
    const alTecla = e => {
      if (!cont.isConnected) return document.removeEventListener('keydown', alTecla);
      if (e.target.matches('input, textarea, select')) return;
      if (/^[0-9]$/.test(e.key)) teclear(e.key);
      else if (e.key === '.' || e.key === ',') teclear('.');
      else if (e.key === 'Backspace') teclear('⌫');
      else if (e.key === 'Enter' && !guardarBtn.disabled) alGuardar();
      else return;
      e.preventDefault();
    };
    document.addEventListener('keydown', alTecla);

    pintarCats();
    pintarMonto();
    return cont;
  };
}

// ---------- Venta ----------

function fila(etq, valor, clase = '') {
  return h('div', { class: `fila-resumen ${clase}` }, h('span', null, etq), h('span', null, valor));
}

function formVenta(v, cerrar) {
  const ed = !!v;
  let tipoVenta = v?.tipoVenta ?? 'servicio';
  let cuenta = v?.cuenta ?? ajuste('ultimaCuentaVenta', 'banco');
  let bolsa = v?.bolsa ?? 'negocio';
  let fecha = v?.fecha ?? hoy();
  const foto = { id: v?.fotoId ?? null, nueva: null, quitada: false };

  const cliente = h('input', { type: 'text', value: v?.cliente ?? '', placeholder: 'Ej. Despacho López', list: 'dl-personas', maxlength: 60, autocapitalize: 'words' });
  const concepto = h('input', { type: 'text', value: v?.concepto ?? '', placeholder: 'Ej. Render de fachada', maxlength: 80 });
  const total = campoDinero(v ? aTextoMonto(v.totalC) : '');
  const cobrado = campoDinero(v ? aTextoMonto(v.cobradoC) : '');
  const nota = h('input', { type: 'text', value: v?.nota ?? '', placeholder: 'Opcional', maxlength: 120 });
  let cobradoTocado = ed;
  total.input.addEventListener('input', () => { if (!cobradoTocado) cobrado.input.value = total.input.value; calcular(); });
  cobrado.input.addEventListener('input', () => { cobradoTocado = true; calcular(); });

  const costos = (v?.costos ?? []).map(k => ({ concepto: k.concepto, texto: aTextoMonto(k.montoC) }));
  const listaCostos = h('div', { class: 'costos' });
  function pintarCostos() {
    listaCostos.replaceChildren(
      ...costos.map((k, i) => {
        const c = h('input', { type: 'text', value: k.concepto, placeholder: 'Concepto (ej. impresión)', maxlength: 60, onInput: e => { k.concepto = e.target.value; } });
        const m = campoDinero(k.texto, { onInput: e => { k.texto = e.target.value; calcular(); } });
        return h('div', { class: 'costo-fila' }, c, m.nodo,
          h('button', { type: 'button', class: 'btn-icono', 'aria-label': 'Quitar costo', onClick: () => { costos.splice(i, 1); pintarCostos(); calcular(); } }, '✕'));
      }),
      h('button', {
        type: 'button', class: 'btn-texto agregar',
        onClick: () => { costos.push({ concepto: '', texto: '' }); pintarCostos(); listaCostos.querySelectorAll('.costo-fila input')[costos.length * 2 - 2]?.focus(); },
      }, '＋ Agregar un costo'));
  }

  const resumen = h('div', { class: 'resumen-venta' });
  const num = s => { const c = aCentavos(s); return Number.isNaN(c) ? 0 : c; };
  function calcular() {
    const t = num(total.input.value);
    const cs = costos.reduce((s, k) => s + num(k.texto), 0);
    const pend = t - (cobrado.input.value.trim() === '' ? 0 : num(cobrado.input.value));
    const limpio = t - cs;
    llenar(resumen,
      fila('Cobras', fmt(t)),
      fila('Te cuesta', cs ? '−' + fmt(cs) : fmt(0)),
      h('div', { class: 'linea' }),
      fila('Te queda limpio', fmt(limpio), `fuerte ${limpio >= 0 ? 'pos' : 'neg'}`),
      t > 0 && h('small', { class: 'tenue' }, `De cada $100 que cobras te quedan $${Math.round((limpio / t) * 100)}`),
      pend > 0 && h('div', { class: 'pendiente-nota' }, `Te quedan a deber ${fmt(pend)}: se anotará en «Me deben».`),
      pend < 0 && h('div', { class: 'pendiente-nota error' }, 'Lo cobrado es mayor que el total.'));
  }

  const rapidos = h('div', { class: 'rapidos' },
    h('button', { type: 'button', class: 'chip', onClick: () => { cobrado.input.value = total.input.value; cobradoTocado = true; calcular(); } }, 'Todo'),
    h('button', { type: 'button', class: 'chip', onClick: () => { const t = num(total.input.value); cobrado.input.value = t ? aTextoMonto(Math.round(t / 2)) : ''; cobradoTocado = true; calcular(); } }, 'La mitad'),
    h('button', { type: 'button', class: 'chip', onClick: () => { cobrado.input.value = '0'; cobradoTocado = true; calcular(); } }, 'Nada aún'));

  async function alGuardar() {
    const totalC = aCentavos(total.input.value);
    if (!(totalC > 0)) return aviso('Escribe cuánto cobras en total.');
    const cobradoC = cobrado.input.value.trim() === '' ? 0 : aCentavos(cobrado.input.value);
    if (Number.isNaN(cobradoC) || cobradoC < 0) return aviso('Revisa cuánto te pagaron.');
    if (cobradoC > totalC) return aviso('Lo cobrado no puede ser mayor al total.');
    const cs = [];
    for (const k of costos) {
      if (!k.concepto.trim() && !k.texto.trim()) continue;
      const m = aCentavos(k.texto);
      if (!(m > 0)) return aviso(`Revisa el monto del costo «${k.concepto.trim() || 'sin nombre'}».`);
      cs.push({ concepto: k.concepto.trim() || 'Costo', montoC: m });
    }
    const { fotoId, ops } = opsFoto(foto);
    const venta = {
      ...(v || {}), id: v?.id ?? uid(), fecha, cliente: cliente.value.trim() || 'Cliente', concepto: concepto.value.trim(), tipoVenta,
      totalC, cobradoC, costos: cs, cuenta, bolsa, nota: nota.value.trim(), fotoId, creado: v?.creado ?? Date.now(),
    };
    ops.push({ tienda: 'ventas', poner: venta });
    for (const m of estado.movimientos) if (m.ventaId === venta.id && m.origen === 'venta') ops.push({ tienda: 'movimientos', borrar: m.id });
    for (const m of movimientosDeVenta(venta)) ops.push({ tienda: 'movimientos', poner: m });
    const previa = estado.deudas.find(d => d.id === `${venta.id}-d`);
    const nueva = deudaDeVenta(venta, previa);
    if (nueva) ops.push({ tienda: 'deudas', poner: { ...(previa || {}), ...nueva } });
    else if (previa) {
      const e = estadoDeuda(previa, estado.movimientos);
      ops.push(e.abonos.length ? { tienda: 'deudas', poner: { ...previa, montoC: e.abonado } } : { tienda: 'deudas', borrar: previa.id });
    }
    const deshacer = await guardarConDeshacer(ops);
    fijarAjuste('ultimaCuentaVenta', cuenta);
    cerrar();
    vibrar(15);
    aviso(ed ? 'Venta actualizada' : `Venta guardada: te quedan ${fmt(totalC - cs.reduce((s, k) => s + k.montoC, 0))} limpios`, { accion: 'Deshacer', alAccion: deshacer });
  }

  async function borrar() {
    const deuda = estado.deudas.find(d => d.ventaId === v.id);
    const abonos = deuda ? estadoDeuda(deuda, estado.movimientos).abonos : [];
    const extra = [deuda && 'lo que te deben', abonos.length && `${abonos.length} pago(s) que ya registraste`].filter(Boolean);
    const ok = await confirmar('¿Borrar esta venta?', `Se borran también sus costos${extra.length ? ', ' + extra.join(' y ') : ''}. Puedes deshacerlo justo después.`, { si: 'Borrar venta', peligro: true });
    if (!ok) return;
    const ops = [{ tienda: 'ventas', borrar: v.id },
      ...estado.movimientos.filter(m => m.ventaId === v.id || (deuda && m.deudaId === deuda.id)).map(m => ({ tienda: 'movimientos', borrar: m.id }))];
    if (deuda) ops.push({ tienda: 'deudas', borrar: deuda.id });
    if (v.fotoId) ops.push({ tienda: 'fotos', borrar: v.fotoId });
    const deshacer = await guardarConDeshacer(ops);
    cerrar();
    aviso('Venta borrada', { accion: 'Deshacer', alAccion: deshacer });
  }

  pintarCostos();
  calcular();
  return h('div', { class: 'form' },
    datalistPersonas('dl-personas'),
    campo('Cliente o proyecto', cliente),
    campo('¿Qué vendiste?', concepto),
    segmentos([['servicio', '🛠️ Servicio'], ['reventa', '📦 Reventa']], tipoVenta, x => { tipoVenta = x; }),
    campo('Total que cobras', total.nodo),
    campo('¿Cuánto te pagaron ya?', h('div', null, cobrado.nodo, rapidos)),
    h('div', { class: 'campo' }, h('span', { class: 'etiqueta' }, 'Lo que pagas por esta venta'), h('small', null, 'Material, traslados, impresión, pagos a otros… Se descuentan para saber cuánto te queda.'), listaCostos),
    resumen,
    h('div', { class: 'fila-controles' },
      segmentos(OPC_BOLSA, bolsa, x => { bolsa = x; }, 'mini'),
      segmentos(OPC_CUENTA, cuenta, x => { cuenta = x; }, 'mini')),
    h('div', { class: 'fila-controles' }, chipFecha(fecha, x => { fecha = x; }), chipFoto(foto)),
    campo('Nota', nota),
    h('div', { class: 'acciones' }, ed && h('button', { class: 'btn secundario peligro-texto', onClick: borrar }, 'Borrar'),
      h('button', { class: 'btn primario grande', onClick: alGuardar }, ed ? 'Guardar cambios' : 'Guardar venta')));
}

// ---------- Me deben (préstamo u otra cosa) ----------

function formDeuda(d, cerrar, opciones = {}) {
  const ed = !!d;
  let origen = d?.origen ?? (opciones.persona ? 'otro' : 'prestamo');
  const movPrestamo = d ? estado.movimientos.find(m => m.id === `${d.id}-p`) : null;
  let cuenta = movPrestamo?.cuenta ?? ajuste('ultimaCuenta', 'efectivo');
  let bolsa = d?.bolsa ?? opciones.bolsa ?? 'personal';
  let fecha = d?.fecha ?? hoy();
  const persona = h('input', { type: 'text', value: d?.persona ?? opciones.persona ?? '', placeholder: 'Nombre', list: 'dl-personas-d', maxlength: 60, autocapitalize: 'words' });
  const concepto = h('input', { type: 'text', value: d?.concepto ?? '', placeholder: opciones.persona ? 'Ej. La comida del viernes' : 'Ej. Le presté para la renta', maxlength: 80 });
  const monto = campoDinero(d ? aTextoMonto(d.montoC) : '');
  const bloqueCuenta = h('div', { class: 'campo' }, h('span', { class: 'etiqueta' }, '¿De dónde salió el dinero?'), segmentos(OPC_CUENTA, cuenta, x => { cuenta = x; }));
  const pintarOrigen = () => { bloqueCuenta.hidden = origen !== 'prestamo'; };

  async function alGuardar() {
    const montoC = aCentavos(monto.input.value);
    if (!persona.value.trim()) return aviso('Escribe quién te debe.');
    if (!(montoC > 0)) return aviso('Escribe cuánto te debe.');
    const deuda = { ...(d || {}), id: d?.id ?? uid(), persona: persona.value.trim(), concepto: concepto.value.trim(), montoC, fecha, origen, bolsa, creado: d?.creado ?? Date.now() };
    const ops = [{ tienda: 'deudas', poner: deuda }];
    if (origen === 'prestamo') ops.push({ tienda: 'movimientos', poner: movimientoPrestamo(deuda, cuenta) });
    else if (movPrestamo) ops.push({ tienda: 'movimientos', borrar: movPrestamo.id });
    const deshacer = await guardarConDeshacer(ops);
    cerrar();
    aviso(ed ? 'Cambios guardados' : `Anotado: ${deuda.persona} te debe ${fmt(montoC)}`, { accion: 'Deshacer', alAccion: deshacer });
  }

  pintarOrigen();
  const yaDebe = !ed && opciones.persona
    ? agruparPorPersona(estado.deudas, estado.movimientos).find(g => g.clave === clavePersona(opciones.persona))
    : null;
  return h('div', { class: 'form' },
    datalistPersonas('dl-personas-d'),
    campo('¿Quién te debe?', persona),
    yaDebe?.pendiente > 0 && h('p', { class: 'pendiente-nota' }, `${yaDebe.persona} ya te debe ${fmt(yaDebe.pendiente)}. Esto se suma a su total.`),
    campo('¿Cuánto?', monto.nodo),
    campo('¿Por qué?', concepto),
    segmentos([['prestamo', '🤝 Le presté dinero'], ['otro', '🧾 Me debe por otra cosa']], origen, x => { origen = x; pintarOrigen(); }),
    bloqueCuenta,
    h('div', { class: 'fila-controles' }, segmentos(OPC_BOLSA, bolsa, x => { bolsa = x; }, 'mini'), chipFecha(fecha, x => { fecha = x; })),
    h('p', { class: 'tenue' }, 'Para lo que te deben de una venta no uses esto: regístralo en «Venta» y pon cuánto te pagaron ya.'),
    h('div', { class: 'acciones' }, ed && h('button', { class: 'btn secundario peligro-texto', onClick: () => { cerrar(); borrarDeuda(d); } }, 'Borrar'),
      h('button', { class: 'btn primario grande', onClick: alGuardar }, ed ? 'Guardar cambios' : 'Anotar')));
}

async function borrarDeuda(d) {
  if (d.ventaId) {
    const v = estado.ventas.find(x => x.id === d.ventaId);
    if (v) return abrirCaptura('venta', v);
  }
  const relacionados = estado.movimientos.filter(m => m.deudaId === d.id);
  const ok = await confirmar(`¿Borrar lo que te debe ${d.persona}?`, relacionados.length ? `También se borran ${relacionados.length} movimiento(s) ligados (préstamo y pagos).` : null, { si: 'Borrar', peligro: true });
  if (!ok) return;
  const deshacer = await guardarConDeshacer([{ tienda: 'deudas', borrar: d.id }, ...relacionados.map(m => ({ tienda: 'movimientos', borrar: m.id }))]);
  aviso('Borrado', { accion: 'Deshacer', alAccion: deshacer });
}

/** Detalle de lo que alguien te debe, con sus pagos. */
export function abrirDeuda(id) {
  abrirHoja(cerrar => {
    const cont = h('div', { class: 'detalle-deuda' });
    const pintar = () => {
      const d = estado.deudas.find(x => x.id === id);
      if (!d) { cerrar(); return; }
      const e = estadoDeuda(d, estado.movimientos);
      const editar = () => {
        cerrar();
        if (d.ventaId) { const v = estado.ventas.find(x => x.id === d.ventaId); if (v) return abrirCaptura('venta', v); }
        abrirCaptura('deuda', d);
      };
      llenar(cont,
        barraHoja(d.persona, cerrar, h('button', { class: 'btn-texto', onClick: editar }, 'Editar')),
        h('div', { class: 'deuda-cabeza' },
          e.pagada ? h('p', { class: 'grande pos' }, '✅ Ya te pagó todo') : h('p', { class: 'grande' }, `Te debe ${fmt(e.pendiente)}`),
          h('p', { class: 'tenue' }, [d.concepto, d.origen === 'venta' ? 'Venta' : d.origen === 'prestamo' ? 'Préstamo' : null, `desde el ${fechaCorta(d.fecha)}`].filter(Boolean).join(' · ')),
          barraProgreso(d.montoC ? e.abonado / d.montoC : 1, 'var(--verde)'),
          h('p', { class: 'tenue' }, `Ha pagado ${fmt(e.abonado)} de ${fmt(d.montoC)}`)),
        !e.pagada && h('div', { class: 'acciones dobles' },
          h('button', { class: 'btn primario', onClick: () => abrirAbono(d, true) }, '✅ Ya me pagó todo'),
          h('button', { class: 'btn secundario', onClick: () => abrirAbono(d, false) }, 'Me dio una parte')),
        h('h3', { class: 'titulo-chico' }, 'Pagos recibidos'),
        e.abonos.length
          ? h('div', { class: 'lista' }, [...e.abonos].reverse().map(a => h('div', { class: 'fila-mov estatica' },
            h('span', { class: 'icono-cat', style: { background: '#29A36A22' } }, '💰'),
            h('span', { class: 'fila-texto' }, h('span', { class: 'fila-titulo' }, fechaAmigable(a.fecha)), h('span', { class: 'fila-sub' }, CUENTAS[a.cuenta]?.nombre)),
            h('span', { class: 'fila-monto pos' }, '+' + fmt(a.montoC)),
            h('button', { class: 'btn-icono', 'aria-label': 'Borrar pago', onClick: async () => { const deshacer = await guardarConDeshacer([{ tienda: 'movimientos', borrar: a.id }]); aviso('Pago borrado', { accion: 'Deshacer', alAccion: deshacer }); } }, '✕'))))
          : h('p', { class: 'tenue centro' }, 'Aún no te ha pagado nada.'),
        h('button', { class: 'btn-texto peligro-texto centro-bloque', onClick: () => { cerrar(); borrarDeuda(d); } }, d.ventaId ? 'Ver la venta' : 'Borrar'));
    };
    const quitar = alCambiar(() => { if (cont.isConnected) pintar(); else quitar(); });
    pintar();
    return cont;
  }, { completa: true });
}

// ---------- Me deben: todo lo de una persona ----------

function grupoPersona(clave) {
  const vista = ajuste('vista', 'todo');
  return agruparPorPersona(estado.deudas.filter(d => enVista(d.bolsa, vista)), estado.movimientos).find(g => g.clave === clave);
}

const ORIGEN = { venta: 'Venta', prestamo: 'Préstamo', otro: null };

/** Todo lo que te debe una persona: cada cosa por separado, su total y los pagos. */
export function abrirPersona(clave) {
  abrirHoja(cerrar => {
    const cont = h('div', { class: 'detalle-deuda' });
    const filaConcepto = ({ d, e }) => h('button', { class: `fila-mov ${e.pagada ? 'pagada' : ''}`, onClick: () => abrirDeuda(d.id) },
      h('span', { class: 'icono-cat', style: { background: e.pagada ? '#29A36A22' : '#2E86AB22' } }, e.pagada ? '✅' : d.origen === 'venta' ? '🏷️' : d.origen === 'prestamo' ? '🤝' : '🧾'),
      h('span', { class: 'fila-texto' },
        h('span', { class: 'fila-titulo' }, d.concepto || 'Sin concepto'),
        h('span', { class: 'fila-sub' }, [fechaCorta(d.fecha), ORIGEN[d.origen], !e.pagada && e.abonado > 0 ? `pagó ${fmt(e.abonado)} de ${fmt(d.montoC)}` : null].filter(Boolean).join(' · '))),
      h('span', { class: `fila-monto ${e.pagada ? 'tenue' : 'azul'}` }, fmt(e.pagada ? d.montoC : e.pendiente)));
    const pintar = () => {
      const g = grupoPersona(clave);
      if (!g) { cerrar(); return; }
      const pagadas = g.items.filter(x => x.e.pagada);
      const n = g.items.length;
      llenar(cont,
        barraHoja(g.persona, cerrar),
        h('div', { class: 'deuda-cabeza' },
          g.pendiente > 0 ? h('p', { class: 'grande' }, `Te debe ${fmt(g.pendiente)}`) : h('p', { class: 'grande pos' }, '✅ Ya te pagó todo'),
          h('p', { class: 'tenue' }, `${n} cosa${n === 1 ? '' : 's'} anotada${n === 1 ? '' : 's'} · ha pagado ${fmt(g.abonado)} de ${fmt(g.total)}`),
          barraProgreso(g.total ? g.abonado / g.total : 1, 'var(--verde)')),
        g.pendiente > 0 && h('div', { class: 'acciones dobles' },
          h('button', { class: 'btn primario', onClick: () => abrirAbonoPersona(clave, true) }, '✅ Ya me pagó todo'),
          h('button', { class: 'btn secundario', onClick: () => abrirAbonoPersona(clave, false) }, 'Me dio una parte')),
        h('button', { class: 'btn secundario ancho', onClick: () => abrirCaptura('deuda', null, { persona: g.persona, bolsa: g.items.at(-1).d.bolsa }) }, '＋ Me debe otra cosa'),
        h('h3', { class: 'titulo-chico' }, 'Lo que te debe'),
        g.pendientes.length ? h('div', { class: 'lista grupo' }, g.pendientes.map(filaConcepto)) : h('p', { class: 'tenue centro' }, 'Nada pendiente 🙌'),
        pagadas.length > 0 && h('details', { class: 'pagadas' }, h('summary', null, `Ya pagado (${pagadas.length})`), h('div', { class: 'lista grupo' }, pagadas.map(filaConcepto))));
    };
    const quitar = alCambiar(() => { if (cont.isConnected) pintar(); else quitar(); });
    pintar();
    return cont;
  }, { completa: true });
}

/** Pago de una persona que debe varias cosas: se abona primero a lo más antiguo. */
function abrirAbonoPersona(clave, completo) {
  const g = grupoPersona(clave);
  if (!g || g.pendiente <= 0) return;
  let cuenta = ajuste('ultimaCuenta', 'efectivo');
  let fecha = hoy();
  const monto = campoDinero(completo ? aTextoMonto(g.pendiente) : '');
  abrirHoja(cerrar => {
    async function alGuardar() {
      const montoC = aCentavos(monto.input.value);
      if (!(montoC > 0)) return aviso('Escribe cuánto te pagó.');
      if (montoC > g.pendiente) return aviso(`Te debe ${fmt(g.pendiente)}; no puede pagar más que eso.`);
      const ops = repartirPago(g.pendientes, montoC).map(x => ({ tienda: 'movimientos', poner: movimientoAbono(x.deuda, { id: uid(), montoC: x.montoC, cuenta, fecha }) }));
      const deshacer = await guardarConDeshacer(ops);
      cerrar();
      vibrar(20);
      aviso(montoC === g.pendiente ? `🎉 ${g.persona} ya te pagó todo` : `Pago de ${fmt(montoC)} registrado`, { accion: 'Deshacer', alAccion: deshacer });
    }
    return h('div', { class: 'form' },
      h('h2', { class: 'titulo-hoja' }, completo ? `${g.persona} te pagó todo` : `¿Cuánto te dio ${g.persona}?`),
      campo('Monto', monto.nodo, `Te debe en total: ${fmt(g.pendiente)}`),
      h('div', { class: 'campo' }, h('span', { class: 'etiqueta' }, '¿Dónde lo recibiste?'), segmentos(OPC_CUENTA, cuenta, x => { cuenta = x; })),
      h('div', { class: 'fila-controles' }, chipFecha(fecha, x => { fecha = x; })),
      !completo && g.pendientes.length > 1 && h('p', { class: 'tenue' }, 'Como te debe varias cosas, el pago se abona primero a la más antigua.'),
      h('div', { class: 'acciones' }, h('button', { class: 'btn primario grande', onClick: alGuardar }, 'Registrar pago')));
  });
}

function abrirAbono(d, completo) {
  const e = estadoDeuda(d, estado.movimientos);
  let cuenta = ajuste('ultimaCuenta', 'efectivo');
  let fecha = hoy();
  const monto = campoDinero(completo ? aTextoMonto(e.pendiente) : '');
  abrirHoja(cerrar => {
    async function alGuardar() {
      const montoC = aCentavos(monto.input.value);
      if (!(montoC > 0)) return aviso('Escribe cuánto te pagó.');
      if (montoC > e.pendiente) return aviso(`Te debe ${fmt(e.pendiente)}; no puede pagar más que eso.`);
      const deshacer = await guardarConDeshacer([{ tienda: 'movimientos', poner: movimientoAbono(d, { id: uid(), montoC, cuenta, fecha }) }]);
      cerrar();
      vibrar(20);
      aviso(montoC === e.pendiente ? `🎉 ${d.persona} ya te pagó todo` : `Pago de ${fmt(montoC)} registrado`, { accion: 'Deshacer', alAccion: deshacer });
    }
    return h('div', { class: 'form' },
      h('h2', { class: 'titulo-hoja' }, completo ? `${d.persona} te pagó todo` : `¿Cuánto te dio ${d.persona}?`),
      campo('Monto', monto.nodo, `Falta por pagar: ${fmt(e.pendiente)}`),
      h('div', { class: 'campo' }, h('span', { class: 'etiqueta' }, '¿Dónde lo recibiste?'), segmentos(OPC_CUENTA, cuenta, x => { cuenta = x; })),
      h('div', { class: 'fila-controles' }, chipFecha(fecha, x => { fecha = x; })),
      d.origen === 'prestamo' && h('p', { class: 'tenue' }, 'Como fue un préstamo, este dinero regresa a tu cuenta pero no cuenta como ingreso.'),
      h('div', { class: 'acciones' }, h('button', { class: 'btn primario grande', onClick: alGuardar }, 'Registrar pago')));
  });
}

// ---------- Mover dinero entre cuentas o bolsas ----------

function formMover(m, cerrar) {
  const ed = !!m;
  const de = { cuenta: m?.cuenta ?? 'banco', bolsa: m?.bolsa ?? 'personal' };
  const a = { cuenta: m?.cuentaDestino ?? 'efectivo', bolsa: m?.bolsaDestino ?? 'personal' };
  let fecha = m?.fecha ?? hoy();
  const monto = campoDinero(m ? aTextoMonto(m.montoC) : '');
  const nota = h('input', { type: 'text', value: m?.nota ?? '', placeholder: 'Opcional', maxlength: 120 });
  const disponible = h('small', { class: 'tenue' });
  const selDe = { b: null, c: null }, selA = { b: null, c: null };

  const pintarDisponible = () => {
    const s = saldos(estado.movimientos.filter(x => x.id !== m?.id));
    disponible.textContent = `Hay ${fmt(s[de.bolsa][de.cuenta])} en ${BOLSAS[de.bolsa].nombre} · ${CUENTAS[de.cuenta].nombre}`;
  };
  const fijar = (dc, db, ac, ab) => {
    Object.assign(de, { cuenta: dc, bolsa: db });
    Object.assign(a, { cuenta: ac, bolsa: ab });
    selDe.c.fijar(dc); selDe.b.fijar(db); selA.c.fijar(ac); selA.b.fijar(ab);
    pintarDisponible();
  };
  selDe.b = segmentos(OPC_BOLSA, de.bolsa, x => { de.bolsa = x; pintarDisponible(); }, 'mini');
  selDe.c = segmentos(OPC_CUENTA, de.cuenta, x => { de.cuenta = x; pintarDisponible(); }, 'mini');
  selA.b = segmentos(OPC_BOLSA, a.bolsa, x => { a.bolsa = x; }, 'mini');
  selA.c = segmentos(OPC_CUENTA, a.cuenta, x => { a.cuenta = x; }, 'mini');

  async function alGuardar() {
    const montoC = aCentavos(monto.input.value);
    if (!(montoC > 0)) return aviso('Escribe cuánto moviste.');
    if (de.cuenta === a.cuenta && de.bolsa === a.bolsa) return aviso('El origen y el destino son iguales.');
    const mov = {
      ...(m || {}), id: m?.id ?? uid(), tipo: 'transferencia', montoC, fecha, cuenta: de.cuenta, bolsa: de.bolsa,
      cuentaDestino: a.cuenta, bolsaDestino: a.bolsa, nota: nota.value.trim(), creado: m?.creado ?? Date.now(),
    };
    const deshacer = await guardarConDeshacer([{ tienda: 'movimientos', poner: mov }]);
    cerrar();
    aviso(ed ? 'Cambios guardados' : `Movidos ${fmt(montoC)}`, { accion: 'Deshacer', alAccion: deshacer });
  }
  async function borrar() {
    const deshacer = await guardarConDeshacer([{ tienda: 'movimientos', borrar: m.id }]);
    cerrar();
    aviso('Movimiento borrado', { accion: 'Deshacer', alAccion: deshacer });
  }

  pintarDisponible();
  return h('div', { class: 'form' },
    h('div', { class: 'rapidos envolver' },
      h('button', { type: 'button', class: 'chip', onClick: () => fijar('banco', de.bolsa, 'efectivo', de.bolsa) }, '🏧 Saqué del cajero'),
      h('button', { type: 'button', class: 'chip', onClick: () => fijar('efectivo', de.bolsa, 'banco', de.bolsa) }, '🏦 Deposité al banco'),
      h('button', { type: 'button', class: 'chip', onClick: () => fijar(de.cuenta, 'negocio', de.cuenta, 'personal') }, '💼→🙂 Me pagué del negocio'),
      h('button', { type: 'button', class: 'chip', onClick: () => fijar(de.cuenta, 'personal', de.cuenta, 'negocio') }, '🙂→💼 Le metí al negocio')),
    campo('¿Cuánto?', monto.nodo, disponible),
    h('div', { class: 'campo' }, h('span', { class: 'etiqueta' }, 'Sale de'), h('div', { class: 'fila-controles' }, selDe.b, selDe.c)),
    h('div', { class: 'flecha-mover' }, '↓'),
    h('div', { class: 'campo' }, h('span', { class: 'etiqueta' }, 'Llega a'), h('div', { class: 'fila-controles' }, selA.b, selA.c)),
    h('div', { class: 'fila-controles' }, chipFecha(fecha, x => { fecha = x; })),
    campo('Nota', nota),
    h('p', { class: 'tenue' }, 'Mover dinero no cuenta como gasto ni como ingreso.'),
    h('div', { class: 'acciones' }, ed && h('button', { class: 'btn secundario peligro-texto', onClick: borrar }, 'Borrar'),
      h('button', { class: 'btn primario grande', onClick: alGuardar }, ed ? 'Guardar cambios' : 'Mover')));
}

// ---------- Ajustes de saldo ----------

export function abrirAjusteSaldo() {
  let bolsa = 'personal', cuenta = 'efectivo';
  abrirHoja(cerrar => {
    const actual = h('p', { class: 'grande' });
    const real = campoDinero('');
    const pintar = () => { actual.textContent = fmt(saldos(estado.movimientos)[bolsa][cuenta]); };
    async function alGuardar() {
      const realC = aCentavos(real.input.value);
      if (Number.isNaN(realC)) return aviso('Escribe cuánto tienes de verdad.');
      const delta = realC - saldos(estado.movimientos)[bolsa][cuenta];
      if (delta === 0) { cerrar(); return aviso('Ya cuadra, no hubo cambios.'); }
      const mov = { id: uid(), tipo: 'ajuste', montoC: delta, fecha: hoy(), cuenta, bolsa, nota: 'Ajuste de saldo', creado: Date.now() };
      const deshacer = await guardarConDeshacer([{ tienda: 'movimientos', poner: mov }]);
      cerrar();
      aviso(`Saldo ajustado (${fmt(delta, { signo: true })})`, { accion: 'Deshacer', alAccion: deshacer });
    }
    pintar();
    return h('div', { class: 'form' },
      barraHoja('Ajustar un saldo', cerrar),
      h('p', { class: 'tenue' }, 'Si lo que tienes en la mano o en el banco no coincide con la app, escribe la cantidad real y la app hace el ajuste. No cuenta como gasto ni ingreso.'),
      h('div', { class: 'fila-controles' }, segmentos(OPC_BOLSA, bolsa, x => { bolsa = x; pintar(); }, 'mini'), segmentos(OPC_CUENTA, cuenta, x => { cuenta = x; pintar(); }, 'mini')),
      h('div', { class: 'campo' }, h('span', { class: 'etiqueta' }, 'La app dice que tienes'), actual),
      campo('¿Cuánto tienes de verdad?', real.nodo),
      h('div', { class: 'acciones' }, h('button', { class: 'btn primario grande', onClick: alGuardar }, 'Ajustar')));
  });
}

function abrirAjusteExistente(m) {
  abrirHoja(cerrar => h('div', { class: 'form' },
    barraHoja(m.tipo === 'ajuste' ? 'Ajuste de saldo' : 'Movimiento', cerrar),
    h('p', { class: 'grande' }, fmt(m.tipo === 'prestamo' ? -m.montoC : m.montoC, { signo: true })),
    h('p', { class: 'tenue' }, [m.nota, BOLSAS[m.bolsa]?.nombre, CUENTAS[m.cuenta]?.nombre, fechaAmigable(m.fecha)].filter(Boolean).join(' · ')),
    h('div', { class: 'acciones' }, h('button', {
      class: 'btn secundario peligro-texto',
      onClick: async () => { const deshacer = await guardarConDeshacer([{ tienda: 'movimientos', borrar: m.id }]); cerrar(); aviso('Borrado', { accion: 'Deshacer', alAccion: deshacer }); },
    }, 'Borrar'))));
}

const FORMULARIOS = { gasto: formRapido('gasto'), ingreso: formRapido('ingreso'), venta: formVenta, deuda: formDeuda, mover: formMover };
