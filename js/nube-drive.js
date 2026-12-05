/* Respaldo en Google Drive institucional mediante OAuth 2.0 y Drive API. */
(function instalarRespaldoGoogleDrive() {
  'use strict';
  const CLAVE_CLIENTE = 'autoperitia_google_oauth_client_id';
  const CARPETA_RAIZ = 'AutoPeritIA_Respaldo';
  let token = null;
  let tokenExpira = 0;
  let clienteToken = null;
  let archivosRespaldo = [];

  function mostrarEstado(texto, error) {
    const nodo = document.getElementById('estadoDrivePeritIA');
    if (!nodo) return;
    nodo.textContent = texto;
    nodo.classList.toggle('is-error', Boolean(error));
    nodo.classList.toggle('is-ok', !error);
    nodo.setAttribute('aria-live', 'polite');
  }

  function cargarBibliotecaGoogle() {
    if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const existente = document.querySelector('script[data-peritia-google-identity]');
      if (existente) {
        existente.addEventListener('load', resolve, { once: true });
        existente.addEventListener('error', () => reject(new Error('No se pudo cargar el servicio de autenticación de Google.')), { once: true });
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.dataset.peritiaGoogleIdentity = 'true';
      script.onload = resolve;
      script.onerror = () => reject(new Error('No se pudo cargar Google Identity Services.'));
      document.head.appendChild(script);
    });
  }

  async function obtenerToken() {
    const clientId = String(document.getElementById('driveClientIdPeritIA')?.value || '').trim();
    if (!clientId || !clientId.endsWith('.apps.googleusercontent.com')) {
      throw new Error('Ingresá el ID de cliente OAuth de Google Cloud antes de conectar.');
    }
    localStorage.setItem(CLAVE_CLIENTE, clientId);
    if (token && Date.now() < tokenExpira - 60000) return token;
    await cargarBibliotecaGoogle();
    return new Promise((resolve, reject) => {
      clienteToken = google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: 'https://www.googleapis.com/auth/drive.file',
        callback: respuesta => {
          if (respuesta && respuesta.access_token) {
            token = respuesta.access_token;
            tokenExpira = Date.now() + Number(respuesta.expires_in || 3600) * 1000;
            resolve(token);
          } else {
            reject(new Error(respuesta?.error_description || respuesta?.error || 'Google no autorizó el acceso a Drive.'));
          }
        },
        error_callback: error => reject(new Error(error?.message || 'Se canceló la autorización de Google.'))
      });
      clienteToken.requestAccessToken({ prompt: '' });
    });
  }

  async function driveFetch(url, opciones) {
    const accessToken = await obtenerToken();
    const respuesta = await fetch(url, {
      ...(opciones || {}),
      headers: {
        Authorization: 'Bearer ' + accessToken,
        ...((opciones && opciones.headers) || {})
      }
    });
    if (!respuesta.ok) {
      const detalle = await respuesta.text().catch(() => '');
      throw new Error('Google Drive respondió ' + respuesta.status + (detalle ? ': ' + detalle.slice(0, 350) : '.'));
    }
    return respuesta;
  }

  async function buscarOCrearCarpeta() {
    const consulta = "name = '" + CARPETA_RAIZ + "' and mimeType = 'application/vnd.google-apps.folder' and trashed = false";
    const url = 'https://www.googleapis.com/drive/v3/files?q=' + encodeURIComponent(consulta) +
      '&pageSize=20&fields=files(id,name,mimeType)';
    const respuesta = await driveFetch(url);
    const datos = await respuesta.json();
    if (datos.files && datos.files.length) return datos.files[0].id;
    const creada = await driveFetch('https://www.googleapis.com/drive/v3/files?fields=id,name', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: CARPETA_RAIZ, mimeType: 'application/vnd.google-apps.folder' })
    });
    return (await creada.json()).id;
  }

  async function obtenerRegistrosLocales() {
    if (!db) throw new Error('La base local todavía se está inicializando.');
    const tx = db.transaction(['informes'], 'readonly');
    return new Promise((resolve, reject) => {
      const req = tx.objectStore('informes').getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error || new Error('No se pudo leer la base local.'));
    });
  }

  async function subirRespaldo() {
    try {
      mostrarEstado('Conectando con Google Drive…');
      const carpetaId = await buscarOCrearCarpeta();
      const registros = await obtenerRegistrosLocales();
      if (!registros.length) throw new Error('La base local no contiene pericias para respaldar.');
      const registrosSellados = [];
      for (const registroOriginal of registros) {
        const registro = { ...registroOriginal };
        delete registro._integridad;
        registro.identidadRegistro = registro.identidadRegistro ||
          (typeof obtenerIdentidadLegadaPericia === 'function' ? obtenerIdentidadLegadaPericia(registro) : '') || '';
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
      const contenido = JSON.stringify({
        aplicacion: 'AutoPeritIA',
        versionRespaldo: 1,
        creadoEn: new Date().toISOString(),
        cantidad: registrosSellados.length,
        informes: registrosSellados
      });
      const bytes = new TextEncoder().encode(contenido).length;
      const marca = new Date().toISOString().replace(/[:.]/g, '-');
      const nombre = 'AutoPeritIA_Respaldo_' + marca + '.json';
      const inicio = await driveFetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=UTF-8',
          'X-Upload-Content-Type': 'application/json',
          'X-Upload-Content-Length': String(bytes)
        },
        body: JSON.stringify({
          name: nombre,
          mimeType: 'application/json',
          parents: [carpetaId],
          appProperties: { aplicacion: 'AutoPeritIA', tipo: 'respaldo-integral' }
        })
      });
      const urlCarga = inicio.headers.get('Location');
      if (!urlCarga) throw new Error('Google Drive no devolvió la dirección de carga reanudable.');
      const carga = await fetch(urlCarga, {
        method: 'PUT',
        headers: {
          Authorization: 'Bearer ' + token,
          'Content-Type': 'application/json'
        },
        body: new Blob([contenido], { type: 'application/json' })
      });
      if (!carga.ok) {
        const detalle = await carga.text().catch(() => '');
        throw new Error('No se pudo completar la carga en Drive (' + carga.status + '). ' + detalle.slice(0, 250));
      }
      mostrarEstado('Respaldo en la nube completado: ' + registros.length + ' pericias. Se conservó la base local y también los respaldos anteriores.');
      await listarRespaldos(carpetaId, { silencioso: true });
      return true;
    } catch (error) {
      mostrarEstado(error.message || 'No se pudo respaldar en Google Drive.', true);
      return false;
    }
  }

  async function listarRespaldos(idCarpeta, opciones) {
    try {
      const carpetaId = idCarpeta || await buscarOCrearCarpeta();
      const consulta = "'" + carpetaId + "' in parents and name contains 'AutoPeritIA_Respaldo_' and trashed = false";
      const url = 'https://www.googleapis.com/drive/v3/files?q=' + encodeURIComponent(consulta) +
        '&pageSize=100&orderBy=createdTime%20desc&fields=files(id,name,createdTime,size,mimeType)';
      const respuesta = await driveFetch(url);
      const datos = await respuesta.json();
      archivosRespaldo = (datos.files || []).slice().sort((a, b) =>
        Date.parse(b.createdTime || 0) - Date.parse(a.createdTime || 0)
      );
      const selector = document.getElementById('selectorRespaldoDrivePeritIA');
      if (selector) {
        selector.innerHTML = '';
        if (!archivosRespaldo.length) {
          const opcion = document.createElement('option');
          opcion.value = '';
          opcion.textContent = 'No hay respaldos en la nube';
          selector.appendChild(opcion);
        } else {
          archivosRespaldo.forEach(archivo => {
            const opcion = document.createElement('option');
            opcion.value = archivo.id;
            const fecha = archivo.createdTime ? new Date(archivo.createdTime).toLocaleString('es-AR') : 'fecha no disponible';
            opcion.textContent = (archivosRespaldo[0]?.id === archivo.id ? '★ MÁS RECIENTE — ' : '') +
              fecha + ' — ' + archivo.name;
            selector.appendChild(opcion);
          });
          selector.value = archivosRespaldo[0].id;
        }
      }
      if (!opciones?.silencioso) {
        mostrarEstado(archivosRespaldo.length
          ? 'Google Drive conectado. ' + archivosRespaldo.length + ' respaldos disponibles; está seleccionado el más reciente.'
          : 'Google Drive conectado. Todavía no hay respaldos almacenados.');
      }
      return archivosRespaldo;
    } catch (error) {
      mostrarEstado(error.message || 'No se pudieron consultar los respaldos.', true);
      return [];
    }
  }

  async function restaurarRespaldo() {
    try {
      const selector = document.getElementById('selectorRespaldoDrivePeritIA');
      const id = selector?.value;
      if (!id) throw new Error('Seleccioná un respaldo disponible en Google Drive.');
      const archivo = archivosRespaldo.find(item => item.id === id);
      if (!archivo) throw new Error('El respaldo seleccionado ya no está en la lista. Actualizá los respaldos.');
      if (!confirm('Se incorporarán las pericias del respaldo a la base local. Las pericias de identidad distinta no se sobrescriben: se conservan como copias separadas. ¿Continuar?')) return;
      mostrarEstado('Descargando respaldo de Google Drive…');
      const respuesta = await driveFetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(id) + '?alt=media');
      const texto = await respuesta.text();
      const datos = JSON.parse(texto);
      const registros = Array.isArray(datos) ? datos : datos.informes;
      if (!Array.isArray(registros)) throw new Error('El archivo no contiene un respaldo AutoPeritIA válido.');
      const archivoLocal = new File([JSON.stringify(registros)], archivo.name, { type: 'application/json' });
      importarBackupJSON({ target: { files: [archivoLocal], value: '' } });
      mostrarEstado('Respaldo descargado. Se inició la importación con las validaciones habituales de AutoPeritIA.');
    } catch (error) {
      mostrarEstado(error.message || 'No se pudo restaurar el respaldo.', true);
    }
  }

  async function sincronizarConDrive() {
    try {
      mostrarEstado('Buscando el último respaldo y preparando la fusión segura…');
      const carpetaId = await buscarOCrearCarpeta();
      const archivos = await listarRespaldos(carpetaId, { silencioso: true });
      if (!archivos.length) {
        mostrarEstado('Todavía no hay respaldos en la nube. Se creará el primero con la base local.');
        await subirRespaldo();
        return;
      }
      const ultimo = archivos[0];
      const respuesta = await driveFetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(ultimo.id) + '?alt=media');
      const contenido = JSON.parse(await respuesta.text());
      const remotos = Array.isArray(contenido) ? contenido : contenido.informes;
      if (!Array.isArray(remotos)) throw new Error('El último respaldo de Drive no contiene una lista válida de pericias.');
      if (typeof validarEstructuraRegistroPericia !== 'function') {
        throw new Error('No está disponible el validador de respaldos. Actualizá AutoPeritIA y volvé a intentar.');
      }
      const indiceInvalido = remotos.findIndex(registro => !validarEstructuraRegistroPericia(registro));
      if (indiceInvalido !== -1) {
        throw new Error('El respaldo de Google Drive contiene una pericia con estructura inválida (registro ' +
          (indiceInvalido + 1) + '). No se modificó la base local.');
      }

      const registrosLocales = await obtenerRegistrosLocales();
      const mapa = new Map(registrosLocales.filter(item => item && item.id != null).map(item => [String(item.id), item]));
      let incorporados = 0;
      let actualizados = 0;
      let conflictos = 0;
      let duplicados = 0;

      for (const remotoOriginal of remotos) {
        if (!remotoOriginal || remotoOriginal.id == null) throw new Error('El respaldo remoto contiene un registro sin identificador.');
        let remoto = remotoOriginal;
        if (remotoOriginal._integridad) {
          const verificacion = await verificarSelloIntegridadPericia(remotoOriginal);
          remoto = verificacion.registro;
        }
        const clave = String(remoto.id);
        const copiaYaPreservada = Array.from(mapa.values()).find(item =>
          String(item.idConflictoOrigen == null ? '' : item.idConflictoOrigen) === clave &&
          item.firmaConflictoOrigen === obtenerFirmaPericia(remoto)
        );
        if (copiaYaPreservada) {
          duplicados++;
          continue;
        }

        const localMismoId = mapa.get(clave);
        if (!localMismoId) {
          const mismaIdentidad = Array.from(mapa.values()).find(item => mismaIdentidadPericia(item, remoto));
          if (mismaIdentidad) {
            if ((remoto.actualizadoEn || 0) > (mismaIdentidad.actualizadoEn || 0)) {
              const identidad = mismaIdentidad.identidadRegistro || remoto.identidadRegistro ||
                obtenerIdentidadLegadaPericia(mismaIdentidad) || obtenerIdentidadLegadaPericia(remoto);
              mapa.set(String(mismaIdentidad.id), {
                ...remoto, id: mismaIdentidad.id, identidadRegistro: identidad || undefined,
                estadoSync: 'Actualizado desde Google Drive'
              });
              actualizados++;
            } else {
              duplicados++;
            }
            continue;
          }
          remoto.identidadRegistro = remoto.identidadRegistro || obtenerIdentidadLegadaPericia(remoto) || undefined;
          mapa.set(clave, remoto);
          incorporados++;
          continue;
        }

        if (mismaIdentidadPericia(localMismoId, remoto)) {
          if ((remoto.actualizadoEn || 0) > (localMismoId.actualizadoEn || 0)) {
            const identidad = localMismoId.identidadRegistro || remoto.identidadRegistro ||
              obtenerIdentidadLegadaPericia(localMismoId) || obtenerIdentidadLegadaPericia(remoto);
            mapa.set(clave, {
              ...remoto, id: localMismoId.id, identidadRegistro: identidad || undefined,
              estadoSync: 'Actualizado desde Google Drive'
            });
            actualizados++;
          } else {
            duplicados++;
          }
          continue;
        }

        const copia = crearCopiaConflictoPericia(remoto, remoto.id);
        mapa.set(String(copia.id), copia);
        conflictos++;
      }

      const fusionados = Array.from(mapa.values());
      if (!db) throw new Error('La base local dejó de estar disponible durante la sincronización.');
      const tx = db.transaction(['informes'], 'readwrite');
      await new Promise((resolve, reject) => {
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error || new Error('No se pudo confirmar la fusión local.'));
        tx.onabort = () => reject(tx.error || new Error('La fusión local fue cancelada.'));
        const store = tx.objectStore('informes');
        fusionados.forEach(item => store.put(item));
      });
      if (typeof actualizarContadorBD === 'function') actualizarContadorBD();
      if (typeof renderizarBD === 'function') renderizarBD();

      mostrarEstado('Fusión local confirmada: ' + incorporados + ' nuevas, ' + actualizados +
        ' actualizadas, ' + conflictos + ' conflictos preservados y ' + duplicados +
        ' sin cambios. Publicando la base fusionada en Drive…');
      const subidaCorrecta = await subirRespaldo();
      if (!subidaCorrecta) {
        mostrarEstado('La fusión local quedó guardada, pero no se pudo publicar la copia fusionada en Drive. La base local se conserva.', true);
        return;
      }
      mostrarEstado('Sincronización con Drive completada. Nuevas: ' + incorporados +
        '; actualizadas: ' + actualizados + '; conflictos preservados: ' + conflictos +
        '. Se creó un nuevo respaldo sin borrar los anteriores.');
    } catch (error) {
      mostrarEstado(error.message || 'No se pudo completar la sincronización con Google Drive.', true);
    }
  }

  async function conectarDrive() {
    try {
      mostrarEstado('Solicitando autorización de Google…');
      await obtenerToken();
      mostrarEstado('Google Drive conectado para esta sesión. Podés cargar un respaldo o consultar los existentes.');
      await listarRespaldos();
    } catch (error) {
      mostrarEstado(error.message || 'No se pudo conectar Google Drive.', true);
    }
  }

  function instalarPanel() {
    const tab = document.getElementById('tab-basedatos');
    const panelAnterior = document.getElementById('panelVinculacionPeritIA');
    if (!tab || !panelAnterior || document.getElementById('panelDrivePeritIA')) return;
    const panel = document.createElement('section');
    panel.id = 'panelDrivePeritIA';
    panel.style.cssText = 'margin:14px 0;padding:14px;border:1px solid var(--border);border-radius:9px;background:#172033;';
    panel.innerHTML = `
      <h3 style="margin:0 0 8px;">Respaldo en Google Drive institucional</h3>
      <p style="font-size:.88rem;color:var(--muted);">Gestioná los respaldos de la cuenta institucional. Cada operación se abre por separado para mantener despejada la pantalla.</p>

      <details class="sync-accordion" name="autoperitia-sync-options">
        <summary>1. Conectar o configurar Google Drive</summary>
        <div class="sync-accordion-content">
          <p style="font-size:.86rem;color:var(--muted);">Ingresá el ID de cliente OAuth de Google Cloud y autorizá el acceso desde la ventana oficial de Google.</p>
          <label for="driveClientIdPeritIA">ID de cliente OAuth de Google Cloud</label>
          <input id="driveClientIdPeritIA" type="text" autocomplete="off" placeholder="xxxxxxxx.apps.googleusercontent.com" style="width:100%;margin:4px 0 8px;">
          <button type="button" class="btn-primary" id="btnConectarDrivePeritIA">Conectar Google Drive</button>
        </div>
      </details>

      <details class="sync-accordion" name="autoperitia-sync-options">
        <summary>2. Crear un respaldo nuevo en la nube</summary>
        <div class="sync-accordion-content">
          <p style="font-size:.86rem;color:var(--muted);">Crea una copia integral independiente. No elimina respaldos anteriores ni borra datos locales.</p>
          <button type="button" class="btn-success" id="btnSubirDrivePeritIA">Crear respaldo en la nube</button>
        </div>
      </details>

      <details class="sync-accordion" name="autoperitia-sync-options">
        <summary>3. Sincronizar la base local con Google Drive</summary>
        <div class="sync-accordion-content">
          <p style="font-size:.86rem;color:var(--muted);">Compara el respaldo más reciente con la base local y realiza una fusión protegida, conservando las pericias y los conflictos de identidad.</p>
          <button type="button" class="btn-primary" id="btnSincronizarDrivePeritIA">Sincronizar con la nube</button>
        </div>
      </details>

      <details class="sync-accordion" name="autoperitia-sync-options">
        <summary>4. Consultar o restaurar respaldos existentes</summary>
        <div class="sync-accordion-content">
          <button type="button" class="btn-voice" id="btnListarDrivePeritIA">Actualizar lista de respaldos</button>
          <label for="selectorRespaldoDrivePeritIA" style="margin-top:8px;">Respaldos disponibles</label>
          <select id="selectorRespaldoDrivePeritIA" style="width:100%;margin:4px 0 8px;"><option value="">Conectá Google Drive para consultar</option></select>
          <button type="button" class="btn-warning" id="btnRestaurarDrivePeritIA">Restaurar respaldo seleccionado</button>
        </div>
      </details>

      <p id="estadoDrivePeritIA" class="drive-status" role="status" aria-live="polite">Pendiente de configuración OAuth.</p>
      <small style="display:block;color:var(--muted);margin-top:8px;">La conexión requiere Google Drive API y un ID OAuth de tipo «Aplicación web». El ID de cliente no es una contraseña; el permiso se solicita mediante la ventana oficial de Google. La autorización se mantiene en memoria durante la sesión y debe renovarse cuando caduque.</small>
    `;
    panelAnterior.insertAdjacentElement('afterend', panel);
    document.getElementById('driveClientIdPeritIA').value = localStorage.getItem(CLAVE_CLIENTE) || '';
    document.getElementById('btnConectarDrivePeritIA').addEventListener('click', conectarDrive);
    document.getElementById('btnSubirDrivePeritIA').addEventListener('click', subirRespaldo);
    document.getElementById('btnSincronizarDrivePeritIA').addEventListener('click', sincronizarConDrive);
    document.getElementById('btnListarDrivePeritIA').addEventListener('click', () => listarRespaldos());
    document.getElementById('btnRestaurarDrivePeritIA').addEventListener('click', restaurarRespaldo);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', instalarPanel);
  else instalarPanel();
})();
