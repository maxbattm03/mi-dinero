// Gastos fijos: renta, Spotify, celular, la luz con el roomie… La app los recuerda cuando tocan y tú los confirmas.
// Un fijo no mueve dinero por sí solo: al registrarlo se guarda un gasto normal (o dividido) y el fijo pasa a la siguiente fecha.
import { h, llenar, abrirHoja, barraHoja, aviso, vacio } from './ui.js';
import { estado, guardarConDeshacer, categoria, alCambiar } from './estado.js';
import { BOLSAS, CADA_MESES, siguienteFijo, parteFijo, fijosPorAvisar, costoMensualFijos, bolsasDeVista } from './calc.js';
import { fmt, fechaAmigable, fechaCorta } from './dinero.js';
import { tieneNegocio, vistaActual } from './modulos.js';
import { nombreCuenta } from './cuentas.js';
import { abrirCaptura } from './formularios.js';

const GRIS = '#8A8F98';
const nombreFijo = f => f.nombre || categoria(f.categoriaId)?.nombre || 'Gasto fijo';
const cuandoToca = x => (x.dias < 0 ? `tocaba ${fechaAmigable(x.fecha).toLowerCase()}` : x.dias === 0 ? 'toca hoy' : x.dias === 1 ? 'toca mañana' : `toca en ${x.dias} días`);

export function nuevoFijo() {
  abrirCaptura('gasto', null, { plantilla: {}, fijo: true, titulo: 'Nuevo gasto fijo' });
}
export function editarFijo(f) {
  abrirCaptura('gasto', null, { plantilla: f, fijo: true, titulo: 'Editar gasto fijo' });
}
/** Abre el gasto ya lleno para que lo confirmes (o corrijas el monto). */
export function registrarFijo(f) {
  abrirCaptura('gasto', null, { recurrente: f, fijo: true, titulo: nombreFijo(f) });
}
export async function saltarFijo(f) {
  const sig = siguienteFijo(f);
  const deshacer = await guardarConDeshacer([{ tienda: 'fijos', poner: { ...f, proxima: sig } }]);
  aviso(`Saltado. El siguiente: ${fechaCorta(sig)}`, { accion: 'Deshacer', alAccion: deshacer });
}

/** Inicio: los fijos que ya tocan (con «Registrar» y «Saltar») y los de los próximos 3 días. */
export function seccionFijos(vista) {
  if (!estado.fijos.length) return null;
  const lista = fijosPorAvisar(estado.fijos, undefined, 3, vista);
  if (!lista.length) return null;
  const hayVencidos = lista.some(x => x.dias <= 0);
  return h('section', { class: 'tarjeta proximos' },
    h('div', { class: 'titulo-seccion' }, h('h2', null, hayVencidos ? '📌 Gastos fijos por registrar' : '📌 Gastos fijos que vienen'),
      h('button', { class: 'btn-texto', onClick: abrirFijos }, 'Ver todos')),
    h('div', { class: 'lista' }, lista.map(x => {
      const cat = categoria(x.f.categoriaId);
      const toca = x.dias <= 0;
      return h('div', { class: 'fila-mov estatica fila-fijo' },
        h('span', { class: 'icono-cat', style: { background: (cat?.color ?? GRIS) + '22' } }, cat?.icono ?? '📌'),
        h('span', { class: 'fila-texto' },
          h('span', { class: 'fila-titulo' }, `${nombreFijo(x.f)} · ${fmt(x.f.montoC)}`),
          h('span', { class: `fila-sub ${x.dias < 0 ? 'neg' : ''}` }, [cuandoToca(x), x.pendientes > 1 && `${x.pendientes} sin registrar`, x.f.division?.personas?.length && `➗ con ${x.f.division.personas.join(', ')}`].filter(Boolean).join(' · '))),
        h('span', { class: 'fijo-botones' },
          toca && h('button', { class: 'btn chico secundario', onClick: () => saltarFijo(x.f) }, 'Saltar'),
          h('button', { class: `btn chico ${toca ? 'primario' : 'secundario'}`, onClick: () => registrarFijo(x.f) }, toca ? 'Registrar' : 'Ya lo pagué')));
    })));
}

/** Lista de todos los fijos, con lo que te cuestan al mes. */
export function abrirFijos() {
  abrirHoja(cerrar => {
    const cont = h('div', { class: 'detalle-deuda' });
    const fila = f => {
      const cat = categoria(f.categoriaId);
      const parte = parteFijo(f);
      return h('button', { class: 'fila-mov', onClick: () => editarFijo(f) },
        h('span', { class: 'icono-cat', style: { background: (cat?.color ?? GRIS) + '22' } }, cat?.icono ?? '📌'),
        h('span', { class: 'fila-texto' },
          h('span', { class: 'fila-titulo' }, nombreFijo(f)),
          h('span', { class: 'fila-sub' }, [`${CADA_MESES[f.cadaMeses || 1]}, día ${f.dia}`, `próximo ${fechaCorta(f.proxima)}`, nombreCuenta(f.bolsa, f.cuenta),
            f.division?.personas?.length && `➗ tu parte ${fmt(parte)}`].filter(Boolean).join(' · '))),
        h('span', { class: 'fila-monto neg' }, fmt(f.montoC)));
    };
    const pintar = () => {
      const vista = vistaActual();
      const bolsas = tieneNegocio() ? bolsasDeVista(vista) : ['personal'];
      const de = b => estado.fijos.filter(f => f.bolsa === b).sort((a, z) => (a.proxima < z.proxima ? -1 : 1));
      const total = costoMensualFijos(estado.fijos, vista);
      llenar(cont,
        barraHoja('Gastos fijos', cerrar, h('button', { class: 'btn-texto', onClick: nuevoFijo }, '＋ Nuevo')),
        !estado.fijos.length
          ? vacio('📌', 'Aún no tienes gastos fijos', 'Renta, Spotify, celular, gym, la luz… Agrégalos y la app te los recuerda cuando toca; tú solo confirmas. También puedes tocar «🔁 Se repite» al registrar un gasto.',
            h('button', { class: 'btn primario', onClick: nuevoFijo }, '＋ Agregar gasto fijo'))
          : [
            h('div', { class: 'deuda-cabeza' },
              h('p', { class: 'tenue' }, 'Tus gastos fijos te cuestan al mes'),
              h('p', { class: 'grande' }, `≈ ${fmt(total)}`),
              h('small', { class: 'tenue' }, 'Tu parte. Los que se pagan cada 2 meses o cada año van repartidos por mes.')),
            bolsas.map(b => de(b).length > 0 && [
              bolsas.length > 1 && h('h3', { class: 'titulo-chico' }, `${BOLSAS[b].icono} ${BOLSAS[b].nombre}`),
              h('div', { class: 'lista grupo' }, de(b).map(fila)),
            ]),
          ]);
    };
    const quitar = alCambiar(() => { if (cont.isConnected) pintar(); else quitar(); });
    pintar();
    return cont;
  }, { completa: true });
}
