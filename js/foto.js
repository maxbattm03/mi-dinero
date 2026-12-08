// Fotos de tickets: se reducen y comprimen antes de guardarlas para no llenar el teléfono.
import { uid } from './dinero.js';

const LADO_MAX = 1600;
const CALIDAD = 0.7;

function cargarImagen(archivo) {
  return new Promise((resolver, rechazar) => {
    const url = URL.createObjectURL(archivo);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolver(img); };
    img.onerror = () => { URL.revokeObjectURL(url); rechazar(new Error('No se pudo abrir la foto.')); };
    img.src = url;
  });
}

/** Archivo de imagen → { id, tipo, datos: ArrayBuffer, creado } listo para guardar. */
export async function prepararFoto(archivo) {
  const img = await cargarImagen(archivo);
  const escala = Math.min(1, LADO_MAX / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.round(img.naturalWidth * escala), hgt = Math.round(img.naturalHeight * escala);
  const lienzo = document.createElement('canvas');
  lienzo.width = w;
  lienzo.height = hgt;
  const ctx = lienzo.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, hgt);
  ctx.drawImage(img, 0, 0, w, hgt);
  const blob = await new Promise(r => lienzo.toBlob(r, 'image/jpeg', CALIDAD));
  if (!blob) throw new Error('No se pudo comprimir la foto.');
  return { id: uid(), tipo: 'image/jpeg', datos: await blob.arrayBuffer(), creado: Date.now() };
}

export const urlDeFoto = f => URL.createObjectURL(new Blob([f.datos], { type: f.tipo }));
