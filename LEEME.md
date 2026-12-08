# Mi Dinero — cómo usarla

App para controlar tu dinero personal y de negocio desde el iPhone. Funciona sin internet y sin Claude. Tus datos se guardan **solo en tu teléfono**.

## Instalarla en el iPhone (una sola vez)
1. Abre el enlace de la app en **Safari** (no en Chrome ni dentro de Instagram o WhatsApp).
2. Toca **Compartir** (el cuadro con la flecha ⬆️) → **Agregar a inicio** → **Agregar**.
3. Ábrela desde el ícono verde con el **$**. Desde ahí ya funciona sin internet.

> Importante: si la usas desde Safari sin instalarla, Safari puede borrar tus datos después de 7 días sin abrirla.

## Uso diario
- **Botón + verde**: registra un gasto en 3 toques: monto → categoría → Guardar. Arriba puedes cambiar a Ingreso, Venta, Me deben o Mover.
- **Personal / Negocio**: elige a qué bolsa va cada movimiento. Arriba en Inicio puedes ver Todo, solo Personal o solo Negocio.
- **Venta**: pon cuánto cobras, cuánto te pagaron ya y lo que te cuesta esa venta (material, traslados…). La app te dice cuánto te queda limpio. Si te quedan a deber, se anota sola en «Me deben».
- **Me deben**: toca a la persona y luego «Ya me pagó todo» o «Me dio una parte».
- **Mover**: retiros del cajero, depósitos o «me pagué del negocio». No cuentan como gasto.
- **Resumen**: a dónde se fue tu dinero cada mes y cómo va el negocio.
- **Deshacer**: después de guardar o borrar aparece «Deshacer» unos segundos.

## Respaldo (cada semana)
Ajustes ⚙️ → **Hacer respaldo** → Guardar archivo → **Guardar en Archivos** → iCloud Drive.
Para recuperarlo en otro teléfono: instala la app → Ajustes → **Restaurar un respaldo** → elige el ZIP.
**Exportar a Excel** está en el mismo lugar; el Excel no lleva las fotos, el respaldo sí.

## Qué no hace (todavía)
- Leer tickets automáticamente: es la fase 2.
- Bloqueo con Face ID: solo PIN de 4 números, que tapa la pantalla pero no cifra los datos.
- Cada costo de una venta sale de la misma cuenta que la venta.

---
## Para quien la mantenga
- Sin compilación ni dependencias: HTML + CSS + JavaScript (módulos ES). Datos en IndexedDB y montos en centavos enteros.
- Pruebas: `npm test` (lógica, ZIP, Excel y respaldo).
- Probar en la computadora: `node herramientas/servidor.js 47231` y abrir http://localhost:47231/
- **Al cambiar cualquier archivo de la app, sube `VERSION` en `sw.js`.** Si no, los teléfonos instalados no reciben el cambio. Si agregas archivos, inclúyelos en la lista `ARCHIVOS` de `sw.js`.
- Íconos: `python -I herramientas/iconos.py icons`.
