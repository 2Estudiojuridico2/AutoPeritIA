/* Vinculación directa entre dispositivos mediante WebRTC DataChannel. */
(function instalarVinculacionDispositivos() {
  'use strict';

  let peer = null;
  let canal = null;
  let transferenciaEntrante = null;
  const TAMANO_FRAGMENTO_TRANSFERENCIA = 12 * 1024;
  const MAX_FRAGMENTOS_TRANSFERENCIA = 8192;
  const MAX_BYTES_TRANSFERENCIA = TAMANO_FRAGMENTO_TRANSFERENCIA * MAX_FRAGMENTOS_TRANSFERENCIA;

  function estado(texto, error) {
    const nodo = document.getElementById('estadoVinculacionPeritIA');
    if (!nodo) return;
    nodo.textContent = texto;
    nodo.style.color = error ? '#fca5a5' : '#a7f3d0';
  }

  function codificarSenal(valor) {
    const bytes = new TextEncoder().encode(JSON.stringify(valor));
    let binario = '';
    for (let i = 0; i < bytes.length; i++) binario += String.fromCharCode(bytes[i]);
    return btoa(binario);
  }

  function decodificarSenal(codigo) {
    const binario = atob(String(codigo || '').trim());
    const bytes = Uint8Array.from(binario, caracter => caracter.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  }

  function esperarRecoleccionICE(conexion) {
    if (conexion.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise((resolve, reject) => {
      const limite = setTimeout(() => {
        limpiar();
        reject(new Error('La red no completó la preparación de la conexión. Verificá que ambos dispositivos estén conectados a la misma Wi-Fi.'));
      }, 30000);
      const cambio = () => {
        if (conexion.iceGatheringState === 'complete') {
          limpiar();
          resolve();
        }
      };
      function limpiar() {
        clearTimeout(limite);
        conexion.removeEventListener('icegatheringstatechange', cambio);
      }
      conexion.addEventListener('icegatheringstatechange', cambio);
    });
  }

  function prepararConexion() {
    if (!window.RTCPeerConnection) throw new Error('Este navegador no admite conexión directa WebRTC.');
    if (peer) peer.close();
    canal = null;
    peer = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
    });
    peer.addEventListener('connectionstatechange', () => {
      if (peer && peer.connectionState === 'connected') estado('Dispositivos conectados. Ya podés transferir las pericias.');
      if (peer && ['failed', 'disconnected'].includes(peer.connectionState)) {
        estado('La conexión se interrumpió. Conservá ambas bases locales y volvé a vincular.', true);
      }
    });
    return peer;
  }

  function configurarCanal(nuevoCanal) {
    canal = nuevoCanal;
    canal.binaryType = 'arraybuffer';
    canal.onopen = () => estado('Conexión establecida. Las dos bases locales siguen intactas.');
    canal.onclose = () => estado('Canal cerrado. Los datos locales permanecen guardados.');
    canal.onerror = () => estado('Se produjo un error en el canal de transferencia.', true);
    canal.onmessage = recibirMensaje;
  }

  async function prepararOferta() {
    try {
      const conexion = prepararConexion();
      configurarCanal(conexion.createDataChannel('autoperitia-transferencia', { ordered: true }));
      const oferta = await conexion.createOffer();
      await conexion.setLocalDescription(oferta);
      await esperarRecoleccionICE(conexion);
      document.getElementById('codigoVinculacionLocal').value = codificarSenal(conexion.localDescription);
      estado('Código de vinculación generado en este dispositivo. Copialo y pegalo en el otro.');
    } catch (error) {
      estado(error.message || 'No se pudo preparar la conexión.', true);
    }
  }

  async function aceptarOferta() {
    try {
      const oferta = decodificarSenal(document.getElementById('codigoVinculacionRemoto').value);
      if (!oferta || oferta.type !== 'offer' || !oferta.sdp) throw new Error('El código recibido no contiene una oferta válida.');
      const conexion = prepararConexion();
      conexion.ondatachannel = evento => configurarCanal(evento.channel);
      await conexion.setRemoteDescription(oferta);
      const respuesta = await conexion.createAnswer();
      await conexion.setLocalDescription(respuesta);
      await esperarRecoleccionICE(conexion);
      document.getElementById('codigoVinculacionLocal').value = codificarSenal(conexion.localDescription);
      estado('Respuesta generada. Copiala y pegala en el dispositivo que inició la vinculación.');
    } catch (error) {
      estado(error.message || 'No se pudo aceptar el código recibido.', true);
    }
  }

  async function aplicarRespuesta() {
    try {
      if (!peer) throw new Error('Primero prepará la conexión en este dispositivo.');
      const respuesta = decodificarSenal(document.getElementById('codigoVinculacionRemoto').value);
      if (!respuesta || respuesta.type !== 'answer' || !respuesta.sdp) throw new Error('El código recibido no contiene una respuesta válida.');
      await peer.setRemoteDescription(respuesta);
      estado('Respuesta aplicada. Esperando que se establezca el canal entre dispositivos…');
    } catch (error) {
      estado(error.message || 'No se pudo completar la vinculación.', true);
    }
  }

  function esperarCanalDisponible() {
    if (!canal || canal.readyState !== 'open') throw new Error('Primero completá la vinculación y esperá el estado «Dispositivos conectados».');
    return canal;
  }

  async function esperarBufferDisponible(conexion) {
    while (conexion.bufferedAmount > 512 * 1024) {
      if (conexion.readyState && conexion.readyState !== 'open') {
        throw new Error('La conexión entre dispositivos se cerró durante la transferencia. Los datos locales permanecen intactos.');
      }
      await new Promise((resolve, reject) => {
        const anterior = conexion.onbufferedamountlow;
        let completado = false;
        const limpiar = () => {
          if (conexion.onbufferedamountlow === liberar) conexion.onbufferedamountlow = anterior;
          conexion.removeEventListener?.('close', alCerrar);
          conexion.removeEventListener?.('error', alCerrar);
        };
        const liberar = () => {
          if (completado) return;
          completado = true;
          limpiar();
          if (conexion.readyState && conexion.readyState !== 'open') {
            reject(new Error('La conexión entre dispositivos se cerró durante la transferencia. Los datos locales permanecen intactos.'));
          } else {
            resolve();
          }
        };
        const alCerrar = () => {
          if (completado) return;
          completado = true;
          limpiar();
          reject(new Error('La conexión entre dispositivos se interrumpió durante la transferencia. Los datos locales permanecen intactos.'));
        };
        conexion.onbufferedamountlow = liberar;
        conexion.addEventListener?.('close', alCerrar, { once: true });
        conexion.addEventListener?.('error', alCerrar, { once: true });
        conexion.bufferedAmountLowThreshold = 256 * 1024;
        // El búfer puede vaciarse antes de que llegue el evento; comprobarlo
        // luego de registrar los listeners evita una espera que nunca finalizaría.
        if (conexion.readyState && conexion.readyState !== 'open') alCerrar();
        else if (conexion.bufferedAmount <= 256 * 1024) liberar();
      });
    }
  }

  async function enviarPericias() {
    try {
      const conexion = esperarCanalDisponible();
      if (!db) throw new Error('La base local todavía se está inicializando.');
      const tx = db.transaction(['informes', 'eliminaciones'], 'readonly');
      const datosLocales = await new Promise((resolve, reject) => {
        let registros = [];
        let eliminaciones = [];
        const reqInformes = tx.objectStore('informes').getAll();
        const reqEliminaciones = tx.objectStore('eliminaciones').getAll();
        reqInformes.onsuccess = () => { registros = reqInformes.result || []; };
        reqEliminaciones.onsuccess = () => { eliminaciones = reqEliminaciones.result || []; };
        reqInformes.onerror = () => {
          try { tx.abort(); } catch (_) {}
          reject(reqInformes.error || new Error('No se pudieron leer las pericias locales.'));
        };
        reqEliminaciones.onerror = () => {
          try { tx.abort(); } catch (_) {}
          reject(reqEliminaciones.error || new Error('No se pudieron leer las eliminaciones locales.'));
        };
        tx.oncomplete = () => resolve({ registros, eliminaciones });
        tx.onerror = () => reject(tx.error || new Error('No se pudo leer la base local para transferirla.'));
        tx.onabort = () => reject(tx.error || new Error('Se canceló la lectura de la base local.'));
      });
      const registros = await window.AutoPeritIAAdjuntosLocales.hidratarRegistrosDesdeAdjuntos(db, datosLocales.registros);
      if (typeof window.autoperitiaNormalizarEliminaciones !== 'function') {
        throw new Error('No está disponible la validación de eliminaciones. Actualizá AutoPeritIA en ambos dispositivos y volvé a intentar.');
      }
      const eliminadas = window.autoperitiaNormalizarEliminaciones(datosLocales.eliminaciones);
      // Sellar copias de los registros antes de transferirlos. La base local no se modifica.
      const registrosSellados = [];
      for (const registroOriginal of registros) {
        const registro = { ...registroOriginal };
        delete registro._integridad;
        registro.identidadRegistro = registro.identidadRegistro ||
          (typeof obtenerIdentidadLegadaPericia === 'function' ? obtenerIdentidadLegadaPericia(registro) : '') || '';
        if (typeof calcularHuellaSHA256 !== 'function' ||
            typeof obtenerClaveNaturalPericia !== 'function') {
          throw new Error('No están disponibles las funciones de integridad. Actualizá AutoPeritIA y volvé a intentar.');
        }
        const huella = await calcularHuellaSHA256(JSON.stringify(registro));
        registro._integridad = {
          version: 1,
          algoritmo: 'SHA-256',
          huella: huella,
          registroId: String(registro.id),
          identidadRegistro: String(registro.identidadRegistro || ''),
          claveExpediente: obtenerClaveNaturalPericia(registro)
        };
        registrosSellados.push(registro);
      }
      // El sobre transporta registros y tombstones. El receptor aplica ambos en una
      // única transacción para que un borrado remoto no pueda resucitarse.
      const sobreTransferencia = {
        aplicacion: 'AutoPeritIA',
        tipo: 'transferencia-dispositivos',
        version: 1,
        cantidad: registrosSellados.length,
        informes: registrosSellados,
        eliminadas
      };
      // Enviar UTF-8 binario evita el incremento aproximado del 33 % que introduce Base64.
      const contenido = new TextEncoder().encode(JSON.stringify(sobreTransferencia));
      const id = String(window.crypto?.getRandomValues
        ? window.crypto.getRandomValues(new Uint32Array(1))[0]
        : Math.floor(Math.random() * 0x100000000));
      const tamano = TAMANO_FRAGMENTO_TRANSFERENCIA;
      const total = Math.ceil(contenido.length / tamano);
      if (total < 1 || total > MAX_FRAGMENTOS_TRANSFERENCIA || contenido.byteLength > MAX_BYTES_TRANSFERENCIA) {
        throw new Error('La transferencia supera el límite seguro de 96 MB. Usá Google Drive para enviar este conjunto sin arriesgar la memoria del dispositivo.');
      }
      conexion.send('BEGIN|' + id + '|' + total);
      for (let i = 0; i < total; i++) {
        await esperarBufferDisponible(conexion);
        const fragmento = contenido.subarray(i * tamano, Math.min((i + 1) * tamano, contenido.length));
        const paquete = new Uint8Array(8 + fragmento.length);
        const vistaPaquete = new DataView(paquete.buffer);
        vistaPaquete.setUint32(0, Number(id));
        vistaPaquete.setUint32(4, i);
        paquete.set(fragmento, 8);
        conexion.send(paquete.buffer);
      }
      conexion.send('END|' + id);
      estado('Transferencia enviada: ' + registros.length + ' pericias. Esperando confirmación del otro dispositivo.');
    } catch (error) {
      estado(error.message || 'No se pudo enviar la base local.', true);
    }
  }

  function recibirMensaje(evento) {
    if (evento.data instanceof ArrayBuffer) {
      const transferencia = transferenciaEntrante;
      if (!transferencia) return;
      if (evento.data.byteLength < 9 || evento.data.byteLength > 8 + TAMANO_FRAGMENTO_TRANSFERENCIA) {
        transferenciaEntrante = null;
        estado('Se rechazó un fragmento de transferencia con tamaño inválido. No se importó ningún dato.', true);
        return;
      }
      const paquete = new Uint8Array(evento.data);
      const vistaPaquete = new DataView(evento.data);
      const id = vistaPaquete.getUint32(0);
      const indice = vistaPaquete.getUint32(4);
      if (id === Number(transferencia.id) && indice < transferencia.total &&
          transferencia.bloques[indice] === undefined) {
        transferencia.bloques[indice] = paquete.slice(8);
        transferencia.recibidos++;
      }
      return;
    }
    const mensaje = String(evento.data || '');
    const partes = mensaje.split('|');
    const tipo = partes[0];
    if (tipo === 'BEGIN') {
      const total = Number(partes[2]);
      if (!Number.isSafeInteger(total) || total < 1 || total > MAX_FRAGMENTOS_TRANSFERENCIA) {
        estado('Se rechazó una transferencia con tamaño inválido o superior a 96 MB. Usá Google Drive para conjuntos mayores.', true);
        transferenciaEntrante = null;
        return;
      }
      if (!partes[1]) {
        estado('Se rechazó una transferencia sin identificador.', true);
        transferenciaEntrante = null;
        return;
      }
      transferenciaEntrante = { id: partes[1], total: total, bloques: new Array(total), recibidos: 0 };
      estado('Recibiendo respaldo del otro dispositivo…');
      return;
    }
    if (tipo === 'END' && transferenciaEntrante && partes[1] === transferenciaEntrante.id) {
      const transferencia = transferenciaEntrante;
      transferenciaEntrante = null;
      if (transferencia.recibidos !== transferencia.total) {
        estado('La transferencia llegó incompleta. No se importó ningún dato.', true);
        return;
      }
      try {
        const longitud = transferencia.bloques.reduce((total, bloque) => total + bloque.byteLength, 0);
        const bytes = new Uint8Array(longitud);
        let desplazamiento = 0;
        transferencia.bloques.forEach(bloque => {
          bytes.set(bloque, desplazamiento);
          desplazamiento += bloque.byteLength;
        });
        const json = new TextDecoder().decode(bytes);
        JSON.parse(json);
        const archivo = new File([json], 'Transferencia_AutoPeritIA.json', { type: 'application/json' });
        importarBackupJSON({ target: { files: [archivo], value: '' } });
        estado('Respaldo recibido. Se inició la importación con las validaciones de integridad y conflictos habituales.');
      } catch (error) {
        estado('No se pudo procesar la transferencia recibida: ' + (error.message || error), true);
      }
    }
  }

  function copiarCodigo() {
    const campo = document.getElementById('codigoVinculacionLocal');
    if (!campo || !campo.value) {
      estado('Todavía no hay un código local para copiar.', true);
      return;
    }
    campo.focus();
    campo.select();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(campo.value).then(
        () => estado('Código copiado.'),
        () => estado('Seleccioná el código y copialo manualmente.')
      );
    } else {
      estado('Código seleccionado. Copialo manualmente.');
    }
  }

  function cerrarVinculacion() {
    if (peer) peer.close();
    peer = null;
    canal = null;
    transferenciaEntrante = null;
    estado('Vinculación cerrada. No se borró ninguna pericia.');
  }

  function instalarPanel() {
    const tab = document.getElementById('tab-basedatos');
    const aviso = tab && tab.querySelector('.notice-box');
    if (!aviso || document.getElementById('panelVinculacionPeritIA')) return;
    const panel = document.createElement('section');
    panel.id = 'panelVinculacionPeritIA';
    panel.style.cssText = 'margin:14px 0;padding:14px;border:1px solid var(--border);border-radius:9px;background:#172033;';
    panel.innerHTML = `
      <h3 style="margin:0 0 8px;">Vinculación directa teléfono ⇄ PC</h3>
      <p style="font-size:.88rem;color:var(--muted);">Conectá ambos dispositivos a Internet. El intercambio se establece directamente entre navegadores mediante WebRTC; no utiliza una cuenta ni un servidor de almacenamiento. La señal se intercambia copiando y pegando un código en cada equipo.</p>

      <details class="sync-accordion" name="autoperitia-sync-options">
        <summary>1. Vincular los dispositivos</summary>
        <div class="sync-accordion-content">
          <p style="font-size:.86rem;color:var(--muted);">En el primer dispositivo, prepará la conexión y copiá el código generado. En el segundo, pegalo y aceptá la oferta. Luego devolvé el código de respuesta al primero para completar la vinculación.</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin:10px 0;">
            <button type="button" class="btn-primary" id="btnCrearOfertaPeritIA">Preparar este dispositivo</button>
            <button type="button" class="btn-success" id="btnAceptarOfertaPeritIA">Aceptar oferta recibida</button>
            <button type="button" class="btn-voice" id="btnAplicarRespuestaPeritIA">Aplicar respuesta recibida</button>
            <button type="button" class="btn-warning" id="btnCerrarVinculacionPeritIA">Cerrar conexión</button>
          </div>
          <label for="codigoVinculacionRemoto">Código recibido del otro dispositivo</label>
          <textarea id="codigoVinculacionRemoto" rows="3" style="width:100%;font-family:monospace;font-size:.78rem;" placeholder="Pegá aquí el código que te enviaron"></textarea>
          <label for="codigoVinculacionLocal" style="margin-top:8px;">Código generado en este dispositivo</label>
          <textarea id="codigoVinculacionLocal" rows="3" readonly style="width:100%;font-family:monospace;font-size:.78rem;" placeholder="Aquí aparecerá el código para copiar al otro dispositivo"></textarea>
          <button type="button" class="btn-voice" id="btnCopiarCodigoPeritIA" style="margin-top:8px;">Copiar mi código</button>
        </div>
      </details>

      <details class="sync-accordion" name="autoperitia-sync-options">
        <summary>2. Transferir las pericias entre dispositivos</summary>
        <div class="sync-accordion-content">
          <p style="font-size:.86rem;color:var(--muted);">Esta operación envía las pericias y las marcas de eliminación de este dispositivo al otro. No modifica la base local del emisor. Para sincronizar eliminaciones y evitar que reaparezcan registros borrados, ambos dispositivos deben tener la versión actualizada de AutoPeritIA.</p>
          <button type="button" class="btn-success" id="btnEnviarPericiasPeritIA">Enviar pericias y eliminaciones</button>
          <small style="display:block;color:var(--muted);margin-top:8px;">La recepción utiliza el importador habitual: verifica los sellos SHA-256, combina los tombstones en una transacción atómica, actualiza la misma pericia cuando corresponde y conserva como copias los conflictos de identidad.</small>
        </div>
      </details>

      <p id="estadoVinculacionPeritIA" role="status" aria-live="polite" style="font-size:.86rem;margin:10px 0 0;color:#a7f3d0;">Sin vincular.</p>
    `;
    aviso.insertAdjacentElement('afterend', panel);
    document.getElementById('btnCrearOfertaPeritIA').addEventListener('click', prepararOferta);
    document.getElementById('btnAceptarOfertaPeritIA').addEventListener('click', aceptarOferta);
    document.getElementById('btnAplicarRespuestaPeritIA').addEventListener('click', aplicarRespuesta);
    document.getElementById('btnCopiarCodigoPeritIA').addEventListener('click', copiarCodigo);
    document.getElementById('btnEnviarPericiasPeritIA').addEventListener('click', enviarPericias);
    document.getElementById('btnCerrarVinculacionPeritIA').addEventListener('click', cerrarVinculacion);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', instalarPanel);
  else instalarPanel();
})();
