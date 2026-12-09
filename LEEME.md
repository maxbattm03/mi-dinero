# Mi Dinero — cómo usarla

App para controlar tu dinero desde el iPhone. Funciona sin internet y sin Claude. Tus datos se guardan **solo en tu teléfono**.

Al abrirla por primera vez eliges tu moneda, si tienes negocio y qué secciones quieres (Deudas, Viajes). Todo eso se cambia después en Ajustes ⚙️ → Secciones.

## Instalarla en el iPhone (una sola vez)
1. Abre el enlace de la app en **Safari** (no en Chrome ni dentro de Instagram o WhatsApp).
2. Toca **Compartir** (el cuadro con la flecha ⬆️) → **Agregar a inicio** → **Agregar**.
3. Ábrela desde el ícono verde con el **$**. Desde ahí ya funciona sin internet.

> Importante: si la usas desde Safari sin instalarla, Safari puede borrar tus datos después de 7 días sin abrirla.

## Uso diario
- **Botón + verde**: registra un gasto: monto → cuenta («Sale de») → categoría → Guardar. Arriba puedes cambiar a Ingreso, Venta, Deuda, Mover o Cambio.
- **Cuentas y tarjetas** (Ajustes): agrega tus bancos, tarjetas de débito y de crédito con su nombre. En Inicio ves el saldo de cada una; en las de crédito, cuánto debes y cuánto tienes disponible. Con el día de corte y de pago, Inicio te avisa cuánto pagar para no generar intereses. Comprar con la tarjeta de crédito es gasto ese día; pagarla es «Mover» (botón «Pagar la tarjeta»), no otro gasto. Si prefieres que no pregunte la cuenta cada vez, prende «Recordar la última cuenta».
- **Gastos fijos** (Inicio → «📌 Fijos» o Ajustes): renta, Spotify, celular, la luz… Agrégalos con «＋ Nuevo» o tocando «🔁 Se repite» al registrar un gasto (cada mes, cada 2 meses como la luz, cada 3, cada 6 o cada año). Cuando toca, Inicio te muestra «Registrar» (abre el gasto ya lleno; si cambió el monto, escribe el nuevo) o «Saltar». Pueden ir divididos con tu roomie. La lista te dice cuánto te cuestan al mes.
- **Meses sin intereses**: al registrar un gasto con tarjeta de crédito toca «📆 A meses» y elige 3, 6, 9, 12, 18 o 24. La tarjeta queda debiendo el total (baja tu disponible), pero cada mes solo cuenta como gasto la mensualidad y el aviso «para no generar intereses» solo pide lo que ya te cobraron. En la tarjeta ves cada compra a meses, cuántas mensualidades van y cuánto falta.
- **Cuentas con varias monedas** (por ejemplo Revolut con pesos y euros): al crear o editar la cuenta agrega «Otras monedas», cuánto tienes y a cuánto te costó. Cada gasto lo registras en su moneda: en EUR elige «Revolut EUR» y se descuenta de tus euros; en pesos, de tus pesos. Para pasar pesos a euros dentro de la cuenta usa «Cambio». En Inicio ves cada moneda y el total aproximado.
- **¿Pagaste lo de alguien más?** Si tienes prendido «Deudas», al guardar cada gasto la app pregunta «¿Es todo tuyo?». Si dices que no, escribes quién te debe y cuánto (partes iguales o cada quien su monto) y tocas «Guardar»: la tarjeta o cuenta se descuenta completa, tu gasto es solo tu parte y lo demás queda en «Me deben». También puedes usar «➗ Dividir» antes de guardar.
- **Personal / Negocio** (si prendiste Negocio): elige a qué bolsa va cada movimiento. Arriba en Inicio puedes ver Todo, solo Personal o solo Negocio.
- **Venta**: pon cuánto cobras, cuánto te pagaron ya y lo que te cuesta esa venta (material, traslados…). La app te dice cuánto te queda limpio. Si te quedan a deber, se anota sola en «Me deben». Si un costo aún no lo pagas, márcalo «Lo debo» con el nombre del proveedor: se anota en «Yo debo», cuenta como costo el día de la venta y pagarle después no es otro gasto. Le abonas desde la venta, desde Deudas o cuando registras que el cliente te pagó.
- **Deudas → Me deben**: toca a la persona y luego «Ya me pagó todo» o «Me dio una parte».
- **Deudas → Yo debo**: lo que te prestaron (no cuenta como ingreso ni el pago como gasto) o lo que te fiaron (cada pago cuenta como gasto de su categoría). Puede ser a plazos; Inicio te avisa los pagos de la semana.
- **Viajes**: crea un viaje con sus monedas. «Cambié dinero» guarda tu tipo de cambio real; los gastos en euros, dólares, etc. valen lo que te costó esa moneda. Con tarjeta anotas lo que te cobró el banco (o se estima y luego lo corriges). «Dividir» anota tu parte como gasto y la de cada amigo en «Me deben».
- **Inversiones** (Inicio → «📈 Inversiones»): agrega cada inversión (Cetes, cajita, acciones, cripto…), personal o del negocio y en su moneda. «Meter dinero» lo saca de una cuenta o solo lo anota (lo que ya tenías); «Sacar dinero» lo regresa a una cuenta. «Actualizar valor» cuando veas cuánto vale: la app te dice cuánto ganas o pierdes. Nada de esto cuenta como gasto ni ingreso. En Inicio ves lo invertido aparte y el total «Con inversiones».
- **Mover**: retiros del cajero, depósitos, pagar tu tarjeta o «me pagué del negocio». No cuentan como gasto.
- **Resumen**: a dónde se fue tu dinero cada mes y cómo va el negocio.
- **Deshacer**: después de guardar o borrar aparece «Deshacer» unos segundos.

## Respaldo (cada semana)
Ajustes ⚙️ → **Hacer respaldo** → Guardar archivo → **Guardar en Archivos** → iCloud Drive.
Para recuperarlo en otro teléfono: instala la app → Ajustes → **Restaurar un respaldo** → elige el ZIP.
**Exportar a Excel** está en el mismo lugar; el Excel no lleva las fotos, el respaldo sí.

## Qué no hace (todavía)
- Leer tickets automáticamente: es la fase 2.
- Bloqueo con Face ID: solo PIN de 4 números, que tapa la pantalla pero no cifra los datos.
- Cada costo pagado de una venta sale de la misma cuenta que la venta.
- Meses sin intereses ni el cálculo de intereses de la tarjeta: solo te dice cuánto pagar para no generarlos.
- Tipos de cambio de internet: las divisas valen lo que te costaron, no el precio del día.
- Cambiar la moneda principal no convierte los montos; solo cambia el símbolo.

---
## Para quien la mantenga
- Sin compilación ni dependencias: HTML + CSS + JavaScript (módulos ES). Datos en IndexedDB y montos en centavos enteros.
- Pruebas: `npm test` (lógica, ZIP, Excel y respaldo).
- Probar en la computadora: `node herramientas/servidor.js 47231` y abrir http://localhost:47231/
- **Al cambiar cualquier archivo de la app, sube `VERSION` en `sw.js`.** Si no, los teléfonos instalados no reciben el cambio. Si agregas archivos, inclúyelos en la lista `ARCHIVOS` de `sw.js`.
- Íconos: `python -I herramientas/iconos.py icons`.
