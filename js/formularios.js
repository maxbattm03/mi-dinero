// Formularios de captura: gasto, ingreso, venta, deudas, mover, cambio de moneda, pagos y ajustes.
import { h, llenar, abrirHoja, barraHoja, aviso, confirmar, segmentos, campoDinero, campo, vibrar, interruptor } from './ui.js';
import { estado, guardarConDeshacer, ajuste, fijarAjuste, categoria, alCambiar } from './estado.js';
import { aCentavos, fmt, aTextoMonto, conMiles, hoy, uid, fechaAmigable, fechaCorta, diasEntre, sumarMesesAFecha } from './dinero.js';
import {
  BOLSAS, frecuencias, estadoTarjeta, movimientosDeVenta, deudaDeVenta, deudasDeCostos, pendientesDeVenta, estadoDeuda, movimientoAbono, movimientoPrestamo, saldos,
  agruparPorPersona, clavePersona, repartirPago, enVista, esYoDebo, estadoPlazos, FRECUENCIAS, partesIguales, dividirGasto, movimientosMSI, avanceMSI, CADA_MESES, siguienteFijo,
} from './calc.js';
import { MONEDAS, infoMoneda, monedaBase, esBase, simbolo, textoTasa } from './monedas.js';
import { tasaActual, listaTenencias, valuarDivisas } from './divisas.js';
import { tieneNegocio, usaDeudas, usaViajes, vistaActual, viajeActual, valuacion, monedasDisponibles, monedasDeCuentas } from './modulos.js';
import { prepararFoto, urlDeFoto } from './foto.js';
import { obtener } from './db.js';
import { barraProgreso } from './graficas.js';
import { cuentasDe, cuentaInicial, selectorCuenta, nombreCuenta, infoCuenta } from './cuentas.js';

const TITULOS_EDITAR = { gasto: 'Editar gasto', ingreso: 'Editar ingreso', venta: 'Editar venta', deuda: 'Editar deuda', mover: 'Editar movimiento', cambio: 'Editar cambio' };
const OPC_BOLSA = [['personal', '🙂 Personal'], ['negocio', '💼 Negocio']];
const SIN_CREDITO = { tipos: ['efectivo', 'debito'] };
/** La única cuenta de ese tipo en la bolsa (si hay varias, ninguna: se pregunta). */
const unica = (bolsa, tipo) => { const l = cuentasDe(bolsa, { tipos: [tipo] }); return l.length === 1 ? l[0].cuenta : null; };

function tiposCaptura() {
  return [['gasto', 'Gasto'], ['ingreso', 'Ingreso'], tieneNegocio() && ['venta', 'Venta'], usaDeudas() && ['deuda', 'Deuda'],
    ['mover', 'Mover'], (usaViajes() || monedasDeCuentas().length > 0) && ['cambio', 'Cambio']].filter(Boolean);
}

/** Selector Personal/Negocio; sin negocio no aparece y todo va a Personal. */
const selBolsa = (valor, alCambiarBolsa, clase = 'mini') => (tieneNegocio() ? segmentos(OPC_BOLSA, valor, alCambiarBolsa, clase) : null);
const bolsaInicial = b => (tieneNegocio() ? b : 'personal');

/** Lista de monedas: la principal, las sugeridas y luego todas. valor '' = principal. */
export function selectMoneda(valor, alCambiarMoneda, sugeridas = [], clase = 'chip select-moneda') {
  const base = monedaBase();
  const opt = c => h('option', { value: c === base ? '' : c, selected: (valor || base) === c }, `${infoMoneda(c).bandera} ${c}`);
  const sug = [...new Set(sugeridas.filter(c => c && c !== base))];
  const resto = MONEDAS.map(x => x[0]).filter(c => c !== base && !sug.includes(c));
  return h('select', { class: clase, 'aria-label': 'Moneda', onChange: e => alCambiarMoneda(e.target.value) },
    opt(base), ...sug.map(opt), h('optgroup', { label: 'Otras monedas' }, resto.map(c => h('option', { value: c, selected: valor === c }, `${infoMoneda(c).bandera} ${c} · ${infoMoneda(c).nombre}`))));
}

// ---------- Piezas compartidas ----------

const etiquetaFecha = f => {
  const d = diasEntre(f, hoy());
  return d === 0 ? 'Hoy' : d === 1 ? 'Ayer' : fechaCorta(f);
};

export function chipFecha(valor, alCambiarFecha, icono = '📅 ') {
  const etiqueta = h('span', null, etiquetaFecha(valor));
  const input = h('input', {
    type: 'date', value: valor, 'aria-label': 'Fecha',
    onChange: e => { if (e.target.value) { alCambiarFecha(e.target.value); etiqueta.textContent = etiquetaFecha(e.target.value); } },
  });
  return h('label', { class: 'chip chip-fecha' }, icono, etiqueta, input);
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
const nombresJuntos = l => (l.length <= 1 ? l.join('') : `${l.slice(0, -1).join(', ')} y ${l.at(-1)}`);

// ---------- Hoja de captura ----------

export function abrirCaptura(tipo = 'gasto', existente = null, opciones = {}) {
  abrirHoja(cerrar => {
    const cuerpo = h('div', { class: 'captura-cuerpo' });
    const cont = h('div', { class: 'captura' });
    const pintar = t => { cont.dataset.tipo = t; cuerpo.replaceChildren(FORMULARIOS[t](existente, cerrar, t === tipo ? opciones : {})); };
    const tipos = tiposCaptura();
    llenar(cont,
      h('div', { class: 'barra-hoja' },
        h('button', { class: 'btn-texto', onClick: cerrar }, 'Cerrar'),
        h('h2', null, existente ? TITULOS_EDITAR[tipo] : opciones.titulo ?? 'Registrar'),
        h('span', { class: 'espacio-btn' })),
      !existente && !opciones.fijo && segmentos(tipos.some(x => x[0] === tipo) ? tipos : [...tipos, [tipo, tipo]], tipo, pintar, 'tipos'),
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
  if (m.msi) {
    const compra = m.tipo === 'compra-msi' ? m : estado.movimientos.find(x => x.id === m.msi.id);
    if (compra) return abrirCompraMSI(compra);
  }
  if (m.tipo === 'cambio') return abrirCaptura('cambio', m);
  if (m.tipo === 'transferencia') return abrirCaptura('mover', m);
  if (m.inversionId) return import('./inversiones.js').then(x => (estado.inversiones.some(i => i.id === m.inversionId) ? x.abrirInversion(m.inversionId) : abrirAjusteExistente(m)));
  if (m.tipo === 'ajuste') return abrirAjusteExistente(m);
  if (m.tipo === 'gasto' || m.tipo === 'ingreso') return abrirCaptura(m.tipo, m);
  return abrirAjusteExistente(m);
}

// ---------- Compra a meses sin intereses ----------
export function abrirCompraMSI(compra) {
  abrirHoja(cerrar => {
    const cont = h('div', { class: 'detalle-deuda' });
    const pintar = () => {
      const c = estado.movimientos.find(x => x.id === compra.id);
      if (c?.tipo !== 'compra-msi') return cerrar(); // la borraste o la pasaste a contado
      const a = avanceMSI(c);
      const cat = categoria(c.categoriaId);
      llenar(cont,
        barraHoja(`${cat?.icono ?? '💳'} ${c.nota || cat?.nombre || 'Compra a meses'}`, cerrar,
          h('button', { class: 'btn-texto', onClick: () => abrirCaptura('gasto', c) }, 'Editar')),
        h('div', { class: 'deuda-cabeza' },
          h('p', { class: 'grande' }, `${fmt(c.montoC)} a ${a.meses} meses`),
          barraProgreso(a.cobradas / a.meses, 'var(--azul)'),
          h('p', { class: 'tenue' }, `${a.cobradas} de ${a.meses} mensualidades de ${fmt(a.mensualidad)} · faltan ${fmt(a.falta)}`),
          h('p', { class: 'tenue' }, `${nombreCuenta(c.bolsa, c.cuenta)} · compra del ${fechaCorta(c.fecha)}`)),
        h('div', { class: 'lista grupo' }, a.cuotas.map(q => h('div', { class: 'fila-mov estatica' },
          h('span', { class: 'icono-cat' }, q.fecha <= hoy() ? '✅' : '🗓️'),
          h('span', { class: 'fila-texto' }, h('span', { class: 'fila-titulo' }, `Mensualidad ${q.n} de ${a.meses}`), h('span', { class: 'fila-sub' }, fechaCorta(q.fecha))),
          h('span', { class: 'fila-monto neg' }, fmt(q.montoC))))));
    };
    const quitar = alCambiar(() => { if (cont.isConnected) pintar(); else quitar(); });
    pintar();
    return cont;
  }, { completa: true });
}

// ---------- Gasto / ingreso (teclado numérico, 3 toques) ----------

/** Monedas que se ofrecen al capturar (principal + viaje + las que tienes + la del movimiento). */
const sugeridas = (extra = []) => monedasDisponibles(extra);

// Al guardar un gasto nuevo: ¿lo pagaste solo por ti o alguien te debe una parte? Devuelve 'mio', 'dividir' o null (lo cerraste).
function preguntarSiEsTuyo(montoTexto) {
  return new Promise(resolver => {
    let r = null;
    abrirHoja(cerrar => h('div', { class: 'confirmar' },
      h('h2', null, '¿Es todo tuyo?'),
      h('p', null, `¿Los ${montoTexto} fueron solo para ti, o pagaste también lo de alguien más?`),
      h('button', { class: 'btn primario', onClick: () => { r = 'mio'; cerrar(); } }, 'Sí, todo mío'),
      h('button', { class: 'btn secundario', onClick: () => { r = 'dividir'; cerrar(); } }, 'No, alguien me debe una parte')),
    { alCerrar: () => resolver(r) });
  });
}

function formRapido(tipo) {
  return (existente, cerrar, opciones = {}) => {
    const ed = !!existente;
    // Gastos fijos: `plantilla` = crear o editar el fijo (no registra nada); `recurrente` = registrar la vez que toca.
    const plantilla = tipo === 'gasto' ? opciones.plantilla ?? null : null;
    const recurrente = tipo === 'gasto' ? opciones.recurrente ?? null : null;
    const fijoBase = plantilla?.id ? plantilla : recurrente;
    const conFijo = !!(plantilla || recurrente);
    let cadaMeses = plantilla ? plantilla.cadaMeses || 1 : 0;
    let reemplazarMonto = !!fijoBase; // la primera tecla reemplaza el monto de siempre (la luz cambia cada vez)
    const conTarjeta = !!(existente?.original && esBase(existente.moneda));
    let moneda = ed ? (conTarjeta ? existente.original.moneda : existente.moneda || '') : conFijo ? '' : opciones.moneda ?? '';
    const viaje = conFijo ? null : viajeActual();
    if (!ed && opciones.moneda === undefined && viaje && tipo === 'gasto') {
      const ult = ajuste('ultimaMonedaViaje', '');
      moneda = (viaje.monedas || []).includes(ult) ? ult : viaje.monedas?.[0] ?? '';
    }
    let texto = ed ? aTextoMonto(conTarjeta ? existente.original.montoC : existente.montoC) : fijoBase ? aTextoMonto(fijoBase.montoC) : '';
    let bolsa = bolsaInicial(existente?.bolsa ?? fijoBase?.bolsa ?? opciones.bolsa ?? ajuste('ultimaBolsa', 'personal'));
    let cuenta = ed ? existente.cuenta : fijoBase?.cuenta && cuentasDe(bolsa).some(c => c.cuenta === fijoBase.cuenta) ? fijoBase.cuenta : cuentaInicial(bolsa);
    // En moneda extranjera: 'div:<cuenta>' = pagas con la divisa que tienes ahí; 'tar:<cuenta>' = te cobran en moneda principal a esa cuenta.
    let pago = conTarjeta ? `tar:${existente.cuenta}` : ed && !esBase(existente.moneda) ? `div:${existente.cuenta}` : null;
    const esTarjeta = () => !!pago?.startsWith('tar:');
    let fecha = existente?.fecha ?? fijoBase?.proxima ?? hoy();
    let categoriaId = existente?.categoriaId ?? fijoBase?.categoriaId ?? null;
    let viajeId = ed ? existente.viajeId ?? null : opciones.viajeId ?? (tipo === 'gasto' ? viaje?.id ?? null : null);
    const viajeDe = () => estado.viajes.find(v => v.id === viajeId) ?? viaje;
    const division = fijoBase?.division?.personas?.length ? structuredClone(fijoBase.division) : { personas: [], modo: 'iguales', montos: {} };
    // Meses sin intereses: solo gastos en moneda principal con tarjeta de crédito. 0 = de contado.
    let msi = ed && existente.tipo === 'compra-msi' ? existente.msi.meses : 0;
    const foto = { id: existente?.fotoId ?? null, nueva: null, quitada: false };

    const monto = h('div', { class: `monto-grande ${tipo}`, 'aria-live': 'polite' });
    const guardarBtn = h('button', { class: 'btn primario grande', onClick: alGuardar }, ed ? 'Guardar cambios' : plantilla ? (plantilla.id ? 'Guardar' : 'Guardar gasto fijo') : `Guardar ${tipo}`);
    const nota = h('input', { type: 'text', class: 'nota', placeholder: plantilla ? 'Nombre: renta, Spotify, luz… (opcional)' : tipo === 'gasto' ? 'Nota: ¿en qué fue? (opcional)' : 'Nota: ¿de qué fue? (opcional)', value: existente?.nota ?? fijoBase?.nombre ?? '', maxlength: 120, enterkeyhint: 'done' });
    nota.hidden = !nota.value && !plantilla;
    const chipNota = h('button', { type: 'button', class: 'chip', hidden: !nota.hidden, onClick: () => { nota.hidden = false; chipNota.hidden = true; nota.focus(); } }, '📝 Nota');
    const grid = h('div', { class: 'cats' });
    const lineaDivisa = h('div', { class: 'linea-divisa' });
    const cobrado = campoDinero(conTarjeta && !existente.estimado ? aTextoMonto(existente.montoC) : '', { onInput: () => pintarMonto() });
    const tasaManual = campoDinero(existente?.tasa ? String(existente.tasa) : '', { onInput: () => pintarMonto() });
    const filaDivisa = h('div', { class: 'chips' });
    const txtLinea = h('small', { class: 'tenue' });
    let claveLinea = '';

    const tasa = () => tasaActual(valuacion(), moneda);
    const extranjera = () => !esBase(moneda);
    const esCredito = () => tipo === 'gasto' && !extranjera() && !!cuenta && infoCuenta(bolsa, cuenta).tipo === 'credito';
    const aMeses = () => msi > 1 && esCredito() && !division.personas.length && !conFijo && !cadaMeses;

    function pintarMonto() {
      monto.textContent = simbolo(moneda || undefined) + conMiles(texto || '0');
      const c = aCentavos(texto || '0');
      guardarBtn.disabled = !(c > 0 && categoriaId && cuentaElegida());
      // Equivalencia en moneda principal y, si hace falta, el cobro de la tarjeta o el tipo de cambio.
      // La estructura solo se rehace si cambia el caso; así los campos no pierden el cursor al escribir.
      if (!extranjera()) {
        claveLinea = '';
        llenar(lineaDivisa, aMeses() && c > 0 && h('small', { class: 'tenue' }, `${msi} mensualidades de ${fmt(partesIguales(c, msi)[0])} · cada mes cuenta como gasto`),
          cadaMeses > 0 && h('small', { class: 'tenue' }, plantilla ? `${CADA_MESES[cadaMeses]}, el día ${Number(fecha.slice(8, 10))}, desde el ${fechaCorta(fecha)}. La app te lo recuerda en Inicio.`
            : `${CADA_MESES[cadaMeses]}: la app te lo recordará en Inicio.`),
          recurrente && h('small', { class: 'tenue' }, `Gasto fijo que tocaba el ${fechaCorta(recurrente.proxima)}. Si cambió el monto, escríbelo.`));
        return;
      }
      const t = tasa();
      const manual = aCentavos(tasaManual.input.value) / 100;
      const usar = t || (manual > 0 ? manual : 0);
      const equiv = usar && c > 0 ? `≈ ${fmt(Math.round(c * usar))}` : '';
      const clave = `${esTarjeta()}|${t > 0}|${moneda}`;
      if (clave !== claveLinea) {
        claveLinea = clave;
        if (esTarjeta()) llenar(lineaDivisa, h('label', { class: 'tasa-manual' }, h('small', null, `Te cobraron (${monedaBase()})`), cobrado.nodo), txtLinea,
          !t && h('label', { class: 'tasa-manual', id: 'tasa-tarjeta' }, h('small', { class: 'tenue' }, `O a cuánto está: 1 ${moneda} =`), tasaManual.nodo));
        else llenar(lineaDivisa, t ? txtLinea : h('label', { class: 'tasa-manual' }, h('small', { class: 'tenue' }, `Sin cambio registrado. 1 ${moneda} =`), tasaManual.nodo), !t && txtLinea);
      }
      if (esTarjeta()) {
        const real = aCentavos(cobrado.input.value) > 0;
        txtLinea.textContent = real ? '' : usar ? `Si aún no lo sabes, se estima ${equiv}; luego lo corriges.` : '';
        const filaTasa = lineaDivisa.querySelector('#tasa-tarjeta');
        if (filaTasa) filaTasa.hidden = real;
      } else {
        txtLinea.textContent = t ? `${equiv} · ${textoTasa(moneda, t)} (lo que te costó)` : equiv;
      }
      txtLinea.hidden = !txtLinea.textContent;
    }
    function pintarCats() {
      const frec = frecuencias(estado.movimientos);
      const lista = estado.categorias
        .filter(c => c.tipo === tipo && !c.archivada && c.id !== 'tipo-cambio' && (c.bolsa === 'ambas' || c.bolsa === bolsa))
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
    function pintarFilaDivisa() {
      const muestraMoneda = usaViajes() || extranjera() || monedasDeCuentas(bolsa).length > 0;
      const v = viajeId ? viajeDe() : viaje;
      llenar(filaDivisa,
        nodoBolsa,
        nodoFecha,
        muestraMoneda && !conFijo && selectMoneda(moneda, x => { moneda = x; if (x && !esBase(x) && tipo === 'gasto') fijarAjuste('ultimaMonedaViaje', x); pintarFilaDivisa(); pintarCuenta(); pintarMonto(); }, sugeridas([moneda])),
        v && h('button', { type: 'button', class: `chip chip-viaje ${viajeId ? 'activo-chip' : ''}`, onClick: () => { viajeId = viajeId ? null : v.id; pintarFilaDivisa(); } },
          viajeId ? `${v.emoji || '✈️'} ${v.nombre}` : `${v.emoji || '✈️'} Fuera del viaje`),
        tipo === 'gasto' && !ed && !recurrente && !aMeses() && !extranjera() && h('button', { type: 'button', class: `chip ${cadaMeses ? 'activo-chip' : ''}`, onClick: abrirRepetir },
          cadaMeses ? `🔁 ${CADA_MESES[cadaMeses]}` : '🔁 Se repite'),
        esCredito() && !division.personas.length && !conFijo && !cadaMeses && h('button', { type: 'button', class: `chip ${aMeses() ? 'activo-chip' : ''}`, onClick: abrirMeses },
          aMeses() ? `📆 ${msi} MSI` : '📆 A meses'),
        tipo === 'gasto' && !ed && usaDeudas() && !aMeses() && h('button', { type: 'button', class: `chip ${division.personas.length ? 'activo-chip' : ''}`, onClick: abrirDivision },
          division.personas.length ? `➗ Con ${division.personas.length}` : '➗ Dividir'),
        nodoFoto,
        chipNota);
    }
    // ---- ¿De qué cuenta sale? (o a cuál entra). Max pidió que siempre pregunte, salvo que se active «recordar». ----
    function opcionesPago() {
      const tienen = new Set(listaTenencias(valuacion()).filter(x => x.moneda === moneda && x.bolsa === bolsa).map(x => x.cuenta));
      const lista = cuentasDe(bolsa, { incluir: pago?.slice(4) });
      const conDivisa = lista.filter(c => c.tipo === 'efectivo' || tienen.has(c.cuenta) || c.monedas?.includes(moneda) || pago === `div:${c.cuenta}`)
        .map(c => ({ valor: `div:${c.cuenta}`, etiqueta: `${c.icono} ${c.nombre} ${moneda}` }));
      const conCargo = tipo === 'gasto' ? lista.filter(c => c.tipo !== 'efectivo').map(c => ({ valor: `tar:${c.cuenta}`, etiqueta: `💳 ${c.nombre} en ${monedaBase()}` })) : [];
      return [...conDivisa, ...conCargo];
    }
    function pagoInicial(ops) {
      if (ops.length === 1) return ops[0].valor;
      const ult = ajuste('ultimoPagoDivisa', null);
      return ajuste('recordarCuenta', false) && ops.some(o => o.valor === ult) ? ult : null;
    }
    const cuentaElegida = () => (extranjera() ? !!pago : !!cuenta);
    const selCuenta = selectorCuenta(bolsa, cuenta, v => { if (extranjera()) pago = v; else cuenta = v; vibrar(); pintarFilaDivisa(); pintarMonto(); },
      { etiqueta: tipo === 'gasto' ? 'Sale de' : 'Entra a' });
    function pintarCuenta() {
      if (extranjera()) {
        const ops = opcionesPago();
        // Si ya elegiste una cuenta que maneja esta moneda (p. ej. Revolut con euros), se queda esa.
        if (!ops.some(o => o.valor === pago) && cuenta && ops.some(o => o.valor === `div:${cuenta}`)) pago = `div:${cuenta}`;
        if (!ops.some(o => o.valor === pago)) pago = pagoInicial(ops);
        selCuenta.cambiarOpciones(ops, pago);
      } else {
        if (pago) { cuenta = pago.slice(4); pago = null; } // al regresar a la moneda principal, la misma cuenta
        if (cuenta && !cuentasDe(bolsa, { incluir: ed ? existente.cuenta : null }).some(c => c.cuenta === cuenta)) cuenta = cuentaInicial(bolsa);
        selCuenta.cambiarOpciones(null, cuenta);
      }
    }
    const nodoBolsa = selBolsa(bolsa, v => {
      bolsa = v; cuenta = cuentaInicial(bolsa); pago = null;
      selCuenta.cambiarBolsa(bolsa, cuenta); pintarFilaDivisa(); pintarCuenta(); pintarCats(); pintarMonto();
    });
    const nodoFecha = chipFecha(fecha, v => { fecha = v; pintarMonto(); });
    const nodoFoto = chipFoto(foto);
    function abrirRepetir() {
      abrirHoja(cerrarR => h('div', { class: 'form' },
        barraHoja('¿Cada cuánto se repite?', cerrarR),
        h('p', { class: 'tenue' }, 'Renta, Spotify, celular, gym, la luz… Cuando toque, la app te lo propone en Inicio y tú lo confirmas o corriges el monto.'),
        h('div', { class: 'lista grupo' }, [...(plantilla ? [] : [0]), 1, 2, 3, 6, 12].map(n => h('button', {
          class: `fila-mov ${n === cadaMeses ? 'sel-fila' : ''}`,
          onClick: () => { cadaMeses = n; cerrarR(); pintarFilaDivisa(); pintarMonto(); },
        }, h('span', { class: 'fila-texto' }, h('span', { class: 'fila-titulo' }, n ? CADA_MESES[n] : 'No se repite'),
          n === 2 && h('span', { class: 'fila-sub' }, 'Como la luz (CFE)')))))));
    }
    function abrirMeses() {
      abrirHoja(cerrarM => {
        const total = aCentavos(texto || '0') || 0;
        return h('div', { class: 'form' },
          barraHoja('¿A cuántos meses?', cerrarM),
          h('p', { class: 'tenue' }, 'Meses sin intereses: la tarjeta queda debiendo el total, pero cada mes solo te cobra la mensualidad y solo esa cuenta como gasto de ese mes.'),
          h('div', { class: 'lista grupo' }, [0, 3, 6, 9, 12, 18, 24].map(n => h('button', {
            class: `fila-mov ${n === msi || (!n && msi < 2) ? 'sel-fila' : ''}`,
            onClick: () => { msi = n; cerrarM(); pintarFilaDivisa(); pintarMonto(); },
          }, h('span', { class: 'fila-texto' }, h('span', { class: 'fila-titulo' }, n ? `${n} meses` : 'De contado (un solo pago)')),
          n > 0 && total > 0 && h('span', { class: 'fila-monto' }, `${fmt(partesIguales(total, n)[0])} al mes`)))));
      });
    }
    // guardarAlListo: viene de la pregunta «¿Es todo tuyo?»; al tocar «Listo» con alguien anotado, se guarda el gasto.
    function abrirDivision(guardarAlListo) {
      const alListo = () => { pintarFilaDivisa(); if (guardarAlListo === true && division.personas.length) alGuardar(); };
      abrirHoja(cerrarD => {
        const cont = h('div', { class: 'form' });
        const nuevo = h('input', { type: 'text', placeholder: 'Nombre', list: 'dl-personas-div', maxlength: 40, autocapitalize: 'words', enterkeyhint: 'done' });
        const agregar = () => {
          const p = nuevo.value.trim();
          if (!p || division.personas.some(x => clavePersona(x) === clavePersona(p))) { nuevo.value = ''; return; }
          division.personas.push(p); nuevo.value = ''; pintar(); nuevo.focus();
        };
        nuevo.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); agregar(); } });
        const pintar = () => {
          const total = aCentavos(texto || '0') || 0;
          const n = division.personas.length;
          const iguales = partesIguales(total, n + 1);
          const otros = division.modo === 'iguales' ? iguales.slice(1) : division.personas.map(p => aCentavos(division.montos[p] || '0') || 0);
          const mia = total - otros.reduce((t, x) => t + x, 0);
          llenar(cont,
            barraHoja('Dividir el gasto', cerrarD, h('button', { class: 'btn-texto', onClick: () => { cerrarD(); alListo(); } }, guardarAlListo === true && n > 0 ? 'Guardar' : 'Listo')),
            guardarAlListo === true && n === 0 && h('p', { class: 'tenue' }, '¿Quién te debe una parte? Escribe su nombre y toca «＋ Agregar».'),
            h('p', { class: 'tenue' }, `Total: ${fmt(total, { moneda })}. Tú pagaste todo; lo de cada quien se anota en «Me deben».`),
            datalistPersonas('dl-personas-div'),
            h('div', { class: 'fila-controles' }, nuevo, h('button', { type: 'button', class: 'btn chico', onClick: agregar }, '＋ Agregar')),
            n > 0 && segmentos([['iguales', 'Partes iguales'], ['montos', 'Cada quien su monto']], division.modo, x => { division.modo = x; pintar(); }),
            n > 0 && h('div', { class: 'lista grupo' }, division.personas.map((p, i) => h('div', { class: 'fila-mov estatica' },
              h('span', { class: 'icono-cat avatar' }, (p[0] || '?').toLocaleUpperCase('es-MX')),
              h('span', { class: 'fila-texto' }, h('span', { class: 'fila-titulo' }, p)),
              division.modo === 'iguales' ? h('span', { class: 'fila-monto azul' }, fmt(otros[i], { moneda }))
                : campoDinero(division.montos[p] ?? '', { onChange: e => { division.montos[p] = e.target.value; pintar(); } }, moneda).nodo,
              h('button', { class: 'btn-icono', 'aria-label': `Quitar a ${p}`, onClick: () => { division.personas.splice(i, 1); delete division.montos[p]; pintar(); } }, '✕')))),
            n > 0 && h('div', { class: 'resumen-venta' }, fila('Tu parte (tu gasto)', fmt(mia, { moneda }), `fuerte ${mia >= 0 ? '' : 'neg'}`),
              fila('Te deben', fmt(total - mia, { moneda }), 'azul')),
            n > 0 && mia < 0 && h('p', { class: 'pendiente-nota error' }, 'Las partes suman más que el total.'),
            n > 0 && h('button', { class: 'btn-texto peligro-texto centro-bloque', onClick: () => { division.personas = []; division.montos = {}; cerrarD(); pintarFilaDivisa(); } }, 'No dividir'));
        };
        pintar();
        setTimeout(() => nuevo.focus(), 300);
        return cont;
      }, { completa: true, alCerrar: pintarFilaDivisa });
    }
    function teclear(t) {
      vibrar(5);
      if (reemplazarMonto) { reemplazarMonto = false; if (t !== '⌫') texto = ''; }
      if (t === '⌫') texto = texto.slice(0, -1);
      else if (t === '.') { if (!texto.includes('.')) texto = (texto || '0') + '.'; }
      else {
        const [e, d] = texto.split('.');
        if (d !== undefined) { if (d.length < 2) texto += t; }
        else if (e.length < 9) texto = texto === '0' ? t : texto + t;
      }
      pintarMonto();
    }
    let preguntado = conFijo; // «¿Es todo tuyo?» se pregunta una sola vez por gasto (en los fijos, la división ya viene puesta)
    async function alGuardar() {
      const montoC = aCentavos(texto || '0');
      if (!(montoC > 0)) return aviso('Escribe el monto.');
      if (!categoriaId) return aviso('Elige una categoría.');
      if (!cuentaElegida()) return aviso(tipo === 'gasto' ? '¿De qué cuenta salió?' : '¿A qué cuenta entró?');
      if (plantilla) return guardarPlantilla(montoC);
      const { moneda: _m, original: _o, estimado: _e, tasa: _t, viajeId: _v, ...previo } = existente || {};
      const m = { ...previo, id: existente?.id ?? uid(), tipo, fecha, categoriaId, bolsa, nota: nota.value.trim(), creado: existente?.creado ?? Date.now() };
      if (viajeId) m.viajeId = viajeId;
      let t = 0;
      if (!extranjera()) {
        Object.assign(m, { montoC, cuenta });
      } else {
        t = tasa() || aCentavos(tasaManual.input.value) / 100 || 0;
        if (esTarjeta()) {
          const real = aCentavos(cobrado.input.value);
          const cargo = pago.slice(4);
          if (real > 0) Object.assign(m, { montoC: real, cuenta: cargo, original: { moneda, montoC } });
          else if (t > 0) Object.assign(m, { montoC: Math.round(montoC * t), cuenta: cargo, original: { moneda, montoC }, estimado: true });
          else return aviso('Escribe cuánto te cobró el banco o a cuánto está la moneda.');
        } else {
          if (!t) return aviso(`Escribe a cuánto está el ${moneda}.`);
          Object.assign(m, { moneda, montoC, cuenta: pago.slice(4) });
          if (!tasa()) m.tasa = t;
        }
      }
      if (!ed && tipo === 'gasto' && usaDeudas() && !division.personas.length && !aMeses() && !preguntado) {
        guardarBtn.disabled = true; // evita abrir la pregunta dos veces con doble toque
        const r = await preguntarSiEsTuyo(fmt(montoC, { moneda }));
        guardarBtn.disabled = false;
        if (!r) return;
        preguntado = true;
        if (r === 'dividir') return abrirDivision(true);
      }
      guardarBtn.disabled = true;
      const { fotoId, ops } = opsFoto(foto);
      m.fotoId = fotoId;
      let msj = ed ? 'Cambios guardados' : `${tipo === 'gasto' ? 'Gasto' : 'Ingreso'} de ${fmt(montoC, { moneda })} guardado`;
      // Al editar una compra a meses se rehacen sus mensualidades.
      const cuotasViejas = ed && existente.tipo === 'compra-msi' ? estado.movimientos.filter(x => x.msi?.id === existente.id && x.tipo === 'gasto') : [];
      delete m.msi;
      if (aMeses()) {
        const compra = { ...m, tipo: 'compra-msi', msi: { meses: msi } };
        delete compra.divididoCon;
        const cuotas = movimientosMSI(compra);
        const nuevas = new Set(cuotas.map(x => x.id));
        for (const x of cuotasViejas) if (!nuevas.has(x.id)) ops.push({ tienda: 'movimientos', borrar: x.id });
        ops.push({ tienda: 'movimientos', poner: compra }, ...cuotas.map(x => ({ tienda: 'movimientos', poner: x })));
        if (!ed) msj = `Compra a ${msi} meses: ${fmt(cuotas[0].montoC)} al mes`;
      } else if (cuotasViejas.length) {
        for (const x of cuotasViejas) ops.push({ tienda: 'movimientos', borrar: x.id });
        ops.push({ tienda: 'movimientos', poner: m });
      } else if (!ed && division.personas.length) {
        const amigos = division.personas.map((p, i) => ({
          persona: p, montoC: division.modo === 'iguales' ? partesIguales(montoC, division.personas.length + 1)[i + 1] : aCentavos(division.montos[p] || '0') || 0,
        })).filter(a => a.montoC > 0);
        if (amigos.reduce((s, a) => s + a.montoC, 0) > montoC) { guardarBtn.disabled = false; return aviso('Las partes suman más que el total.'); }
        const r = dividirGasto(m, amigos, t);
        for (const x of r.movs) ops.push({ tienda: 'movimientos', poner: x });
        for (const d of r.deudas) ops.push({ tienda: 'deudas', poner: d });
        msj = `Gasto dividido: ${nombresJuntos(amigos.map(a => a.persona))} te ${amigos.length === 1 ? 'debe' : 'deben'} ${fmt(r.deudas.reduce((s, d) => s + d.montoC, 0))}`;
      } else {
        ops.push({ tienda: 'movimientos', poner: m });
      }
      const divisionFijo = () => (division.personas.length ? structuredClone(division) : null);
      if (recurrente) {
        // Se registró la vez que tocaba: el fijo pasa a la siguiente fecha y recuerda el último monto.
        const actual = estado.fijos.find(f => f.id === recurrente.id) ?? recurrente;
        const sig = siguienteFijo(actual);
        ops.push({ tienda: 'fijos', poner: { ...actual, montoC, cuenta, division: divisionFijo(), proxima: sig } });
        msj += ` · el siguiente: ${fechaCorta(sig)}`;
      } else if (!ed && cadaMeses && !extranjera()) {
        const f = { id: uid(), nombre: nota.value.trim(), montoC, categoriaId, bolsa, cuenta, cadaMeses, dia: Number(fecha.slice(8, 10)), division: divisionFijo(), pausado: false, creado: Date.now() };
        f.proxima = siguienteFijo(f, fecha);
        ops.push({ tienda: 'fijos', poner: f });
        msj += ` · se repite ${CADA_MESES[cadaMeses].toLowerCase()}`;
      }
      const deshacer = await guardarConDeshacer(ops);
      fijarAjuste('ultimaBolsa', bolsa);
      if (!extranjera()) fijarAjuste('ultimaCuenta', cuenta);
      else fijarAjuste('ultimoPagoDivisa', pago);
      cerrar();
      vibrar(15);
      aviso(msj, { accion: 'Deshacer', alAccion: deshacer });
    }
    async function guardarPlantilla(montoC) {
      const otros = division.modo === 'iguales' ? 0 : division.personas.reduce((t, p) => t + (aCentavos(division.montos[p] || '0') || 0), 0);
      if (otros > montoC) return aviso('Las partes suman más que el total.');
      const f = {
        ...(plantilla.id ? plantilla : {}), id: plantilla.id ?? uid(), nombre: nota.value.trim(), montoC, categoriaId, bolsa, cuenta,
        cadaMeses: cadaMeses || 1, dia: Number(fecha.slice(8, 10)), proxima: fecha, division: division.personas.length ? structuredClone(division) : null,
        pausado: plantilla.pausado ?? false, creado: plantilla.creado ?? Date.now(),
      };
      guardarBtn.disabled = true;
      const deshacer = await guardarConDeshacer([{ tienda: 'fijos', poner: f }]);
      cerrar();
      aviso(plantilla.id ? 'Gasto fijo guardado' : `Gasto fijo agregado: te lo recuerdo el ${fechaCorta(f.proxima)}`, { accion: 'Deshacer', alAccion: deshacer });
    }
    async function borrarFijo() {
      const deshacer = await guardarConDeshacer([{ tienda: 'fijos', borrar: plantilla.id }]);
      cerrar();
      aviso('Gasto fijo borrado (lo que ya registraste se queda)', { accion: 'Deshacer', alAccion: deshacer });
    }
    async function borrar() {
      const ops = [{ tienda: 'movimientos', borrar: existente.id }];
      if (existente.tipo === 'compra-msi') ops.push(...estado.movimientos.filter(x => x.msi?.id === existente.id && x.tipo === 'gasto').map(x => ({ tienda: 'movimientos', borrar: x.id })));
      if (existente.fotoId) ops.push({ tienda: 'fotos', borrar: existente.fotoId });
      const deudasGrupo = existente.grupoId ? estado.deudas.filter(d => d.grupoId === existente.grupoId) : [];
      if (deudasGrupo.length) {
        const ok = await confirmar('¿Borrar este gasto dividido?', `También se borra lo que te deben ${nombresJuntos(deudasGrupo.map(d => d.persona))} por este gasto, con sus pagos.`, { si: 'Borrar todo', peligro: true });
        if (!ok) return;
        const ids = new Set(deudasGrupo.map(d => d.id));
        ops.push(...deudasGrupo.map(d => ({ tienda: 'deudas', borrar: d.id })), ...estado.movimientos.filter(x => ids.has(x.deudaId)).map(x => ({ tienda: 'movimientos', borrar: x.id })));
      }
      const deshacer = await guardarConDeshacer(ops);
      cerrar();
      aviso('Movimiento borrado', { accion: 'Deshacer', alAccion: deshacer });
    }

    const teclado = h('div', { class: 'teclado' }, ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'].map(t =>
      h('button', { type: 'button', class: 'tecla', 'aria-label': t === '⌫' ? 'Borrar' : t, onClick: () => teclear(t) }, t)));

    const cont = h('div', { class: 'form-rapido' },
      monto,
      lineaDivisa,
      selCuenta,
      filaDivisa,
      grid,
      ed && existente.tipo === 'compra-msi' && h('small', { class: 'tenue centro' }, `Compra a meses. Si cambias el monto, los meses o la fecha, se rehacen las mensualidades.`),
      ed && existente.divididoCon?.length && h('small', { class: 'tenue centro' }, `Dividido con ${nombresJuntos(existente.divididoCon)}. Aquí solo está tu parte; lo de ellos está en Deudas.`),
      nota,
      teclado,
      h('div', { class: 'acciones' }, ed && h('button', { class: 'btn secundario peligro-texto', onClick: borrar }, 'Borrar'),
        plantilla?.id && h('button', { class: 'btn secundario peligro-texto', onClick: borrarFijo }, 'Borrar'), guardarBtn));

    // Teclado físico (útil en computadora).
    const alTecla = e => {
      if (!cont.isConnected) return document.removeEventListener('keydown', alTecla);
      if (e.target.matches('input, textarea, select') || document.querySelectorAll('.hoja').length > 1) return;
      if (/^[0-9]$/.test(e.key)) teclear(e.key);
      else if (e.key === '.' || e.key === ',') teclear('.');
      else if (e.key === 'Backspace') teclear('⌫');
      else if (e.key === 'Enter' && !guardarBtn.disabled) alGuardar();
      else return;
      e.preventDefault();
    };
    document.addEventListener('keydown', alTecla);

    pintarCuenta();
    pintarFilaDivisa();
    pintarCats();
    pintarMonto();
    if (opciones.dividir) setTimeout(abrirDivision, 350);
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
  let bolsa = bolsaInicial(v?.bolsa ?? 'negocio');
  let cuenta = v?.cuenta ?? cuentaInicial(bolsa, 'ultimaCuentaVenta');
  const selCuentaV = selectorCuenta(bolsa, cuenta, x => { cuenta = x; }, { etiqueta: 'Entra a' });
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

  const costos = (v?.costos ?? []).map(k => ({ concepto: k.concepto, texto: aTextoMonto(k.montoC), debe: !!k.debeA, debeA: k.debeA ?? '' }));
  const listaCostos = h('div', { class: 'costos' });
  function pintarCostos() {
    listaCostos.replaceChildren(
      ...costos.map((k, i) => {
        const c = h('input', { type: 'text', value: k.concepto, placeholder: 'Concepto (ej. impresión)', maxlength: 60, onInput: e => { k.concepto = e.target.value; } });
        const m = campoDinero(k.texto, { onInput: e => { k.texto = e.target.value; calcular(); } });
        const quien = h('input', { type: 'text', value: k.debeA, placeholder: '¿A quién? (proveedor)', list: 'dl-personas', maxlength: 60, autocapitalize: 'words', onInput: e => { k.debeA = e.target.value; calcular(); } });
        return h('div', { class: 'costo-bloque' },
          h('div', { class: 'costo-fila' }, c, m.nodo,
            h('button', { type: 'button', class: 'btn-icono', 'aria-label': 'Quitar costo', onClick: () => { costos.splice(i, 1); pintarCostos(); calcular(); } }, '✕')),
          h('div', { class: 'costo-pago' },
            segmentos([['pagado', '✅ Ya lo pagué'], ['debo', '🧾 Lo debo']], k.debe ? 'debo' : 'pagado', x => { k.debe = x === 'debo'; pintarCostos(); calcular(); if (k.debe) setTimeout(() => quien.focus(), 50); }, 'mini'),
            k.debe && quien));
      }),
      h('button', {
        type: 'button', class: 'btn-texto agregar',
        onClick: () => { costos.push({ concepto: '', texto: '', debe: false, debeA: '' }); pintarCostos(); listaCostos.querySelectorAll('.costo-fila')[costos.length - 1]?.querySelector('input')?.focus(); },
      }, '＋ Agregar un costo'));
  }

  const resumen = h('div', { class: 'resumen-venta' });
  const num = s => { const c = aCentavos(s); return Number.isNaN(c) ? 0 : c; };
  function calcular() {
    const t = num(total.input.value);
    const cs = costos.reduce((s, k) => s + num(k.texto), 0);
    const pend = t - (cobrado.input.value.trim() === '' ? 0 : num(cobrado.input.value));
    const limpio = t - cs;
    const deber = new Map();
    for (const k of costos) if (k.debe && num(k.texto) > 0) { const p = (k.debeA || '').trim() || 'alguien'; deber.set(p, (deber.get(p) || 0) + num(k.texto)); }
    llenar(resumen,
      fila('Cobras', fmt(t)),
      fila('Te cuesta', cs ? '−' + fmt(cs) : fmt(0)),
      h('div', { class: 'linea' }),
      fila('Te queda limpio', fmt(limpio), `fuerte ${limpio >= 0 ? 'pos' : 'neg'}`),
      t > 0 && h('small', { class: 'tenue' }, `De cada $100 que cobras te quedan $${Math.round((limpio / t) * 100)}`),
      pend > 0 && h('div', { class: 'pendiente-nota' }, `Te quedan a deber ${fmt(pend)}: se anotará en «Me deben».`),
      pend < 0 && h('div', { class: 'pendiente-nota error' }, 'Lo cobrado es mayor que el total.'),
      [...deber].map(([p, c]) => h('div', { class: 'pendiente-nota rojo' }, `Le deberás ${fmt(c)} a ${p}: se anota en «Yo debo». Le abonas desde aquí, desde Deudas o al cobrar.`)));
  }

  // Al editar: lo que falta cobrar y lo que debes a proveedores, con sus botones.
  const estadoV = h('div', { class: 'estado-venta' });
  function pintarEstado() {
    if (!ed) return;
    const p = pendientesDeVenta(v, estado.deudas, estado.movimientos);
    const filaE = (texto, clase, boton, accion) => h('div', { class: 'fila-resumen' }, h('span', { class: clase }, texto), h('button', { type: 'button', class: 'btn chico', onClick: accion }, boton));
    llenar(estadoV,
      p.teDeben > 0 && filaE(`${v.cliente} te debe ${fmt(p.teDeben)}`, 'azul', 'Cobrar', () => abrirAbono(p.cliente, false)),
      p.proveedores.filter(x => x.e.pendiente > 0).map(x => filaE(`Debes ${fmt(x.e.pendiente)} a ${x.d.persona}`, 'neg', 'Abonar', () => abrirAbono(x.d, false))),
      p.proveedores.some(x => x.e.pendiente === 0) && h('small', { class: 'tenue' }, `✅ Ya pagaste a ${p.proveedores.filter(x => x.e.pendiente === 0).map(x => x.d.persona).join(', ')}`));
    estadoV.hidden = !estadoV.childElementCount;
  }
  if (ed) { const quitar = alCambiar(() => { if (estadoV.isConnected) pintarEstado(); else quitar(); }); }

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
      if (k.debe && !(k.debeA || '').trim()) return aviso(`¿A quién le debes «${k.concepto.trim() || 'el costo'}»?`);
      cs.push({ concepto: k.concepto.trim() || 'Costo', montoC: m, ...(k.debe ? { debeA: k.debeA.trim() } : {}) });
    }
    if (!cuenta && (cobradoC > 0 || cs.some(k => !k.debeA))) return aviso('¿A qué cuenta entró el dinero?');
    const { fotoId, ops } = opsFoto(foto);
    const venta = {
      ...(v || {}), id: v?.id ?? uid(), fecha, cliente: cliente.value.trim() || 'Cliente', concepto: concepto.value.trim(), tipoVenta,
      totalC, cobradoC, costos: cs, cuenta: cuenta ?? 'efectivo', bolsa, nota: nota.value.trim(), fotoId, creado: v?.creado ?? Date.now(),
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
    // Lo que debes a proveedores por esta venta (uno por proveedor). Si un proveedor ya no está, se conserva solo lo que ya le pagaste.
    const previasProv = estado.deudas.filter(d => d.ventaId === venta.id && esYoDebo(d));
    const nuevasProv = deudasDeCostos(venta, previasProv);
    for (const d of nuevasProv) ops.push({ tienda: 'deudas', poner: d });
    for (const d of previasProv.filter(x => !nuevasProv.some(n => n.id === x.id))) {
      const e = estadoDeuda(d, estado.movimientos);
      ops.push(e.abonos.length ? { tienda: 'deudas', poner: { ...d, montoC: e.abonado } } : { tienda: 'deudas', borrar: d.id });
    }
    const deshacer = await guardarConDeshacer(ops);
    if (cuenta) fijarAjuste('ultimaCuentaVenta', cuenta);
    cerrar();
    vibrar(15);
    aviso(ed ? 'Venta actualizada' : `Venta guardada: te quedan ${fmt(totalC - cs.reduce((s, k) => s + k.montoC, 0))} limpios`, { accion: 'Deshacer', alAccion: deshacer });
    const cobroNuevo = cobradoC - (v?.cobradoC ?? 0);
    if (cobroNuevo > 0 && nuevasProv.length) setTimeout(() => ofrecerAbonoProveedores([venta.id], cobroNuevo), 450);
  }

  async function borrar() {
    const deudasV = estado.deudas.filter(d => d.ventaId === v.id);
    const ids = new Set(deudasV.map(d => d.id));
    const abonos = deudasV.flatMap(d => estadoDeuda(d, estado.movimientos).abonos);
    const extra = [deudasV.some(d => !esYoDebo(d)) && 'lo que te deben', deudasV.some(esYoDebo) && 'lo que debes a proveedores', abonos.length && `${abonos.length} pago(s) que ya registraste`].filter(Boolean);
    const ok = await confirmar('¿Borrar esta venta?', `Se borran también sus costos${extra.length ? ', ' + extra.join(' y ') : ''}. Puedes deshacerlo justo después.`, { si: 'Borrar venta', peligro: true });
    if (!ok) return;
    const ops = [{ tienda: 'ventas', borrar: v.id },
      ...estado.movimientos.filter(m => m.ventaId === v.id || ids.has(m.deudaId)).map(m => ({ tienda: 'movimientos', borrar: m.id }))];
    for (const d of deudasV) ops.push({ tienda: 'deudas', borrar: d.id });
    if (v.fotoId) ops.push({ tienda: 'fotos', borrar: v.fotoId });
    const deshacer = await guardarConDeshacer(ops);
    cerrar();
    aviso('Venta borrada', { accion: 'Deshacer', alAccion: deshacer });
  }

  pintarCostos();
  calcular();
  pintarEstado();
  return h('div', { class: 'form' },
    datalistPersonas('dl-personas'),
    ed && estadoV,
    campo('Cliente o proyecto', cliente),
    campo('¿Qué vendiste?', concepto),
    segmentos([['servicio', '🛠️ Servicio'], ['reventa', '📦 Reventa']], tipoVenta, x => { tipoVenta = x; }),
    campo('Total que cobras', total.nodo),
    campo('¿Cuánto te pagaron ya?', h('div', null, cobrado.nodo, rapidos)),
    h('div', { class: 'campo' }, h('span', { class: 'etiqueta' }, 'Lo que pagas por esta venta'), h('small', null, 'Material, traslados, impresión, pagos a otros… Se descuentan para saber cuánto te queda. Si aún no lo pagas, marca «Lo debo».'), listaCostos),
    resumen,
    selBolsa(bolsa, x => { bolsa = x; cuenta = cuentaInicial(bolsa, 'ultimaCuentaVenta'); selCuentaV.cambiarBolsa(bolsa, cuenta); }),
    selCuentaV,
    h('div', { class: 'fila-controles' }, chipFecha(fecha, x => { fecha = x; }), chipFoto(foto)),
    campo('Nota', nota),
    h('div', { class: 'acciones' }, ed && h('button', { class: 'btn secundario peligro-texto', onClick: borrar }, 'Borrar'),
      h('button', { class: 'btn primario grande', onClick: alGuardar }, ed ? 'Guardar cambios' : 'Guardar venta')));
}

// ---------- Deudas: «Me deben» y «Yo debo» ----------

const ORIGEN = { venta: 'Venta', prestamo: 'Préstamo', otro: null, dividido: 'Gasto dividido', prestado: 'Me prestaron', fiado: 'Fiado', costo: 'Costo de una venta' };
const ICONO_ORIGEN = { venta: '🏷️', prestamo: '🤝', otro: '🧾', dividido: '➗', prestado: '💵', fiado: '🧾', costo: '🏷️' };
const conOriginal = d => (d.original ? ` (${fmt(d.original.montoC, { moneda: d.original.moneda })})` : '');

function formDeuda(d, cerrar, opciones = {}) {
  const ed = !!d;
  let dir = d?.direccion ?? opciones.direccion ?? estado.dirDeudas ?? 'me-deben';
  const origenInicial = x => (x === 'yo-debo' ? 'prestado' : opciones.persona ? 'otro' : 'prestamo');
  let origen = d?.origen ?? origenInicial(dir);
  const movPrestamo = d ? estado.movimientos.find(m => m.id === `${d.id}-p`) : null;
  let bolsa = bolsaInicial(d?.bolsa ?? opciones.bolsa ?? 'personal');
  let cuenta = movPrestamo?.cuenta ?? cuentaInicial(bolsa, 'ultimaCuenta', SIN_CREDITO);
  let fecha = d?.fecha ?? hoy();
  let categoriaId = d?.categoriaId ?? null;
  let conPlazos = !!d?.plazos;
  let frecuencia = d?.plazos?.frecuencia ?? 'mensual';
  let primerPago = d?.plazos?.primerPago ?? sumarMesesAFecha(hoy(), 1);

  const persona = h('input', { type: 'text', value: d?.persona ?? opciones.persona ?? '', maxlength: 60, autocapitalize: 'words', list: 'dl-personas-d' });
  const concepto = h('input', { type: 'text', value: d?.concepto ?? '', maxlength: 80 });
  const monto = campoDinero(d ? aTextoMonto(d.montoC) : '', { onInput: () => pintarPlazo() });
  const nPagos = h('input', { type: 'number', inputmode: 'numeric', min: 2, max: 120, value: d?.plazos?.n ?? '', placeholder: 'Ej. 6', class: 'input-num', onInput: () => pintarPlazo() });
  const montoPlazo = campoDinero(d?.plazos ? aTextoMonto(d.plazos.montoC) : '');
  const vence = h('input', { type: 'date', value: d?.vence ?? '', class: 'input-fecha' });
  const selCat = h('select', { class: 'select', onChange: e => { categoriaId = e.target.value; } });
  const cont = h('div', { class: 'form' });

  function pintarPlazo() {
    const n = parseInt(nPagos.value, 10), total = aCentavos(monto.input.value);
    montoPlazo.input.placeholder = n > 1 && total > 0 ? aTextoMonto(Math.ceil(total / n)) : '0.00';
  }
  function pintarCats() {
    const lista = estado.categorias.filter(c => c.tipo === 'gasto' && !c.archivada && c.id !== 'tipo-cambio' && (c.bolsa === 'ambas' || c.bolsa === bolsa));
    if (!categoriaId || !lista.some(c => c.id === categoriaId)) categoriaId = lista.find(c => c.id === (bolsa === 'negocio' ? 'material' : 'otros-gastos'))?.id ?? lista[0]?.id;
    selCat.replaceChildren(...lista.map(c => h('option', { value: c.id, selected: c.id === categoriaId }, `${c.icono} ${c.nombre}`)));
  }

  function pintar() {
    const yo = dir === 'yo-debo';
    persona.placeholder = yo ? 'Persona, tienda o proveedor' : 'Nombre';
    concepto.placeholder = yo ? (origen === 'prestado' ? 'Ej. Para la renta' : 'Ej. Material de la obra') : opciones.persona ? 'Ej. La comida del viernes' : 'Ej. Le presté para la renta';
    const yaDebe = !ed && opciones.persona
      ? agruparPorPersona(estado.deudas.filter(x => (x.direccion ?? 'me-deben') === dir), estado.movimientos).find(g => g.clave === clavePersona(opciones.persona))
      : null;
    const quiereCuenta = (!yo && origen === 'prestamo') || (yo && origen === 'prestado');
    pintarCats();
    llenar(cont,
      datalistPersonas('dl-personas-d'),
      !ed && !opciones.persona && segmentos([['me-deben', '🙋 Me deben'], ['yo-debo', '🫵 Yo debo']], dir, x => { dir = x; origen = origenInicial(x); pintar(); }),
      campo(yo ? '¿A quién le debes?' : '¿Quién te debe?', persona),
      yaDebe?.pendiente > 0 && h('p', { class: 'pendiente-nota' }, `${yo ? `Ya le debes a ${yaDebe.persona}` : `${yaDebe.persona} ya te debe`} ${fmt(yaDebe.pendiente)}. Esto se suma a su total.`),
      campo('¿Cuánto?', monto.nodo, d?.original ? `Original: ${fmt(d.original.montoC, { moneda: d.original.moneda })}` : null),
      campo('¿Por qué?', concepto),
      d?.origen === 'dividido' ? h('p', { class: 'tenue' }, '➗ Viene de un gasto que dividiste.')
        : yo ? segmentos([['prestado', '💵 Me prestaron'], ['fiado', '🧾 Me fiaron / proveedor']], origen, x => { origen = x; pintar(); })
          : segmentos([['prestamo', '🤝 Le presté dinero'], ['otro', '🧾 Me debe por otra cosa']], origen, x => { origen = x; pintar(); }),
      quiereCuenta && h('div', { class: 'campo' }, h('span', { class: 'etiqueta' }, yo ? '¿A qué cuenta entró el dinero?' : '¿De qué cuenta salió el dinero?'), selectorCuenta(bolsa, cuenta, x => { cuenta = x; }, SIN_CREDITO)),
      yo && origen === 'prestado' && h('small', { class: 'tenue' }, 'No cuenta como ingreso; cuando lo devuelvas, tampoco cuenta como gasto.'),
      yo && origen === 'fiado' && campo('¿De qué es?', selCat, 'Cada pago cuenta como gasto de esta categoría el mes en que pagas.'),
      yo && interruptor('Lo pago a plazos', conPlazos, v => { conPlazos = v; pintar(); }, 'Ej. 6 pagos mensuales'),
      yo && conPlazos && h('div', { class: 'plazos' },
        h('div', { class: 'fila-controles' }, campo('¿Cuántos pagos?', nPagos), campo('De cuánto cada uno', montoPlazo.nodo)),
        segmentos(Object.entries(FRECUENCIAS).map(([k, v]) => [k, v[0].toUpperCase() + v.slice(1)]), frecuencia, x => { frecuencia = x; }, 'mini'),
        h('div', { class: 'fila-controles' }, h('span', { class: 'etiqueta' }, 'Primer pago:'), chipFecha(primerPago, x => { primerPago = x; }, '🗓️ '))),
      yo && !conPlazos && campo('¿Para cuándo? (opcional)', vence, 'Te avisa en Inicio una semana antes.'),
      h('div', { class: 'fila-controles' }, selBolsa(bolsa, x => { bolsa = x; cuenta = cuentaInicial(bolsa, 'ultimaCuenta', SIN_CREDITO); pintar(); }), chipFecha(fecha, x => { fecha = x; })),
      !yo && h('p', { class: 'tenue' }, 'Para lo que te deben de una venta no uses esto: regístralo en «Venta» y pon cuánto te pagaron ya.'),
      h('div', { class: 'acciones' }, ed && h('button', { class: 'btn secundario peligro-texto', onClick: () => { cerrar(); borrarDeuda(d); } }, 'Borrar'),
        h('button', { class: 'btn primario grande', onClick: alGuardar }, ed ? 'Guardar cambios' : 'Anotar')));
    pintarPlazo();
  }

  async function alGuardar() {
    const yo = dir === 'yo-debo';
    const montoC = aCentavos(monto.input.value);
    if (!persona.value.trim()) return aviso(yo ? 'Escribe a quién le debes.' : 'Escribe quién te debe.');
    if (!(montoC > 0)) return aviso('Escribe cuánto.');
    const { plazos: _p, vence: _v, categoriaId: _c, ...previo } = d || {};
    const deuda = { ...previo, id: d?.id ?? uid(), direccion: dir, persona: persona.value.trim(), concepto: concepto.value.trim(), montoC, fecha, origen, bolsa, creado: d?.creado ?? Date.now() };
    if (yo && origen === 'fiado') deuda.categoriaId = categoriaId;
    if (yo && conPlazos) {
      const n = parseInt(nPagos.value, 10);
      if (!(n >= 2 && n <= 120)) return aviso('Escribe cuántos pagos son (de 2 a 120).');
      const cada = aCentavos(montoPlazo.input.value);
      deuda.plazos = { n, montoC: cada > 0 ? cada : Math.ceil(montoC / n), frecuencia, primerPago };
    } else if (yo && vence.value) deuda.vence = vence.value;
    const ops = [{ tienda: 'deudas', poner: deuda }];
    const quierePrestamo = (!yo && origen === 'prestamo') || (yo && origen === 'prestado');
    if (quierePrestamo && origen !== 'dividido' && !cuenta) return aviso(yo ? '¿A qué cuenta entró el dinero?' : '¿De qué cuenta salió el dinero?');
    if (origen !== 'dividido') {
      if (quierePrestamo) ops.push({ tienda: 'movimientos', poner: movimientoPrestamo(deuda, cuenta) });
      else if (movPrestamo) ops.push({ tienda: 'movimientos', borrar: movPrestamo.id });
    }
    // Si cambió la dirección, el tipo o la categoría, los pagos ya hechos se rehacen con las reglas nuevas.
    for (const a of estadoDeuda(deuda, estado.movimientos).abonos) {
      ops.push({ tienda: 'movimientos', poner: movimientoAbono(deuda, { id: a.id, montoC: a.montoC, cuenta: a.cuenta, fecha: a.fecha, creado: a.creado }) });
    }
    const deshacer = await guardarConDeshacer(ops);
    cerrar();
    aviso(ed ? 'Cambios guardados' : yo ? `Anotado: le debes ${fmt(montoC)} a ${deuda.persona}` : `Anotado: ${deuda.persona} te debe ${fmt(montoC)}`, { accion: 'Deshacer', alAccion: deshacer });
  }

  pintar();
  return cont;
}

async function borrarDeuda(d) {
  if (d.ventaId) {
    const v = estado.ventas.find(x => x.id === d.ventaId);
    if (v) return abrirCaptura('venta', v);
  }
  const relacionados = estado.movimientos.filter(m => m.deudaId === d.id);
  const titulo = esYoDebo(d) ? `¿Borrar lo que le debes a ${d.persona}?` : `¿Borrar lo que te debe ${d.persona}?`;
  const ok = await confirmar(titulo, relacionados.length ? `También se borran ${relacionados.length} movimiento(s) ligados (préstamo y pagos).` : null, { si: 'Borrar', peligro: true });
  if (!ok) return;
  const deshacer = await guardarConDeshacer([{ tienda: 'deudas', borrar: d.id }, ...relacionados.map(m => ({ tienda: 'movimientos', borrar: m.id }))]);
  aviso('Borrado', { accion: 'Deshacer', alAccion: deshacer });
}

/** Textos según la dirección de la deuda. */
const T = yo => (yo
  ? { debe: x => `Le debes ${x}`, pagoTodo: '✅ Ya le pagaste todo', btnTodo: '✅ Ya le pagué todo', btnParte: 'Le di una parte', pagos: 'Pagos que hiciste', ninguno: 'Aún no le has pagado nada.', pagado: x => `Has pagado ${x}`, signo: '−', icono: '💸', otra: '＋ Le debo otra cosa', lo: 'Lo que le debes' }
  : { debe: x => `Te debe ${x}`, pagoTodo: '✅ Ya te pagó todo', btnTodo: '✅ Ya me pagó todo', btnParte: 'Me dio una parte', pagos: 'Pagos recibidos', ninguno: 'Aún no te ha pagado nada.', pagado: x => `Ha pagado ${x}`, signo: '+', icono: '💰', otra: '＋ Me debe otra cosa', lo: 'Lo que te debe' });

function textoPlazos(d, e) {
  const ep = estadoPlazos(d, e);
  if (!ep) return d.vence && !e.pagada ? h('p', { class: d.vence < hoy() ? 'neg' : 'tenue' }, `Para el ${fechaCorta(d.vence)}`) : null;
  if (!ep.siguiente) return h('p', { class: 'tenue' }, `${ep.n} de ${ep.n} pagos hechos`);
  const s = ep.siguiente;
  return h('p', { class: s.vencido ? 'neg' : 'tenue' }, `Pago ${s.numero} de ${ep.n} · ${s.vencido ? 'venció' : 'toca'} el ${fechaCorta(s.fecha)} · ${fmt(s.montoC)}`);
}

/** Detalle de una deuda, con sus pagos. */
export function abrirDeuda(id) {
  abrirHoja(cerrar => {
    const cont = h('div', { class: 'detalle-deuda' });
    const pintar = () => {
      const d = estado.deudas.find(x => x.id === id);
      if (!d) { cerrar(); return; }
      const yo = esYoDebo(d), t = T(yo);
      const e = estadoDeuda(d, estado.movimientos);
      const editar = () => {
        cerrar();
        if (d.ventaId) { const v = estado.ventas.find(x => x.id === d.ventaId); if (v) return abrirCaptura('venta', v); }
        abrirCaptura('deuda', d);
      };
      llenar(cont,
        barraHoja(d.persona, cerrar, h('button', { class: 'btn-texto', onClick: editar }, 'Editar')),
        h('div', { class: 'deuda-cabeza' },
          e.pagada ? h('p', { class: 'grande pos' }, t.pagoTodo) : h('p', { class: `grande ${yo ? 'neg' : ''}` }, t.debe(fmt(e.pendiente))),
          h('p', { class: 'tenue' }, [d.concepto, ORIGEN[d.origen], `desde el ${fechaCorta(d.fecha)}`].filter(Boolean).join(' · ') + conOriginal(d)),
          textoPlazos(d, e),
          barraProgreso(d.montoC ? e.abonado / d.montoC : 1, 'var(--verde)'),
          h('p', { class: 'tenue' }, `${t.pagado(fmt(e.abonado))} de ${fmt(d.montoC)}`)),
        !e.pagada && h('div', { class: 'acciones dobles' },
          h('button', { class: 'btn primario', onClick: () => abrirAbono(d, true) }, t.btnTodo),
          h('button', { class: 'btn secundario', onClick: () => abrirAbono(d, false) }, t.btnParte)),
        h('h3', { class: 'titulo-chico' }, t.pagos),
        e.abonos.length
          ? h('div', { class: 'lista' }, [...e.abonos].reverse().map(a => h('div', { class: 'fila-mov estatica' },
            h('span', { class: 'icono-cat', style: { background: yo ? '#cf4f3322' : '#29A36A22' } }, t.icono),
            h('span', { class: 'fila-texto' }, h('span', { class: 'fila-titulo' }, fechaAmigable(a.fecha)), h('span', { class: 'fila-sub' }, nombreCuenta(a.bolsa ?? d.bolsa, a.cuenta))),
            h('span', { class: `fila-monto ${yo ? 'neg' : 'pos'}` }, t.signo + fmt(a.montoC)),
            h('button', { class: 'btn-icono', 'aria-label': 'Borrar pago', onClick: async () => { const deshacer = await guardarConDeshacer([{ tienda: 'movimientos', borrar: a.id }]); aviso('Pago borrado', { accion: 'Deshacer', alAccion: deshacer }); } }, '✕'))))
          : h('p', { class: 'tenue centro' }, t.ninguno),
        h('button', { class: 'btn-texto peligro-texto centro-bloque', onClick: () => { cerrar(); borrarDeuda(d); } }, d.ventaId ? 'Ver la venta' : 'Borrar'));
    };
    const quitar = alCambiar(() => { if (cont.isConnected) pintar(); else quitar(); });
    pintar();
    return cont;
  }, { completa: true });
}

// ---------- Todo lo de una persona ----------

function grupoPersona(clave, dir) {
  const vista = vistaActual();
  return agruparPorPersona(estado.deudas.filter(d => (d.direccion ?? 'me-deben') === dir && enVista(d.bolsa, vista)), estado.movimientos).find(g => g.clave === clave);
}

/** Todo lo que te debe (o le debes a) una persona: cada cosa por separado, su total y los pagos. */
export function abrirPersona(clave, dir = 'me-deben') {
  const yo = dir === 'yo-debo', t = T(yo);
  abrirHoja(cerrar => {
    const cont = h('div', { class: 'detalle-deuda' });
    const filaConcepto = ({ d, e }) => {
      const ep = !e.pagada && estadoPlazos(d, e);
      return h('button', { class: `fila-mov ${e.pagada ? 'pagada' : ''}`, onClick: () => abrirDeuda(d.id) },
        h('span', { class: 'icono-cat', style: { background: e.pagada ? '#29A36A22' : yo ? '#cf4f3322' : '#2E86AB22' } }, e.pagada ? '✅' : ICONO_ORIGEN[d.origen] ?? '🧾'),
        h('span', { class: 'fila-texto' },
          h('span', { class: 'fila-titulo' }, d.concepto || 'Sin concepto'),
          h('span', { class: 'fila-sub' }, [fechaCorta(d.fecha), ORIGEN[d.origen], ep?.siguiente ? `pago ${ep.siguiente.numero} de ${ep.n}` : null,
            !e.pagada && e.abonado > 0 ? `${yo ? 'pagaste' : 'pagó'} ${fmt(e.abonado)} de ${fmt(d.montoC)}` : null].filter(Boolean).join(' · ') + conOriginal(d))),
        h('span', { class: `fila-monto ${e.pagada ? 'tenue' : yo ? 'neg' : 'azul'}` }, fmt(e.pagada ? d.montoC : e.pendiente)));
    };
    const pintar = () => {
      const g = grupoPersona(clave, dir);
      if (!g) { cerrar(); return; }
      const pagadas = g.items.filter(x => x.e.pagada);
      const n = g.items.length;
      llenar(cont,
        barraHoja(g.persona, cerrar),
        h('div', { class: 'deuda-cabeza' },
          g.pendiente > 0 ? h('p', { class: `grande ${yo ? 'neg' : ''}` }, t.debe(fmt(g.pendiente))) : h('p', { class: 'grande pos' }, t.pagoTodo),
          h('p', { class: 'tenue' }, `${n} cosa${n === 1 ? '' : 's'} anotada${n === 1 ? '' : 's'} · ${t.pagado(fmt(g.abonado)).toLowerCase()} de ${fmt(g.total)}`),
          barraProgreso(g.total ? g.abonado / g.total : 1, 'var(--verde)')),
        g.pendiente > 0 && h('div', { class: 'acciones dobles' },
          h('button', { class: 'btn primario', onClick: () => abrirAbonoPersona(clave, dir, true) }, t.btnTodo),
          h('button', { class: 'btn secundario', onClick: () => abrirAbonoPersona(clave, dir, false) }, t.btnParte)),
        h('button', { class: 'btn secundario ancho', onClick: () => abrirCaptura('deuda', null, { persona: g.persona, bolsa: g.items.at(-1).d.bolsa, direccion: dir, fijo: true }) }, t.otra),
        h('h3', { class: 'titulo-chico' }, t.lo),
        g.pendientes.length ? h('div', { class: 'lista grupo' }, g.pendientes.map(filaConcepto)) : h('p', { class: 'tenue centro' }, 'Nada pendiente 🙌'),
        pagadas.length > 0 && h('details', { class: 'pagadas' }, h('summary', null, `Ya pagado (${pagadas.length})`), h('div', { class: 'lista grupo' }, pagadas.map(filaConcepto))));
    };
    const quitar = alCambiar(() => { if (cont.isConnected) pintar(); else quitar(); });
    pintar();
    return cont;
  }, { completa: true });
}

/** Hoja para registrar un pago (de una deuda o de varias de la misma persona). */
function hojaPago({ yo, persona, bolsa = 'personal', pendiente, sugerido, nota, alRegistrar, despues = null }) {
  let cuenta = cuentaInicial(bolsa);
  let fecha = hoy();
  const monto = campoDinero(sugerido ? aTextoMonto(sugerido) : '');
  abrirHoja(cerrar => {
    async function alGuardar() {
      const montoC = aCentavos(monto.input.value);
      if (!(montoC > 0)) return aviso('Escribe cuánto.');
      if (montoC > pendiente) return aviso(`${yo ? 'Le debes' : 'Te debe'} ${fmt(pendiente)}; el pago no puede ser mayor.`);
      if (!cuenta) return aviso(yo ? '¿De qué cuenta salió?' : '¿A qué cuenta entró?');
      const deshacer = await guardarConDeshacer(alRegistrar(montoC, cuenta, fecha));
      cerrar();
      vibrar(20);
      aviso(montoC === pendiente ? (yo ? `🎉 Ya le pagaste todo a ${persona}` : `🎉 ${persona} ya te pagó todo`) : `Pago de ${fmt(montoC)} registrado`, { accion: 'Deshacer', alAccion: deshacer });
      if (despues) setTimeout(() => despues(montoC), 450);
    }
    return h('div', { class: 'form' },
      h('h2', { class: 'titulo-hoja' }, sugerido === pendiente ? (yo ? `Le pagaste todo a ${persona}` : `${persona} te pagó todo`) : yo ? `¿Cuánto le diste a ${persona}?` : `¿Cuánto te dio ${persona}?`),
      campo('Monto', monto.nodo, `${yo ? 'Le debes' : 'Te debe'} en total: ${fmt(pendiente)}`),
      h('div', { class: 'campo' }, h('span', { class: 'etiqueta' }, yo ? '¿De qué cuenta salió?' : '¿A qué cuenta entró?'), selectorCuenta(bolsa, cuenta, x => { cuenta = x; })),
      h('div', { class: 'fila-controles' }, chipFecha(fecha, x => { fecha = x; })),
      nota && h('p', { class: 'tenue' }, nota),
      h('div', { class: 'acciones' }, h('button', { class: 'btn primario grande', onClick: alGuardar }, 'Registrar pago')));
  });
}

function notaPago(d) {
  if (esYoDebo(d) && d.origen === 'costo') return 'Ya contó como costo de la venta: pagarle no es otro gasto.';
  if (esYoDebo(d)) return d.origen === 'fiado' ? `Cuenta como gasto de «${categoria(d.categoriaId)?.nombre ?? 'Otros'}» el mes en que pagas.` : 'Devolver un préstamo no cuenta como gasto.';
  return ['prestamo', 'dividido'].includes(d.origen) ? 'Como fue un préstamo, este dinero regresa a tu cuenta pero no cuenta como ingreso.' : null;
}

/** Pago de una persona con varias cosas: se abona primero a lo más antiguo. */
function abrirAbonoPersona(clave, dir, completo) {
  const g = grupoPersona(clave, dir);
  if (!g || g.pendiente <= 0) return;
  hojaPago({
    yo: dir === 'yo-debo', persona: g.persona, bolsa: g.pendientes[0].d.bolsa, pendiente: g.pendiente, sugerido: completo ? g.pendiente : null,
    nota: !completo && g.pendientes.length > 1 ? 'Como son varias cosas, el pago se abona primero a la más antigua.' : notaPago(g.pendientes[0].d),
    alRegistrar: (montoC, cuenta, fecha) => repartirPago(g.pendientes, montoC).map(x => ({ tienda: 'movimientos', poner: movimientoAbono(x.deuda, { id: uid(), montoC: x.montoC, cuenta, fecha }) })),
    // Si un cliente te paga ventas con costos que debes, ofrece abonarle al proveedor.
    despues: dir === 'me-deben' ? montoC => ofrecerAbonoProveedores([...new Set(g.pendientes.map(x => x.d.ventaId).filter(Boolean))], montoC) : null,
  });
}

function abrirAbono(d, completo, { sugerido = null } = {}) {
  const e = estadoDeuda(d, estado.movimientos);
  const ep = estadoPlazos(d, e);
  hojaPago({
    yo: esYoDebo(d), persona: d.persona, bolsa: d.bolsa, pendiente: e.pendiente, sugerido: completo ? e.pendiente : sugerido ?? ep?.siguiente?.montoC ?? null, nota: notaPago(d),
    alRegistrar: (montoC, cuenta, fecha) => [{ tienda: 'movimientos', poner: movimientoAbono(d, { id: uid(), montoC, cuenta, fecha }) }],
    despues: !esYoDebo(d) && d.ventaId ? montoC => ofrecerAbonoProveedores([d.ventaId], montoC) : null,
  });
}

/** Después de cobrar una venta: si debes costos de esa venta, ofrece abonarle al proveedor con lo que te pagaron. */
async function ofrecerAbonoProveedores(ventaIds, montoCobrado) {
  const pend = ventaIds.flatMap(id => {
    const v = estado.ventas.find(x => x.id === id);
    return v ? pendientesDeVenta(v, estado.deudas, estado.movimientos).proveedores.filter(x => x.e.pendiente > 0) : [];
  });
  if (!pend.length) return;
  const total = pend.reduce((t, x) => t + x.e.pendiente, 0);
  const nombres = nombresJuntos([...new Set(pend.map(x => x.d.persona))]);
  const ok = await confirmar(`¿Le abonas a ${nombres}?`, `Te pagaron ${fmt(montoCobrado)}. Por esta venta debes ${fmt(total)}.`, { si: 'Sí, abonar', no: 'Después' });
  if (!ok) return;
  if (pend.length === 1) return abrirAbono(pend[0].d, false, { sugerido: Math.min(montoCobrado, pend[0].e.pendiente) });
  abrirHoja(cerrar => h('div', { class: 'form' },
    barraHoja('¿A quién le abonas?', cerrar),
    h('div', { class: 'lista grupo' }, pend.map(x => h('button', { class: 'fila-mov', onClick: () => { cerrar(); abrirAbono(x.d, false, { sugerido: Math.min(montoCobrado, x.e.pendiente) }); } },
      h('span', { class: 'icono-cat' }, '🧾'),
      h('span', { class: 'fila-texto' }, h('span', { class: 'fila-titulo' }, x.d.persona), h('span', { class: 'fila-sub' }, x.d.concepto)),
      h('span', { class: 'fila-monto neg' }, fmt(x.e.pendiente)))))));
}

// ---------- Cambio de moneda ----------

function formCambio(m, cerrar, opciones = {}) {
  const ed = !!m;
  const viaje = viajeActual();
  const divisaViaje = (viaje?.monedas || [])[0];
  const b0 = bolsaInicial(m?.bolsa ?? ajuste('ultimaBolsa', 'personal'));
  const de = { moneda: m?.moneda || '', bolsa: b0, cuenta: m?.cuenta ?? unica(b0, 'debito') };
  const a = { moneda: m?.monedaDestino ?? (divisaViaje || ajuste('ultimaDivisa', 'USD')), bolsa: m?.bolsaDestino ?? b0, cuenta: m?.cuentaDestino ?? unica(b0, 'efectivo') };
  let fecha = m?.fecha ?? hoy();
  let viajeId = ed ? m.viajeId ?? null : opciones.viajeId ?? viaje?.id ?? null;
  const montoDe = campoDinero(m ? aTextoMonto(m.montoC) : '', { onInput: () => pintarInfo() }, de.moneda);
  const montoA = campoDinero(m ? aTextoMonto(m.montoDestinoC) : '', { onInput: () => pintarInfo() }, a.moneda);
  const nota = h('input', { type: 'text', value: m?.nota ?? '', placeholder: 'Opcional (ej. casa de cambio del aeropuerto)', maxlength: 120 });
  const info = h('div', { class: 'resumen-venta' });
  const disponible = h('small', { class: 'tenue' });
  const cont = h('div', { class: 'form' });

  // Valuación sin este mismo cambio (al editar), para no contarlo dos veces.
  const val = () => (ed ? valuarSin(m.id) : valuacion());
  const tengo = lado => {
    if (esBase(lado.moneda)) return saldos(estado.movimientos.filter(x => x.id !== m?.id))[lado.bolsa]?.[lado.cuenta] ?? 0;
    return listaTenencias(val()).filter(x => x.moneda === lado.moneda && x.bolsa === lado.bolsa && x.cuenta === lado.cuenta).reduce((t, x) => t + x.qty, 0);
  };
  function pintarInfo() {
    const c1 = aCentavos(montoDe.input.value), c2 = aCentavos(montoA.input.value);
    disponible.textContent = de.cuenta ? `Tienes ${fmt(tengo(de), { moneda: de.moneda })} en ${nombreCuenta(de.bolsa, de.cuenta)}${tieneNegocio() ? ` · ${BOLSAS[de.bolsa].nombre}` : ''}` : '';
    if (!(c1 > 0 && c2 > 0)) { llenar(info, h('small', { class: 'tenue' }, 'Escribe lo que diste y lo que te dieron; la app calcula tu tipo de cambio real.')); return; }
    const filas = [];
    if (esBase(de.moneda) && !esBase(a.moneda)) filas.push(fila('Tu tipo de cambio', textoTasa(a.moneda, c1 / c2), 'fuerte'));
    else if (!esBase(de.moneda) && esBase(a.moneda)) {
      filas.push(fila('Te pagaron', textoTasa(de.moneda, c2 / c1), 'fuerte'));
      const t = tasaActual(val(), de.moneda);
      if (t) {
        const costo = Math.round(c1 * t), dif = c2 - costo;
        filas.push(fila(`Te habían costado ${fmt(costo)}`, dif === 0 ? 'sin diferencia' : `${dif > 0 ? 'ganas' : 'pierdes'} ${fmt(Math.abs(dif))}`, dif >= 0 ? 'pos' : 'neg'));
        filas.push(h('small', { class: 'tenue' }, 'La diferencia se anota sola como «Tipo de cambio» (gasto o ingreso).'));
      }
    } else if (!esBase(de.moneda) && !esBase(a.moneda)) filas.push(fila('Tu tipo de cambio', `1 ${de.moneda} = ${(c2 / c1).toFixed(4)} ${a.moneda}`, 'fuerte'));
    llenar(info, filas);
  }
  const lado = (titulo, x, campoM, esDe) => h('div', { class: 'campo' },
    h('span', { class: 'etiqueta' }, titulo),
    h('div', { class: 'fila-controles' }, selectMoneda(x.moneda, v => { x.moneda = v; campoM.fijarMoneda(v); pintar(); }, monedasDisponibles(viaje?.monedas || []), 'select select-moneda'), campoM.nodo),
    selBolsa(x.bolsa, v => { x.bolsa = v; x.cuenta = cuentaInicial(v, 'ultimaCuenta', SIN_CREDITO); pintar(); }),
    selectorCuenta(x.bolsa, x.cuenta, v => { x.cuenta = v; pintarInfo(); }, SIN_CREDITO),
    esDe && disponible);
  const fijar = (dm, am) => {
    de.moneda = dm; a.moneda = am;
    if (esBase(dm)) { de.cuenta = unica(de.bolsa, 'debito'); a.cuenta = unica(a.bolsa, 'efectivo'); } else { de.cuenta = unica(de.bolsa, 'efectivo'); a.cuenta = unica(a.bolsa, 'debito'); }
    montoDe.fijarMoneda(dm); montoA.fijarMoneda(am);
    if (!esBase(dm)) { const t = tengo(de); if (t > 0) montoDe.input.value = aTextoMonto(t); }
    pintar();
  };

  function pintar() {
    const v = viajeId ? estado.viajes.find(x => x.id === viajeId) : viaje;
    const divisaTengo = listaTenencias(val())[0]?.moneda;
    const divisa = !esBase(a.moneda) ? a.moneda : !esBase(de.moneda) ? de.moneda : divisaViaje || ajuste('ultimaDivisa', 'USD');
    llenar(cont,
      !ed && h('div', { class: 'rapidos envolver' },
        h('button', { type: 'button', class: 'chip', onClick: () => fijar('', divisa) }, `💱 Compré ${divisa}`),
        divisaTengo && h('button', { type: 'button', class: 'chip', onClick: () => fijar(divisaTengo, '') }, `↩️ Regresé mis ${divisaTengo} a ${monedaBase()}`)),
      lado('Di', de, montoDe, true),
      h('div', { class: 'flecha-mover' }, '↓'),
      lado('Me dieron', a, montoA, false),
      info,
      h('div', { class: 'fila-controles' }, chipFecha(fecha, x => { fecha = x; }),
        v && h('button', { type: 'button', class: `chip ${viajeId ? 'activo-chip' : ''}`, onClick: () => { viajeId = viajeId ? null : v.id; pintar(); } }, viajeId ? `${v.emoji || '✈️'} ${v.nombre}` : `${v.emoji || '✈️'} Fuera del viaje`)),
      campo('Nota', nota),
      h('p', { class: 'tenue' }, 'Cambiar dinero no es gasto ni ingreso: tus divisas valen lo que te costaron. Funciona sin internet.'),
      h('div', { class: 'acciones' }, ed && h('button', { class: 'btn secundario peligro-texto', onClick: borrar }, 'Borrar'),
        h('button', { class: 'btn primario grande', onClick: alGuardar }, ed ? 'Guardar cambios' : 'Guardar cambio')));
    pintarInfo();
  }
  async function alGuardar() {
    const c1 = aCentavos(montoDe.input.value), c2 = aCentavos(montoA.input.value);
    if (!(c1 > 0)) return aviso('Escribe cuánto diste.');
    if (!(c2 > 0)) return aviso('Escribe cuánto te dieron.');
    if (!de.cuenta || !a.cuenta) return aviso('Elige las cuentas: de dónde salió y a dónde entró.');
    if ((de.moneda || monedaBase()) === (a.moneda || monedaBase())) return aviso('Elige monedas distintas. Para mover dinero de la misma moneda usa «Mover».');
    const { viajeId: _v, ...previo } = m || {};
    const mov = {
      ...previo, id: m?.id ?? uid(), tipo: 'cambio', moneda: de.moneda, montoC: c1, cuenta: de.cuenta, bolsa: de.bolsa,
      monedaDestino: a.moneda, montoDestinoC: c2, cuentaDestino: a.cuenta, bolsaDestino: a.bolsa, fecha, nota: nota.value.trim(), creado: m?.creado ?? Date.now(),
      ...(viajeId ? { viajeId } : {}),
    };
    const deshacer = await guardarConDeshacer([{ tienda: 'movimientos', poner: mov }]);
    const divisa = !esBase(a.moneda) ? a.moneda : de.moneda;
    if (divisa) fijarAjuste('ultimaDivisa', divisa);
    cerrar();
    aviso(ed ? 'Cambios guardados' : `Cambio guardado: ${fmt(c1, { moneda: de.moneda })} → ${fmt(c2, { moneda: a.moneda })}`, { accion: 'Deshacer', alAccion: deshacer });
  }
  async function borrar() {
    const deshacer = await guardarConDeshacer([{ tienda: 'movimientos', borrar: m.id }]);
    cerrar();
    aviso('Cambio borrado', { accion: 'Deshacer', alAccion: deshacer });
  }
  pintar();
  return cont;
}

const valuarSin = id => valuarDivisas(estado.movimientos.filter(x => x.id !== id));

// ---------- Mover dinero entre cuentas o bolsas ----------

function formMover(m, cerrar, opciones = {}) {
  const ed = !!m;
  const tarjeta = opciones.pagarTarjeta ?? null;
  const b0 = bolsaInicial(tarjeta?.bolsa ?? m?.bolsa ?? 'personal');
  const de = { cuenta: m?.cuenta ?? (tarjeta ? unica(b0, 'debito') : null), bolsa: b0 };
  const a = { cuenta: m?.cuentaDestino ?? tarjeta?.cuenta ?? null, bolsa: bolsaInicial(m?.bolsaDestino ?? b0) };
  let fecha = m?.fecha ?? hoy();
  const eTarjeta = tarjeta ? estadoTarjeta(tarjeta, estado.movimientos) : null;
  const sugerido = eTarjeta ? (eTarjeta.pago?.paraNoIntereses || eTarjeta.deuda) : 0;
  const monto = campoDinero(m ? aTextoMonto(m.montoC) : sugerido > 0 ? aTextoMonto(sugerido) : '');
  const nota = h('input', { type: 'text', value: m?.nota ?? '', placeholder: 'Opcional', maxlength: 120 });
  const dispDe = h('small', { class: 'tenue' });
  const dispA = h('small', { class: 'tenue' });

  const textoCuenta = (lado, s) => {
    if (!lado.cuenta) return '';
    const c = infoCuenta(lado.bolsa, lado.cuenta);
    const donde = `${tieneNegocio() ? `${BOLSAS[lado.bolsa].nombre} · ` : ''}${c.nombre}`;
    if (c.tipo === 'credito') {
      const e = estadoTarjeta(c, estado.movimientos.filter(x => x.id !== m?.id));
      const extra = e.pago?.paraNoIntereses ? ` · para no generar intereses: ${fmt(e.pago.paraNoIntereses)} antes del ${fechaCorta(e.pago.fecha)}` : '';
      return e.deuda ? `Debes ${fmt(e.deuda)} en ${donde}${extra}` : `${donde}: sin deuda`;
    }
    return `Hay ${fmt(s[lado.bolsa]?.[lado.cuenta] ?? 0)} en ${donde}`;
  };
  const pintarDisponible = () => {
    const s = saldos(estado.movimientos.filter(x => x.id !== m?.id));
    dispDe.textContent = textoCuenta(de, s);
    dispA.textContent = infoCuenta(a.bolsa, a.cuenta ?? '').tipo === 'credito' ? textoCuenta(a, s) : '';
    dispDe.hidden = !dispDe.textContent; dispA.hidden = !dispA.textContent;
  };
  const selDe = { b: null, c: null }, selA = { b: null, c: null };
  selDe.c = selectorCuenta(de.bolsa, de.cuenta, x => { de.cuenta = x; pintarDisponible(); });
  selA.c = selectorCuenta(a.bolsa, a.cuenta, x => { a.cuenta = x; pintarDisponible(); });
  selDe.b = selBolsa(de.bolsa, x => { de.bolsa = x; de.cuenta = cuentaInicial(x); selDe.c.cambiarBolsa(x, de.cuenta); pintarDisponible(); });
  selA.b = selBolsa(a.bolsa, x => { a.bolsa = x; a.cuenta = cuentaInicial(x); selA.c.cambiarBolsa(x, a.cuenta); pintarDisponible(); });
  const fijar = (dc, db, ac, ab) => {
    Object.assign(de, { cuenta: dc, bolsa: db });
    Object.assign(a, { cuenta: ac, bolsa: ab });
    selDe.c.cambiarBolsa(db, dc); selA.c.cambiarBolsa(ab, ac);
    selDe.b?.fijar(db); selA.b?.fijar(ab);
    pintarDisponible();
  };
  const hayCredito = cuentasDe(de.bolsa, { tipos: ['credito'] }).length > 0;

  async function alGuardar() {
    const montoC = aCentavos(monto.input.value);
    if (!(montoC > 0)) return aviso('Escribe cuánto moviste.');
    if (!de.cuenta || !a.cuenta) return aviso('Elige de qué cuenta sale y a cuál llega.');
    if (de.cuenta === a.cuenta && de.bolsa === a.bolsa) return aviso('El origen y el destino son iguales.');
    const mov = {
      ...(m || {}), id: m?.id ?? uid(), tipo: 'transferencia', montoC, fecha, cuenta: de.cuenta, bolsa: de.bolsa,
      cuentaDestino: a.cuenta, bolsaDestino: a.bolsa, nota: nota.value.trim(), creado: m?.creado ?? Date.now(),
    };
    const deshacer = await guardarConDeshacer([{ tienda: 'movimientos', poner: mov }]);
    cerrar();
    const aTarjeta = infoCuenta(a.bolsa, a.cuenta).tipo === 'credito';
    aviso(ed ? 'Cambios guardados' : aTarjeta ? `Pago de ${fmt(montoC)} a ${nombreCuenta(a.bolsa, a.cuenta)} registrado` : `Movidos ${fmt(montoC)}`, { accion: 'Deshacer', alAccion: deshacer });
  }
  async function borrar() {
    const deshacer = await guardarConDeshacer([{ tienda: 'movimientos', borrar: m.id }]);
    cerrar();
    aviso('Movimiento borrado', { accion: 'Deshacer', alAccion: deshacer });
  }

  pintarDisponible();
  const b = () => de.bolsa;
  return h('div', { class: 'form' },
    !tarjeta && h('div', { class: 'rapidos envolver' },
      h('button', { type: 'button', class: 'chip', onClick: () => fijar(unica(b(), 'debito'), b(), unica(b(), 'efectivo'), b()) }, '🏧 Saqué del cajero'),
      h('button', { type: 'button', class: 'chip', onClick: () => fijar(unica(b(), 'efectivo'), b(), unica(b(), 'debito'), b()) }, '🏦 Deposité al banco'),
      hayCredito && h('button', { type: 'button', class: 'chip', onClick: () => fijar(unica(b(), 'debito'), b(), unica(b(), 'credito'), b()) }, '💳 Pagué mi tarjeta'),
      tieneNegocio() && h('button', { type: 'button', class: 'chip', onClick: () => fijar(de.cuenta, 'negocio', a.cuenta, 'personal') }, '💼→🙂 Me pagué del negocio'),
      tieneNegocio() && h('button', { type: 'button', class: 'chip', onClick: () => fijar(de.cuenta, 'personal', a.cuenta, 'negocio') }, '🙂→💼 Le metí al negocio')),
    campo('¿Cuánto?', monto.nodo),
    h('div', { class: 'campo' }, h('span', { class: 'etiqueta' }, tarjeta ? '¿De qué cuenta pagaste?' : 'Sale de'), selDe.b, selDe.c, dispDe),
    h('div', { class: 'flecha-mover' }, '↓'),
    h('div', { class: 'campo' }, h('span', { class: 'etiqueta' }, tarjeta ? 'Tarjeta' : 'Llega a'), !tarjeta && selA.b, selA.c, dispA),
    h('div', { class: 'fila-controles' }, chipFecha(fecha, x => { fecha = x; })),
    campo('Nota', nota),
    h('p', { class: 'tenue' }, tarjeta || hayCredito ? 'Mover dinero o pagar tu tarjeta no cuenta como gasto: el gasto se contó cuando compraste con ella.' : 'Mover dinero no cuenta como gasto ni como ingreso.'),
    h('div', { class: 'acciones' }, ed && h('button', { class: 'btn secundario peligro-texto', onClick: borrar }, 'Borrar'),
      h('button', { class: 'btn primario grande', onClick: alGuardar }, ed ? 'Guardar cambios' : tarjeta ? 'Registrar pago' : 'Mover')));
}

// ---------- Ajustes de saldo ----------

export function abrirAjusteSaldo() {
  let bolsa = 'personal', cuenta = null, moneda = '';
  abrirHoja(cerrar => {
    const cont = h('div', { class: 'form' });
    const real = campoDinero('');
    const tasaCampo = campoDinero('');
    const esCredito = () => !!cuenta && infoCuenta(bolsa, cuenta).tipo === 'credito';
    // Monedas de la cuenta: la principal y, si es multimoneda, sus otras monedas (o las divisas que ya tenga).
    const monedasCuenta = () => {
      if (!cuenta || esCredito()) return [];
      const tiene = listaTenencias(valuacion()).filter(t => t.bolsa === bolsa && t.cuenta === cuenta).map(t => t.moneda);
      return [...new Set([...(infoCuenta(bolsa, cuenta).monedas || []), ...tiene])];
    };
    const saldoDe = () => (moneda
      ? listaTenencias(valuacion()).filter(t => t.bolsa === bolsa && t.cuenta === cuenta && t.moneda === moneda).reduce((x, t) => x + t.qty, 0)
      : saldos(estado.movimientos)[bolsa]?.[cuenta] ?? 0);
    const filaMoneda = h('div');
    const filaTasa = h('label', { class: 'campo' });
    const actual = h('p', { class: 'grande' });
    const etqReal = h('span', { class: 'etiqueta' });
    const pintar = () => {
      const ms = monedasCuenta();
      if (moneda && !ms.includes(moneda)) moneda = '';
      llenar(filaMoneda, ms.length > 0 && segmentos([['', monedaBase()], ...ms.map(m => [m, m])], moneda, x => { moneda = x; pintar(); }, 'mini'));
      real.fijarMoneda(moneda);
      const s = saldoDe();
      actual.textContent = !cuenta ? '—' : esCredito() ? (s < 0 ? `Debes ${fmt(-s)}` : s > 0 ? `A favor ${fmt(s)}` : 'Sin deuda') : fmt(s, { moneda });
      etqReal.textContent = esCredito() ? '¿Cuánto debes de verdad? (lo que dice tu banco)' : `¿Cuánto tienes de verdad${moneda ? ` en ${moneda}` : ''}?`;
      const sinTasa = moneda && !tasaActual(valuacion(), moneda);
      llenar(filaTasa, sinTasa && [h('span', { class: 'etiqueta' }, `Si te falta, ¿a cuánto te costó cada ${moneda}? (${monedaBase()})`), tasaCampo.nodo]);
      filaTasa.hidden = !sinTasa;
    };
    const sel = selectorCuenta(bolsa, cuenta, x => { cuenta = x; pintar(); });
    async function alGuardar() {
      if (!cuenta) return aviso('Elige la cuenta.');
      const realC = aCentavos(real.input.value);
      if (Number.isNaN(realC)) return aviso(esCredito() ? 'Escribe cuánto debes de verdad.' : 'Escribe cuánto tienes de verdad.');
      const delta = (esCredito() ? -Math.abs(realC) : realC) - saldoDe();
      if (delta === 0) { cerrar(); return aviso('Ya cuadra, no hubo cambios.'); }
      const mov = { id: uid(), tipo: 'ajuste', montoC: delta, fecha: hoy(), cuenta, bolsa, nota: 'Ajuste de saldo', creado: Date.now() };
      if (moneda) {
        mov.moneda = moneda;
        if (delta > 0 && !tasaActual(valuacion(), moneda)) {
          const t = aCentavos(tasaCampo.input.value) / 100;
          if (!(t > 0)) return aviso(`Escribe a cuánto te costó cada ${moneda}.`);
          mov.tasa = t;
        }
      }
      const deshacer = await guardarConDeshacer([{ tienda: 'movimientos', poner: mov }]);
      cerrar();
      aviso(`Saldo ajustado (${fmt(delta, { signo: true, moneda })})`, { accion: 'Deshacer', alAccion: deshacer });
    }
    pintar();
    llenar(cont,
      barraHoja('Ajustar un saldo', cerrar),
      h('p', { class: 'tenue' }, 'Si lo que tienes en la mano, en el banco o lo que debes en tu tarjeta no coincide con la app, escribe la cantidad real y la app hace el ajuste. No cuenta como gasto ni ingreso.'),
      selBolsa(bolsa, x => { bolsa = x; cuenta = cuentaInicial(x); sel.cambiarBolsa(x, cuenta); pintar(); }),
      sel,
      filaMoneda,
      h('div', { class: 'campo' }, h('span', { class: 'etiqueta' }, 'La app dice'), actual),
      h('label', { class: 'campo' }, etqReal, real.nodo),
      filaTasa,
      h('div', { class: 'acciones' }, h('button', { class: 'btn primario grande', onClick: alGuardar }, 'Ajustar')));
    return cont;
  });
}

function abrirAjusteExistente(m) {
  abrirHoja(cerrar => h('div', { class: 'form' },
    barraHoja(m.tipo === 'ajuste' ? 'Ajuste de saldo' : 'Movimiento', cerrar),
    h('p', { class: 'grande' }, fmt(['prestamo', 'pago-prestamo'].includes(m.tipo) ? -m.montoC : m.montoC, { signo: true, moneda: m.moneda })),
    h('p', { class: 'tenue' }, [m.nota, tieneNegocio() && BOLSAS[m.bolsa]?.nombre, nombreCuenta(m.bolsa, m.cuenta), fechaAmigable(m.fecha)].filter(Boolean).join(' · ')),
    h('div', { class: 'acciones' }, h('button', {
      class: 'btn secundario peligro-texto',
      onClick: async () => { const deshacer = await guardarConDeshacer([{ tienda: 'movimientos', borrar: m.id }]); cerrar(); aviso('Borrado', { accion: 'Deshacer', alAccion: deshacer }); },
    }, 'Borrar'))));
}

const FORMULARIOS = { gasto: formRapido('gasto'), ingreso: formRapido('ingreso'), venta: formVenta, deuda: formDeuda, mover: formMover, cambio: formCambio };
