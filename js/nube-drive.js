/* Respaldo en Google Drive institucional mediante OAuth 2.0 y Drive API. */
(function instalarRespaldoGoogleDrive() {
  'use strict';
  const almacenamientoLocalDrive = () => window.AutoPeritIALocalStorage || localStorage;
  const CLAVE_CLIENTE = 'autoperitia_google_oauth_client_id';
  const CARPETA_RAIZ = 'autoperitia';
  const CARPETA_RAIZ_LEGADA = 'AutoPeritIA_Respaldo';
  let token = null;
  let tokenExpira = 0;
  let clienteToken = null;
  let archivosRespaldo = [];
  // Caché de estados ya descargados y validados durante esta sesión.
  // Drive sigue consultándose por metadatos, pero el JSON solo se vuelve a bajar si cambió.
  const cacheEstadosDrive = new Map();
  // Evita volver a calcular SHA-256 sobre el mismo objeto ya validado en esta sesión.
  const registrosDriveVerificados = new WeakSet();
  let sincronizacionEnCurso = false;
  let respaldoEnCurso = false;
  let sincronizacionPendiente = false;
  let proximaSyncSilenciosa = true;
  let temporizadorSync = null;
  let temporizadorDebounce = null;
  let renovacionSolicitadaPara = 0;
  const CLAVE_DISPOSITIVO = 'autoperitia_drive_device_id';
  const CLAVE_ELIMINACIONES = 'autoperitia_drive_eliminaciones';
  const CLAVE_DETECTAR_BORRADOS = 'autoperitia_drive_detectar_borrados';
  const CLAVE_MODO_SINCRONIZACION = 'autoperitia_drive_sync_mode';
  const MODOS_SINCRONIZACION = ['manual', 'wifi', 'automatic'];

  function obtenerModoSincronizacion() {
    try {
      const modo = almacenamientoLocalDrive().getItem(CLAVE_MODO_SINCRONIZACION);
      return MODOS_SINCRONIZACION.includes(modo) ? modo : 'manual';
    } catch (_) {
      return 'manual';
    }
  }

  function puedeSincronizarAutomaticamente() {
    if (navigator.onLine === false) return false;
    const modo = obtenerModoSincronizacion();
    if (modo === 'automatic') return true;
    if (modo !== 'wifi') return false;
    // No inferir Wi-Fi a partir de effectiveType: puede ser una red celular.
    // Si el navegador no informa el tipo de conexión, se mantiene el modo manual.
    return String(navigator.connection?.type || '').toLowerCase() === 'wifi';
  }

  function configurarModoSincronizacion(modo) {
    if (!MODOS_SINCRONIZACION.includes(modo)) modo = 'manual';
    try {
      almacenamientoLocalDrive().setItem(CLAVE_MODO_SINCRONIZACION, modo);
    } catch (error) {
      mostrarEstado('No se pudo guardar la preferencia de sincronización. Se mantiene el modo manual.', true);
      modo = 'manual';
    }
    const selector = document.getElementById('modoSincronizacionDrivePeritIA');
    if (selector) selector.value = modo;
    if (modo === 'manual') {
      clearInterval(temporizadorSync);
      clearTimeout(temporizadorDebounce);
      mostrarEstado('Drive conectado: sincronización manual. La base local sigue funcionando sin depender de la nube.');
      return;
    }
    iniciarSincronizacionAutomatica();
    if (puedeSincronizarAutomaticamente() && token && Date.now() < tokenExpira - 60000) {
      programarSincronizacionAutomatica();
      mostrarEstado(modo === 'wifi'
        ? 'Sincronización automática habilitada solo cuando el navegador confirma Wi-Fi.'
        : 'Sincronización automática habilitada. Podés seguir trabajando localmente.');
    } else if (modo === 'wifi') {
      mostrarEstado('Modo Wi-Fi habilitado. La sincronización esperará a que el navegador informe una conexión Wi-Fi.');
    } else {
      mostrarEstado('Sincronización automática habilitada. Se ejecutará cuando Drive esté conectado.');
    }
  }

  const MAX_EVENTOS_DIAGNOSTICO = 120;
  let diagnosticoActivo = false;
  let eventosDiagnostico = [];

  function renderizarDiagnosticoDrive() {
    const salida = document.getElementById('informeDiagnosticoDrivePeritIA');
    if (!salida) return;
    if (!eventosDiagnostico.length) {
      salida.textContent = 'Todavía no hay mediciones. El diagnóstico comienza al conectar Google Drive o crear un respaldo.';
      return;
    }
    salida.textContent = eventosDiagnostico.map(evento => {
      const hora = new Date(evento.inicio).toLocaleTimeString('es-AR');
      const duracion = evento.duracion == null
        ? Math.max(0, Math.round(performance.now() - evento.relojInicio)) + ' ms (en curso)'
        : evento.duracion + ' ms';
      return '[' + hora + '] ' + evento.estado + ' — ' + evento.etapa + ' — ' + duracion +
        (evento.detalle ? '\\n  ' + evento.detalle : '');
    }).join('\\n');
  }

  function iniciarDiagnosticoDrive() {
    eventosDiagnostico = [];
    diagnosticoActivo = true;
    registrarEventoDiagnostico('Inicio del diagnóstico', 'INICIADO', 'Se medirán las etapas de conexión y respaldo.');
  }

  function finalizarDiagnosticoDrive() {
    diagnosticoActivo = false;
    renderizarDiagnosticoDrive();
  }

  function obtenerMemoriaDiagnostico() {
    const memoria = window.performance?.memory;
    if (!memoria || !Number.isFinite(memoria.usedJSHeapSize)) return '';
    const mb = valor => (Number(valor) / (1024 * 1024)).toFixed(1) + ' MB';
    return 'heap ' + mb(memoria.usedJSHeapSize) +
      (Number.isFinite(memoria.jsHeapSizeLimit) ? ' / ' + mb(memoria.jsHeapSizeLimit) : '');
  }

  function registrarEventoDiagnostico(etapa, estado, detalle) {
    if (!diagnosticoActivo) return null;
    const evento = {
      inicio: Date.now(),
      relojInicio: performance.now(),
      etapa,
      estado,
      detalle: detalle || '',
      duracion: null,
      memoria: obtenerMemoriaDiagnostico()
    };
    eventosDiagnostico.push(evento);
    if (eventosDiagnostico.length > MAX_EVENTOS_DIAGNOSTICO) eventosDiagnostico.shift();
    renderizarDiagnosticoDrive();
    return evento;
  }

  async function medirEtapaDrive(etapa, operacion) {
    if (!diagnosticoActivo) return operacion();
    const evento = registrarEventoDiagnostico(etapa, 'EN CURSO', '');
    const vigilancia = setTimeout(() => {
      if (evento && evento.duracion == null) {
        evento.estado = 'DEMORADA';
        evento.detalle = 'Sigue pendiente después de 8 segundos; todavía no se recibió respuesta.';
        renderizarDiagnosticoDrive();
      }
    }, 8000);
    try {
      const resultado = await operacion();
      if (evento) {
        evento.estado = 'OK';
        evento.duracion = Math.round(performance.now() - evento.relojInicio);
        evento.detalle = '';
        evento.memoria = obtenerMemoriaDiagnostico();
      }
      return resultado;
    } catch (error) {
      if (evento) {
        evento.estado = 'ERROR';
        evento.duracion = Math.round(performance.now() - evento.relojInicio);
        evento.detalle = String(error?.message || error || 'Error desconocido').slice(0, 260);
        evento.memoria = obtenerMemoriaDiagnostico();
      }
      throw error;
    } finally {
      clearTimeout(vigilancia);
      renderizarDiagnosticoDrive();
    }
  }

  async function copiarDiagnosticoDrive() {
    renderizarDiagnosticoDrive();
    const texto = eventosDiagnostico.map(evento => {
      const hora = new Date(evento.inicio).toLocaleString('es-AR');
      return hora + ' | ' + evento.estado + ' | ' + evento.etapa + ' | ' +
        (evento.duracion == null ? 'pendiente' : evento.duracion + ' ms') +
        (evento.detalle ? ' | ' + evento.detalle : '') +
        (evento.memoria ? ' | ' + evento.memoria : '');
    }).join('\\n');
    try {
      if (!navigator.clipboard?.writeText) throw new Error('El navegador no habilitó el portapapeles.');
      await navigator.clipboard.writeText(texto || 'Sin mediciones.');
      mostrarEstado('Diagnóstico copiado. Podés pegarlo en este chat.', false);
    } catch (error) {
      mostrarEstado('No se pudo copiar automáticamente. Seleccioná y copiá el informe del apartado Diagnóstico.', true);
    }
  }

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

  window.addEventListener('autoperitia:identity-ready', () => {
    const clientId = String(window.AutoPeritIAConfig?.googleDriveClientId || '');
    const input = document.getElementById('driveClientIdPeritIA');
    if (input && clientId && !clientId.startsWith('COMPLETAR_')) {
      input.value = clientId;
      input.readOnly = true;
      input.title = 'Identificador OAuth común de AutoPeritIA. Cada usuario autoriza su propia cuenta de Google.';
    }
  });
  window.addEventListener('autoperitia:identity-logout', () => {
    token = null;
    tokenExpira = 0;
    clienteToken = null;
    clearInterval(temporizadorSync);
    clearTimeout(temporizadorDebounce);
    clearTimeout(temporizadorSync);
    archivosRespaldo = [];
  });

  async function obtenerToken() {
    const clientIdConfigurado = String(window.AutoPeritIAConfig?.googleDriveClientId || '').trim();
    const clientId = String((clientIdConfigurado && !clientIdConfigurado.startsWith('COMPLETAR_'))
      ? clientIdConfigurado
      : (document.getElementById('driveClientIdPeritIA')?.value || almacenamientoLocalDrive().getItem(CLAVE_CLIENTE) || '')).trim();
    if (!clientId || !clientId.endsWith('.apps.googleusercontent.com')) {
      throw new Error('Ingresá el ID de cliente OAuth de Google Cloud antes de conectar.');
    }
    if (!clientIdConfigurado || clientIdConfigurado.startsWith('COMPLETAR_')) {
      almacenamientoLocalDrive().setItem(CLAVE_CLIENTE, clientId);
    }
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
    const accessToken = await medirEtapaDrive('Obtener token OAuth para Google Drive', obtenerToken);
    const metodo = String(opciones?.method || 'GET').toUpperCase();
    let operacion = '/solicitud';
    try { operacion = new URL(url).pathname; } catch (_) {}
    const respuesta = await medirEtapaDrive('Google Drive API: ' + metodo + ' ' + operacion, () => fetch(url, {
      ...(opciones || {}),
      headers: {
        Authorization: 'Bearer ' + accessToken,
        ...((opciones && opciones.headers) || {})
      }
    }));
    if (!respuesta.ok) {
      const detalle = await respuesta.text().catch(() => '');
      throw new Error('Google Drive respondió ' + respuesta.status + ' en ' + metodo + ' ' +
        operacion + (detalle ? ': ' + detalle.slice(0, 350) : '.'));
    }
    return respuesta;
  }

  async function subirBlobDriveReanudable(urlCarga, blob, tipoContenido, nombreArchivo) {
    let accessToken = await obtenerToken();
    const tamano = Number(blob?.size || 0);
    if (!tamano) throw new Error('El archivo ' + nombreArchivo + ' está vacío y no puede subirse.');
    const tamanoBloque = 5 * 1024 * 1024; // múltiplo de 256 KiB exigido por Drive
    let desplazamiento = 0;
    let reintentos = 0;

    const consultarEstado = async () => {
      let estado = await fetch(urlCarga, {
        method: 'PUT',
        headers: {
          Authorization: 'Bearer ' + accessToken,
          'Content-Range': 'bytes */' + tamano
        },
        body: new Blob([])
      });
      if (estado.status === 401) {
        token = null;
        tokenExpira = 0;
        accessToken = await obtenerToken();
        estado = await fetch(urlCarga, {
          method: 'PUT',
          headers: {
            Authorization: 'Bearer ' + accessToken,
            'Content-Range': 'bytes */' + tamano
          },
          body: new Blob([])
        });
      }
      if (estado.status === 308) {
        const rango = estado.headers.get('Range') || '';
        const coincidencia = rango.match(/bytes=0-(\d+)/i);
        return coincidencia ? Number(coincidencia[1]) + 1 : 0;
      }
      if (estado.ok) return tamano;
      const detalle = await estado.text().catch(() => '');
      throw new Error('No se pudo consultar el estado de carga de ' + nombreArchivo +
        ' (' + estado.status + '). ' + detalle.slice(0, 200));
    };

    while (desplazamiento < tamano) {
      const fin = Math.min(desplazamiento + tamanoBloque, tamano) - 1;
      const bloque = blob.slice(desplazamiento, fin + 1, tipoContenido);
      let respuesta;
      try {
        respuesta = await medirEtapaDrive(
          'Subir bloque ' + (desplazamiento + 1) + '-' + (fin + 1) + ' de ' + nombreArchivo,
          () => fetch(urlCarga, {
            method: 'PUT',
            headers: {
              Authorization: 'Bearer ' + accessToken,
              'Content-Type': tipoContenido,
              'Content-Range': 'bytes ' + desplazamiento + '-' + fin + '/' + tamano
            },
            body: bloque
          })
        );
      } catch (error) {
        reintentos += 1;
        if (reintentos > 4) throw error;
        await new Promise(resolve => setTimeout(resolve, 250 * Math.pow(2, reintentos)));
        desplazamiento = await consultarEstado();
        continue;
      }

      if (respuesta.status === 308) {
        const rango = respuesta.headers.get('Range') || '';
        const coincidencia = rango.match(/bytes=0-(\d+)/i);
        const siguiente = coincidencia ? Number(coincidencia[1]) + 1 : 0;
        if (siguiente <= desplazamiento) {
          reintentos += 1;
          if (reintentos > 4) throw new Error('Google Drive no confirmó el avance de carga de ' + nombreArchivo + '.');
          desplazamiento = await consultarEstado();
        } else {
          desplazamiento = siguiente;
          reintentos = 0;
        }
        continue;
      }
      if (respuesta.status === 401 && reintentos < 4) {
        token = null;
        tokenExpira = 0;
        accessToken = await obtenerToken();
        reintentos += 1;
        continue;
      }
      if (!respuesta.ok) {
        const detalle = await respuesta.text().catch(() => '');
        throw new Error('No se pudo guardar ' + nombreArchivo + ' en Drive (' +
          respuesta.status + '). ' + detalle.slice(0, 250));
      }
      return respuesta;
    }
    throw new Error('La carga de ' + nombreArchivo + ' terminó sin una confirmación final de Google Drive.');
  }

  async function listarArchivosDrive(consulta, campos, opciones) {
    const archivos = [];
    let pageToken = '';
    do {
      const parametros = new URLSearchParams({
        q: consulta,
        pageSize: '100',
        fields: 'nextPageToken,files(' + (campos || 'id,name,mimeType,parents,appProperties') + ')'
      });
      if (opciones?.orderBy) parametros.set('orderBy', opciones.orderBy);
      if (pageToken) parametros.set('pageToken', pageToken);
      const respuesta = await driveFetch('https://www.googleapis.com/drive/v3/files?' + parametros.toString());
      const datos = await respuesta.json();
      archivos.push(...(datos.files || []));
      pageToken = datos.nextPageToken || '';
    } while (pageToken);
    return archivos;
  }

  async function consolidarRaicesLegadas(carpetaCanonicaId) {
    const consulta = "name = '" + escaparConsultaDrive(CARPETA_RAIZ_LEGADA) +
      "' and mimeType = 'application/vnd.google-apps.folder' and trashed = false";
    const antiguas = await listarArchivosDrive(consulta, 'id,name,parents,appProperties');
    for (const antigua of antiguas) {
      if (antigua.id === carpetaCanonicaId) continue;
      const sufijo = String(antigua.id || '').slice(-8) || String(Date.now());
      const nombreLegado = 'LEGADO_' + CARPETA_RAIZ_LEGADA + '_' + sufijo;
      const parametros = new URLSearchParams({ addParents: carpetaCanonicaId, fields: 'id,name,parents,appProperties' });
      if (Array.isArray(antigua.parents) && antigua.parents.length) {
        parametros.set('removeParents', antigua.parents.join(','));
      }
      await driveFetch('https://www.googleapis.com/drive/v3/files/' +
        encodeURIComponent(antigua.id) + '?' + parametros.toString(), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: nombreLegado,
            appProperties: {
              ...(antigua.appProperties || {}),
              aplicacion: 'AutoPeritIA',
              tipo: 'respaldo-legado-consolidado'
            }
          })
        });
    }
  }

  async function buscarOCrearCarpeta() {
    const consulta = "name = '" + escaparConsultaDrive(CARPETA_RAIZ) +
      "' and mimeType = 'application/vnd.google-apps.folder' and trashed = false";
    const candidatas = await listarArchivosDrive(consulta, 'id,name,mimeType,appProperties');
    const marcadas = candidatas.filter(carpeta => carpeta.appProperties?.tipo === 'raiz-respaldo' &&
      carpeta.appProperties?.aplicacion === 'AutoPeritIA');
    if (marcadas.length > 1) {
      throw new Error('Hay más de una carpeta principal autoperitia identificada por AutoPeritIA. Se detuvo la operación para evitar dispersar nuevos respaldos.');
    }
    if (!marcadas.length && candidatas.length > 1) {
      throw new Error('Hay varias carpetas llamadas autoperitia y ninguna tiene identidad única. No se eligió una al azar; revisá Drive antes de continuar.');
    }
    let carpetaId;
    if (marcadas.length === 1) {
      carpetaId = marcadas[0].id;
    } else if (candidatas.length === 1) {
      carpetaId = candidatas[0].id;
      await driveFetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(carpetaId) +
        '?fields=id,appProperties', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            appProperties: {
              ...(candidatas[0].appProperties || {}),
              aplicacion: 'AutoPeritIA',
              tipo: 'raiz-respaldo'
            }
          })
        });
    } else {
      const creada = await driveFetch('https://www.googleapis.com/drive/v3/files?fields=id,name,appProperties', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: CARPETA_RAIZ,
          mimeType: 'application/vnd.google-apps.folder',
          appProperties: { aplicacion: 'AutoPeritIA', tipo: 'raiz-respaldo' }
        })
      });
      const resultado = await creada.json();
      if (!resultado.id) throw new Error('Google Drive no devolvió el identificador de la carpeta principal autoperitia.');
      carpetaId = resultado.id;
    }
    // La carpeta histórica se conserva intacta; los nuevos respaldos usan la raíz autoperitia.
    return carpetaId;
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

  async function estimarTamanoDataUrlLegadoDrive() {
    return new Promise((resolve, reject) => {
      let bytes = 0;
      const tx = db.transaction(['informes'], 'readonly');
      const request = tx.objectStore('informes').openCursor();
      const sumarDataUrl = valor => {
        if (typeof valor === 'string' && valor.startsWith('data:')) {
          bytes += Math.ceil(valor.length * 0.75);
        }
      };
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        const registro = cursor.value || {};
        for (const foto of (Array.isArray(registro.fotos) ? registro.fotos : [])) {
          sumarDataUrl(foto?.dataUrl);
          sumarDataUrl(foto?.dataUrlOriginal);
        }
        sumarDataUrl(registro.croquisFijadoDataUrl);
        sumarDataUrl(registro.fondoPlanoDataUrl);
        cursor.continue();
      };
      request.onerror = () => reject(request.error || new Error('No se pudo estimar el tamaño de los registros históricos.'));
      tx.oncomplete = () => resolve(bytes);
      tx.onerror = () => reject(tx.error || new Error('Falló la estimación de registros históricos.'));
      tx.onabort = () => reject(tx.error || new Error('Se canceló la estimación de registros históricos.'));
    });
  }

  async function obtenerInstantaneaLocalDrive() {
    if (!db) throw new Error('La base local todavía se está inicializando.');
    const estimacionAdjuntos = await window.AutoPeritIAAdjuntosLocales.estimarTamanoAdjuntos(db);
    const estimacionLegada = await estimarTamanoDataUrlLegadoDrive();
    const bytesEstimados = estimacionAdjuntos.bytes + estimacionLegada;
    const limiteRespaldoIntegral = 48 * 1024 * 1024;
    if (bytesEstimados > limiteRespaldoIntegral) {
      const mb = (bytesEstimados / (1024 * 1024)).toFixed(1);
      throw new Error('Respaldo integral cancelado preventivamente: los originales y datos fotográficos ocupan aproximadamente ' + mb +
        ' MB. Para evitar que el navegador se quede sin memoria, mantené la sincronización automática por pericia y realizá exportaciones individuales. Los archivos locales no se modificaron.');
    }
    const tx = db.transaction(['informes', 'eliminaciones'], 'readonly');
    const instantanea = { informes: null, eliminaciones: null };
    await new Promise((resolve, reject) => {
      const reqInformes = tx.objectStore('informes').getAll();
      const reqEliminaciones = tx.objectStore('eliminaciones').getAll();
      reqInformes.onsuccess = () => { instantanea.informes = reqInformes.result || []; };
      reqEliminaciones.onsuccess = () => { instantanea.eliminaciones = reqEliminaciones.result || []; };
      reqInformes.onerror = () => {
        try { tx.abort(); } catch (_) {}
        reject(reqInformes.error || new Error('No se pudieron leer las pericias para el respaldo.'));
      };
      reqEliminaciones.onerror = () => {
        try { tx.abort(); } catch (_) {}
        reject(reqEliminaciones.error || new Error('No se pudieron leer las eliminaciones para el respaldo.'));
      };
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error || new Error('Falló la lectura atómica de la base local.'));
      tx.onabort = () => reject(tx.error || new Error('Se canceló la lectura atómica de la base local.'));
    });

    let textoLegado = null;
    try {
      textoLegado = almacenamientoLocalDrive().getItem(CLAVE_ELIMINACIONES);
    } catch (_) {
      throw new Error('No se pudo consultar el registro histórico de eliminaciones. Se canceló el respaldo para evitar una copia incompleta.');
    }
    let eliminacionesLegadas = [];
    if (textoLegado) {
      try {
        eliminacionesLegadas = normalizarEliminaciones(JSON.parse(textoLegado));
      } catch (error) {
        throw new Error('El registro histórico de eliminaciones está dañado. Se canceló el respaldo para evitar una copia incompleta. ' + (error?.message || ''));
      }
    }
    const registrosCompletos = await window.AutoPeritIAAdjuntosLocales.hidratarRegistrosDesdeAdjuntos(
      db,
      instantanea.informes || [],
      { incluirOriginales: true }
    );
    return {
      registros: registrosCompletos,
      eliminadas: normalizarEliminaciones([...instantanea.eliminaciones, ...eliminacionesLegadas])
    };
  }

  function obtenerIdDispositivo() {
    let id = almacenamientoLocalDrive().getItem(CLAVE_DISPOSITIVO);
    if (!id) {
      id = window.crypto?.randomUUID
        ? window.crypto.randomUUID()
        : 'dispositivo-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
      almacenamientoLocalDrive().setItem(CLAVE_DISPOSITIVO, id);
    }
    return id;
  }

  function normalizarEliminaciones(eliminaciones) {
    if (!Array.isArray(eliminaciones)) {
      throw new Error('El registro local de eliminaciones tiene un formato inválido. Se detuvo la sincronización para evitar recuperar pericias eliminadas.');
    }
    const porIdentidad = new Map();
    for (const item of eliminaciones) {
      if (!item || typeof item !== 'object' || Array.isArray(item) ||
          typeof item.identidadRegistro !== 'string' || !item.identidadRegistro.trim() ||
          !Number.isFinite(Number(item.eliminadoEn)) || Number(item.eliminadoEn) <= 0 ||
          (typeof item.id !== 'string' && typeof item.id !== 'number') ||
          !String(item.id).trim()) {
        throw new Error('Se encontró una marca de eliminación incompleta o inválida. No se modificó la base local ni se publicó el estado compartido.');
      }
      const identidad = item.identidadRegistro.trim();
      const marca = {
        id: String(item.id),
        identidadRegistro: identidad,
        eliminadoEn: Number(item.eliminadoEn)
      };
      const anterior = porIdentidad.get(identidad);
      if (!anterior || marca.eliminadoEn > anterior.eliminadoEn) {
        porIdentidad.set(identidad, marca);
      }
    }
    return Array.from(porIdentidad.values());
  }

  function obtenerEliminacionesPersistidas() {
    if (!db) return Promise.reject(new Error('La base local todavía no está disponible para consultar las eliminaciones.'));
    return new Promise((resolve, reject) => {
      let resultado = [];
      let tx;
      try {
        tx = db.transaction(['eliminaciones'], 'readonly');
      } catch (error) {
        reject(error);
        return;
      }
      const solicitud = tx.objectStore('eliminaciones').getAll();
      solicitud.onsuccess = () => { resultado = solicitud.result || []; };
      solicitud.onerror = () => reject(solicitud.error || new Error('No se pudieron leer las marcas de eliminación.'));
      tx.oncomplete = () => resolve(resultado);
      tx.onerror = () => reject(tx.error || new Error('Falló la lectura de las marcas de eliminación.'));
      tx.onabort = () => reject(tx.error || new Error('Se canceló la lectura de las marcas de eliminación.'));
    });
  }

  async function leerEliminacionesLocales() {
    const persistidas = await obtenerEliminacionesPersistidas();
    let texto = null;
    try {
      texto = almacenamientoLocalDrive().getItem(CLAVE_ELIMINACIONES);
    } catch (error) {
      throw new Error('No se pudo consultar el registro histórico de eliminaciones del navegador. Se detuvo la sincronización para evitar resucitar pericias.');
    }
    if (!texto) return normalizarEliminaciones(persistidas);
    let datos;
    try {
      datos = JSON.parse(texto);
    } catch (_) {
      throw new Error('El registro local histórico de eliminaciones está dañado. No se descartó su contenido ni se inició la sincronización.');
    }
    const legadas = normalizarEliminaciones(datos);
    const normalizadas = normalizarEliminaciones([...persistidas, ...legadas]);
    if (legadas.length) await guardarEliminacionesLocales(normalizadas);
    return normalizadas;
  }

  function guardarEliminacionesLocales(eliminaciones) {
    const normalizadas = normalizarEliminaciones(eliminaciones);
    if (!db) return Promise.reject(new Error('La base local todavía no está disponible para guardar las eliminaciones.'));
    return new Promise((resolve, reject) => {
      let tx;
      try {
        tx = db.transaction(['eliminaciones'], 'readwrite');
      } catch (error) {
        reject(error);
        return;
      }
      const store = tx.objectStore('eliminaciones');
      normalizadas.forEach(marca => store.put(marca));
      tx.oncomplete = () => resolve(normalizadas);
      tx.onerror = () => reject(tx.error || new Error('No se pudieron guardar las marcas de eliminación.'));
      tx.onabort = () => reject(tx.error || new Error('Se canceló el guardado de las marcas de eliminación.'));
    });
  }

  function hayBorradosLegadosPendientes() {
    try { return almacenamientoLocalDrive().getItem(CLAVE_DETECTAR_BORRADOS) === '1'; }
    catch (_) { return false; }
  }

  function limpiarIndicadorBorradosLegados() {
    try { almacenamientoLocalDrive().removeItem(CLAVE_DETECTAR_BORRADOS); } catch (_) {}
  }

  async function listarEstadosDispositivos(carpetaId) {
    const carpetaJSONId = await buscarOCrearSubcarpeta(carpetaId, 'JSON');
    const consulta = "'" + carpetaJSONId + "' in parents and appProperties has { key='tipo' and value='estado-dispositivo' } and trashed = false";
    return listarArchivosDrive(consulta, 'id,name,appProperties,modifiedTime,size');
  }

  function esRegistroCompactoValido(registro) {
    const referencia = registro?.referenciaDocumental;
    // verificarSelloIntegridadPericia devuelve una copia sin _integridad.
    // Esa copia solo puede aceptarse cuando fue verificada y registrada previamente
    // en el WeakSet de esta sesión; los estados recién descargados deben traer sello.
    const integridadValida = registrosDriveVerificados.has(registro) || Boolean(
      registro?._integridad &&
      typeof registro._integridad.huella === 'string' &&
      /^[a-f0-9]{64}$/i.test(registro._integridad.huella)
    );
    return Boolean(
      registro && typeof registro === 'object' && !Array.isArray(registro) &&
      registro.id != null && String(registro.id).trim() &&
      referencia && referencia.version === 1 &&
      typeof referencia.archivoDatosId === 'string' && referencia.archivoDatosId &&
      typeof referencia.huellaCompleta === 'string' && /^[a-f0-9]{64}$/i.test(referencia.huellaCompleta) &&
      integridadValida
    );
  }

  function validarCantidadEstadoDispositivo(datos, archivo) {
    const cantidadDeclarada = datos?.cantidad;
    // Los estados v2 siempre publican cantidad. En v1 se valida cuando el
    // campo existe, pero se mantiene compatibilidad con estados históricos.
    if (cantidadDeclarada == null && Number(datos?.version) === 1) return;
    const cantidad = cantidadDeclarada == null ? NaN : Number(cantidadDeclarada);
    if (!Number.isSafeInteger(cantidad) || cantidad !== datos.informes.length) {
      throw new Error('El estado compartido de ' + (archivo?.name || 'un dispositivo') +
        ' declara una cantidad de pericias que no coincide con los registros recibidos. No se modificó la base local.');
    }
  }

  async function descargarEstadoDispositivo(archivo) {
    const respuesta = await driveFetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(archivo.id) + '?alt=media');
    const datos = JSON.parse(await respuesta.text());
    if (!datos || datos.aplicacion !== 'AutoPeritIA' || !Array.isArray(datos.informes) ||
        ![1, 2].includes(Number(datos.version))) {
      throw new Error('El estado compartido de ' + (archivo.name || 'un dispositivo') + ' no tiene un formato válido.');
    }
    validarCantidadEstadoDispositivo(datos, archivo);
    const esCompacto = Number(datos.version) >= 2;
    if (typeof validarEstructuraRegistroPericia !== 'function' ||
        !datos.informes.every(registro => esCompacto
          ? esRegistroCompactoValido(registro)
          : validarEstructuraRegistroPericia(registro))) {
      throw new Error('El estado compartido contiene pericias con estructura inválida. No se modificó la base local.');
    }
    const verificados = [];
    for (const registro of datos.informes) {
      if (registro?._integridad) {
        const resultado = await verificarSelloIntegridadPericia(registro);
        registrosDriveVerificados.add(resultado.registro);
        verificados.push(resultado.registro);
      } else {
        verificados.push(registro);
      }
    }
    // Los estados v2 siempre deben transportar el conjunto de eliminaciones.
    // Solo los estados v1 históricos pueden carecer de ese campo.
    const eliminadas = datos.eliminadas == null && Number(datos.version) === 1
      ? []
      : normalizarEliminaciones(datos.eliminadas);
    return { ...datos, informes: verificados, eliminadas };
  }

  async function hidratarRegistroCompactoDrive(registroCompacto) {
    const referencia = registroCompacto?.referenciaDocumental;
    if (!referencia || referencia.version !== 1 ||
        typeof referencia.archivoDatosId !== 'string' || !referencia.archivoDatosId.trim() ||
        !/^[a-f0-9]{64}$/i.test(String(referencia.huellaCompleta || ''))) {
      throw new Error('La referencia documental de la pericia ' +
        String(registroCompacto?.id ?? 'sin identificar') +
        ' está ausente o incompleta. No se incorporó el registro compacto.');
    }
    const versionHuella = Number(referencia.versionHuella || 1);
    if (![1, 2].includes(versionHuella)) {
      throw new Error('La versión de huella documental de la pericia ' + registroCompacto.id + ' no es compatible.');
    }
    const respuesta = await driveFetch('https://www.googleapis.com/drive/v3/files/' +
      encodeURIComponent(referencia.archivoDatosId) + '?alt=media');
    const datos = JSON.parse(await respuesta.text());
    if (!datos || datos.aplicacion !== 'AutoPeritIA' || ![1, 2].includes(Number(datos.versionRespaldo))) {
      throw new Error('El documento asociado a la pericia ' + registroCompacto.id + ' no pertenece a un respaldo documental AutoPeritIA válido.');
    }
    if (Number(datos.versionRespaldo) === 2 &&
        String(datos.huellaCompleta || '').toLowerCase() !== String(referencia.huellaCompleta || '').toLowerCase()) {
      throw new Error('La versión documental recuperada no coincide con la huella publicada para la pericia ' + registroCompacto.id + '.');
    }
    const informes = datos.informes;
    if (!Array.isArray(informes) || informes.length !== 1) {
      throw new Error('El documento asociado a la pericia ' + registroCompacto.id + ' no contiene un registro único.');
    }
    const registro = { ...informes[0] };
    delete registro._integridad;
    registro.identidadRegistro = registro.identidadRegistro || registroCompacto.identidadRegistro || '';
    if (String(registro.id) !== String(registroCompacto.id)) {
      throw new Error('El documento recuperado no corresponde al identificador de la pericia solicitada.');
    }
    if (registro.referenciaAdjuntos) {
      const refAdjuntos = registro.referenciaAdjuntos;
      if (refAdjuntos.version !== 1 || typeof refAdjuntos.archivoManifiestoId !== 'string' ||
          !/^[a-f0-9]{64}$/i.test(String(refAdjuntos.huellaManifiesto || ''))) {
        throw new Error('La referencia al manifiesto de anexos de la pericia ' + registro.id + ' es inválida.');
      }
      const rManifiesto = await driveFetch('https://www.googleapis.com/drive/v3/files/' +
        encodeURIComponent(refAdjuntos.archivoManifiestoId) + '?alt=media');
      const textoManifiesto = await rManifiesto.text();
      const huellaManifiesto = await calcularHuellaSHA256(textoManifiesto);
      if (!huellaManifiesto || huellaManifiesto.toLowerCase() !== refAdjuntos.huellaManifiesto.toLowerCase()) {
        throw new Error('Falló la verificación SHA-256 del manifiesto de anexos de la pericia ' + registro.id + '.');
      }
      const manifiesto = JSON.parse(textoManifiesto);
      if (!manifiesto || manifiesto.aplicacion !== 'AutoPeritIA' ||
          manifiesto.tipo !== 'manifiesto-adjuntos' || Number(manifiesto.version) !== 1 ||
          String(manifiesto.idPericia) !== String(registro.id) || !Array.isArray(manifiesto.adjuntos)) {
        throw new Error('El manifiesto documental de la pericia ' + registro.id + ' no es válido.');
      }
      const aDataUrl = blob => new Promise((resolve, reject) => {
        const lector = new FileReader();
        lector.onload = () => resolve(String(lector.result || ''));
        lector.onerror = () => reject(lector.error || new Error('No se pudo reconstruir un anexo.'));
        lector.readAsDataURL(blob);
      });
      for (const adjunto of manifiesto.adjuntos) {
        if (!adjunto || typeof adjunto.archivoId !== 'string' ||
            !/^[a-f0-9]{64}$/i.test(String(adjunto.sha256 || '')) ||
            !['foto-preview', 'foto-original', 'croquis-fijado', 'fondo-plano'].includes(adjunto.rol)) {
          throw new Error('El manifiesto contiene una referencia de anexo inválida.');
        }
        const rAdjunto = await driveFetch('https://www.googleapis.com/drive/v3/files/' +
          encodeURIComponent(adjunto.archivoId) + '?alt=media');
        const blob = await rAdjunto.blob();
        const huellaAdjunto = await calcularHuellaSHA256(blob);
        if (!huellaAdjunto || huellaAdjunto.toLowerCase() !== adjunto.sha256.toLowerCase() ||
            (Number.isFinite(Number(adjunto.tamano)) && blob.size !== Number(adjunto.tamano))) {
          throw new Error('Falló la verificación SHA-256 del anexo ' + (adjunto.nombre || adjunto.archivoId) + '.');
        }
        if (adjunto.rol === 'foto-preview' || adjunto.rol === 'foto-original') {
          if (!Array.isArray(registro.fotos)) registro.fotos = [];
          const indiceFoto = Number(adjunto.indice);
          let foto = Number.isInteger(indiceFoto) && indiceFoto >= 0
            ? registro.fotos[indiceFoto]
            : null;
          if (!foto) {
            const fotoId = String(adjunto.fotoId ?? '');
            foto = registro.fotos.find(item => String(item?.id ?? '') === fotoId);
          }
          if (!foto) throw new Error('No se pudo asociar una fotografía recuperada con su registro.');
          if (adjunto.rol === 'foto-preview') {
            foto.dataUrl = await aDataUrl(blob);
          } else if (versionHuella >= 2) {
            foto.blobOriginal = blob;
            foto.sha256Original = huellaAdjunto;
          } else {
            foto.dataUrlOriginal = await aDataUrl(blob);
          }
        } else if (adjunto.rol === 'croquis-fijado') registro.croquisFijadoDataUrl = await aDataUrl(blob);
        else if (adjunto.rol === 'fondo-plano') registro.fondoPlanoDataUrl = await aDataUrl(blob);
      }
      delete registro.referenciaAdjuntos;
    }
    if (typeof validarEstructuraRegistroPericia !== 'function' ||
        !validarEstructuraRegistroPericia(registro)) {
      throw new Error('El documento asociado a la pericia ' + registro.id + ' está incompleto o tiene una estructura inválida.');
    }
    let contenidoHuella;
    if (versionHuella >= 2 && typeof obtenerFirmaPericia === 'function') {
      const firmaDeclarada = String(registro._firmaPericiaCompleta || '');
      delete registro._firmaPericiaCompleta;
      contenidoHuella = obtenerFirmaPericia(registro);
      if (firmaDeclarada && firmaDeclarada !== contenidoHuella) {
        throw new Error('La firma fotográfica y los metadatos SHA-256 no coinciden en la pericia ' + registro.id + '.');
      }
      registro._firmaPericiaCompleta = contenidoHuella;
    } else {
      contenidoHuella = JSON.stringify(registro);
    }
    const huella = await calcularHuellaSHA256(contenidoHuella);
    if (!huella || huella.toLowerCase() !== referencia.huellaCompleta.toLowerCase()) {
      throw new Error('Falló la verificación SHA-256 del documento asociado a la pericia ' + registro.id + '. No se incorporó.');
    }
    return registro;
  }

  function escaparConsultaDrive(valor) {
    return String(valor ?? '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  }

  async function buscarOCrearSubcarpeta(carpetaPadreId, nombre) {
    const nombreSeguro = escaparConsultaDrive(nombre || 'Sin identificar');
    const consulta = "'" + escaparConsultaDrive(carpetaPadreId) + "' in parents and name = '" + nombreSeguro +
      "' and mimeType = 'application/vnd.google-apps.folder' and trashed = false";
    const existentes = await listarArchivosDrive(consulta, 'id,name,mimeType,parents,appProperties');
    if (existentes.length > 1) {
      throw new Error('Hay varias subcarpetas llamadas "' + nombre +
        '" en el mismo destino de Google Drive. Se detuvo la operación para no elegir una carpeta arbitrariamente.');
    }
    if (existentes.length === 1) return existentes[0].id;
    const creada = await driveFetch('https://www.googleapis.com/drive/v3/files?fields=id,name', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: String(nombre || 'Sin identificar'),
        mimeType: 'application/vnd.google-apps.folder',
        parents: [carpetaPadreId]
      })
    });
    const resultado = await creada.json();
    if (!resultado.id) throw new Error('Google Drive no devolvió el identificador de la carpeta ' + nombre + '.');
    return resultado.id;
  }

  async function buscarOCrearCarpetaPericia(carpetaPadreId, nombre, idPericia) {
    const idSeguro = String(idPericia || '').trim();
    if (!idSeguro) throw new Error('No se puede archivar una pericia sin identificador interno.');
    const idConsulta = escaparConsultaDrive(idSeguro);
    const consultaIdentidad = "'" + escaparConsultaDrive(carpetaPadreId) +
      "' in parents and mimeType = 'application/vnd.google-apps.folder' and " +
      "appProperties has { key='idPericia' and value='" + idConsulta + "' } and trashed = false";
    const carpetasIdentidad = await listarArchivosDrive(consultaIdentidad,
      'id,name,mimeType,parents,appProperties');
    if (carpetasIdentidad.length > 1) {
      throw new Error('Hay más de una carpeta de Drive asociada al mismo identificador de pericia. Se detuvo el archivo para evitar mezclar datos.');
    }
    if (carpetasIdentidad.length === 1) {
      const propiedades = carpetasIdentidad[0].appProperties || {};
      if ((propiedades.aplicacion && propiedades.aplicacion !== 'AutoPeritIA') ||
          (propiedades.tipo && propiedades.tipo !== 'carpeta-pericia')) {
        throw new Error('La carpeta identificada para la pericia ' + idSeguro +
          ' contiene metadatos incompatibles. No se modificó ni se utilizó.');
      }
      return carpetasIdentidad[0].id;
    }

    // Adopta una carpeta histórica solo cuando el nombre identifica un único destino.
    const nombreSeguro = escaparConsultaDrive(nombre);
    const consultaLegada = "'" + escaparConsultaDrive(carpetaPadreId) + "' in parents and name = '" +
      nombreSeguro + "' and mimeType = 'application/vnd.google-apps.folder' and trashed = false";
    const carpetasLegadas = await listarArchivosDrive(consultaLegada,
      'id,name,mimeType,parents,appProperties');
    let nombreDestino = nombre;
    if (carpetasLegadas.length === 1) {
      const carpeta = carpetasLegadas[0];
      const identidadExistente = carpeta.appProperties?.idPericia;
      if (identidadExistente && identidadExistente !== idSeguro) {
        // La carpeta histórica pertenece a otra pericia: se conserva intacta.
        nombreDestino = String(nombre).slice(0, 115) + '_' +
          limpiarNombreDrive(idSeguro, 'Pericia').slice(0, 28);
      } else {
        await driveFetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(carpeta.id) + '?fields=id,appProperties', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            appProperties: {
              ...(carpeta.appProperties || {}),
              aplicacion: 'AutoPeritIA',
              tipo: 'carpeta-pericia',
              idPericia: idSeguro
            }
          })
        });
        return carpeta.id;
      }
    } else if (carpetasLegadas.length > 1) {
      // No elegir arbitrariamente entre carpetas homónimas: crear un destino inequívoco.
      nombreDestino = String(nombre).slice(0, 115) + '_' +
        limpiarNombreDrive(idSeguro, 'Pericia').slice(0, 28);
    }

    const consultaDestino = "'" + escaparConsultaDrive(carpetaPadreId) + "' in parents and name = '" +
      escaparConsultaDrive(nombreDestino) + "' and mimeType = 'application/vnd.google-apps.folder' and trashed = false";
    const destinos = await listarArchivosDrive(consultaDestino, 'id,name,mimeType,parents,appProperties');
    if (destinos.length > 1) {
      throw new Error('Hay varias carpetas con el nombre de destino de la pericia ' + idSeguro +
        '. No se eligió ninguna para evitar mezclar información.');
    }
    if (destinos.length === 1) {
      const destino = destinos[0];
      const identidadDestino = destino.appProperties?.idPericia;
      if (identidadDestino && identidadDestino !== idSeguro) {
        throw new Error('La carpeta de destino ya pertenece a otra pericia. Se conservó intacta y no se modificó.');
      }
      await driveFetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(destino.id) + '?fields=id,appProperties', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appProperties: {
            ...(destino.appProperties || {}),
            aplicacion: 'AutoPeritIA',
            tipo: 'carpeta-pericia',
            idPericia: idSeguro
          }
        })
      });
      return destino.id;
    }

    const creada = await driveFetch('https://www.googleapis.com/drive/v3/files?fields=id,name,appProperties', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: nombreDestino,
        mimeType: 'application/vnd.google-apps.folder',
        parents: [carpetaPadreId],
        appProperties: {
          aplicacion: 'AutoPeritIA',
          tipo: 'carpeta-pericia',
          idPericia: idSeguro
        }
      })
    });
    const resultado = await creada.json();
    if (!resultado.id) throw new Error('Google Drive no devolvió el identificador de la carpeta de la pericia.');
    return resultado.id;
  }

  async function calcularHuellaSHA256(contenido) {
    if (!window.crypto?.subtle) return '';
    let bytes;
    if (typeof contenido === 'string') {
      bytes = new TextEncoder().encode(contenido);
    } else if (contenido instanceof Blob) {
      if (typeof contenido.arrayBuffer === 'function') {
        bytes = await contenido.arrayBuffer();
      } else {
        // Compatibilidad con implementaciones de Blob sin el método arrayBuffer().
        bytes = await new Promise((resolve, reject) => {
          const lector = new FileReader();
          lector.onload = () => resolve(lector.result);
          lector.onerror = () => reject(lector.error || new Error('No se pudo leer el archivo para calcular su huella.'));
          lector.readAsArrayBuffer(contenido);
        });
      }
    } else if (contenido instanceof ArrayBuffer) {
      bytes = contenido;
    } else if (ArrayBuffer.isView(contenido)) {
      bytes = contenido;
    } else {
      throw new TypeError('No se pudo calcular SHA-256: el contenido no es texto, Blob ni un búfer válido.');
    }
    const digest = await window.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  }

  async function guardarHuellaArchivoDrive(archivo, huella) {
    if (!huella || !archivo?.id) return;
    const propiedadesActualizadas = {
      ...(archivo.appProperties || {}),
      sha256: huella,
      // Solo esta marca acredita que el contenido terminó de cargarse y que
      // el SHA se registró después de recibir la confirmación de Drive.
      sha256Confirmada: 'true'
    };
    await driveFetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(archivo.id) +
      '?fields=id,appProperties', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ appProperties: propiedadesActualizadas })
      });
    archivo.appProperties = propiedadesActualizadas;
  }

  async function guardarArchivoDrive(carpetaId, nombre, blob, mimeType, appProperties, indiceCarpeta, huellaPrecalculada) {
    const propiedades = {
      aplicacion: 'AutoPeritIA',
      tipo: 'archivo-pericia',
      ...(appProperties || {})
    };
    const tipoContenido = mimeType || blob.type || 'application/octet-stream';
    // La huella de todos los archivos permite omitir cargas idénticas, también para los JSON de cada pericia.
    const huella = /^[a-f0-9]{64}$/i.test(String(huellaPrecalculada || ''))
      ? String(huellaPrecalculada).toLowerCase()
      : await calcularHuellaSHA256(blob);
    const nombreSeguro = escaparConsultaDrive(nombre || 'archivo');
    const carpetaSegura = escaparConsultaDrive(carpetaId);
    const consulta = "'" + carpetaSegura + "' in parents and name = '" + nombreSeguro + "' and trashed = false";
    let encontrados;
    if (Array.isArray(indiceCarpeta)) {
      encontrados = indiceCarpeta.filter(archivo => archivo.name === nombre && !archivo.trashed);
    } else {
      const respuestaConsulta = await driveFetch('https://www.googleapis.com/drive/v3/files?q=' +
        encodeURIComponent(consulta) + '&pageSize=10&fields=files(id,name,appProperties,size)');
      encontrados = (await respuestaConsulta.json()).files || [];
    }
    let archivoExistente = encontrados.find(archivo =>
      archivo.appProperties?.idPericia === propiedades.idPericia &&
      (propiedades.idAdjunto
        ? archivo.appProperties?.idAdjunto === propiedades.idAdjunto
        : archivo.appProperties?.componente === propiedades.componente)
    );
    if (!archivoExistente && encontrados.length === 1) {
      const candidato = encontrados[0];
      const idAjeno = candidato.appProperties?.idPericia;
      const componenteAjeno = candidato.appProperties?.componente;
      if ((idAjeno && idAjeno !== propiedades.idPericia) ||
          (componenteAjeno && componenteAjeno !== propiedades.componente)) {
        throw new Error('El archivo "' + nombre + '" ya existe en Drive con otra identidad. Se evitó sobrescribirlo.');
      }
      await driveFetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(candidato.id) + '?fields=id,appProperties', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ appProperties: { ...(candidato.appProperties || {}), ...propiedades } })
      });
      candidato.appProperties = { ...(candidato.appProperties || {}), ...propiedades };
      archivoExistente = candidato;
    }
    if (encontrados.length > 1 && !archivoExistente) {
      throw new Error('Hay archivos homónimos con identidades distintas para "' + nombre + '". Se detuvo la actualización para preservar los respaldos.');
    }
    if (archivoExistente) {
      if (huella && archivoExistente.appProperties?.sha256 === huella &&
          archivoExistente.appProperties?.sha256Confirmada === 'true' &&
          Number(archivoExistente.size) === Number(blob.size)) {
        registrarEventoDiagnostico('Drive: ' + nombre + ' sin cambios', 'OMITIDO',
          'La huella SHA-256 coincide; se conservó el original sin transferirlo.');
        return null;
      }
      const inicioActualizacion = await driveFetch('https://www.googleapis.com/upload/drive/v3/files/' +
        encodeURIComponent(archivoExistente.id) + '?uploadType=resumable&fields=id,appProperties', {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json; charset=UTF-8',
            'X-Upload-Content-Type': tipoContenido,
            'X-Upload-Content-Length': String(blob.size)
          },
          body: JSON.stringify({})
        });
      const urlActualizacion = inicioActualizacion.headers.get('Location');
      if (!urlActualizacion) throw new Error('Drive no devolvió una sesión reanudable para actualizar ' + nombre + '.');
      const actualizacion = await subirBlobDriveReanudable(urlActualizacion, blob, tipoContenido, nombre);
      // La huella se registra solo después de confirmar la transferencia del contenido.
      await guardarHuellaArchivoDrive(archivoExistente, huella);
      return actualizacion;
    }
    // No publicar la huella en los metadatos antes de terminar la carga:
    // un intento interrumpido no debe parecer un archivo íntegro en el próximo ciclo.
    const propiedadesNuevas = { ...propiedades };
    const inicio = await driveFetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,appProperties', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': tipoContenido,
        'X-Upload-Content-Length': String(blob.size)
      },
      body: JSON.stringify({
        name: nombre,
        mimeType: tipoContenido,
        parents: [carpetaId],
        appProperties: propiedadesNuevas
      })
    });
    const urlCarga = inicio.headers.get('Location');
    if (!urlCarga) throw new Error('Google Drive no devolvió la dirección de carga para ' + nombre + '.');
    const carga = await subirBlobDriveReanudable(urlCarga, blob, tipoContenido, nombre);
    if (huella) {
      const archivoSubido = await carga.clone().json().catch(() => null);
      if (!archivoSubido?.id) {
        throw new Error('Drive confirmó la carga de ' + nombre +
          ', pero no devolvió un identificador verificable para registrar su huella. Se detuvo la publicación.');
      }
      await guardarHuellaArchivoDrive(archivoSubido, huella);
    }
    return carga;
  }

  function limpiarNombreDrive(valor, alternativa) {
    return String(valor || alternativa || 'Sin dato')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 55) || String(alternativa || 'Sin-dato');
  }

  async function asegurarHuellasOriginalesRegistro(registro) {
    for (const foto of (Array.isArray(registro?.fotos) ? registro.fotos : [])) {
      // Un DataURL original puede haber cambiado desde el último guardado:
      // recalcular su SHA para que la huella documental represente el contenido real.
      if (typeof foto?.dataUrlOriginal === 'string' &&
          /^data:image\/(?:jpeg|jpg|png|webp);base64,/i.test(foto.dataUrlOriginal)) {
        const blob = window.AutoPeritIAAdjuntosLocales.dataUrlABlob(foto.dataUrlOriginal);
        foto.sha256Original = await calcularHuellaSHA256(blob);
        continue;
      }
      if (/^[a-f0-9]{64}$/i.test(String(foto?.sha256Original || ''))) continue;
      let blob = foto?.blobOriginal instanceof Blob ? foto.blobOriginal : null;
      if (!blob && foto?.referenciasAdjuntos?.['foto-original']) {
        blob = await window.AutoPeritIAAdjuntosLocales.obtenerAdjuntoPorClave(
          db, foto.referenciasAdjuntos['foto-original']
        );
      }
      if (blob) foto.sha256Original = await calcularHuellaSHA256(blob);
    }
  }

  async function archivarPericiasEnDrive(registros, carpetaRaizId, huellasPrecalculadas) {
    for (const registroOriginal of registros) {
      const registro = { ...registroOriginal };
      delete registro._integridad;
      registro.identidadRegistro = registro.identidadRegistro ||
        (typeof obtenerIdentidadLegadaPericia === 'function' ? obtenerIdentidadLegadaPericia(registro) : '') || '';
      const huellaPrecalculada = huellasPrecalculadas instanceof Map
        ? huellasPrecalculadas.get(String(registro.id))
        : '';
      if (Number(registroOriginal?.referenciaDocumental?.versionHuella || 1) < 2) {
        delete registro._firmaPericiaCompleta;
      }
      await asegurarHuellasOriginalesRegistro(registro);
      const firmaCompleta = typeof obtenerFirmaPericia === 'function' ? obtenerFirmaPericia(registro) : JSON.stringify(registro);
      const huellaCompleta = /^[a-f0-9]{64}$/i.test(String(huellaPrecalculada || ''))
        ? String(huellaPrecalculada).toLowerCase()
        : await calcularHuellaSHA256(firmaCompleta);
      if (!huellaCompleta) throw new Error('No se pudo calcular la huella documental de la pericia ' + registro.id + '.');
      const cop = limpiarNombreDrive(registro.numInforme, 'Sin-COP');
      const sumario = limpiarNombreDrive(registro.sumario, 'Sin-sumario');
      // La organización documental sigue el año de numeración del COP;
      // la fecha del hecho no debe desplazar una pericia a otra carpeta anual.
      const anio = typeof obtenerAnioNumeracionCOP === 'function'
        ? obtenerAnioNumeracionCOP(registro)
        : String(registro.anioNumeracionCOP || 'Sin-anio');
      const nombreCaso = [cop, sumario, anio].join('_').slice(0, 150);
      const etiqueta = 'Pericia ' + nombreCaso + ' [ID ' + String(registro.id) + ']';
      const carpetaCasoId = await medirEtapaDrive(etiqueta + ': localizar carpeta', () =>
        buscarOCrearCarpetaPericia(carpetaRaizId, nombreCaso, registro.id));
      const carpetaFotosId = await buscarOCrearSubcarpeta(carpetaCasoId, 'Anexo I - Fotografias');
      const carpetaCroquisId = await buscarOCrearSubcarpeta(carpetaCasoId, 'Anexo II - Croquis');
      const indiceFotos = await listarArchivosDrive("'" + escaparConsultaDrive(carpetaFotosId) + "' in parents and trashed = false",
        'id,name,mimeType,appProperties,size');
      const indiceCroquis = await listarArchivosDrive("'" + escaparConsultaDrive(carpetaCroquisId) + "' in parents and trashed = false",
        'id,name,mimeType,appProperties,size');
      const adjuntos = [];
      const guardarAdjunto = async (contenido, rol, nombre, carpetaId, indice, extra, huellaPrecalculada) => {
        let blob = null;
        if (contenido instanceof Blob) {
          blob = contenido;
        } else if (typeof contenido === 'string' &&
            /^data:image\/(?:jpeg|jpg|png|webp);base64,/i.test(contenido)) {
          const respuesta = await fetch(contenido);
          if (!respuesta.ok) throw new Error('No se pudo preparar el anexo ' + nombre + '.');
          blob = await respuesta.blob();
        } else {
          return null;
        }
        const sha256 = /^[a-f0-9]{64}$/i.test(String(huellaPrecalculada || ''))
          ? String(huellaPrecalculada).toLowerCase()
          : await calcularHuellaSHA256(blob);
        const idAdjunto = await calcularHuellaSHA256(String(registro.id) + '|' + rol + '|' +
          String(extra?.fotoId ?? '') + '|' + String(extra?.indice ?? '') + '|' + sha256);
        if (!sha256 || !idAdjunto) throw new Error('No se pudo calcular la identidad del anexo ' + nombre + '.');
        const extension = blob.type.includes('png') ? 'png' :
          (blob.type.includes('webp') ? 'webp' : 'jpg');
        const nombreVersionado = nombre + '_' + sha256 + '.' + extension;
        await medirEtapaDrive(etiqueta + ': guardar anexo ' + nombreVersionado, () =>
          guardarArchivoDrive(carpetaId, nombreVersionado, blob, blob.type || 'image/jpeg', {
            idPericia: String(registro.id), componente: 'adjunto', idAdjunto, rol
          }, indice, sha256));
        let archivo = indice.find(item => item.appProperties?.idAdjunto === idAdjunto);
        if (!archivo) {
          const consulta = "'" + escaparConsultaDrive(carpetaId) + "' in parents and appProperties has { key='idAdjunto' and value='" +
            escaparConsultaDrive(idAdjunto) + "' } and trashed = false";
          const encontrados = await listarArchivosDrive(consulta, 'id,name,mimeType,appProperties,size');
          if (encontrados.length !== 1 || !encontrados[0].id) {
            throw new Error('No se pudo identificar de forma única el anexo ' + nombre + '.');
          }
          archivo = encontrados[0];
          indice.push(archivo);
        }
        return { archivoId: archivo.id, nombre: archivo.name || nombreVersionado, rol,
          mimeType: blob.type || 'image/jpeg', tamano: blob.size, sha256, ...(extra || {}) };
      };
      const fotos = Array.isArray(registro.fotos) ? registro.fotos : [];
      for (let i = 0; i < fotos.length; i++) {
        const foto = fotos[i] || {};
        const fotoId = String(foto.id ?? ('indice-' + i));
        const base = 'Foto_' + limpiarNombreDrive(fotoId, String(i + 1)) + '_' +
          limpiarNombreDrive(foto.sectorToma, 'General');
        const extra = { fotoId, indice: i };
        const vista = await guardarAdjunto(foto.dataUrl, 'foto-preview', base + '_' +
          String(i + 1).padStart(3, '0') + '_vista', carpetaFotosId, indiceFotos, extra);
        let contenidoOriginal = foto.blobOriginal instanceof Blob ? foto.blobOriginal :
          (foto.dataUrlOriginal || null);
        if (!contenidoOriginal && foto.referenciasAdjuntos?.['foto-original']) {
          contenidoOriginal = await window.AutoPeritIAAdjuntosLocales.obtenerAdjuntoPorClave(
            db, foto.referenciasAdjuntos['foto-original']
          );
        }
        const tieneOriginal = contenidoOriginal instanceof Blob ||
          (typeof contenidoOriginal === 'string' &&
            /^data:image\/(?:jpeg|jpg|png|webp);base64,/i.test(contenidoOriginal));
        if ((foto.dataUrlOriginal && !tieneOriginal) ||
            (foto.referenciasAdjuntos?.['foto-original'] && !contenidoOriginal)) {
          throw new Error('La fotografía ' + (i + 1) + ' contiene una versión original ausente o con formato inválido.');
        }
        const original = tieneOriginal
          ? await guardarAdjunto(contenidoOriginal, 'foto-original',
            base + '_original', carpetaFotosId, indiceFotos, { fotoId, indice: i }, foto.sha256Original)
          : null;
        if (!vista || (tieneOriginal && !original)) throw new Error('La fotografía ' + (i + 1) +
          ' de la pericia ' + registro.id + ' no contiene una versión de imagen válida.');
        adjuntos.push(vista);
        if (original) adjuntos.push(original);
        if (foto.blobOriginal instanceof Blob) delete foto.blobOriginal;
      }
      const croquis = await guardarAdjunto(registro.croquisFijadoDataUrl, 'croquis-fijado',
        'Croquis_Fijado', carpetaCroquisId, indiceCroquis);
      if (croquis) adjuntos.push(croquis);
      const fondo = await guardarAdjunto(registro.fondoPlanoDataUrl, 'fondo-plano',
        'Fondo_Plano', carpetaCroquisId, indiceCroquis);
      if (fondo) adjuntos.push(fondo);
      const manifiesto = { aplicacion: 'AutoPeritIA', tipo: 'manifiesto-adjuntos',
        version: 1, idPericia: String(registro.id), adjuntos };
      const manifiestoBlob = new Blob([JSON.stringify(manifiesto, null, 2)], { type: 'application/json' });
      const indiceCaso = await listarArchivosDrive("'" + escaparConsultaDrive(carpetaCasoId) + "' in parents and trashed = false",
        'id,name,mimeType,appProperties,size');
      const huellaManifiesto = await calcularHuellaSHA256(manifiestoBlob);
      if (!huellaManifiesto) throw new Error('No se pudo calcular la huella del manifiesto de anexos.');
      await guardarArchivoDrive(carpetaCasoId, 'Manifiesto_Adjuntos_' + huellaManifiesto + '.json',
        manifiestoBlob, 'application/json', {
          idPericia: String(registro.id), componente: 'manifiesto-adjuntos', huellaManifiesto
        }, indiceCaso, huellaManifiesto);
      const manifiestos = await listarArchivosDrive("'" + escaparConsultaDrive(carpetaCasoId) +
        "' in parents and appProperties has { key='idPericia' and value='" +
        escaparConsultaDrive(String(registro.id)) + "' } and appProperties has { key='huellaManifiesto' and value='" +
        huellaManifiesto + "' } and trashed = false", 'id,name,mimeType,appProperties,size');
      const archivoManifiesto = manifiestos.filter(item =>
        item.appProperties?.componente === 'manifiesto-adjuntos' &&
        item.appProperties?.huellaManifiesto === huellaManifiesto);
      if (archivoManifiesto.length !== 1 || !archivoManifiesto[0].id) {
        throw new Error('No se pudo identificar un manifiesto único de anexos para la pericia ' + registro.id + '.');
      }
      const datosPericia = { ...registro, _firmaPericiaCompleta: firmaCompleta };
      delete datosPericia._integridad;
      if (Array.isArray(datosPericia.fotos)) {
        datosPericia.fotos = datosPericia.fotos.map(foto => {
          const metadatos = { ...(foto || {}) };
          if (typeof metadatos.dataUrl === 'string' &&
              /^data:image\/(?:jpeg|jpg|png|webp);base64,/i.test(metadatos.dataUrl)) metadatos.dataUrl = '';
          if (typeof metadatos.dataUrlOriginal === 'string' &&
              /^data:image\/(?:jpeg|jpg|png|webp);base64,/i.test(metadatos.dataUrlOriginal)) metadatos.dataUrlOriginal = '';
          return metadatos;
        });
      }
      for (const campoImagen of ['croquisFijadoDataUrl', 'fondoPlanoDataUrl']) {
        const valor = datosPericia[campoImagen];
        if (typeof valor === 'string' && valor && !/^data:image\/(?:jpeg|jpg|png|webp);base64,/i.test(valor)) {
          throw new Error('El campo ' + campoImagen + ' de la pericia ' + registro.id + ' contiene una imagen con formato inválido.');
        }
        if (typeof valor === 'string' && /^data:image\/(?:jpeg|jpg|png|webp);base64,/i.test(valor)) {
          datosPericia[campoImagen] = '';
        }
      }
      datosPericia.referenciaAdjuntos = { version: 1, archivoManifiestoId: archivoManifiesto[0].id, huellaManifiesto };
      const contenidoDatos = new Blob([JSON.stringify({
        aplicacion: 'AutoPeritIA', versionRespaldo: 2, huellaCompleta,
        creadoEn: String(registro.actualizadoEn || registro.fechaGuardado || ''),
        cantidad: 1, informes: [datosPericia]
      }, null, 2)], { type: 'application/json' });
      await medirEtapaDrive(etiqueta + ': guardar documento inmutable de datos sin binarios', () =>
        guardarArchivoDrive(carpetaCasoId, 'Datos_Pericia_' + huellaCompleta + '.json',
          contenidoDatos, 'application/json', {
            idPericia: String(registro.id), componente: 'datos', huellaCompleta
          }, indiceCaso));
    }
  }

  async function listarDocumentosDatosPorPericias(registros) {
    if (!Array.isArray(registros)) {
      throw new Error('No se pudo preparar el inventario documental de las pericias.');
    }
    const ids = Array.from(new Set(registros.map(registro => {
      const id = String(registro?.id ?? '').trim();
      if (!id) throw new Error('No se puede consultar el documento de una pericia sin identificador.');
      return id;
    })));
    if (!ids.length) return [];

    // Consultar solo las versiones documentales de los expedientes que se van a publicar.
    // La búsqueda global anterior recorría también todas las versiones históricas de otras pericias.
    const archivos = [];
    const tamanoLote = 20;
    for (let i = 0; i < ids.length; i += tamanoLote) {
      const lote = ids.slice(i, i + tamanoLote);
      const porIdentidad = lote.map(id =>
        "appProperties has { key='idPericia' and value='" + escaparConsultaDrive(id) + "' }"
      );
      const consulta = "appProperties has { key='aplicacion' and value='AutoPeritIA' } and " +
        "appProperties has { key='componente' and value='datos' } and trashed = false and (" +
        porIdentidad.join(' or ') + ")";
      archivos.push(...await listarArchivosDrive(consulta, 'id,name,appProperties,parents'));
    }
    return archivos;
  }

  async function crearRegistrosCompactosDrive(registros, carpetaId) {
    const archivosDatos = await listarDocumentosDatosPorPericias(registros);
    const compactos = [];

    // Procesamiento individual: no se hidratan simultáneamente los originales
    // de todas las pericias. Los estados remotos ya documentados reutilizan su
    // referencia inmutable sin descargar fotografías nuevamente.
    for (const registroOriginal of registros) {
      let registro = registroOriginal;
      let archivoExistente = null;
      const referencia = registro?.referenciaDocumental;
      if (referencia?.versionHuella != null && ![1, 2].includes(Number(referencia.versionHuella))) {
        throw new Error('La versión de huella documental de la pericia ' + registro.id + ' no es compatible.');
      }
      if (referencia?.archivoDatosId && referencia?.huellaCompleta) {
        archivoExistente = archivosDatos.find(archivo =>
          String(archivo.id) === String(referencia.archivoDatosId) &&
          archivo.appProperties?.huellaCompleta === referencia.huellaCompleta
        ) || null;
        if (archivoExistente) {
          compactos.push(registroOriginal);
          continue;
        }
        registro = await hidratarRegistroCompactoDrive(registroOriginal);
      } else if (Number(registro?.versionAlmacenamientoAdjuntos) === 1) {
        if (!db || !window.AutoPeritIAAdjuntosLocales) {
          throw new Error('No se puede recuperar el original local de la pericia ' + registro.id + ' para publicarlo en Drive.');
        }
        registro = await window.AutoPeritIAAdjuntosLocales.hidratarRegistroDesdeAdjuntos(
          db, registro
        );
      }

      const datos = { ...registro };
      delete datos._integridad;
      if (Number(referencia?.versionHuella || 1) < 2) delete datos._firmaPericiaCompleta;
      datos.identidadRegistro = datos.identidadRegistro ||
        (typeof obtenerIdentidadLegadaPericia === 'function' ? obtenerIdentidadLegadaPericia(datos) : '') || '';
      await asegurarHuellasOriginalesRegistro(datos);
      const firmaCompleta = typeof obtenerFirmaPericia === 'function'
        ? obtenerFirmaPericia(datos)
        : JSON.stringify(datos);
      const huellaCompleta = await calcularHuellaSHA256(firmaCompleta);
      if (!huellaCompleta) throw new Error('No se pudo calcular la huella documental de la pericia ' + datos.id + '.');

      const coincidencias = archivosDatos.filter(archivo =>
        String(archivo.appProperties?.idPericia || '') === String(datos.id) &&
        archivo.appProperties?.huellaCompleta === huellaCompleta
      );
      if (coincidencias.length > 1) {
        throw new Error('Hay varios documentos con la misma versión de la pericia ' + datos.id +
          '. Se detuvo la publicación para evitar una referencia ambigua.');
      }
      let documento = coincidencias[0] || null;
      if (!documento) {
        await archivarPericiasEnDrive([datos], carpetaId, new Map([[String(datos.id), huellaCompleta]]));
        const reconsultados = await listarDocumentosDatosPorPericias([datos]);
        const verificados = reconsultados.filter(archivo =>
          String(archivo.appProperties?.idPericia || '') === String(datos.id) &&
          archivo.appProperties?.huellaCompleta === huellaCompleta && archivo.id
        );
        if (verificados.length !== 1) {
          throw new Error('No se pudo identificar un documento único e inmutable para la pericia ' + datos.id + '.');
        }
        documento = verificados[0];
      }

      const compacto = { ...datos, _firmaPericiaCompleta: firmaCompleta };
      if (Array.isArray(compacto.fotos)) {
        compacto.fotos = compacto.fotos.map(foto => {
          const metadatos = { ...(foto || {}) };
          delete metadatos.dataUrl;
          delete metadatos.dataUrlOriginal;
          delete metadatos.blobOriginal;
          delete metadatos.referenciasAdjuntos;
          return metadatos;
        });
      }
      delete compacto.croquisFijadoDataUrl;
      delete compacto.fondoPlanoDataUrl;
      compacto.referenciaDocumental = {
        version: 1,
        versionHuella: 2,
        archivoDatosId: documento.id,
        huellaCompleta
      };
      const huellaCompacta = await calcularHuellaSHA256(JSON.stringify(compacto));
      compacto._integridad = {
        version: 1,
        algoritmo: 'SHA-256',
        huella: huellaCompacta,
        registroId: String(compacto.id),
        identidadRegistro: String(compacto.identidadRegistro || ''),
        claveExpediente: obtenerClaveNaturalPericia(compacto)
      };
      compactos.push(compacto);
    }
    return compactos;
  }

  async function publicarEstadoDispositivo(registros, carpetaId, eliminaciones) {
    const dispositivoId = obtenerIdDispositivo();
    const eliminadas = Array.isArray(eliminaciones) ? eliminaciones : await leerEliminacionesLocales();
    const registrosSellados = await crearRegistrosCompactosDrive(registros, carpetaId);
    const contenidoBase = {
      aplicacion: 'AutoPeritIA',
      tipo: 'estado-dispositivo',
      version: 2,
      dispositivoId,
      cantidad: registrosSellados.length,
      eliminadas,
      informes: registrosSellados
    };
    const huellaContenido = await calcularHuellaSHA256(JSON.stringify(contenidoBase));
    const contenido = JSON.stringify({
      ...contenidoBase,
      actualizadoEn: new Date().toISOString()
    });
    const carpetaJSONId = await buscarOCrearSubcarpeta(carpetaId, 'JSON');
    const consulta = "'" + carpetaJSONId + "' in parents and appProperties has { key='dispositivoId' and value='" +
      dispositivoId + "' } and trashed = false";
    const urlConsulta = 'https://www.googleapis.com/drive/v3/files?q=' + encodeURIComponent(consulta) +
      '&pageSize=10&fields=files(id,name,appProperties)';
    const respuestaConsulta = await driveFetch(urlConsulta);
    const encontrados = (await respuestaConsulta.json()).files || [];
    if (encontrados.length > 1) {
      throw new Error('Hay varios estados de Drive asociados a este dispositivo. Se detuvo la publicación para evitar actualizar un archivo ambiguo.');
    }
    const bytes = new TextEncoder().encode(contenido).length;
    let respuestaCarga;
    if (encontrados.length) {
      const archivoEstado = encontrados[0];
      if (huellaContenido && archivoEstado.appProperties?.sha256 === huellaContenido) {
        registrarEventoDiagnostico('Estado compartido sin cambios', 'OMITIDO',
          'La huella SHA-256 coincide; no se volvió a transferir el estado completo.');
        return true;
      }
      const inicioEstado = await driveFetch('https://www.googleapis.com/upload/drive/v3/files/' +
        encodeURIComponent(archivoEstado.id) + '?uploadType=resumable&fields=id', {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json; charset=UTF-8',
            'X-Upload-Content-Type': 'application/json',
            'X-Upload-Content-Length': String(bytes)
          },
          body: JSON.stringify({})
        });
      const urlEstado = inicioEstado.headers.get('Location');
      if (!urlEstado) throw new Error('Drive no devolvió una sesión reanudable para actualizar el estado compartido.');
      respuestaCarga = await subirBlobDriveReanudable(
        urlEstado, new Blob([contenido], { type: 'application/json' }),
        'application/json', 'estado compartido'
      );
      if (huellaContenido) {
        await driveFetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(archivoEstado.id) +
          '?fields=id,appProperties', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              appProperties: { ...(archivoEstado.appProperties || {}), sha256: huellaContenido }
            })
          });
      }
    } else {
      const inicio = await driveFetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=UTF-8',
          'X-Upload-Content-Type': 'application/json',
          'X-Upload-Content-Length': String(bytes)
        },
        body: JSON.stringify({
          name: 'AutoPeritIA_Estado_' + dispositivoId + '.json',
          mimeType: 'application/json',
          parents: [carpetaJSONId],
          appProperties: {
            aplicacion: 'AutoPeritIA',
            tipo: 'estado-dispositivo',
            dispositivoId,
            ...(huellaContenido ? { sha256: huellaContenido } : {})
          }
        })
      });
      const urlCarga = inicio.headers.get('Location');
      if (!urlCarga) throw new Error('Google Drive no devolvió la dirección para publicar el estado del dispositivo.');
      respuestaCarga = await subirBlobDriveReanudable(
        urlCarga, new Blob([contenido], { type: 'application/json' }),
        'application/json', 'estado compartido'
      );
    }
    if (!respuestaCarga.ok) {
      const detalle = await respuestaCarga.text().catch(() => '');
      throw new Error('No se pudo publicar el estado compartido (' + respuestaCarga.status + '). ' + detalle.slice(0, 250));
    }
    return true;
  }

  function programarSincronizacionAutomatica() {
    if (!puedeSincronizarAutomaticamente() || !token || Date.now() >= tokenExpira - 60000) return;
    clearTimeout(temporizadorDebounce);
    temporizadorDebounce = setTimeout(() => {
      if (puedeSincronizarAutomaticamente() && !respaldoEnCurso) sincronizarConDrive(true);
    }, 1200);
  }

  function solicitarRenovacionToken() {
    if (!clienteToken || !token || Date.now() < tokenExpira - 10 * 60 * 1000) return;
    if (renovacionSolicitadaPara === tokenExpira) return;
    renovacionSolicitadaPara = tokenExpira;
    try {
      clienteToken.requestAccessToken({ prompt: '' });
    } catch (error) {
      console.warn('No se pudo solicitar la renovación silenciosa de Google Drive:', error);
      renovacionSolicitadaPara = 0;
    }
  }

  function iniciarSincronizacionAutomatica() {
    clearInterval(temporizadorSync);
    if (obtenerModoSincronizacion() === 'manual') return;
    temporizadorSync = setInterval(() => {
      if (document.visibilityState !== 'visible' || !token || respaldoEnCurso ||
          !puedeSincronizarAutomaticamente()) return;
      if (Date.now() >= tokenExpira - 10 * 60 * 1000) solicitarRenovacionToken();
      if (Date.now() < tokenExpira - 60000) sincronizarConDrive(true);
    }, 60000);
  }

  async function ejecutarRespaldoDrive(desdeSincronizacion = false) {
    if (respaldoEnCurso) {
      mostrarEstado('Ya hay un respaldo en curso. Esperá a que finalice antes de iniciar otro.', true);
      return false;
    }
    if (sincronizacionEnCurso && !desdeSincronizacion) {
      mostrarEstado('Hay una sincronización en curso. Esperá a que termine antes de crear el respaldo.', true);
      return false;
    }
    const diagnosticoPropio = !diagnosticoActivo;
    if (diagnosticoPropio) iniciarDiagnosticoDrive();
    respaldoEnCurso = true;
    try {
      mostrarEstado('Verificando acceso a Google Drive…');
      const carpetaId = await medirEtapaDrive('Buscar o crear carpeta principal autoperitia', buscarOCrearCarpeta);
      const instantaneaLocal = await medirEtapaDrive(
        'Leer pericias y eliminaciones en una única instantánea local',
        obtenerInstantaneaLocalDrive
      );
      const registros = instantaneaLocal.registros;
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
      const eliminadas = instantaneaLocal.eliminadas;
      const contenido = JSON.stringify({
        aplicacion: 'AutoPeritIA',
        versionRespaldo: 1,
        creadoEn: new Date().toISOString(),
        cantidad: registrosSellados.length,
        informes: registrosSellados,
        eliminadas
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
          parents: [await medirEtapaDrive('Buscar o crear carpeta JSON', () => buscarOCrearSubcarpeta(carpetaId, 'JSON'))],
          appProperties: { aplicacion: 'AutoPeritIA', tipo: 'respaldo-integral' }
        })
      });
      const urlCarga = inicio.headers.get('Location');
      if (!urlCarga) throw new Error('Google Drive no devolvió la dirección de carga reanudable.');
      const carga = await subirBlobDriveReanudable(
        urlCarga, new Blob([contenido], { type: 'application/json' }),
        'application/json', nombre
      );
      if (!carga.ok) {
        const detalle = await carga.text().catch(() => '');
        throw new Error('No se pudo completar la carga en Drive (' + carga.status + '). ' + detalle.slice(0, 250));
      }
      try {
        await medirEtapaDrive('Organizar carpetas y archivos individuales de las pericias', () =>
          archivarPericiasEnDrive(registros, carpetaId));
      } catch (errorArchivo) {
        mostrarEstado('El respaldo integral JSON quedó guardado, pero la organización de carpetas por pericia quedó incompleta: ' +
          (errorArchivo?.message || 'error al guardar anexos.'), true);
        return false;
      }
      mostrarEstado('Respaldo completo en Drive: ' + registros.length +
        ' pericias, datos individuales, fotografías y croquis. Se conservaron también los respaldos históricos.');
      await medirEtapaDrive('Actualizar lista de respaldos', () => listarRespaldos(carpetaId, { silencioso: true }));
      return true;
    } catch (error) {
      mostrarEstado(error.message || 'No se pudo respaldar en Google Drive.', true);
      return false;
    } finally {
      respaldoEnCurso = false;
      if (diagnosticoPropio) finalizarDiagnosticoDrive();
    }
  }

  async function subirRespaldo(desdeSincronizacion = false) {
    return ejecutarOperacionDriveExclusiva(() => ejecutarRespaldoDrive(desdeSincronizacion));
  }

  async function listarRespaldos(idCarpeta, opciones) {
    try {
      const carpetaId = idCarpeta || await buscarOCrearCarpeta();
      const carpetaJSONId = await buscarOCrearSubcarpeta(carpetaId, 'JSON');
      const consulta = "( '" + carpetaJSONId + "' in parents or '" + carpetaId + "' in parents ) and name contains 'AutoPeritIA_Respaldo_' and trashed = false";
      const archivos = await listarArchivosDrive(consulta, 'id,name,createdTime,size,mimeType', {
        orderBy: 'createdTime desc'
      });
      archivosRespaldo = archivos.slice().sort((a, b) =>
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

  async function descargarEliminacionesEstadoDispositivo(archivo) {
    const respuesta = await driveFetch('https://www.googleapis.com/drive/v3/files/' +
      encodeURIComponent(archivo.id) + '?alt=media');
    const datos = JSON.parse(await respuesta.text());
    if (!datos || datos.aplicacion !== 'AutoPeritIA' || !Array.isArray(datos.informes) ||
        ![1, 2].includes(Number(datos.version))) {
      throw new Error('El estado compartido de ' + (archivo.name || 'un dispositivo') + ' no tiene un formato válido.');
    }
    validarCantidadEstadoDispositivo(datos, archivo);
    // En esta ruta solo interesan los tombstones. No se recalcula SHA-256 de cada pericia
    // porque la restauración descargará y verificará el respaldo documental por separado.
    const eliminadas = datos.eliminadas == null && Number(datos.version) === 1
      ? []
      : normalizarEliminaciones(datos.eliminadas);
    return eliminadas;
  }

  async function incorporarEliminacionesRemotasParaRestauracion() {
    const carpetaId = await buscarOCrearCarpeta();
    const archivosEstado = await listarEstadosDispositivos(carpetaId);
    const eliminaciones = await leerEliminacionesLocales();
    for (const archivoEstado of archivosEstado) {
      const eliminacionesRemotas = await descargarEliminacionesEstadoDispositivo(archivoEstado);
      eliminaciones.push(...eliminacionesRemotas);
    }
    await guardarEliminacionesLocales(normalizarEliminaciones(eliminaciones));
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
      if (archivo.mimeType && archivo.mimeType !== 'application/json') {
        throw new Error('El archivo seleccionado no es un documento JSON. No se inició la restauración.');
      }
      const respuesta = await driveFetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(id) + '?alt=media');
      const texto = await respuesta.text();
      const datos = JSON.parse(texto);
      const esListaLegada = Array.isArray(datos);
      const registros = esListaLegada ? datos : datos?.informes;
      if (!Array.isArray(registros)) {
        throw new Error('El archivo no contiene una lista válida de pericias AutoPeritIA.');
      }
      let eliminadasRespaldo = [];
      if (!esListaLegada) {
        if (datos.aplicacion && datos.aplicacion !== 'AutoPeritIA') {
          throw new Error('El archivo seleccionado pertenece a otra aplicación. No se importó ningún dato.');
        }
        if (datos.versionRespaldo != null &&
            (datos.aplicacion !== 'AutoPeritIA' || Number(datos.versionRespaldo) !== 1)) {
          throw new Error('La versión o identidad del respaldo no es compatible. No se importó ningún dato.');
        }
        if (datos.cantidad != null && Number(datos.cantidad) !== registros.length) {
          throw new Error('La cantidad declarada en el respaldo no coincide con los registros contenidos. El archivo podría estar incompleto.');
        }
        // Los respaldos nuevos incluyen tombstones; los históricos sin este campo
        // siguen siendo compatibles. Si el campo existe pero está dañado, abortar.
        eliminadasRespaldo = Object.prototype.hasOwnProperty.call(datos, 'eliminadas')
          ? normalizarEliminaciones(datos.eliminadas)
          : [];
      }
      // Combinar eliminaciones locales, de otros dispositivos y del propio respaldo
      // antes de importar cualquier registro, para impedir resurrecciones históricas.
      await incorporarEliminacionesRemotasParaRestauracion();
      if (eliminadasRespaldo.length) {
        await window.autoperitiaIncorporarEliminacionesRemotas(eliminadasRespaldo);
      }
      const archivoLocal = new File([JSON.stringify(registros)], archivo.name, { type: 'application/json' });
      importarBackupJSON({ target: { files: [archivoLocal], value: '' } });
      mostrarEstado('Respaldo descargado. Se inició la importación con las validaciones habituales de AutoPeritIA.');
    } catch (error) {
      mostrarEstado(error.message || 'No se pudo restaurar el respaldo.', true);
    }
  }

  async function ejecutarSincronizacionDrive(silencioso = false) {
    if (respaldoEnCurso) return;
    if (sincronizacionEnCurso) {
      sincronizacionPendiente = true;
      if (!silencioso) proximaSyncSilenciosa = false;
      return;
    }
    sincronizacionEnCurso = true;
    try {
      if (!silencioso) mostrarEstado('Consultando los dispositivos vinculados y preparando la fusión segura…');
      const carpetaId = await buscarOCrearCarpeta();
      const registrosLocalesAlmacenados = await obtenerRegistrosLocales();
      const registrosLocales = registrosLocalesAlmacenados;
      const dispositivoId = obtenerIdDispositivo();
      const archivosEstado = await listarEstadosDispositivos(carpetaId);
      const estados = [];
      const idsEstadoActuales = new Set(archivosEstado.map(archivo => String(archivo.id)));
      for (const idCache of cacheEstadosDrive.keys()) {
        if (!idsEstadoActuales.has(idCache)) cacheEstadosDrive.delete(idCache);
      }
      for (const archivoEstado of archivosEstado) {
        const id = String(archivoEstado.id);
        const versionRemota = String(archivoEstado.modifiedTime || '') + '|' + String(archivoEstado.size || '') + '|' + String(archivoEstado.appProperties?.sha256 || '');
        const cache = cacheEstadosDrive.get(id);
        let datos;
        if (cache && cache.versionRemota === versionRemota && archivoEstado.modifiedTime) {
          datos = cache.datos;
          registrarEventoDiagnostico('Estado de dispositivo sin cambios', 'OMITIDO',
            'Se reutilizó el estado previamente descargado y validado; no se transfirió nuevamente su JSON.');
        } else {
          datos = await descargarEstadoDispositivo(archivoEstado);
          if (archivoEstado.modifiedTime) {
            cacheEstadosDrive.set(id, { versionRemota, datos });
          } else {
            cacheEstadosDrive.delete(id);
          }
        }
        estados.push({ archivo: archivoEstado, datos });
      }
      const estadosPropios = estados.filter(item => item.datos.dispositivoId === dispositivoId);
      if (estadosPropios.length > 1) {
        throw new Error('Hay varios estados compartidos asociados a este dispositivo. Se detuvo la sincronización antes de modificar la base local para no perder marcas de eliminación.');
      }
      const estadoPropio = estadosPropios[0] || null;

      let remotos = [];
      let eliminaciones = await leerEliminacionesLocales();
      if (hayBorradosLegadosPendientes()) {
        if (estadoPropio) {
          const actuales = registrosLocales;
          estadoPropio.datos.informes.forEach(registroAnterior => {
            const sigueExistiendo = actuales.some(actual =>
              String(actual.id) === String(registroAnterior.id) ||
              mismaIdentidadPericia(actual, registroAnterior)
            );
            if (!sigueExistiendo) {
              const identidad = registroAnterior.identidadRegistro ||
                obtenerIdentidadLegadaPericia(registroAnterior) || String(registroAnterior.id);
              if (!eliminaciones.some(item => item.identidadRegistro === identidad)) {
                eliminaciones.push({
                  id: String(registroAnterior.id),
                  identidadRegistro: identidad,
                  eliminadoEn: Date.now()
                });
              }
            }
          });
        }
      }
      estados.forEach(estado => {
        remotos.push(...estado.datos.informes);
        estado.datos.eliminadas.forEach(item => {
          if (item && item.identidadRegistro && Number(item.eliminadoEn) > 0 &&
              !eliminaciones.some(actual => actual.identidadRegistro === item.identidadRegistro &&
                actual.eliminadoEn >= item.eliminadoEn)) eliminaciones.push(item);
        });
      });
      eliminaciones = normalizarEliminaciones(eliminaciones);

      if (!estados.length) {
        const archivos = await listarRespaldos(carpetaId, { silencioso: true });
        if (archivos.length) {
          const respuesta = await driveFetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(archivos[0].id) + '?alt=media');
          const contenido = JSON.parse(await respuesta.text());
          const heredados = Array.isArray(contenido) ? contenido : contenido.informes;
          if (!Array.isArray(heredados)) throw new Error('El último respaldo de Drive no contiene una lista válida de pericias.');
          if (!Array.isArray(contenido) && Object.prototype.hasOwnProperty.call(contenido, 'eliminadas')) {
            // Si todavía no hay estados por dispositivo, el respaldo integral es
            // la única fuente compartida: sus tombstones también deben prevalecer.
            eliminaciones = normalizarEliminaciones([
              ...eliminaciones,
              ...normalizarEliminaciones(contenido.eliminadas)
            ]);
          }
          remotos.push(...heredados);
        }
      }

      if (typeof validarEstructuraRegistroPericia !== 'function') {
        throw new Error('No está disponible el validador de respaldos. Actualizá AutoPeritIA y volvé a intentar.');
      }
      const indiceInvalido = remotos.findIndex(registro =>
        registro?.referenciaDocumental
          ? !esRegistroCompactoValido(registro)
          : !validarEstructuraRegistroPericia(registro)
      );
      if (indiceInvalido !== -1) {
        throw new Error('Un estado compartido contiene una pericia con estructura inválida (registro ' +
          (indiceInvalido + 1) + '). No se modificó la base local.');
      }
      const remotosVerificados = [];
      for (const registroRemoto of remotos) {
        if (registroRemoto?._integridad && !registrosDriveVerificados.has(registroRemoto)) {
          const verificacion = await verificarSelloIntegridadPericia(registroRemoto);
          registrosDriveVerificados.add(verificacion.registro);
          remotosVerificados.push(verificacion.registro);
        } else {
          remotosVerificados.push(registroRemoto);
        }
      }
      remotos = remotosVerificados;

      const identidadEliminada = registro => eliminaciones.find(item =>
        item.identidadRegistro && item.identidadRegistro ===
          (registro.identidadRegistro || obtenerIdentidadLegadaPericia(registro))
      );
      // Una marca de eliminación prevalece sobre cualquier versión de la misma identidad.
      // No comparar relojes locales: un dispositivo desfasado podría resucitar una copia antigua.
      // Una pericia nueva debe recibir una identidad nueva.
      const estaEliminado = registro => Boolean(identidadEliminada(registro));
      const localesActivos = registrosLocales.filter(registro => !estaEliminado(registro));
      remotos = remotos.filter(registro => !estaEliminado(registro));

      let registrosLocalesBase = localesActivos;
      const mapa = new Map(registrosLocalesBase.filter(item => item && item.id != null).map(item => [String(item.id), item]));
      let incorporados = 0;
      let actualizados = 0;
      let conflictos = 0;
      let duplicados = 0;
      let localesMasRecientes = 0;
      const idsActualizadosRemotos = new Set();

      for (const remotoOriginal of remotos) {
        if (!remotoOriginal || remotoOriginal.id == null) throw new Error('El respaldo remoto contiene un registro sin identificador.');
        let remoto = remotoOriginal;
        if (remotoOriginal._integridad && !registrosDriveVerificados.has(remotoOriginal)) {
          const verificacion = await verificarSelloIntegridadPericia(remotoOriginal);
          registrosDriveVerificados.add(verificacion.registro);
          remoto = verificacion.registro;
        }
        const hidratar = async () => {
          if (remoto?.referenciaDocumental) {
            remoto = await hidratarRegistroCompactoDrive(remoto);
          }
        };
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
              await hidratar();
              const editorActivo = typeof informeActualId !== 'undefined' &&
                String(informeActualId) === String(mismaIdentidad.id);
              const editorConCambios = editorActivo &&
                typeof window.autoperitiaTieneEdicionPendiente === 'function' &&
                window.autoperitiaTieneEdicionPendiente();
              if (editorConCambios) {
                const copia = crearCopiaConflictoPericia(remoto, remoto.id);
                mapa.set(String(copia.id), copia);
                conflictos++;
              } else {
                const identidad = mismaIdentidad.identidadRegistro || remoto.identidadRegistro ||
                  obtenerIdentidadLegadaPericia(mismaIdentidad) || obtenerIdentidadLegadaPericia(remoto);
                mapa.set(String(mismaIdentidad.id), {
                  ...remoto, id: mismaIdentidad.id, identidadRegistro: identidad || undefined,
                  estadoSync: 'Actualizado desde Google Drive'
                });
                actualizados++;
                idsActualizadosRemotos.add(String(mismaIdentidad.id));
              }
            } else {
              if ((mismaIdentidad.actualizadoEn || 0) > (remoto.actualizadoEn || 0)) localesMasRecientes++;
              duplicados++;
            }
            continue;
          }
          const claveNatural = obtenerClaveIdentidadPericia(remoto);
          const mismaClaveNatural = claveNatural && Array.from(mapa.values()).find(item =>
            obtenerClaveIdentidadPericia(item) === claveNatural
          );
          if (mismaClaveNatural) {
            await hidratar();
            const copia = remoto.idConflictoOrigen != null && remoto.firmaConflictoOrigen
              ? remoto
              : crearCopiaConflictoPericia(remoto, remoto.id);
            mapa.set(String(copia.id), copia);
            conflictos++;
            continue;
          }
          // Una numeración COP repetida con distinto sumario también se conserva
          // como conflicto separado para no introducir dos expedientes ordinarios.
          const mismaNumeracionCOP = buscarDuplicadoCOP(remoto, Array.from(mapa.values()));
          if (mismaNumeracionCOP) {
            await hidratar();
            const copia = remoto.idConflictoOrigen != null && remoto.firmaConflictoOrigen
              ? remoto
              : crearCopiaConflictoPericia(remoto, remoto.id);
            mapa.set(String(copia.id), copia);
            conflictos++;
            continue;
          }
          await hidratar();
          remoto.identidadRegistro = remoto.identidadRegistro || obtenerIdentidadLegadaPericia(remoto) || undefined;
          mapa.set(clave, remoto);
          incorporados++;
          continue;
        }

        if (mismaIdentidadPericia(localMismoId, remoto)) {
          if ((remoto.actualizadoEn || 0) > (localMismoId.actualizadoEn || 0)) {
            await hidratar();
            const editorActivo = typeof informeActualId !== 'undefined' &&
              String(informeActualId) === String(localMismoId.id);
            const editorConCambios = editorActivo &&
              typeof window.autoperitiaTieneEdicionPendiente === 'function' &&
              window.autoperitiaTieneEdicionPendiente();
            if (editorConCambios) {
              const copia = crearCopiaConflictoPericia(remoto, remoto.id);
              mapa.set(String(copia.id), copia);
              conflictos++;
            } else {
              const identidad = localMismoId.identidadRegistro || remoto.identidadRegistro ||
                obtenerIdentidadLegadaPericia(localMismoId) || obtenerIdentidadLegadaPericia(remoto);
              mapa.set(clave, {
                ...remoto, id: localMismoId.id, identidadRegistro: identidad || undefined,
                estadoSync: 'Actualizado desde Google Drive'
              });
              actualizados++;
              idsActualizadosRemotos.add(String(localMismoId.id));
            }
          } else {
            if ((localMismoId.actualizadoEn || 0) > (remoto.actualizadoEn || 0)) localesMasRecientes++;
            duplicados++;
          }
          continue;
        }

        await hidratar();
        const copia = crearCopiaConflictoPericia(remoto, remoto.id);
        mapa.set(String(copia.id), copia);
        conflictos++;
      }

      let fusionados = Array.from(mapa.values());
      if (!db) throw new Error('La base local dejó de estar disponible durante la sincronización.');

      // Preparar únicamente las pericias nuevas o modificadas. Las locales sin
      // cambios conservan sus Blob y referencias actuales, evitando recodificar
      // fotografías en cada sincronización.
      const localesAlmacenadosPorId = new Map(registrosLocalesAlmacenados.map(item => [String(item.id), item]));
      const paquetesFusion = [];
      for (const registro of fusionados) {
        const anteriorAlmacenado = localesAlmacenadosPorId.get(String(registro.id));
        if (anteriorAlmacenado && JSON.stringify(anteriorAlmacenado) === JSON.stringify(registro)) {
          paquetesFusion.push({ registro: anteriorAlmacenado, adjuntos: null, id: String(registro.id) });
        } else {
          const preparado = await window.AutoPeritIAAdjuntosLocales.prepararRegistroParaPersistencia(registro);
          paquetesFusion.push({ ...preparado, id: String(registro.id) });
        }
      }

      const tx = db.transaction(['informes', 'eliminaciones', 'adjuntos'], 'readwrite');
      await new Promise((resolve, reject) => {
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error || new Error('No se pudo confirmar la fusión local.'));
        tx.onabort = () => reject(tx.error || new Error('La fusión local fue cancelada.'));
        const store = tx.objectStore('informes');
        const storeEliminaciones = tx.objectStore('eliminaciones');
        const storeAdjuntos = tx.objectStore('adjuntos');
        const consultaActual = store.getAll();
        const consultaEliminaciones = storeEliminaciones.getAll();
        consultaActual.onsuccess = () => {
          // La preparación binaria se hizo antes de abrir la transacción. Si
          // otro proceso local modificó la base mientras tanto, abortar es más
          // seguro que sobrescribir esa edición con una instantánea antigua.
          const actuales = consultaActual.result || [];
          const iniciales = new Map(registrosLocalesAlmacenados.map(item => [String(item.id), item]));
          const actualesPorId = new Map(actuales.map(item => [String(item.id), item]));
          const snapshotCoincide = iniciales.size === actualesPorId.size &&
            Array.from(iniciales).every(([id, item]) =>
              actualesPorId.has(id) && JSON.stringify(actualesPorId.get(id)) === JSON.stringify(item)
            );
          if (!snapshotCoincide) {
            try { tx.abort(); } catch (_) {}
            reject(new Error('La base local cambió durante la preparación de Drive. No se aplicó la fusión; volvé a sincronizar para preservar la edición más reciente.'));
            return;
          }
          if (consultaEliminaciones.readyState !== 'done') {
            consultaEliminaciones.onsuccess = aplicarFusiones;
          } else {
            aplicarFusiones();
          }

          function aplicarFusiones() {
            eliminaciones = normalizarEliminaciones([
              ...eliminaciones,
              ...(consultaEliminaciones.result || [])
            ]);

            // Compatibilidad con eliminaciones históricas anteriores al almacén dedicado.
            if (hayBorradosLegadosPendientes()) {
              registrosLocales.forEach(anterior => {
                const sigueExistiendo = actuales.some(actual =>
                  String(actual.id) === String(anterior.id) || mismaIdentidadPericia(actual, anterior)
                );
                if (!sigueExistiendo) {
                  const identidad = anterior.identidadRegistro ||
                    obtenerIdentidadLegadaPericia(anterior) || String(anterior.id);
                  if (!eliminaciones.some(item => item.identidadRegistro === identidad)) {
                    eliminaciones.push({
                      id: String(anterior.id),
                      identidadRegistro: identidad,
                      eliminadoEn: Date.now()
                    });
                  }
                }
              });
              eliminaciones = normalizarEliminaciones(eliminaciones);
            }

            // La instantánea ya fue comparada íntegramente. Se conservan los
            // registros no eliminados y se reemplazan solo los candidatos preparados.
            const fusionadosPorId = new Map(paquetesFusion.map(item => [item.id, item]));
            actuales.filter(estaEliminado).forEach(item => {
              store.delete(item.id);
              const reqAdjuntos = storeAdjuntos.index('periciaId').getAllKeys(IDBKeyRange.only(String(item.id)));
              reqAdjuntos.onsuccess = () => (reqAdjuntos.result || []).forEach(clave => storeAdjuntos.delete(clave));
            });

            for (const paquete of paquetesFusion) {
              if (estaEliminado(paquete.registro)) continue;
              if (paquete.adjuntos) {
                const reqAdjuntos = storeAdjuntos.index('periciaId').getAllKeys(IDBKeyRange.only(paquete.id));
                reqAdjuntos.onsuccess = () => {
                  (reqAdjuntos.result || []).forEach(clave => storeAdjuntos.delete(clave));
                  paquete.adjuntos.forEach(adjunto => storeAdjuntos.put(adjunto));
                  store.put(paquete.registro);
                };
                reqAdjuntos.onerror = () => {
                  try { tx.abort(); } catch (_) {}
                  reject(reqAdjuntos.error || new Error('No se pudieron reemplazar los adjuntos de una pericia fusionada.'));
                };
              } else {
                // El registro ya estaba guardado localmente y no cambió: sus
                // adjuntos existentes permanecen intactos.
                store.put(paquete.registro);
              }
            }
            eliminaciones.forEach(marca => storeEliminaciones.put(marca));
          }
        };
        consultaActual.onerror = () => {
          try { tx.abort(); } catch (_) {}
          reject(consultaActual.error || new Error('No se pudo verificar la base local antes de confirmar la sincronización.'));
        };
        consultaEliminaciones.onerror = () => {
          try { tx.abort(); } catch (_) {}
          reject(consultaEliminaciones.error || new Error('No se pudieron verificar las marcas de eliminación antes de confirmar la sincronización.'));
        };
      });
      if (typeof actualizarContadorBD === 'function') actualizarContadorBD();
      if (typeof renderizarBD === 'function') renderizarBD();

      // Si la pericia abierta recibió una versión remota y no hay edición pendiente,
      // volver a cargar el formulario desde IndexedDB para evitar que quede visualmente obsoleto.
      const idEditorActivo = typeof informeActualId !== 'undefined' ? informeActualId : null;
      if (idEditorActivo != null && idsActualizadosRemotos.has(String(idEditorActivo)) &&
          typeof window.autoperitiaRecargarPericiaActiva === 'function') {
        window.autoperitiaRecargarPericiaActiva(idEditorActivo);
      }

      const fusionadosActivos = fusionados.filter(registro => !estaEliminado(registro));
      // Las marcas se conservan aunque no haya una copia local vigente.
      // Sin confirmación de todos los dispositivos, purgarlas permitiría que uno desconectado
      // publicara más tarde una versión antigua y la incorporara nuevamente.
      const eliminacionesActivas = eliminaciones;
      await guardarEliminacionesLocales(eliminacionesActivas);
      const localesNoPublicados = registrosLocalesBase.filter(local =>
        !remotos.some(remoto => String(remoto.id) === String(local.id) ||
          mismaIdentidadPericia(remoto, local))
      ).length;
      const nuevasEliminaciones = eliminacionesActivas.some(marca =>
        !estadoPropio?.datos.eliminadas.some(anterior =>
          anterior.identidadRegistro === marca.identidadRegistro &&
          Number(anterior.eliminadoEn) >= Number(marca.eliminadoEn)
        )
      );
      const necesitaPublicar = !estadoPropio || incorporados > 0 || actualizados > 0 ||
        conflictos > 0 || localesMasRecientes > 0 || localesNoPublicados > 0 ||
        nuevasEliminaciones || hayBorradosLegadosPendientes();
      if (necesitaPublicar) {
        mostrarEstado('Fusión local confirmada: ' + incorporados + ' nuevas, ' + actualizados +
          ' actualizadas, ' + conflictos + ' conflictos preservados. Preparando los documentos de las pericias…');
        // publicarEstadoDispositivo prepara y verifica los documentos faltantes antes de publicar referencias compactas.
        mostrarEstado('Preparando y publicando el estado compartido de este dispositivo…');
        await publicarEstadoDispositivo(fusionadosActivos, carpetaId, eliminacionesActivas);
        limpiarIndicadorBorradosLegados();
      }
      if (!silencioso) {
        mostrarEstado('Sincronización completada. Nuevas: ' + incorporados +
          '; actualizadas: ' + actualizados + '; conflictos preservados: ' + conflictos +
          '. Los dispositivos vinculados recibirán esta base al sincronizar. El respaldo integral se crea por separado desde la opción 2.');
      } else {
        mostrarEstado('Sincronización automática actualizada. Nuevas: ' + incorporados +
          '; actualizadas: ' + actualizados + '; conflictos: ' + conflictos + '.');
      }
    } catch (error) {
      mostrarEstado(error.message || 'No se pudo completar la sincronización con Google Drive.', true);
    } finally {
      sincronizacionEnCurso = false;
      if (sincronizacionPendiente) {
        const siguienteSilenciosa = proximaSyncSilenciosa;
        sincronizacionPendiente = false;
        proximaSyncSilenciosa = true;
        if (document.visibilityState === 'visible' && token && Date.now() < tokenExpira - 60000) {
          setTimeout(() => sincronizarConDrive(siguienteSilenciosa), 900);
        }
      }
    }
  }

  // Web Locks serializa sincronizaciones y respaldos entre pestañas del mismo navegador.
  // Todas las pestañas comparten el identificador guardado en localStorage.
  async function ejecutarOperacionDriveExclusiva(operacion) {
    if (typeof navigator !== 'undefined' && navigator.locks &&
        typeof navigator.locks.request === 'function') {
      const nombreBloqueo = 'autoperitia-drive-operacion-' + obtenerIdDispositivo();
      return navigator.locks.request(nombreBloqueo, { mode: 'exclusive' }, operacion);
    }
    // Compatibilidad con navegadores sin Web Locks: se conserva el control interno
    // por pestaña, aunque no puede garantizar exclusión entre pestañas distintas.
    return operacion();
  }

  async function sincronizarConDrive(silencioso = false) {
    return ejecutarOperacionDriveExclusiva(() => ejecutarSincronizacionDrive(silencioso));
  }

  async function conectarDrive() {
    iniciarDiagnosticoDrive();
    try {
      mostrarEstado('Solicitando autorización de Google…');
      await medirEtapaDrive('Autorización OAuth de Google', obtenerToken);
      await medirEtapaDrive('Consultar respaldos existentes', () => listarRespaldos());
      const modo = obtenerModoSincronizacion();
      if (modo === 'manual') {
        mostrarEstado('Google Drive conectado. La sincronización está en modo manual; la base local no depende de la nube.');
      } else {
        iniciarSincronizacionAutomatica();
        if (puedeSincronizarAutomaticamente()) {
          mostrarEstado('Google Drive conectado. Iniciando sincronización según la modalidad elegida…');
          await medirEtapaDrive('Sincronizar dispositivos vinculados', () => sincronizarConDrive(true));
        } else {
          mostrarEstado('Google Drive conectado. La sincronización esperará a que el navegador confirme Wi-Fi.');
        }
      }
    } catch (error) {
      registrarEventoDiagnostico('Proceso de conexión', 'ERROR', error?.message || 'Error desconocido');
      mostrarEstado(error.message || 'No se pudo conectar Google Drive.', true);
    } finally {
      finalizarDiagnosticoDrive();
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
      <p style="font-size:.88rem;color:var(--muted);">La base local funciona de forma independiente. Google Drive es opcional: elegí si querés sincronizar manualmente, solo con Wi-Fi cuando el navegador pueda identificarlo o con cualquier conexión.</p>

      <details class="sync-accordion" name="autoperitia-sync-options">
        <summary>1. Conectar o configurar Google Drive</summary>
        <div class="sync-accordion-content">
          <p style="font-size:.86rem;color:var(--muted);">Ingresá el ID de cliente OAuth de Google Cloud y autorizá el acceso desde la ventana oficial de Google.</p>
          <label for="driveClientIdPeritIA">ID de cliente OAuth de Google Cloud</label>
          <input id="driveClientIdPeritIA" type="text" autocomplete="off" placeholder="xxxxxxxx.apps.googleusercontent.com" style="width:100%;margin:4px 0 8px;">
          <button type="button" class="btn-primary" id="btnConectarDrivePeritIA">Conectar Google Drive</button>
        </div>
      </details>

      <div style="margin:10px 0;padding:10px;border:1px solid var(--border);border-radius:8px;">
        <label for="modoSincronizacionDrivePeritIA">Modalidad de sincronización entre dispositivos</label>
        <select id="modoSincronizacionDrivePeritIA" style="width:100%;margin:4px 0 6px;">
          <option value="manual">Manual — solo cuando yo lo solicite (recomendado)</option>
          <option value="wifi">Automática solo con Wi-Fi (si el navegador informa el tipo de red)</option>
          <option value="automatic">Automática con cualquier conexión</option>
        </select>
        <small style="color:var(--muted);">Guardar y editar siempre es local. Esta preferencia solo controla cuándo se sincroniza con Google Drive. Crear un respaldo o sincronizar manualmente sigue disponible en cualquier momento.</small>
      </div>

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
          <p style="font-size:.86rem;color:var(--muted);">Vincula esta instalación con la base compartida de Drive. La frecuencia de intercambio respeta la modalidad elegida arriba. Cada pericia conserva sus datos, fotografías y croquis en carpetas propias; los conflictos se preservan.</p>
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
      <details id="diagnosticoDrivePanelPeritIA" style="margin-top:10px;">
        <summary>Diagnóstico técnico: tiempos y pasos de Google Drive</summary>
        <p style="font-size:.84rem;color:var(--muted);">Registra las etapas, su duración y los errores. Si una operación supera 8 segundos sin responder, aparecerá como demorada. El informe no incluye tokens de acceso.</p>
        <pre id="informeDiagnosticoDrivePeritIA" style="white-space:pre-wrap;overflow-wrap:anywhere;max-height:280px;overflow:auto;font-size:.78rem;padding:8px;background:#0f172a;border-radius:6px;">Todavía no hay mediciones.</pre>
        <button type="button" class="btn-voice" id="btnCopiarDiagnosticoDrivePeritIA">Copiar informe de diagnóstico</button>
      </details>
      <small style="display:block;color:var(--muted);margin-top:8px;">La conexión requiere Google Drive API y un ID OAuth de tipo «Aplicación web». El ID de cliente no es una contraseña; el permiso se solicita mediante la ventana oficial de Google. La autorización se mantiene en memoria durante la sesión y debe renovarse cuando caduque.</small>
    `;
    panelAnterior.insertAdjacentElement('afterend', panel);
    document.getElementById('driveClientIdPeritIA').value = almacenamientoLocalDrive().getItem(CLAVE_CLIENTE) || '';
    const selectorModo = document.getElementById('modoSincronizacionDrivePeritIA');
    selectorModo.value = obtenerModoSincronizacion();
    selectorModo.addEventListener('change', () => configurarModoSincronizacion(selectorModo.value));
    document.getElementById('btnConectarDrivePeritIA').addEventListener('click', conectarDrive);
    document.getElementById('btnCopiarDiagnosticoDrivePeritIA').addEventListener('click', copiarDiagnosticoDrive);
    document.getElementById('btnSubirDrivePeritIA').addEventListener('click', subirRespaldo);
    document.getElementById('btnSincronizarDrivePeritIA').addEventListener('click', sincronizarConDrive);
    document.getElementById('btnListarDrivePeritIA').addEventListener('click', () => listarRespaldos());
    document.getElementById('btnRestaurarDrivePeritIA').addEventListener('click', restaurarRespaldo);
  }

  // Comparte el mismo validador y persistencia de tombstones con el importador
  // habitual y con la transferencia directa entre dispositivos.
  window.autoperitiaNormalizarEliminaciones = normalizarEliminaciones;
  window.autoperitiaIncorporarEliminacionesRemotas = async function(eliminacionesRemotas) {
    const remotas = normalizarEliminaciones(eliminacionesRemotas);
    const locales = await leerEliminacionesLocales();
    const fusionadas = normalizarEliminaciones([...locales, ...remotas]);
    await guardarEliminacionesLocales(fusionadas);
    return fusionadas;
  };

  window.autoperitiaPrepararRegistrosRestauracion = async function(registros) {
    if (!Array.isArray(registros)) {
      throw new Error('La restauración no contiene una lista válida de pericias.');
    }
    const eliminaciones = await leerEliminacionesLocales();
    const identidadesEliminadas = new Set(eliminaciones.map(item => item.identidadRegistro));
    const identidadDe = registro => String(
      registro?.identidadRegistro ||
      (typeof obtenerIdentidadLegadaPericia === 'function'
        ? obtenerIdentidadLegadaPericia(registro)
        : '') ||
      registro?.id ||
      ''
    );
    const afectadas = registros.filter(registro => identidadesEliminadas.has(identidadDe(registro)));
    if (!afectadas.length) {
      return { registros, omitidos: 0, recreados: 0 };
    }

    const recrear = confirm(
      'El respaldo contiene ' + afectadas.length + ' pericia(s) cuya identidad fue eliminada anteriormente.\n\n' +
      'Aceptar: recrearlas como pericias NUEVAS, con identificadores e identidades nuevos.\n' +
      'Cancelar: omitir esas pericias y conservar la eliminación.'
    );
    if (!recrear) {
      return {
        registros: registros.filter(registro => !identidadesEliminadas.has(identidadDe(registro))),
        omitidos: afectadas.length,
        recreados: 0
      };
    }

    if (typeof generarIdentificadorPericia !== 'function') {
      throw new Error('No está disponible el generador de identidades nuevas. No se recrearon pericias eliminadas.');
    }
    let recreados = 0;
    const preparados = registros.map(registro => {
      if (!identidadesEliminadas.has(identidadDe(registro))) return registro;
      const nuevoId = generarIdentificadorPericia();
      const copia = {
        ...registro,
        id: nuevoId,
        identidadRegistro: nuevoId,
        actualizadoEn: Date.now(),
        estadoSync: 'Restaurada deliberadamente como pericia nueva'
      };
      delete copia._integridad;
      delete copia._firmaPericiaCompleta;
      delete copia.idConflictoOrigen;
      delete copia.firmaConflictoOrigen;
      recreados++;
      return copia;
    });
    return { registros: preparados, omitidos: 0, recreados };
  };

  window.addEventListener('autoperitia:base-local-modificada', evento => {
    if (evento.detail?.origen === 'eliminacion') {
      // El tombstone ya quedó confirmado en la misma transacción IndexedDB que el borrado.
      // Este indicador solo conserva compatibilidad con eliminaciones históricas.
      try { almacenamientoLocalDrive().setItem(CLAVE_DETECTAR_BORRADOS, '1'); }
      catch (_) {
        mostrarEstado('La eliminación quedó protegida en la base local, pero no se pudo guardar el indicador histórico de sincronización.', true);
      }
    }
    programarSincronizacionAutomatica();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && token && Date.now() < tokenExpira - 60000) {
      programarSincronizacionAutomatica();
    }
  });
  window.addEventListener('online', () => {
    if (puedeSincronizarAutomaticamente()) programarSincronizacionAutomatica();
  });
  if (navigator.connection && typeof navigator.connection.addEventListener === 'function') {
    navigator.connection.addEventListener('change', () => {
      if (puedeSincronizarAutomaticamente()) programarSincronizacionAutomatica();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', instalarPanel);
  else instalarPanel();
})();
