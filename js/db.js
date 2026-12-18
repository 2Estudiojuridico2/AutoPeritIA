// ==========================================
// 4. BASE DE DATOS LOCAL (INDEXEDDB) Y SYNC
// ==========================================
const almacenamientoLocalPeritIA = () => window.AutoPeritIALocalStorage || localStorage;

let identidadPericiaActual = null;
let numeracionPericiaActual = null;

function obtenerSnapshotProfesionalPericia() {
  if (window.AutoPeritIAFirmaPericiaActual) return window.AutoPeritIAFirmaPericiaActual;
  const perfil = window.AutoPeritIAIdentity?.getProfile?.() || null;
  if (!perfil) return null;
  const snapshot = {
    perfil: { ...perfil },
    encabezado: String(perfil.encabezado || ''),
    firma: String(perfil.firma || '')
  };
  window.AutoPeritIAFirmaPericiaActual = snapshot;
  return snapshot;
}

function establecerSnapshotProfesionalPericia(snapshot) {
  window.AutoPeritIAFirmaPericiaActual = snapshot
    ? {
        perfil: snapshot.perfil ? { ...snapshot.perfil } : null,
        encabezado: String(snapshot.encabezado || ''),
        firma: String(snapshot.firma || '')
      }
    : null;
  if (typeof cargarPlantillasGenericas === 'function') cargarPlantillasGenericas();
}

function generarIdentificadorPericia() {
  const cryptoApi = window.crypto;
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') return 'peritia-' + cryptoApi.randomUUID();
  if (cryptoApi && typeof cryptoApi.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    cryptoApi.getRandomValues(bytes);
    return 'peritia-' + Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  }
  return 'peritia-' + Date.now() + '-' + Math.random().toString(36).slice(2) + '-' + Math.random().toString(36).slice(2);
}

function obtenerTextoInformePlano(elemento = document.getElementById('resultadoInforme')) {
  if (!elemento) return '';
  const bloques = new Set([
    'ADDRESS', 'ARTICLE', 'ASIDE', 'BLOCKQUOTE', 'DD', 'DIV', 'DL', 'DT',
    'FIELDSET', 'FIGCAPTION', 'FIGURE', 'FOOTER', 'FORM', 'H1', 'H2', 'H3',
    'H4', 'H5', 'H6', 'HEADER', 'LI', 'MAIN', 'NAV', 'OL', 'P', 'PRE',
    'SECTION', 'TABLE', 'TBODY', 'TD', 'TFOOT', 'TH', 'THEAD', 'TR', 'UL'
  ]);

  let texto = '';
  const recorrerHijos = contenedor => {
    const hijos = Array.from(contenedor.childNodes || []);
    hijos.forEach((nodo, indice) => {
      if (nodo.nodeType === 3) {
        texto += nodo.nodeValue || '';
        return;
      }
      if (nodo.nodeType !== 1) return;
      if (nodo.tagName === 'BR') {
        texto += '\n';
        return;
      }

      const esBloque = bloques.has(nodo.tagName);
      if (esBloque && texto && !texto.endsWith('\n')) texto += '\n';
      recorrerHijos(nodo);

      const siguiente = hijos.slice(indice + 1).find(item =>
        item.nodeType === 3 ? Boolean(item.nodeValue) : item.nodeType === 1
      );
      if (esBloque && siguiente && !texto.endsWith('\n')) texto += '\n';
    });
  };

  recorrerHijos(elemento);
  return texto.replace(/\r\n?/g, '\n').replace(/^\n|\n$/g, '');
}

function establecerTextoInformePlano(texto, elemento = document.getElementById('resultadoInforme')) {
  if (!elemento) return;
  elemento.textContent = String(texto ?? '').replace(/\r\n?/g, '\n');
}

function normalizarIdentificadorPericia(valor) {
  return String(valor ?? '')
    .trim()
    .toLocaleUpperCase('es-AR')
    .replace(/\s+/g, ' ');
}

function obtenerAnioNumeracionCOP(registro) {
  if (registro?.anioNumeracionCOP) return String(registro.anioNumeracionCOP);
  const fecha = String(registro?.fechaInformeInput || '').trim();
  const anioFecha = fecha.match(/^(\d{4})-\d{2}-\d{2}$/)?.[1];
  return anioFecha || String(new Date().getFullYear());
}

function obtenerPeriodoNumeracionCOP(registro, anio = obtenerAnioNumeracionCOP(registro)) {
  if (registro?.periodoNumeracionCOP != null && String(registro.periodoNumeracionCOP).trim()) {
    return String(registro.periodoNumeracionCOP).trim();
  }
  try {
    return String(almacenamientoLocalPeritIA().getItem('autoperitia_periodo_cop_' + anio) || '1').trim() || '1';
  } catch (_) {
    return '1';
  }
}

function obtenerClaveUnicidadCOP(registro) {
  if (!registro) return null;
  const cop = normalizarIdentificadorPericia(registro.numInforme);
  if (!cop) return null;
  const anio = obtenerAnioNumeracionCOP(registro);
  const periodo = obtenerPeriodoNumeracionCOP(registro, anio);
  return [cop, anio, periodo].join('|');
}

function buscarDuplicadoCOP(registro, existentes) {
  const clave = obtenerClaveUnicidadCOP(registro);
  if (!clave || !Array.isArray(existentes)) return null;
  return existentes.find(item => {
    if (!item || String(item.id) === String(registro.id)) return false;
    // Las copias de conflicto ya existentes se preservan, pero no deben
    // impedir que se edite su registro de origen ni que se revise la copia.
    const copiaDelRegistro = String(item.idConflictoOrigen ?? '') === String(registro.id);
    const origenDelRegistro = String(registro.idConflictoOrigen ?? '') === String(item.id);
    if (copiaDelRegistro || origenDelRegistro) return false;
    return obtenerClaveUnicidadCOP(item) === clave;
  }) || null;
}

function obtenerClaveIdentidadPericia(registro) {
  if (!registro) return null;
  const cop = normalizarIdentificadorPericia(registro.numInforme);
  if (!cop) return null;
  const sumario = normalizarIdentificadorPericia(registro.sumario) || 'N/A';
  const anio = obtenerAnioNumeracionCOP(registro);
  const periodo = obtenerPeriodoNumeracionCOP(registro, anio);
  return [cop, sumario, anio, periodo].join('|');
}

function obtenerClaveNaturalPericia(registro) {
  if (!registro) return null;
  const numero = String(registro.numInforme || '').trim().toLocaleUpperCase('es-AR').replace(/\s+/g, ' ');
  const sumario = String(registro.sumario || '').trim().toLocaleUpperCase('es-AR').replace(/\s+/g, ' ');
  const fecha = String(registro.fechaInformeInput || '').trim();
  const anio = /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? fecha.slice(0, 4) : '';
  if (!numero || !sumario || !anio) return null;
  return numero + '|' + sumario + '|' + anio;
}

function obtenerIdentidadLegadaPericia(registro) {
  const clave = obtenerClaveNaturalPericia(registro);
  if (!clave || registro?.id == null) return null;
  return 'legado:' + encodeURIComponent(String(registro.id)) + ':' + encodeURIComponent(clave);
}

function obtenerFirmaPericia(registro) {
  if (typeof registro?._firmaPericiaCompleta === 'string') return registro._firmaPericiaCompleta;
  const campos = [
    'numInforme', 'sumario', 'comisaria', 'fiscalia', 'caratula', 'horaArribo',
    'fechaInformeInput', 'usarFechaSistema', 'membreteInforme', 'firmaInforme', 'consigna', 'lugarHecho',
    'ocularCalzada', 'ocularLuz', 'ocularEscena', 'ocularDetalle',
    'notasExtra', 'textoFinal', 'croquisCondicion', 'croquisCooperacion',
    'croquisActuante', 'croquisOrientacion', 'croquisPapel'
  ].map(campo => String(registro?.[campo] ?? ''));

  const vehiculos = Array.isArray(registro?.vehiculosList)
    ? registro.vehiculosList.map(v => JSON.stringify(v || {}))
    : [];
  const fotos = Array.isArray(registro?.fotos)
    ? registro.fotos.map(f => {
        const data = String(f?.dataUrl || '');
        return [
          String(f?.id ?? ''), String(f?.sectorToma || ''),
          String(f?.vehiculoId || ''), String(f?.epigrafe || ''),
          String(f?.sha256Original || ''),
          data.length, data.slice(0, 80), data.slice(-80)
        ];
      })
    : [];
  const croquis = Array.isArray(registro?.croquisElementos)
    ? JSON.stringify(registro.croquisElementos)
    : '';
  const croquisFijado = String(registro?.croquisFijadoDataUrl || '');

  return JSON.stringify([
    campos, JSON.stringify(registro?.perfilActuante || {}), vehiculos, fotos, croquis,
    croquisFijado.length, croquisFijado.slice(0, 80), croquisFijado.slice(-80),
    JSON.stringify(registro?.preferenciasCaso || {})
  ]);
}

function mismaIdentidadPericia(a, b) {
  if (!a || !b) return false;
  // Dos períodos explícitos distintos nunca representan la misma pericia,
  // aunque coincidan el número, el sumario y el año.
  const periodoA = String(a.periodoNumeracionCOP ?? '').trim();
  const periodoB = String(b.periodoNumeracionCOP ?? '').trim();
  if (periodoA && periodoB && periodoA !== periodoB) return false;
  const identidadA = String(a.identidadRegistro || '');
  const identidadB = String(b.identidadRegistro || '');
  const claveA = obtenerClaveNaturalPericia(a);
  const claveB = obtenerClaveNaturalPericia(b);
  if (identidadA && identidadB) {
    if (identidadA === identidadB) return true;
    if (identidadA.startsWith('legado:') && identidadB.startsWith('legado:') && claveA && claveA === claveB) return true;
    return false;
  }
  if (claveA && claveB) return claveA === claveB;
  return String(a.id) === String(b.id) && obtenerFirmaPericia(a) === obtenerFirmaPericia(b);
}

function crearCopiaConflictoPericia(registro, idOrigen) {
  const nuevoId = generarIdentificadorPericia();
  return {
    ...registro,
    id: nuevoId,
    identidadRegistro: nuevoId,
    idConflictoOrigen: String(idOrigen),
    firmaConflictoOrigen: obtenerFirmaPericia(registro),
    estadoSync: 'Conflicto de identidad: copia preservada para revisión'
  };
}

function obtenerPreferenciasCasoActual() {
  const leer = id => document.getElementById(id);
  const porPagina = leer('fotosPorPagina')?.value || '6';
  const alto = Number(leer('altoFotoMM')?.value || 50);
  const columnas = leer('columnasFoto')?.value || '2';
  const nivel = typeof nivelDetalleCroquis !== 'undefined' &&
    ['simple', 'intermedio', 'pericial'].includes(nivelDetalleCroquis)
    ? nivelDetalleCroquis
    : 'simple';
  const orientacion = leer('croquisOrientacion')?.value || 'portrait';
  const papel = leer('croquisPapel')?.value || 'A4';
  const zoom = Number(leer('zoomCroquisControl')?.value || 1);

  return {
    version: 1,
    fotografias: {
      porPagina: ['auto', '4', '6', '8'].includes(porPagina) ? porPagina : '6',
      altoMM: Number.isFinite(alto) ? Math.max(30, Math.min(105, alto)) : 50,
      columnas: ['2', '3'].includes(String(columnas)) ? String(columnas) : '2'
    },
    croquis: {
      nivelDetalle: nivel,
      orientacion: ['portrait', 'landscape'].includes(orientacion) ? orientacion : 'portrait',
      papel: ['A4', 'A3', 'A5', 'Letter', 'Legal'].includes(papel) ? papel : 'A4',
      zoom: Number.isFinite(zoom) ? Math.max(0.7, Math.min(5, zoom)) : 1
    }
  };
}

async function calcularHuellaSHA256(contenido) {
  if (!window.crypto?.subtle || typeof TextEncoder === 'undefined') {
    throw new Error('Este navegador no ofrece SHA-256 en un contexto seguro. Abrí la aplicación mediante HTTPS para verificar la integridad.');
  }
  const bytes = new TextEncoder().encode(contenido);
  const digest = await window.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

function validarEstructuraRegistroPericia(item) {
  const esIdValido = id =>
    (typeof id === 'number' && Number.isSafeInteger(id) && id > 0) ||
    (typeof id === 'string' && id.trim().length > 0);
  const esFotoValida = foto =>
    foto && typeof foto === 'object' && !Array.isArray(foto) &&
    typeof foto.dataUrl === 'string' &&
    /^data:image\/(?:jpeg|png|webp);base64,/i.test(foto.dataUrl);

  return Boolean(
    item && typeof item === 'object' && !Array.isArray(item) &&
    esIdValido(item.id) &&
    (item.fotos === undefined || (Array.isArray(item.fotos) && item.fotos.every(esFotoValida))) &&
    (item.vehiculosList === undefined || Array.isArray(item.vehiculosList)) &&
    (item.croquisElementos === undefined || Array.isArray(item.croquisElementos))
  );
}

async function verificarSelloIntegridadPericia(registroSellado) {
  const sello = registroSellado?._integridad;
  if (!sello) return { verificado: false, registro: registroSellado };

  if (sello.version !== 1 || sello.algoritmo !== 'SHA-256' ||
      typeof sello.huella !== 'string' || !/^[a-f0-9]{64}$/i.test(sello.huella) ||
      sello.registroId == null || typeof sello.identidadRegistro !== 'string' ||
      !Object.prototype.hasOwnProperty.call(sello, 'claveExpediente') ||
      !(sello.claveExpediente === null || typeof sello.claveExpediente === 'string')) {
    throw new Error('El sello de integridad está incompleto o tiene un formato desconocido.');
  }

  const registro = { ...registroSellado };
  delete registro._integridad;

  if (String(registro.id) !== String(sello.registroId)) {
    throw new Error('El identificador de la pericia no coincide con el sello de integridad.');
  }
  if (String(registro.identidadRegistro || '') !== sello.identidadRegistro) {
    throw new Error('La identidad del expediente no coincide con el sello de integridad.');
  }

  const claveExpediente = obtenerClaveNaturalPericia(registro);
  if ((claveExpediente || null) !== (sello.claveExpediente || null)) {
    throw new Error('La identificación COP/sumario/año no coincide con el sello de integridad.');
  }

  const huellaCalculada = await calcularHuellaSHA256(JSON.stringify(registro));
  if (huellaCalculada.toLowerCase() !== sello.huella.toLowerCase()) {
    throw new Error('La huella SHA-256 no coincide. El archivo pudo haber sido alterado o dañado; no se importó ningún registro.');
  }

  return { verificado: true, registro };
}

function aplicarPreferenciasCaso(preferencias) {
  if (!preferencias || typeof preferencias !== 'object' || Array.isArray(preferencias) ||
      Number(preferencias.version) !== 1) return false;
  const foto = preferencias.fotografias || {};
  const croquis = preferencias.croquis || {};
  const establecer = (id, valor, permitidos) => {
    const campo = document.getElementById(id);
    if (!campo || valor == null) return;
    if (permitidos && !permitidos.includes(String(valor))) return;
    campo.value = String(valor);
  };

  establecer('fotosPorPagina', foto.porPagina, ['auto', '4', '6', '8']);
  if (foto.altoMM != null && Number.isFinite(Number(foto.altoMM))) {
    establecer('altoFotoMM', Math.max(30, Math.min(105, Number(foto.altoMM))));
  }
  establecer('columnasFoto', foto.columnas, ['2', '3']);

  establecer('croquisOrientacion', croquis.orientacion, ['portrait', 'landscape']);
  establecer('croquisPapel', croquis.papel, ['A4', 'A3', 'A5', 'Letter', 'Legal']);
  if (['simple', 'intermedio', 'pericial'].includes(croquis.nivelDetalle) &&
      typeof configurarNivelDetalleCroquis === 'function') {
    configurarNivelDetalleCroquis(croquis.nivelDetalle);
  }
  if (croquis.zoom != null && Number.isFinite(Number(croquis.zoom)) &&
      typeof establecerZoomCalzada === 'function') {
    establecerZoomCalzada(Math.max(0.7, Math.min(5, Number(croquis.zoom))));
  }
  if (typeof recalcularLayoutFotos === 'function') recalcularLayoutFotos();
  if (typeof actualizarFichaCroquis === 'function') actualizarFichaCroquis();
  if (typeof actualizarIndicadorZoomCroquis === 'function') actualizarIndicadorZoomCroquis();
  if (typeof dibujarCroquis === 'function') dibujarCroquis();
  return true;
}

let uidBaseLocalActiva = null;
let solicitudAperturaBase = null;

function cerrarBaseLocalPorCambioDeCuenta() {
  if (db) {
    try { db.close(); } catch (_) {}
    db = null;
  }
  uidBaseLocalActiva = null;
  solicitudAperturaBase = null;
}

function abrirBaseLocalParaIdentidad(identidad) {
  if (!identidad || !identidad.uid || !['admin', 'client'].includes(identidad.role)) return;
  const uid = String(identidad.uid);
  if (db && uidBaseLocalActiva === uid) {
    window.dispatchEvent(new CustomEvent('autoperitia:database-ready', { detail: { uid, role: identidad.role } }));
    return;
  }
  if (solicitudAperturaBase && uidBaseLocalActiva === uid) return;
  if (db) cerrarBaseLocalPorCambioDeCuenta();

  // La cuenta administradora conserva la base histórica sin migración destructiva.
  // Cada cliente recibe una base IndexedDB independiente en el mismo navegador.
  const sufijo = identidad.role === 'admin'
    ? ''
    : '_usuario_' + uid.replace(/[^a-zA-Z0-9_-]/g, '_');
  const nombreBase = 'PericiasVialesCABA_DB' + sufijo;
  uidBaseLocalActiva = uid;
  const requestDB = indexedDB.open(nombreBase, 3);
  solicitudAperturaBase = requestDB;

  requestDB.onupgradeneeded = event => {
    const conexion = event.target.result;
    if (!conexion.objectStoreNames.contains('informes')) {
      conexion.createObjectStore('informes', { keyPath: 'id' });
    }
    if (!conexion.objectStoreNames.contains('eliminaciones')) {
      conexion.createObjectStore('eliminaciones', { keyPath: 'identidadRegistro' });
    }
    if (!conexion.objectStoreNames.contains('adjuntos')) {
      const adjuntos = conexion.createObjectStore('adjuntos', { keyPath: 'clave' });
      adjuntos.createIndex('periciaId', 'periciaId', { unique: false });
      adjuntos.createIndex('rol', 'rol', { unique: false });
    }
  };
  requestDB.onblocked = () => {
    const texto = document.getElementById('syncTexto');
    const punto = document.getElementById('syncDot');
    if (texto) texto.textContent = 'Cerrá otras pestañas de AutoPeritIA para actualizar la base local';
    if (punto) punto.className = 'dot warn';
    console.warn('La apertura de IndexedDB está bloqueada por otra conexión de una versión anterior.');
    window.dispatchEvent(new CustomEvent('autoperitia:database-error', { detail: { uid, message: 'Cerrá otras pestañas de AutoPeritIA para liberar la base local.' } }));
  };
  requestDB.onerror = () => {
    if (solicitudAperturaBase === requestDB) solicitudAperturaBase = null;
    const texto = document.getElementById('syncTexto');
    const punto = document.getElementById('syncDot');
    if (texto) texto.textContent = 'No se pudo abrir la base de datos local';
    if (punto) punto.className = 'dot warn';
    console.error('No se pudo abrir IndexedDB:', requestDB.error);
    window.dispatchEvent(new CustomEvent('autoperitia:database-error', { detail: { uid, message: 'No se pudo abrir la base de datos local de esta cuenta.' } }));
  };
  requestDB.onsuccess = event => {
    const conexion = event.target.result;
    if (uidBaseLocalActiva !== uid) {
      conexion.close();
      return;
    }
    db = conexion;
    solicitudAperturaBase = null;
    conexion.onversionchange = () => {
      conexion.close();
      if (db === conexion) db = null;
      const texto = document.getElementById('syncTexto');
      const punto = document.getElementById('syncDot');
      if (texto) texto.textContent = 'La base local se actualizó. Recargá AutoPeritIA para continuar';
      if (punto) punto.className = 'dot warn';
    };

    actualizarEstadoSyncUI();
    actualizarContadorBD();
    actualizarEstadoAlmacenamientoLocal();
    sincronizarAhora(true);
    window.dispatchEvent(new CustomEvent('autoperitia:database-ready', {
      detail: { uid, role: identidad.role, databaseName: nombreBase }
    }));
  };
}

window.addEventListener('autoperitia:identity-ready', event => {
  abrirBaseLocalParaIdentidad(event.detail || null);
});
window.addEventListener('autoperitia:identity-logout', () => {
  cerrarBaseLocalPorCambioDeCuenta();
});

async function actualizarEstadoAlmacenamientoLocal() {
  const contador = document.getElementById('dbCounter');
  if (!contador) return;

  let indicador = document.getElementById('storageStatus');
  if (!indicador) {
    indicador = document.createElement('span');
    indicador.id = 'storageStatus';
    indicador.setAttribute('role', 'status');
    indicador.setAttribute('aria-live', 'polite');
    indicador.style.cssText = 'font-size:0.78rem;color:var(--muted);';
    contador.parentNode?.appendChild(indicador);
  }

  const storage = navigator.storage;
  if (!storage) {
    indicador.textContent = 'Almacenamiento: protección no disponible';
    indicador.title = 'El navegador no expone la API de almacenamiento persistente. AutoPeritIA continúa guardando localmente mediante IndexedDB.';
    return;
  }

  try {
    let persistente = false;
    if (typeof storage.persisted === 'function') {
      persistente = await storage.persisted();
    }
    // Solicitar persistencia al navegador reduce el riesgo de que elimine
    // IndexedDB automáticamente bajo presión de almacenamiento.
    if (!persistente && typeof storage.persist === 'function') {
      persistente = await storage.persist();
    }

    let estimacion = null;
    if (typeof storage.estimate === 'function') {
      try { estimacion = await storage.estimate(); } catch (_) {}
    }
    const bytesUso = Number(estimacion?.usage);
    const bytesCuota = Number(estimacion?.quota);
    const aMB = bytes => (bytes / (1024 * 1024)).toLocaleString('es-AR', {
      maximumFractionDigits: 1
    });
    const cuotaValida = Number.isFinite(bytesCuota) && bytesCuota > 0;
    const usoValido = Number.isFinite(bytesUso) && bytesUso >= 0;
    const porcentajeUso = usoValido && cuotaValida
      ? Math.min(100, Math.round((bytesUso / bytesCuota) * 100))
      : null;
    const detalleUso = usoValido
      ? 'Uso aproximado: ' + aMB(bytesUso) + ' MB' +
        (cuotaValida ? ' de ' + aMB(bytesCuota) + ' MB.' : '.')
      : 'El navegador no informó el espacio utilizado.';

    let nivelAlmacenamiento = 'normal';
    if (porcentajeUso != null && porcentajeUso >= 90) {
      nivelAlmacenamiento = 'critico';
      indicador.textContent = 'Espacio local crítico · ' + porcentajeUso + '% utilizado';
    } else if (porcentajeUso != null && porcentajeUso >= 75) {
      nivelAlmacenamiento = 'atencion';
      indicador.textContent = 'Espacio local elevado · ' + porcentajeUso + '% utilizado';
    } else {
      indicador.textContent = persistente
        ? 'Almacenamiento local protegido'
        : 'Almacenamiento local sin persistencia garantizada';
    }
    indicador.title = (persistente
      ? 'El navegador confirmó almacenamiento persistente para este sitio. '
      : 'El navegador no concedió almacenamiento persistente; puede aplicar políticas de limpieza. ') +
      detalleUso + ' Los respaldos externos siguen siendo recomendables.';
    indicador.dataset.persistente = persistente ? 'true' : 'false';
    indicador.dataset.nivel = nivelAlmacenamiento;
    if (porcentajeUso != null) {
      indicador.title = (indicador.title || '') + ' Ocupación estimada: ' + porcentajeUso + '%.';
    }
  } catch (error) {
    indicador.textContent = 'Almacenamiento: estado no confirmado';
    indicador.title = 'No se pudo consultar la protección del almacenamiento local. IndexedDB sigue disponible; revisá el espacio del dispositivo y mantené respaldos.';
    console.warn('No se pudo verificar la persistencia del almacenamiento local:', error);
  }
}

function guardarConfigSync() {
  const cfg = {
    sala: document.getElementById('syncSalaInput').value.trim(),
    url: document.getElementById('syncUrlInput').value.trim()
  };
  almacenamientoLocalPeritIA().setItem('pericias_caba_sync_cfg', JSON.stringify(cfg));
  actualizarEstadoSyncUI();
  sincronizarAhora(false);
}

function actualizarEstadoSyncUI() {
  const cfg = JSON.parse(almacenamientoLocalPeritIA().getItem('pericias_caba_sync_cfg') || '{}');
  const dot = document.getElementById('syncDot');
  const txt = document.getElementById('syncTexto');
  if (cfg.url && cfg.sala) {
    dot.className = 'dot ok';
    txt.textContent = `Sync Activa (${cfg.sala})`;
  } else if (cfg.sala) {
    dot.className = 'dot warn';
    txt.textContent = `Sala: ${cfg.sala} (Local/Manual)`;
  } else {
    dot.className = 'dot';
    txt.textContent = 'Sync: Solo Local';
  }
}

async function sincronizarAhora(silencioso = false) {
  if (!db) return;

  try {
    let cfg = {};
    try {
      cfg = JSON.parse(almacenamientoLocalPeritIA().getItem('pericias_caba_sync_cfg') || '{}');
    } catch (_) {
      throw new Error('La configuración de sincronización local está dañada. No se modificó ninguna base.');
    }
    if (!cfg.url || !cfg.sala) {
      if (!silencioso) alert('Configurá una Sala y URL de sincronización o usá Exportar/Importar Respaldo.');
      return;
    }

    const tx = db.transaction(["informes", "eliminaciones"], "readonly");
    const estadoLocal = await new Promise((resolve, reject) => {
      const resultado = { informes: [], eliminaciones: [] };
      const reqInformes = tx.objectStore("informes").getAll();
      const reqEliminaciones = tx.objectStore("eliminaciones").getAll();
      reqInformes.onsuccess = () => { resultado.informes = reqInformes.result || []; };
      reqEliminaciones.onsuccess = () => { resultado.eliminaciones = reqEliminaciones.result || []; };
      const abortar = error => {
        try { tx.abort(); } catch (_) {}
        reject(error || new Error('No se pudo leer la base local antes de sincronizar.'));
      };
      reqInformes.onerror = () => abortar(reqInformes.error);
      reqEliminaciones.onerror = () => abortar(reqEliminaciones.error);
      tx.oncomplete = () => resolve(resultado);
      tx.onerror = () => reject(tx.error || new Error('Falló la lectura de la base local.'));
      tx.onabort = () => reject(tx.error || new Error('Se canceló la lectura de la base local.'));
    });
    if (estadoLocal.eliminaciones.length) {
      throw new Error('La sincronización por endpoint propio no transporta marcas de eliminación y podría recuperar pericias borradas. Para sincronizar con eliminaciones protegidas, usá Google Drive o la transferencia directa.');
    }
    const locales = estadoLocal.informes;
    if (locales.some(registro => Number(registro?.versionAlmacenamientoAdjuntos) === 1)) {
      throw new Error('La sincronización por endpoint todavía no admite registros con adjuntos Blob. No se modificó la base local; usá la transferencia directa o el respaldo Drive mientras se completa esta integración.');
    }

    const getResp = await fetch(cfg.url + '?sala=' + encodeURIComponent(cfg.sala));
    if (!getResp.ok) {
      const detalle = await getResp.text().catch(() => '');
      throw new Error('El servicio remoto no permitió leer la base (' + getResp.status + '). No se envió ni reemplazó ningún dato. ' + detalle.slice(0, 180));
    }
    const dataRemota = await getResp.json();
    let remotos;
    if (Array.isArray(dataRemota)) remotos = dataRemota;
    else if (dataRemota && Array.isArray(dataRemota.informes)) remotos = dataRemota.informes;
    else throw new Error('El servicio remoto devolvió un formato desconocido. No se modificó ninguna base.');
    if (!Array.isArray(remotos) || !remotos.every(validarEstructuraRegistroPericia)) {
      throw new Error('El servicio remoto devolvió un respaldo con estructura inválida. No se modificó la base local.');
    }
    const remotosVerificados = [];
    for (const registroRemoto of remotos) {
      if (registroRemoto?._integridad) {
        const verificacion = await verificarSelloIntegridadPericia(registroRemoto);
        remotosVerificados.push(verificacion.registro);
      } else {
        // Compatibilidad con servicios y respaldos anteriores al sello SHA-256.
        remotosVerificados.push(registroRemoto);
      }
    }
    remotos = remotosVerificados;

    const mapaFusion = new Map();
    locales.forEach(item => {
      if (item && item.id != null) mapaFusion.set(String(item.id), item);
    });

    remotos.forEach(remOriginal => {
      if (!remOriginal || remOriginal.id == null) return;
      const rem = { ...remOriginal };
      const key = String(rem.id);
      const loc = mapaFusion.get(key);

      const copiaConflictoExistente = Array.from(mapaFusion.values()).find(item =>
        String(item.idConflictoOrigen ?? '') === key
      );
      if (copiaConflictoExistente) {
        if ((rem.actualizadoEn || 0) > (copiaConflictoExistente.actualizadoEn || 0)) {
          mapaFusion.set(String(copiaConflictoExistente.id), {
            ...rem,
            id: copiaConflictoExistente.id,
            identidadRegistro: copiaConflictoExistente.identidadRegistro,
            idConflictoOrigen: key,
            firmaConflictoOrigen: obtenerFirmaPericia(rem),
            estadoSync: 'Conflicto de identidad: copia preservada para revisión'
          });
        }
        return;
      }

      if (!loc) {
        const mismaPericia = Array.from(mapaFusion.values()).find(item => mismaIdentidadPericia(item, rem));
        if (mismaPericia) {
          const identidad = mismaPericia.identidadRegistro ||
            rem.identidadRegistro || obtenerIdentidadLegadaPericia(mismaPericia) ||
            obtenerIdentidadLegadaPericia(rem);
          if ((rem.actualizadoEn || 0) > (mismaPericia.actualizadoEn || 0)) {
            mapaFusion.set(String(mismaPericia.id), {
              ...rem, id: mismaPericia.id, identidadRegistro: identidad || undefined,
              estadoSync: 'Actualizado desde remoto'
            });
          } else if (identidad && !mismaPericia.identidadRegistro) {
            mapaFusion.set(String(mismaPericia.id), { ...mismaPericia, identidadRegistro: identidad });
          }
          return;
        }
        const claveNatural = obtenerClaveIdentidadPericia(rem);
        const mismaClaveNatural = claveNatural && Array.from(mapaFusion.values()).find(item =>
          obtenerClaveIdentidadPericia(item) === claveNatural
        );
        if (mismaClaveNatural) {
          const copia = rem.idConflictoOrigen != null && rem.firmaConflictoOrigen
            ? rem
            : crearCopiaConflictoPericia(rem, rem.id);
          mapaFusion.set(String(copia.id), copia);
          return;
        }
        // Una numeración COP repetida con otro sumario también es una colisión:
        // preservar el registro recibido como conflicto, nunca como alta normal.
        const mismaNumeracionCOP = buscarDuplicadoCOP(rem, Array.from(mapaFusion.values()));
        if (mismaNumeracionCOP) {
          const copia = rem.idConflictoOrigen != null && rem.firmaConflictoOrigen
            ? rem
            : crearCopiaConflictoPericia(rem, rem.id);
          mapaFusion.set(String(copia.id), copia);
          return;
        }
        const identidadRemota = rem.identidadRegistro || obtenerIdentidadLegadaPericia(rem);
        mapaFusion.set(key, identidadRemota ? { ...rem, identidadRegistro: identidadRemota } : rem);
        return;
      }

      if (mismaIdentidadPericia(loc, rem)) {
        const identidad = loc.identidadRegistro || rem.identidadRegistro ||
          obtenerIdentidadLegadaPericia(loc) || obtenerIdentidadLegadaPericia(rem);
        if ((rem.actualizadoEn || 0) > (loc.actualizadoEn || 0)) {
          mapaFusion.set(key, { ...rem, identidadRegistro: identidad || undefined, estadoSync: 'Actualizado desde remoto' });
        } else if (identidad && !loc.identidadRegistro) {
          mapaFusion.set(key, { ...loc, identidadRegistro: identidad });
        }
        return;
      }

      const copia = crearCopiaConflictoPericia(rem, rem.id);
      mapaFusion.set(String(copia.id), copia);
    });

    const fusionados = Array.from(mapaFusion.values());
    // La red pudo demorar mientras el usuario editaba o eliminaba una pericia.
    // Releer informes y tombstones dentro de la transacción final evita pisar
    // cambios recientes o resucitar una identidad eliminada durante la espera.
    const txW = db.transaction(["informes", "eliminaciones"], "readwrite");
    await new Promise((resolve, reject) => {
      txW.oncomplete = () => resolve(true);
      txW.onerror = () => reject(txW.error || new Error('No se pudo confirmar la fusión local.'));
      txW.onabort = () => reject(txW.error || new Error('La fusión local fue cancelada.'));
      const storeW = txW.objectStore("informes");
      const reqActuales = storeW.getAll();
      const reqEliminacionesActuales = txW.objectStore("eliminaciones").getAll();
      let actuales = null;
      let eliminacionesActuales = null;
      let aplicacionIniciada = false;
      const aplicarFusionSegura = () => {
        if (aplicacionIniciada || actuales === null || eliminacionesActuales === null) return;
        aplicacionIniciada = true;
        const identidadDe = registro => String(
          registro?.identidadRegistro ||
          obtenerIdentidadLegadaPericia(registro) ||
          registro?.id ||
          ''
        ).trim();
        const identidadesEliminadas = new Set(
          eliminacionesActuales.map(marca => String(marca?.identidadRegistro || '').trim()).filter(Boolean)
        );
        fusionados.forEach(itemFusion => {
          const identidad = identidadDe(itemFusion);
          if (identidad && identidadesEliminadas.has(identidad)) return;
          const actualPorId = actuales.find(item => String(item.id) === String(itemFusion.id));
          const actualPorIdentidad = actualPorId || actuales.find(item => mismaIdentidadPericia(item, itemFusion));
          if (actualPorIdentidad) {
            const fechaActual = Number(actualPorIdentidad.actualizadoEn) || 0;
            const fechaFusion = Number(itemFusion.actualizadoEn) || 0;
            // En igualdad de marcas temporales gana la versión local: no hay
            // evidencia suficiente para afirmar que la copia remota sea más nueva.
            if (fechaActual >= fechaFusion) return;
            storeW.put({
              ...itemFusion,
              id: actualPorIdentidad.id,
              identidadRegistro: actualPorIdentidad.identidadRegistro || itemFusion.identidadRegistro
            });
            return;
          }
          storeW.put(itemFusion);
        });
      };
      reqActuales.onsuccess = () => {
        actuales = reqActuales.result || [];
        aplicarFusionSegura();
      };
      reqEliminacionesActuales.onsuccess = () => {
        eliminacionesActuales = reqEliminacionesActuales.result || [];
        aplicarFusionSegura();
      };
      reqActuales.onerror = () => {
        try { txW.abort(); } catch (_) {}
        reject(reqActuales.error || new Error('No se pudo revalidar la base local antes de fusionar.'));
      };
      reqEliminacionesActuales.onerror = () => {
        try { txW.abort(); } catch (_) {}
        reject(reqEliminacionesActuales.error || new Error('No se pudieron revalidar las eliminaciones antes de fusionar.'));
      };
    });

    const postResp = await fetch(cfg.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sala: cfg.sala, informes: fusionados })
    });
    if (!postResp.ok) {
      const detalle = await postResp.text().catch(() => '');
      throw new Error('El servicio remoto rechazó la actualización (' + postResp.status + '). La base local quedó conservada para reintentar. ' + detalle.slice(0, 180));
    }

    actualizarContadorBD();
    renderizarBD();
    if (!silencioso) alert('Sincronización completada. Los conflictos de identidad se conservaron como copias separadas para revisión.');
  } catch (e) {
    console.error('Error de sincronización:', e);
    if (!silencioso) alert('No se pudo completar la sincronización. ' + (e?.message || 'Error desconocido.') + ' Los datos locales se conservaron; revisá la conexión y volvé a intentar.');
  }
}

function notificarCambioBaseLocal(origen, registroEliminado) {
  try {
    const detalle = { origen: String(origen || 'local'), fecha: Date.now() };
    if (registroEliminado && typeof registroEliminado === 'object') {
      detalle.registroEliminado = {
        id: String(registroEliminado.id),
        identidadRegistro: String(
          registroEliminado.identidadRegistro ||
          obtenerIdentidadLegadaPericia(registroEliminado) ||
          registroEliminado.id
        )
      };
    }
    window.dispatchEvent(new CustomEvent('autoperitia:base-local-modificada', { detail: detalle }));
  } catch (error) {
    console.warn('No se pudo notificar el cambio de la base local:', error);
  }
}

async function guardarEnBD(silencioso = false) {
  if (!db) {
    if (!silencioso) alert('La base de datos local todavía no está disponible. Esperá a que termine de inicializarse y volvé a guardar.');
    return false;
  }

  const ahoraTs = Date.now();
  const snapshotProfesional = obtenerSnapshotProfesionalPericia();
  const idRegistro = informeActualId == null ? generarIdentificadorPericia() : informeActualId;
  const registro = {
    id: idRegistro,
    identidadRegistro: identidadPericiaActual || (informeActualId == null ? idRegistro : null),
    actualizadoEn: ahoraTs,
    perfilActuante: snapshotProfesional?.perfil || null,
    membreteInforme: snapshotProfesional?.encabezado || '',
    firmaInforme: snapshotProfesional?.firma || '',
    origen: detectarOrigenDispositivo(),
    estadoSync: detectarOrigenDispositivo().includes('Móvil') ? 'Borrador de campo' : 'Revisado en PC',
    fechaGuardado: new Date().toLocaleDateString('es-AR'),
    numInforme: document.getElementById('numInforme').value,
    sumario: document.getElementById('sumario').value,
    comisaria: document.getElementById('comisaria').value,
    fiscalia: document.getElementById('fiscalia').value,
    caratula: document.getElementById('caratula').value,
    horaArribo: document.getElementById('horaArribo').value,
    fechaInformeInput: document.getElementById('fechaInformeInput').value,
    anioNumeracionCOP: informeActualId == null
      ? String(new Date().getFullYear())
      : (numeracionPericiaActual?.anio || obtenerAnioNumeracionCOP({ fechaInformeInput: document.getElementById('fechaInformeInput').value })),
    periodoNumeracionCOP: informeActualId == null
      ? obtenerPeriodoNumeracionCOP(null, String(new Date().getFullYear()))
      : (numeracionPericiaActual?.periodo || obtenerPeriodoNumeracionCOP(null, numeracionPericiaActual?.anio || obtenerAnioNumeracionCOP({ fechaInformeInput: document.getElementById('fechaInformeInput').value }))),
    usarFechaSistema: document.getElementById('usarFechaSistema').checked,
    consigna: document.getElementById('consigna').value,
    lugarHecho: document.getElementById('lugarHecho').value,
    ocularCalzada: document.getElementById('ocularCalzada').value,
    ocularLuz: document.getElementById('ocularLuz').value,
    ocularEscena: document.getElementById('ocularEscena').value,
    ocularDetalle: document.getElementById('ocularDetalle').value,
    vehiculosList: vehiculosList,
    notasExtra: document.getElementById('notasExtra').value,
    textoFinal: obtenerTextoInformePlano(),
    fotos: fotosAnexo,
    croquisElementos: elementosCroquis,
    croquisCondicion: document.getElementById('croquisCondicion').value,
    croquisCooperacion: document.getElementById('croquisCooperacion').value,
    croquisActuante: document.getElementById('croquisActuante')?.value || '',
    croquisOrientacion: document.getElementById('croquisOrientacion')?.value || 'portrait',
    croquisPapel: document.getElementById('croquisPapel')?.value || 'A4',
    croquisZoom: Number(document.getElementById('zoomCroquisControl')?.value || 1),
    preferenciasCaso: obtenerPreferenciasCasoActual(),
    croquisFijadoDataUrl: croquisFijadoDataUrl
  };
  // El autoguardado nunca debe crear ni actualizar un registro sin contenido de trabajo.
  // Esta validación central protege también frente a eventos indirectos o carreras de la interfaz.
  const textoFinalReal = String(registro.textoFinal || '').trim();
  // Los datos identificatorios/administrativos no constituyen por sí solos
  // contenido pericial. El informe generado automáticamente tampoco cuenta
  // hasta que exista una edición manual real del texto.
  const camposConContenido = [
    registro.consigna, registro.lugarHecho, registro.ocularCalzada,
    registro.ocularLuz, registro.ocularEscena, registro.ocularDetalle,
    registro.notasExtra, registro.croquisActuante
  ];
  const tieneContenidoReal = camposConContenido.some(valor => String(valor || '').trim()) ||
    (Array.isArray(registro.vehiculosList) && registro.vehiculosList.some(v =>
      ['tipo', 'marcaModelo', 'dominio', 'posicionFinal', 'danos', 'sistemas']
        .some(campo => String(v?.[campo] || '').trim())
    )) ||
    (textoEditadoManualmente && textoFinalReal &&
      !textoFinalReal.startsWith('Completá los datos por solapas a la izquierda')) ||
    Boolean(registro.fotos?.length) ||
    Boolean(registro.croquisElementos?.length) ||
    Boolean(registro.croquisFijadoDataUrl);

  if (!tieneContenidoReal) {
    if (silencioso) {
      console.info('Autoguardado omitido: no hay contenido real en la pericia.');
      return true;
    }
    alert('No se guardó la pericia porque todavía no contiene datos de trabajo. Completá algún dato, incorporá fotografías, agregá elementos al croquis o redactá el informe antes de guardar.');
    return false;
  }

  if (!registro.identidadRegistro) registro.identidadRegistro = obtenerIdentidadLegadaPericia(registro);

  const claveUnicidadCOP = obtenerClaveUnicidadCOP(registro);
  let duplicadoCOP = null;

  try {
    const resultadoGuardado = await window.AutoPeritIAAdjuntosLocales.guardarRegistroAtomico(
      db,
      registro,
      existentes => {
        if (claveUnicidadCOP) duplicadoCOP = buscarDuplicadoCOP(registro, existentes);
        return !duplicadoCOP;
      }
    );

    if (!resultadoGuardado.guardado) {
      if (!silencioso) {
        alert('No se guardó la pericia porque ya existe un expediente con el mismo COP, año y período de numeración, aunque tenga otro sumario. Abrí el expediente existente para continuar, en lugar de crear un COP duplicado.');
      }
      return false;
    }

    // El identificador solo queda asignado después de confirmar la escritura.
    informeActualId = registro.id;
    identidadPericiaActual = registro.identidadRegistro || null;
    // Una vez persistidos los originales como Blob en IndexedDB, liberar los DataURL
    // de la interfaz. La vista optimizada permanece disponible y la referencia al
    // original se conserva para autoguardados posteriores sin volver a cargarlo.
    if (Array.isArray(resultadoGuardado.registro?.fotos)) {
      const fotosActuales = fotosAnexo;
      const porId = new Map(fotosActuales.map((foto, indice) => [String(foto?.id ?? ('indice-' + indice)), foto]));
      fotosAnexo = resultadoGuardado.registro.fotos.map((foto, indice) => {
        const actual = porId.get(String(foto?.id ?? ('indice-' + indice))) || fotosActuales[indice] || {};
        const referenciaOriginal = foto?.referenciasAdjuntos?.['foto-original'];
        const referenciasAdjuntos = referenciaOriginal ? { 'foto-original': referenciaOriginal } : {};
        return { ...foto, dataUrl: actual.dataUrl || foto.dataUrl || '', referenciasAdjuntos };
      });
    }
    numeracionPericiaActual = {
      anio: obtenerAnioNumeracionCOP(registro),
      periodo: obtenerPeriodoNumeracionCOP(registro)
    };
    actualizarContadorBD();
    notificarCambioBaseLocal('guardado');
    if (!silencioso) alert('Informe guardado en la base local.');
    return true;
  } catch (error) {
    console.error('Error al guardar el informe en IndexedDB:', error);
    const detalle = error?.name === 'QuotaExceededError'
      ? 'El almacenamiento local no tiene espacio suficiente.'
      : (error?.message || 'Error desconocido de almacenamiento.');
    if (!silencioso) alert('No se pudo guardar el informe. ' + detalle);
    return false;
  }
}
function actualizarContadorBD() {
  if (!db) return;
  const tx = db.transaction(["informes"], "readonly");
  const req = tx.objectStore("informes").count();
  req.onsuccess = () => {
    document.getElementById('dbCounter').textContent = `Base Local: ${req.result} informes`;
  };
}

function renderizarBD() {
  if (!db) return;
  const filtro = document.getElementById('buscadorDB').value.toLowerCase();
  const tx = db.transaction(["informes"], "readonly");
  const req = tx.objectStore("informes").getAll();
  req.onsuccess = () => {
    const lista = document.getElementById('listaBD');
    lista.innerHTML = '';
    const extraerNumeroCOP = registro => {
      const valor = String(registro?.numInforme ?? '').trim();
      const coincidencia = valor.match(/\d+/);
      if (!coincidencia) return null;
      const numero = Number(coincidencia[0]);
      return Number.isFinite(numero) ? numero : null;
    };
    const registros = req.result.sort((a, b) => {
      const copA = extraerNumeroCOP(a);
      const copB = extraerNumeroCOP(b);
      // Los COP numéricos van primero, de mayor a menor; los no numéricos quedan al final.
      if (copA == null && copB != null) return 1;
      if (copA != null && copB == null) return -1;
      if (copA != null && copB != null && copA !== copB) return copB - copA;
      return (b.actualizadoEn || b.id) - (a.actualizadoEn || a.id);
    }).filter(r =>
      (r.numInforme || '').toLowerCase().includes(filtro) ||
      (r.sumario || '').toLowerCase().includes(filtro) ||
      (r.lugarHecho || '').toLowerCase().includes(filtro) ||
      (r.textoFinal || '').toLowerCase().includes(filtro)
    );

    if (registros.length === 0) {
      lista.innerHTML = '<p style="color:var(--muted);">No se encontraron informes guardados.</p>';
      return;
    }

    registros.forEach(r => {
      const esCampo = (r.estadoSync || '').includes('campo');
      const badgeClass = esCampo ? 'badge-campo' : 'badge-pc';
      const div = document.createElement('div');
      div.className = 'db-item';
      div.innerHTML = `
        <div class="db-info">
          <strong>Informe N° ${escapeHTML(r.numInforme || 'S/N')}/2026 • Sumario: ${escapeHTML(r.sumario || 'N/A')}</strong>
          <span class="badge-estado ${badgeClass}">${escapeHTML(r.estadoSync || 'Local')}</span>
          <p>${escapeHTML(r.fechaGuardado)} | ${escapeHTML(r.origen || 'Dispositivo')} | ${escapeHTML(r.lugarHecho || 'Sin ubicación')} | 📷 ${r.fotos?.length || 0} fotos | 🗺️ ${(r.croquisElementos?.length || 0) + (r.croquisFijadoDataUrl ? 1 : 0)} marcas</p>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button" class="btn-primary" style="padding:6px 12px; font-size:0.82rem; min-width:auto;" data-accion-registro="abrir">Abrir</button>
          <button type="button" class="btn-success" style="padding:6px 12px; font-size:0.82rem; min-width:auto;" data-accion-registro="exportar">Exportar</button>
          <button type="button" class="btn-danger" style="padding:6px 12px; font-size:0.82rem; min-width:auto;" data-accion-registro="eliminar">Eliminar</button>
        </div>
      `;
      div.querySelector('[data-accion-registro="abrir"]').addEventListener('click', () => cargarDesdeBD(r.id));
      div.querySelector('[data-accion-registro="exportar"]').addEventListener('click', () => exportarPericiaIndividual(r.id));
      div.querySelector('[data-accion-registro="eliminar"]').addEventListener('click', () => eliminarDeBD(r.id));
      lista.appendChild(div);
    });
  };
}

async function cargarDesdeBD(id, mantenerTab = false) {
  if (!db) {
    alert('La base de datos local todavía no está disponible.');
    return;
  }

  // No reemplazar el editor con otra pericia hasta confirmar el trabajo actual.
  if (typeof fotosPendientesProcesamiento !== 'undefined' && fotosPendientesProcesamiento > 0) {
    alert('Hay fotografías todavía en procesamiento. Esperá a que terminen de incorporarse antes de cambiar de pericia.');
    return;
  }
  const guardadoPrevio = await guardarEnBD(true);
  if (!guardadoPrevio) {
    alert('No se abrió la otra pericia porque no se pudo confirmar el guardado de la que está en pantalla. Tus datos actuales permanecen disponibles.');
    return;
  }

  const tx = db.transaction(["informes"], "readonly");
  const req = tx.objectStore("informes").get(id);

  req.onsuccess = async () => {
    let r;
    try {
      r = await window.AutoPeritIAAdjuntosLocales.hidratarRegistroDesdeAdjuntos(db, req.result);
    } catch (error) {
      console.error('No se pudo verificar o recuperar los anexos de la pericia:', error);
      alert('No se abrió la pericia porque no se pudieron recuperar íntegramente sus fotografías o croquis. Los datos locales no fueron modificados.');
      return;
    }
    if (!r) {
      alert('No se encontró el informe solicitado en la base local.');
      return;
    }

    const establecerValor = (campoId, valor) => {
      const campo = document.getElementById(campoId);
      if (campo) campo.value = valor ?? '';
    };

    informeActualId = r.id;
    const perfilProfesionalGuardado = r.perfilActuante || window.AutoPeritIAIdentity?.getProfile?.() || null;
    establecerSnapshotProfesionalPericia(perfilProfesionalGuardado ? {
      perfil: perfilProfesionalGuardado,
      encabezado: r.membreteInforme || perfilProfesionalGuardado.encabezado || '',
      firma: r.firmaInforme || perfilProfesionalGuardado.firma || ''
    } : null);
    identidadPericiaActual = r.identidadRegistro || obtenerIdentidadLegadaPericia(r) || null;
    numeracionPericiaActual = {
      anio: obtenerAnioNumeracionCOP(r),
      periodo: obtenerPeriodoNumeracionCOP(r)
    };
    establecerValor('numInforme', r.numInforme);
    establecerValor('sumario', r.sumario);
    establecerValor('comisaria', r.comisaria);
    establecerValor('fiscalia', r.fiscalia ?? 'OESTE');
    establecerValor('caratula', r.caratula);
    establecerValor('horaArribo', r.horaArribo);

    const usarFechaSistema = r.usarFechaSistema !== false;
    document.getElementById('usarFechaSistema').checked = usarFechaSistema;
    toggleFechaSistema();
    // Restaurar también una fecha vacía: no conservar la del informe abierto antes.
    establecerValor('fechaInformeInput', r.fechaInformeInput);

    establecerValor('consigna', r.consigna);
    establecerValor('lugarHecho', r.lugarHecho);
    establecerValor('ocularCalzada', r.ocularCalzada);
    establecerValor('ocularLuz', r.ocularLuz);
    establecerValor('ocularEscena', r.ocularEscena);
    establecerValor('ocularDetalle', r.ocularDetalle);

    vehiculosList = Array.isArray(r.vehiculosList) && r.vehiculosList.length
      ? r.vehiculosList
      : [{ tipo: '', marcaModelo: '', dominio: '', posicionFinal: '', danos: '', sistemas: '' }];
    renderizarVehiculos();

    establecerValor('notasExtra', r.notasExtra);
    establecerTextoInformePlano(r.textoFinal ?? '');
    textoEditadoManualmente = false;

    fotosAnexo = Array.isArray(r.fotos) ? r.fotos : [];
    elementosCroquis = Array.isArray(r.croquisElementos) ? r.croquisElementos : [];

    establecerValor('croquisCondicion', r.croquisCondicion);
    establecerValor('croquisCooperacion', r.croquisCooperacion);
    establecerValor('croquisActuante', r.croquisActuante);
    establecerValor('croquisOrientacion', r.croquisOrientacion ?? 'portrait');
    establecerValor('croquisPapel', r.croquisPapel ?? 'A4');
    croquisFijadoDataUrl = r.croquisFijadoDataUrl || null;

    if (typeof establecerZoomCalzada === 'function') establecerZoomCalzada(r.croquisZoom ?? 1);
    // Restaurar las preferencias propias del expediente. Los registros antiguos,
    // anteriores a este bloque, reciben valores neutros y conservan sus datos históricos
    // de orientación, papel y zoom, sin heredar preferencias del expediente abierto antes.
    const preferenciasAplicadas = r.preferenciasCaso
      ? aplicarPreferenciasCaso(r.preferenciasCaso)
      : false;
    if (!preferenciasAplicadas) {
      aplicarPreferenciasCaso({
        version: 1,
        fotografias: { porPagina: '6', altoMM: 50, columnas: '2' },
        croquis: {
          nivelDetalle: 'simple',
          orientacion: r.croquisOrientacion ?? 'portrait',
          papel: r.croquisPapel ?? 'A4',
          zoom: r.croquisZoom ?? 1
        }
      });
    }
    if (typeof actualizarFichaCroquis === 'function') actualizarFichaCroquis();
    if (typeof actualizarIndicadorZoomCroquis === 'function') actualizarIndicadorZoomCroquis();
    if (typeof dibujarCroquis === 'function') dibujarCroquis();

    recalcularFojasTotales();
    renderizarGaleria();
    actualizarNotaElevacion();
    if (!mantenerTab) cambiarTab('editor', document.querySelectorAll('.tab-btn')[0]);
  };

  req.onerror = () => {
    console.error('Error al recuperar el informe desde IndexedDB:', req.error);
    alert('No se pudo recuperar el informe de la base local. Intentá nuevamente.');
  };
}
function eliminarDeBD(id) {
  if (!db) {
    alert('La base de datos local todavía no está disponible.');
    return;
  }

  // No permitir borrar el registro que permanece abierto en el editor:
  // el autoguardado podría volver a escribirlo con los datos aún visibles.
  if (informeActualId != null && String(id) === String(informeActualId)) {
    alert('Esta pericia está abierta y en edición. Para eliminarla, primero abrí otra pericia o iniciá una nueva. Así evitamos que el autoguardado vuelva a crear el registro.');
    return;
  }

  if (!confirm('¿Eliminar este informe?')) return;
  const tx = db.transaction(["informes", "eliminaciones", "adjuntos"], "readwrite");
  const store = tx.objectStore("informes");
  const storeEliminaciones = tx.objectStore("eliminaciones");
  let registroEliminado = null;
  let errorEliminacion = null;
  const consulta = store.get(id);
  consulta.onsuccess = () => {
    registroEliminado = consulta.result || null;
    if (!registroEliminado) return;
    const identidad = String(
      registroEliminado.identidadRegistro ||
      obtenerIdentidadLegadaPericia(registroEliminado) ||
      registroEliminado.id
    ).trim();
    if (!identidad) {
      errorEliminacion = new Error('No se pudo determinar la identidad de la pericia. No se eliminó el registro.');
      try { tx.abort(); } catch (_) {}
      return;
    }
    // La marca y el borrado se confirman en una única transacción IndexedDB.
    // Si cualquiera de las dos operaciones falla, ambas se revierten.
    storeEliminaciones.put({
      id: String(registroEliminado.id),
      identidadRegistro: identidad,
      eliminadoEn: Date.now()
    });
    window.AutoPeritIAAdjuntosLocales.eliminarAdjuntosEnTransaccion(tx, id);
    store.delete(id);
  };
  consulta.onerror = () => {
    errorEliminacion = consulta.error || new Error('No se pudo leer la pericia antes de eliminarla.');
    try { tx.abort(); } catch (_) {}
  };
  tx.oncomplete = () => {
    renderizarBD();
    actualizarContadorBD();
    if (registroEliminado) notificarCambioBaseLocal('eliminacion', registroEliminado);
  };
  tx.onabort = () => {
    alert(errorEliminacion?.message ||
      'No se pudo confirmar la eliminación y su marca de protección. La pericia permanece en la base local.');
  };
  tx.onerror = () => {
    errorEliminacion = tx.error || errorEliminacion;
  };
}

async function nuevoInforme() {
  // Antes de limpiar, confirmar la persistencia del trabajo actual.
  // Así, el botón «Nuevo / Limpiar» nunca descarta una pericia sin guardar.
  if (typeof fotosPendientesProcesamiento !== 'undefined' && fotosPendientesProcesamiento > 0) {
    alert('Hay fotografías todavía en procesamiento. Esperá a que terminen de incorporarse antes de iniciar una nueva pericia.');
    return;
  }

  const guardadoPrevio = await guardarEnBD(true);
  if (!guardadoPrevio) {
    alert('No se inició una nueva pericia porque no se pudo confirmar el guardado del trabajo actual. Tus datos permanecen en pantalla para que puedas reintentar.');
    return;
  }

  // Desvincular el nuevo expediente de cualquier registro anterior.
  informeActualId = null;
  identidadPericiaActual = null;
  numeracionPericiaActual = null;
  establecerSnapshotProfesionalPericia(null);
  textoEditadoManualmente = false;

  // Limpiar datos propios del expediente.
  [
    'numInforme', 'sumario', 'comisaria', 'horaArribo', 'consigna',
    'lugarHecho', 'ocularCalzada', 'ocularLuz', 'ocularEscena',
    'ocularDetalle', 'notasExtra', 'croquisCondicion',
    'croquisCooperacion', 'croquisActuante'
  ].forEach(id => {
    const campo = document.getElementById(id);
    if (campo) campo.value = '';
  });

  // Restablecer valores administrativos predeterminados.
  const fiscalia = document.getElementById('fiscalia');
  if (fiscalia) fiscalia.value = 'OESTE';
  const caratula = document.getElementById('caratula');
  if (caratula) caratula.value = 'LESIONES CULPOSAS';

  // La fecha del nuevo informe se establece nuevamente con la fecha del sistema.
  const usarFechaSistema = document.getElementById('usarFechaSistema');
  if (usarFechaSistema) usarFechaSistema.checked = true;
  if (typeof toggleFechaSistema === 'function') toggleFechaSistema();

  // Reiniciar fotografías y el archivo pendiente del selector.
  fotosAnexo = [];
  const inputFotos = document.getElementById('inputFotos');
  if (inputFotos) inputFotos.value = '';

  // Reiniciar todos los estados transitorios y gráficos del croquis.
  croquisFijadoDataUrl = null;
  elementosCroquis = [];
  fondoPlanoImg = null;
  lineaEnCurso = null;
  elementoSeleccionadoIdx = -1;
  arrastrandoIdx = -1;
  verticeViaSeleccionado = null;
  offsetArrastre = { x: 0, y: 0 };
  herramientaActual = 'mover';

  if (controladorBusquedaMapa) {
    controladorBusquedaMapa.abort();
    controladorBusquedaMapa = null;
  }
  secuenciaBusquedaMapa++;
  if (marcadorMapa) {
    marcadorMapa.remove();
    marcadorMapa = null;
  }
  ultimaInterseccionInfo = null;

  // Restablecer parámetros de presentación del croquis.
  const valoresCroquis = {
    croquisOrientacion: 'portrait',
    croquisPapel: 'A4',
    croquisRotacion: '0',
    croquisEscala: '100',
    croquisEtiqueta: 'V1'
  };
  Object.entries(valoresCroquis).forEach(([id, valor]) => {
    const campo = document.getElementById(id);
    if (campo) campo.value = valor;
  });
  const escalaValor = document.getElementById('croquisEscalaValor');
  if (escalaValor) escalaValor.textContent = '100%';

  if (typeof establecerZoomCalzada === 'function') establecerZoomCalzada(1);
  // Un expediente nuevo comienza con preferencias documentales neutras,
  // sin heredar la configuración particular del expediente anterior.
  aplicarPreferenciasCaso({
    version: 1,
    fotografias: { porPagina: '6', altoMM: 50, columnas: '2' },
    croquis: { nivelDetalle: 'simple', orientacion: 'portrait', papel: 'A4', zoom: 1 }
  });
  document.querySelectorAll('.tool-btn').forEach(btn => btn.classList.remove('active'));
  const botonMover = document.querySelector('.tool-btn[onclick*="seleccionarHerramienta(\'mover\'"]');
  if (botonMover) botonMover.classList.add('active');

  vehiculosList = [{
    tipo: '', marcaModelo: '', dominio: '',
    posicionFinal: '', danos: '', sistemas: ''
  }];
  renderizarVehiculos();

  const resultado = document.getElementById('resultadoInforme');
  if (resultado) {
    resultado.innerText = 'Completá los datos por solapas a la izquierda y presioná "Redactar Informe Completo"...';
  }

  if (typeof actualizarFichaCroquis === 'function') actualizarFichaCroquis();
  if (typeof dibujarCroquis === 'function') dibujarCroquis();
  recalcularFojasTotales();
  renderizarGaleria();
  actualizarNotaElevacion();
}


async function exportarPericiaIndividual(id) {
  if (!db) {
    alert('La base de datos local todavía no está disponible.');
    return;
  }

  try {
    // En PC, ofrecer una estructura real de carpetas mediante el selector nativo del navegador.
    // En móviles se conserva el flujo actual de compartir/descargar el JSON.
    let directorioBaseSeleccionado = null;
    const esDispositivoMovil = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
    if (!esDispositivoMovil && window.isSecureContext &&
        typeof window.showDirectoryPicker === 'function') {
      const guardarEnCarpetas = confirm(
        '¿Crear la estructura de carpetas AUTO PERITIA en la PC?\\n\\n' +
        'Seleccioná la carpeta donde se creará AUTO PERITIA. Dentro se organizará la pericia por COP, sumario y año.'
      );
      if (guardarEnCarpetas) {
        try {
          directorioBaseSeleccionado = await window.showDirectoryPicker({ mode: 'readwrite' });
        } catch (errorSelector) {
          if (errorSelector?.name === 'AbortError') return;
          throw errorSelector;
        }
      }
    }

    // Si se exporta la pericia actualmente abierta, confirmar primero su última edición.
    if (informeActualId != null && String(informeActualId) === String(id)) {
      const guardado = await guardarEnBD(true);
      if (!guardado) {
        alert('No se pudo confirmar el último guardado. No se exportó el archivo para evitar generar un respaldo incompleto.');
        return;
      }
    }

    const tx = db.transaction(["informes"], "readonly");
    const registroLeido = await new Promise((resolve, reject) => {
      const req = tx.objectStore("informes").get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error || new Error('No se pudo leer la pericia seleccionada.'));
    });

    if (!registroLeido) {
      alert('No se encontró la pericia seleccionada en la base local.');
      return;
    }
    const registro = await window.AutoPeritIAAdjuntosLocales.hidratarRegistroDesdeAdjuntos(db, registroLeido, { incluirOriginales: true });

    // La huella se calcula sobre el contenido completo de una sola pericia.
    // No se incorpora a IndexedDB: pertenece únicamente al archivo exportado.
    const registroExportado = { ...registro };
    delete registroExportado._integridad;
    registroExportado.identidadRegistro = registroExportado.identidadRegistro ||
      obtenerIdentidadLegadaPericia(registroExportado) || '';
    const huella = await calcularHuellaSHA256(JSON.stringify(registroExportado));
    registroExportado._integridad = {
      version: 1,
      algoritmo: 'SHA-256',
      huella,
      registroId: String(registroExportado.id),
      identidadRegistro: String(registroExportado.identidadRegistro || ''),
      claveExpediente: obtenerClaveNaturalPericia(registroExportado)
    };

    // Mantiene el formato de lista que ya acepta el importador, con exactamente un registro.
    const jsonStr = JSON.stringify([registroExportado], null, 2);
    const limpiarNombre = valor => String(valor || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48) || 'sin-dato';

    // El año de carpeta/nombre es el de numeración del COP, no necesariamente
    // el año de la fecha del hecho o de la fecha consignada en el informe.
    const anio = typeof obtenerAnioNumeracionCOP === 'function'
      ? obtenerAnioNumeracionCOP(registro)
      : String(registro.anioNumeracionCOP || 'sin-anio');
    const cop = limpiarNombre(registro.numInforme || 'sin-cop');
    const sumario = limpiarNombre(registro.sumario || 'sin-sumario');
    const fileName = 'Pericia_COP-' + cop + '_Sumario-' + sumario + '_Anio-' + anio + '.json';

    if (directorioBaseSeleccionado) {
      const carpetaAplicacion = directorioBaseSeleccionado.name === 'AUTO PERITIA'
        ? directorioBaseSeleccionado
        : await directorioBaseSeleccionado.getDirectoryHandle('AUTO PERITIA', { create: true });
      const identificadorPericia = cop + ' - ' + sumario + ' - ' + anio;
      const carpetaPericia = await carpetaAplicacion.getDirectoryHandle(identificadorPericia, { create: true });

      const carpetaInforme = await carpetaPericia.getDirectoryHandle('Informe', { create: true });
      const carpetaFotos = await carpetaPericia.getDirectoryHandle('Anexo I - Fotografías', { create: true });
      const carpetaCroquis = await carpetaPericia.getDirectoryHandle('Anexo II - Croquis', { create: true });
      const carpetaRespaldo = await carpetaPericia.getDirectoryHandle('Respaldo de datos', { create: true });

      // Completa el respaldo local de los anexos sin alterar los datos originales de IndexedDB.
      const erroresAnexos = [];
      let fotosGuardadas = 0;
      let croquisGuardados = 0;
      const nombreSeguro = valor => String(valor || '')
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/-+/g, '-')
        .replace(/^-|-$/g, '').slice(0, 36) || 'sin-dato';
      const escribirArchivo = async (directorio, nombre, contenido) => {
        const handle = await directorio.getFileHandle(nombre, { create: true });
        const writable = await handle.createWritable();
        try {
          await writable.write(contenido);
          await writable.close();
        } catch (error) {
          try { await writable.abort(); } catch (_) {}
          throw error;
        }
      };
      const convertirDataURLABlob = async dataUrl => {
        if (typeof dataUrl !== 'string' || !/^data:image\/(?:jpeg|jpg|png|webp);base64,/i.test(dataUrl)) {
          throw new Error('La imagen no contiene un Data URL válido.');
        }
        const respuesta = await fetch(dataUrl);
        if (!respuesta.ok) throw new Error('No se pudo convertir la imagen almacenada.');
        return respuesta.blob();
      };

      for (let indice = 0; indice < (Array.isArray(registro.fotos) ? registro.fotos.length : 0); indice++) {
        const foto = registro.fotos[indice];
        try {
          const blobFoto = await convertirDataURLABlob(foto && foto.dataUrl);
          const extension = blobFoto.type.includes('png') ? 'png' :
            (blobFoto.type.includes('webp') ? 'webp' : 'jpg');
          const sector = nombreSeguro(foto && foto.sectorToma || 'Fotografia');
          const idFoto = nombreSeguro(foto && foto.id != null ? foto.id : String(indice + 1));
          const nombreFoto = 'Foto_' + String(indice + 1).padStart(3, '0') +
            '_' + sector + '_' + idFoto + '.' + extension;
          await escribirArchivo(carpetaFotos, nombreFoto, blobFoto);
          fotosGuardadas++;
        } catch (errorFoto) {
          erroresAnexos.push('Fotografía ' + (indice + 1) + ': ' + String(errorFoto && errorFoto.message || errorFoto));
        }
      }

      let imagenCroquisRespaldo = registro.croquisFijadoDataUrl || '';
      if (!imagenCroquisRespaldo && Array.isArray(registro.croquisElementos) &&
          registro.croquisElementos.length && typeof dibujarCroquis === 'function') {
        const canvasCroquisRespaldo = document.getElementById('canvasCroquis');
        if (canvasCroquisRespaldo) {
          const estadoCroquisAnterior = {
            elementos: elementosCroquis,
            fondo: fondoPlanoImg,
            seleccionado: elementoSeleccionadoIdx,
            puntoInicio: puntoInicioTrazo,
            herramienta: herramientaActual
          };
          try {
            elementosCroquis = registro.croquisElementos;
            fondoPlanoImg = null;
            elementoSeleccionadoIdx = -1;
            puntoInicioTrazo = null;
            herramientaActual = 'mover';
            dibujarCroquis();
            imagenCroquisRespaldo = canvasCroquisRespaldo.toDataURL('image/png');
          } catch (errorRenderCroquis) {
            erroresAnexos.push('No se pudo generar la vista del croquis: ' +
              String(errorRenderCroquis && errorRenderCroquis.message || errorRenderCroquis));
          } finally {
            elementosCroquis = estadoCroquisAnterior.elementos;
            fondoPlanoImg = estadoCroquisAnterior.fondo;
            elementoSeleccionadoIdx = estadoCroquisAnterior.seleccionado;
            puntoInicioTrazo = estadoCroquisAnterior.puntoInicio;
            herramientaActual = estadoCroquisAnterior.herramienta;
            dibujarCroquis();
          }
        }
      }
      if (imagenCroquisRespaldo) {
        try {
          const blobCroquis = await convertirDataURLABlob(imagenCroquisRespaldo);
          await escribirArchivo(carpetaCroquis, 'Croquis_Representacion.' +
            (blobCroquis.type.includes('png') ? 'png' : 'img'), blobCroquis);
          croquisGuardados++;
        } catch (errorCroquis) {
          erroresAnexos.push('Imagen del croquis: ' + String(errorCroquis && errorCroquis.message || errorCroquis));
        }
      }
      if (Array.isArray(registro.croquisElementos) && registro.croquisElementos.length) {
        try {
          const fuenteCroquis = {
            version: 1,
            identificadorPericia: identificadorPericia,
            orientacion: registro.croquisOrientacion || 'portrait',
            papel: registro.croquisPapel || 'A4',
            elementos: registro.croquisElementos
          };
          await escribirArchivo(carpetaCroquis, 'Croquis_Elementos_Editables.json',
            JSON.stringify(fuenteCroquis, null, 2));
          croquisGuardados++;
        } catch (errorElementos) {
          erroresAnexos.push('Elementos editables del croquis: ' + String(errorElementos && errorElementos.message || errorElementos));
        }
      }
      const ahora = new Date();
      const dos = valor => String(valor).padStart(2, '0');
      const marcaTemporal = ahora.getFullYear() + dos(ahora.getMonth() + 1) + dos(ahora.getDate()) + '-' +
        dos(ahora.getHours()) + dos(ahora.getMinutes()) + dos(ahora.getSeconds()) + '-' +
        String(ahora.getMilliseconds()).padStart(3, '0');

      let informeFormalGuardado = false;
      let motivoErrorInforme = '';
      const textoInforme = String(registro.textoFinal || '');
      if (textoInforme.trim() && !textoInforme.startsWith('Completá los datos')) {
        try {
          const htmlInforme = construirHTMLCuerpoInforme(textoInforme);
          const docSource = '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><style>@page SectionInforme { size: 595.3pt 841.9pt; margin: 113.4pt 28.35pt 56.7pt 85.05pt; mso-header-margin: 28.35pt; mso-footer-margin: 28.35pt; mso-paper-source: 0; } div.SectionInforme { page: SectionInforme; } html, body { margin: 0; padding: 0; font-family: "Times New Roman", Times, serif; font-size: 12pt; line-height: 1.5; color: #000; } p { orphans: 3; widows: 3; }</style></head><body><div class="SectionInforme">' + htmlInforme + '</div></body></html>';
          const nombreInforme = 'Informe_Tecnico_COP-' + cop + '_Sumario-' + sumario + '_Anio-' + anio + '_' + marcaTemporal + '.doc';
          const archivoInforme = await carpetaInforme.getFileHandle(nombreInforme, { create: true });
          const escrituraInforme = await archivoInforme.createWritable();
          await escrituraInforme.write(new Blob(['\ufeff', docSource], { type: 'application/msword;charset=utf-8' }));
          await escrituraInforme.close();
          informeFormalGuardado = true;
        } catch (errorInforme) {
          console.error('No se pudo guardar el informe formal en su carpeta:', errorInforme);
          motivoErrorInforme = String(errorInforme?.message || errorInforme || 'error desconocido');
        }
      }

      const nombreRespaldo = fileName.slice(0, -5) + '_Respaldo-' + marcaTemporal + '.json';
      const archivoRespaldo = await carpetaRespaldo.getFileHandle(nombreRespaldo, { create: true });
      const escritura = await archivoRespaldo.createWritable();
      await escritura.write(jsonStr);
      await escritura.close();
      const detalleInforme = informeFormalGuardado
        ? '\nEl informe formal también quedó guardado en “Informe”.'
        : (textoInforme.trim() ? '\nNo se pudo guardar el informe formal: ' + motivoErrorInforme :
          '\nNo se generó un informe formal porque el registro no contiene texto final.');
      const detalleAnexos = '\nFotografías guardadas: ' + fotosGuardadas + ' de ' +
        (Array.isArray(registro.fotos) ? registro.fotos.length : 0) +
        '\nArchivos de croquis guardados: ' + croquisGuardados + '.' +
        (erroresAnexos.length ? '\n\nAdvertencias en anexos:\n' + erroresAnexos.slice(0, 5).join('\n') : '');
      alert('Respaldo guardado y carpetas creadas en:\nAUTO PERITIA / ' + identificadorPericia +
        '\n\nEl archivo JSON quedó en “Respaldo de datos”.' + detalleInforme + detalleAnexos);
      return;
    }

    const file = new File([jsonStr], fileName, { type: 'application/json' });

    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: 'Respaldo individual de pericia',
          text: 'Una sola pericia, con sus datos, fotografías y croquis.'
        });
        return;
      } catch (error) {
        // Si el usuario cancela el menú de compartir, no iniciar una descarga inesperada.
        if (error?.name === 'AbortError') return;
        console.warn('No se pudo compartir la pericia; se intentará descargar el archivo:', error);
      }
    }

    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  } catch (error) {
    console.error('Error al exportar la pericia individual:', error);
    const detalle = String(error?.message || error || 'Error desconocido');
    const tipo = String(error?.name || 'Error');
    alert('No se pudo exportar esta pericia. Los datos originales permanecen en la base local.\\n\\nDetalle técnico: ' + tipo + ' — ' + detalle);
  }
}

async function compartirBackupMovil() {
  if (!db) return;
  try {
    // El respaldo móvil debe representar una instantánea coherente de pericias
    // y eliminaciones: exportar solo informes puede hacer reaparecer registros
    // borrados al importar el archivo en otro dispositivo.
    const tx = db.transaction(["informes", "eliminaciones"], "readonly");
    const datosLocales = await new Promise((resolve, reject) => {
      let informes = [];
      let eliminaciones = [];
      const reqInformes = tx.objectStore("informes").getAll();
      const reqEliminaciones = tx.objectStore("eliminaciones").getAll();
      reqInformes.onsuccess = () => { informes = reqInformes.result || []; };
      reqEliminaciones.onsuccess = () => { eliminaciones = reqEliminaciones.result || []; };
      reqInformes.onerror = () => {
        try { tx.abort(); } catch (_) {}
        reject(reqInformes.error || new Error("No se pudieron leer las pericias para el respaldo móvil."));
      };
      reqEliminaciones.onerror = () => {
        try { tx.abort(); } catch (_) {}
        reject(reqEliminaciones.error || new Error("No se pudieron leer las eliminaciones para el respaldo móvil."));
      };
      tx.oncomplete = () => resolve({ informes, eliminaciones });
      tx.onerror = () => reject(tx.error || new Error("No se pudo completar la lectura del respaldo móvil."));
      tx.onabort = () => reject(tx.error || new Error("Se canceló la lectura del respaldo móvil."));
    });
    const informesCompletos = await window.AutoPeritIAAdjuntosLocales.hidratarRegistrosDesdeAdjuntos(db, datosLocales.informes, { incluirOriginales: true });
    if (typeof window.autoperitiaNormalizarEliminaciones !== "function") {
      throw new Error("No está disponible el validador de eliminaciones. Actualizá AutoPeritIA y volvé a intentar.");
    }
    const sobreRespaldo = {
      aplicacion: "AutoPeritIA",
      tipo: "transferencia-dispositivos",
      version: 1,
      cantidad: informesCompletos.length,
      informes: informesCompletos,
      eliminadas: window.autoperitiaNormalizarEliminaciones(datosLocales.eliminaciones)
    };
    const jsonStr = JSON.stringify(sobreRespaldo);
    const fileName = `Backup_Pericias_CABA_${new Date().toISOString().slice(0,10)}.json`;
    const file = new File([jsonStr], fileName, { type: "application/json" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'Backup Pericias CABA', text: 'Respaldo de informes y eliminaciones de AutoPeritIA para importar en PC.' });
        return;
      } catch (e) {}
    }
    const blob = new Blob([jsonStr], { type: "application/json" });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = fileName;
    link.click();
  } catch (error) {
    console.error('Error al crear el respaldo móvil:', error);
    alert('No se pudo crear el respaldo móvil. Los datos originales permanecen en la base local. ' +
      (error?.message || 'Error desconocido.'));
  }
}

function importarBackupJSON(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  if (!db) {
    alert('La base de datos local todavía no está disponible.');
    event.target.value = '';
    return;
  }

  const reader = new FileReader();
  reader.onload = async (e) => {
    let datos;
    let esTransferenciaDispositivos = false;
    let eliminacionesTransferidas = [];
    try {
      datos = JSON.parse(e.target.result);
      if (!Array.isArray(datos) && datos && typeof datos === 'object' &&
          datos.aplicacion === 'AutoPeritIA' &&
          datos.tipo === 'transferencia-dispositivos' &&
          Number(datos.version) === 1 &&
          Array.isArray(datos.informes) &&
          Array.isArray(datos.eliminadas)) {
        if (datos.cantidad != null && Number(datos.cantidad) !== datos.informes.length) {
          throw new Error('La cantidad declarada no coincide con los registros transferidos.');
        }
        if (typeof window.autoperitiaNormalizarEliminaciones !== 'function') {
          throw new Error('No está disponible el validador de eliminaciones. Actualizá AutoPeritIA en ambos dispositivos.');
        }
        eliminacionesTransferidas = window.autoperitiaNormalizarEliminaciones(datos.eliminadas);
        datos = datos.informes;
        esTransferenciaDispositivos = true;
      }
      const estructuraValida = Array.isArray(datos) &&
        datos.every(validarEstructuraRegistroPericia);

      if (!estructuraValida) {
        alert('El respaldo no tiene una estructura válida. No se importó ningún informe.');
        event.target.value = '';
        return;
      }
    } catch (err) {
      alert('Archivo de respaldo inválido. ' + (err?.message || 'No se importó ningún informe.'));
      event.target.value = '';
      return;
    }

    let registrosVerificados = 0;
    let registrosHeredados = 0;
    let registrosOmitidosPorEliminacion = 0;
    let registrosRecreadosPorEliminacion = 0;
    try {
      const registrosListos = [];
      for (const registroOriginal of datos) {
        if (registroOriginal?._integridad) {
          const resultado = await verificarSelloIntegridadPericia(registroOriginal);
          registrosListos.push(resultado.registro);
          registrosVerificados++;
        } else {
          // Compatibilidad deliberada con respaldos anteriores al sello SHA-256.
          registrosListos.push(registroOriginal);
          registrosHeredados++;
        }
      }
      datos = registrosListos;
      // Un respaldo restaurado permite decidir expresamente si recrear una identidad eliminada.
      // En una transferencia entre dispositivos, en cambio, el tombstone prevalece automáticamente:
      // no debe resucitarse una pericia borrada en el equipo emisor.
      if (!esTransferenciaDispositivos &&
          typeof window.autoperitiaPrepararRegistrosRestauracion === 'function') {
        const preparacion = await window.autoperitiaPrepararRegistrosRestauracion(datos);
        if (!preparacion || !Array.isArray(preparacion.registros)) {
          throw new Error('No se pudo aplicar la protección de identidades eliminadas. No se importó el respaldo.');
        }
        datos = preparacion.registros;
        registrosOmitidosPorEliminacion = Number(preparacion.omitidos) || 0;
        registrosRecreadosPorEliminacion = Number(preparacion.recreados) || 0;
      }
    } catch (errorIntegridad) {
      console.error('Falló la verificación de integridad del respaldo:', errorIntegridad);
      alert('No se importó ningún registro. Falló la verificación de integridad: ' +
        (errorIntegridad?.message || 'sello inválido.'));
      event.target.value = '';
      return;
    }

    let importados = 0;
    let actualizados = 0;
    let conflictos = 0;
    let eliminadosPorSincronizacion = 0;
    let errorTransaccion = null;
    try {
      // Todas las importaciones consultan las marcas de eliminación dentro de
      // la misma transacción que incorpora registros. Esto cierra la ventana
      // entre la preparación del respaldo y la escritura efectiva en IndexedDB.
      const tx = db.transaction(["informes", "eliminaciones", "adjuntos"], "readwrite");
      const store = tx.objectStore("informes");
      const reqExistentes = store.getAll();
      let existentes = null;
      let eliminacionesLocales = null;
      let consultasCompletas = false;

      const identidadDe = registro => String(
        registro?.identidadRegistro ||
        (typeof obtenerIdentidadLegadaPericia === 'function'
          ? obtenerIdentidadLegadaPericia(registro)
          : '') ||
        registro?.id ||
        ''
      ).trim();

      const aplicarImportacion = () => {
        if (consultasCompletas || existentes === null || eliminacionesLocales === null) return;
        consultasCompletas = true;
        try {
          let datosAImportar = datos;
          const marcasEntrada = [
            ...(eliminacionesLocales || []),
            ...(esTransferenciaDispositivos ? eliminacionesTransferidas : [])
          ];
          let tombstones = [];
          if (typeof window.autoperitiaNormalizarEliminaciones === 'function') {
            tombstones = window.autoperitiaNormalizarEliminaciones(marcasEntrada);
          } else if (marcasEntrada.length || esTransferenciaDispositivos) {
            throw new Error('No está disponible el validador de eliminaciones. No se aplicaron cambios.');
          }
          const identidadesEliminadas = new Set(tombstones.map(item => item.identidadRegistro));
          if (esTransferenciaDispositivos) {
            const identidadAbierta = String(identidadPericiaActual || '').trim();
            const idAbierto = informeActualId == null ? '' : String(informeActualId);
            const abiertaFueEliminada = (identidadAbierta && identidadesEliminadas.has(identidadAbierta)) ||
              existentes.some(registro =>
                idAbierto && String(registro.id) === idAbierto &&
                identidadesEliminadas.has(identidadDe(registro))
              );
            if (abiertaFueEliminada) {
              throw new Error('La transferencia contiene la eliminación de la pericia que está abierta en este dispositivo. Abrí otra pericia o iniciá una nueva antes de sincronizar; no se borró ningún dato.');
            }

            const storeEliminaciones = tx.objectStore("eliminaciones");
            tombstones.forEach(marca => storeEliminaciones.put(marca));

            // El tombstone remoto prevalece también sobre una copia activa preexistente.
            existentes = existentes.filter(registro => {
              if (!identidadesEliminadas.has(identidadDe(registro))) return true;
              store.delete(registro.id);
              window.AutoPeritIAAdjuntosLocales.eliminarAdjuntosEnTransaccion(tx, registro.id);
              eliminadosPorSincronizacion++;
              return false;
            });

            // Nunca reincorporar desde la transferencia una identidad ya eliminada.
          }
          // Incluso un respaldo manual se filtra contra tombstones leídos dentro
          // de esta transacción. Si se autorizó recrear una pericia, ya tendrá
          // una identidad nueva y no coincidirá con la marca histórica.
          datosAImportar = datos.filter(registro =>
            !identidadesEliminadas.has(identidadDe(registro))
          );
          registrosOmitidosPorEliminacion += datos.length - datosAImportar.length;

          datosAImportar.forEach(itemOriginal => {
            const item = { ...itemOriginal };
            const firma = obtenerFirmaPericia(item);

            const copiaConflicto = existentes.find(registro =>
              String(registro.idConflictoOrigen ?? '') === String(item.id) &&
              registro.firmaConflictoOrigen === firma
            );
            if (copiaConflicto) return;

            const mismoRegistro = existentes.find(registro => mismaIdentidadPericia(registro, item));
            if (mismoRegistro) {
              if ((item.actualizadoEn || 0) > (mismoRegistro.actualizadoEn || 0)) {
                const identidad = mismoRegistro.identidadRegistro ||
                  item.identidadRegistro || obtenerIdentidadLegadaPericia(mismoRegistro) ||
                  obtenerIdentidadLegadaPericia(item);
                const identidadAbierta = String(identidadPericiaActual || '').trim();
                const editorAbierto = esTransferenciaDispositivos && (
                  (informeActualId != null && String(informeActualId) === String(mismoRegistro.id)) ||
                  (identidadAbierta && identidadAbierta === String(identidad || ''))
                );
                if (editorAbierto) {
                  // No reemplazar el contenido que permanece visible en el editor:
                  // la versión recibida queda preservada como conflicto separado.
                  const copia = crearCopiaConflictoPericia(item, item.id);
                  store.put(copia);
                  existentes.push(copia);
                  conflictos++;
                } else {
                  window.AutoPeritIAAdjuntosLocales.eliminarAdjuntosEnTransaccion(tx, mismoRegistro.id);
                  store.put({ ...item, id: mismoRegistro.id, identidadRegistro: identidad || undefined });
                  actualizados++;
                }
              }
              return;
            }

            const mismoId = existentes.find(registro => String(registro.id) === String(item.id));
            if (mismoId) {
              const copia = crearCopiaConflictoPericia(item, item.id);
              store.put(copia);
              existentes.push(copia);
              conflictos++;
              return;
            }

            const claveNatural = obtenerClaveIdentidadPericia(item);
            const mismaClaveNatural = claveNatural && existentes.find(registro =>
              obtenerClaveIdentidadPericia(registro) === claveNatural
            );
            if (mismaClaveNatural) {
              // COP/sumario/año/período coincidentes con identidad distinta:
              // conservar el contenido recibido como conflicto explícito, no como
              // una segunda pericia aparentemente normal.
              const copia = item.idConflictoOrigen != null && item.firmaConflictoOrigen
                ? item
                : crearCopiaConflictoPericia(item, item.id);
              store.put(copia);
              existentes.push(copia);
              conflictos++;
              return;
            }

            // El COP debe ser único dentro del mismo año y período aunque cambie
            // el sumario. Los datos importados se preservan como conflicto.
            const mismaNumeracionCOP = buscarDuplicadoCOP(item, existentes);
            if (mismaNumeracionCOP) {
              const copia = item.idConflictoOrigen != null && item.firmaConflictoOrigen
                ? item
                : crearCopiaConflictoPericia(item, item.id);
              store.put(copia);
              existentes.push(copia);
              conflictos++;
              return;
            }

            item.identidadRegistro = item.identidadRegistro || obtenerIdentidadLegadaPericia(item) || undefined;
            store.put(item);
            existentes.push(item);
            importados++;
          });
        } catch (error) {
          errorTransaccion = error;
          try { tx.abort(); } catch (_) {}
        }
      };

      reqExistentes.onsuccess = () => {
        existentes = reqExistentes.result || [];
        aplicarImportacion();
      };
      reqExistentes.onerror = () => {
        errorTransaccion = reqExistentes.error || new Error('No se pudieron consultar los registros antes de importar.');
        console.error(errorTransaccion);
        try { tx.abort(); } catch (err) {}
      };

      const reqEliminaciones = tx.objectStore("eliminaciones").getAll();
      reqEliminaciones.onsuccess = () => {
        eliminacionesLocales = reqEliminaciones.result || [];
        aplicarImportacion();
      };
      reqEliminaciones.onerror = () => {
        errorTransaccion = reqEliminaciones.error || new Error('No se pudieron consultar las eliminaciones locales.');
        console.error(errorTransaccion);
        try { tx.abort(); } catch (err) {}
      };

      tx.oncomplete = () => {
        actualizarContadorBD();
        renderizarBD();
        notificarCambioBaseLocal('importacion');
        alert((esTransferenciaDispositivos ? 'Transferencia procesada: ' : 'Respaldo procesado: ') +
          importados + ' nuevos, ' + actualizados + ' actualizados y ' + conflictos +
          ' conflictos conservados como copias separadas. Integridad verificada: ' +
          registrosVerificados + '. Respaldos heredados sin sello: ' + registrosHeredados +
          '. Omitidos por eliminación: ' + registrosOmitidosPorEliminacion +
          '. Eliminados por sincronización: ' + eliminadosPorSincronizacion +
          '. Recreados con identidad nueva: ' + registrosRecreadosPorEliminacion +
          '. No se sobrescribieron expedientes de identidad distinta.');
        event.target.value = '';
      };
      tx.onerror = () => {
        console.error('Error al importar el respaldo:', errorTransaccion || tx.error);
      };
      tx.onabort = () => {
        console.error('Importación cancelada:', errorTransaccion || tx.error);
        alert('No se confirmó la importación. ' +
          (errorTransaccion?.message || 'La base local revirtió la transacción completa.'));
        event.target.value = '';
      };
    } catch (err) {
      console.error('No se pudo iniciar la importación:', err);
      alert('No se pudo iniciar la importación del respaldo. ' + (err?.message || ''));
      event.target.value = '';
    }
  };
  reader.onerror = () => {
    alert('No se pudo leer el archivo de respaldo.');
    event.target.value = '';
  };
  reader.readAsText(file);
}
