/* Almacenamiento binario local de AutoPeritIA.
 * Capa preparada para una migración incremental: no altera registros existentes
 * hasta que una operación de negocio la invoque explícitamente.
 */
(function instalarAdjuntosLocales(global) {
  'use strict';

  const STORE = 'adjuntos';
  const MIME_PERMITIDOS = /^image\/(?:jpeg|png|webp)$/i;
  const cacheAdjuntosMemoria = new Map();

  function cachearAdjunto(clave, dataUrl, adjunto) {
    cacheAdjuntosMemoria.delete(clave);
    cacheAdjuntosMemoria.set(clave, { dataUrl, adjunto });
    // El caché solo evita recalcular hashes durante autoguardados recientes;
    // limita su tamaño para no retener indefinidamente originales fotográficos.
    while (cacheAdjuntosMemoria.size > 12) {
      cacheAdjuntosMemoria.delete(cacheAdjuntosMemoria.keys().next().value);
    }
  }

  function clonarRegistro(registro) {
    if (typeof structuredClone === 'function') return structuredClone(registro);
    return JSON.parse(JSON.stringify(registro));
  }

  function claveAdjunto(idPericia, rol, idElemento) {
    return [String(idPericia), String(rol), String(idElemento ?? 'principal')]
      .map(valor => encodeURIComponent(valor))
      .join('|');
  }

  function dataUrlABlob(dataUrl) {
    if (typeof dataUrl !== 'string') throw new Error('El anexo no contiene una imagen válida.');
    const coincidencia = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([a-z0-9+/=]+)$/i);
    if (!coincidencia || !MIME_PERMITIDOS.test(coincidencia[1])) {
      throw new Error('El anexo contiene un Data URL inválido o un formato no admitido.');
    }
    const binario = atob(coincidencia[2]);
    const bytes = new Uint8Array(binario.length);
    for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
    return new Blob([bytes], { type: coincidencia[1].toLowerCase() });
  }

  function leerBlobComo(blob, tipo) {
    return new Promise((resolve, reject) => {
      if (!(blob instanceof Blob)) {
        reject(new Error('El anexo binario no está disponible o está dañado.'));
        return;
      }
      const lector = new FileReader();
      lector.onload = () => resolve(lector.result);
      lector.onerror = () => reject(lector.error || new Error('No se pudo leer el anexo binario.'));
      if (tipo === 'arraybuffer') lector.readAsArrayBuffer(blob);
      else lector.readAsDataURL(blob);
    });
  }

  async function calcularHuellaBlob(blob) {
    if (!global.crypto?.subtle) {
      throw new Error('No se puede verificar el anexo: se requiere un contexto HTTPS con SHA-256.');
    }
    const bytes = await leerBlobComo(blob, 'arraybuffer');
    const digest = await global.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  }

  async function crearAdjunto(idPericia, rol, idElemento, dataUrl) {
    const clave = claveAdjunto(idPericia, rol, idElemento);
    const cache = cacheAdjuntosMemoria.get(clave);
    if (cache?.dataUrl === dataUrl) return cache.adjunto;
    const blob = dataUrlABlob(dataUrl);
    const sha256 = await calcularHuellaBlob(blob);
    const adjunto = {
      clave,
      periciaId: String(idPericia),
      rol,
      elementoId: String(idElemento ?? 'principal'),
      mimeType: blob.type,
      tamano: blob.size,
      sha256,
      actualizadoEn: Date.now(),
      blob
    };
    if (rol === 'foto-preview' && blob.size <= 1024 * 1024) cachearAdjunto(clave, dataUrl, adjunto);
    return adjunto;
  }

  async function crearAdjuntoDesdeBlob(idPericia, rol, idElemento, blob, huellaExistente) {
    if (!(blob instanceof Blob) || !MIME_PERMITIDOS.test(String(blob.type || ''))) {
      throw new Error('El original fotográfico no es un Blob válido o utiliza un formato no admitido.');
    }
    const sha256 = /^[a-f0-9]{64}$/i.test(String(huellaExistente || ''))
      ? String(huellaExistente).toLowerCase()
      : await calcularHuellaBlob(blob);
    return {
      clave: claveAdjunto(idPericia, rol, idElemento),
      periciaId: String(idPericia),
      rol,
      elementoId: String(idElemento ?? 'principal'),
      mimeType: blob.type,
      tamano: blob.size,
      sha256,
      actualizadoEn: Date.now(),
      blob
    };
  }

  async function prepararRegistroParaPersistencia(registro) {
    if (!registro || registro.id == null) throw new Error('No se puede preparar un registro sin identificador.');
    if (Number(registro.versionAlmacenamientoAdjuntos) === 1) {
      throw new Error('La pericia ya utiliza referencias binarias. Debe hidratarse antes de volver a guardarse.');
    }
    const preparado = clonarRegistro(registro);
    const adjuntos = [];
    const referencias = { version: 1 };
    const idsFoto = new Set();

    if (Array.isArray(preparado.fotos)) {
      const fotosPreparadas = [];
      // Procesa una fotografía por vez para limitar memoria y trabajo simultáneo
      // en teléfonos; el caché evita recalcular originales que no cambiaron.
      for (let indice = 0; indice < preparado.fotos.length; indice++) {
        const foto = { ...(preparado.fotos[indice] || {}) };
        let fotoId = String(foto.id ?? ('indice-' + indice));
        if (idsFoto.has(fotoId)) fotoId = fotoId + '-indice-' + indice;
        idsFoto.add(fotoId);
        const refsFoto = {};
        const referenciasPrevias = foto.referenciasAdjuntos || {};
        for (const [campo, rol] of [['dataUrl', 'foto-preview'], ['dataUrlOriginal', 'foto-original']]) {
          const valor = foto[campo];
          if (valor == null || valor === '') {
            if (campo === 'dataUrl') throw new Error('La fotografía ' + (indice + 1) + ' no contiene su vista optimizada.');
            if (rol === 'foto-original' && foto.blobOriginal instanceof Blob) {
              const adjunto = await crearAdjuntoDesdeBlob(registro.id, rol, fotoId, foto.blobOriginal, foto.sha256Original);
              adjuntos.push(adjunto);
              refsFoto[rol] = adjunto.clave;
              foto.sha256Original = adjunto.sha256;
              delete foto.blobOriginal;
            } else if (rol === 'foto-original' && referenciasPrevias[rol]) {
              refsFoto[rol] = referenciasPrevias[rol];
            } else if (rol === 'foto-original') {
              delete foto.sha256Original;
            }
            continue;
          }
          const adjunto = await crearAdjunto(registro.id, rol, fotoId, valor);
          adjuntos.push(adjunto);
          refsFoto[rol] = adjunto.clave;
          if (rol === 'foto-original') foto.sha256Original = adjunto.sha256;
          delete foto[campo];
          if (rol === 'foto-original') delete foto.blobOriginal;
        }
        foto.referenciasAdjuntos = refsFoto;
        fotosPreparadas.push(foto);
      }
      preparado.fotos = fotosPreparadas;
    }

    for (const [campo, rol, propiedad] of [
      ['croquisFijadoDataUrl', 'croquis-fijado', 'croquisFijado'],
      ['fondoPlanoDataUrl', 'fondo-plano', 'fondoPlano']
    ]) {
      const valor = preparado[campo];
      if (valor) {
        const adjunto = await crearAdjunto(registro.id, rol, 'principal', valor);
        adjuntos.push(adjunto);
        referencias[propiedad] = adjunto.clave;
      }
      delete preparado[campo];
    }

    preparado.referenciasAdjuntos = referencias;
    preparado.versionAlmacenamientoAdjuntos = 1;
    return { registro: preparado, adjuntos };
  }

  function reubicarRegistroPreparado(preparado, nuevoId) {
    if (!preparado?.registro || !Array.isArray(preparado.adjuntos)) {
      throw new Error('No se puede reubicar un paquete de adjuntos incompleto.');
    }
    const idAnterior = String(preparado.registro.id);
    const idNuevo = String(nuevoId);
    if (!idNuevo) throw new Error('El nuevo identificador de pericia está vacío.');
    if (idAnterior === idNuevo) return preparado;

    const claves = new Map();
    const adjuntos = preparado.adjuntos.map(adjunto => {
      const claveNueva = claveAdjunto(idNuevo, adjunto.rol, adjunto.elementoId);
      claves.set(adjunto.clave, claveNueva);
      return { ...adjunto, clave: claveNueva, periciaId: idNuevo };
    });
    const registro = clonarRegistro(preparado.registro);
    registro.id = nuevoId;
    if (Array.isArray(registro.fotos)) {
      registro.fotos.forEach(foto => {
        const referencias = foto?.referenciasAdjuntos || {};
        Object.keys(referencias).forEach(rol => {
          referencias[rol] = claves.get(referencias[rol]) || referencias[rol];
        });
      });
    }
    const referenciasRegistro = registro.referenciasAdjuntos || {};
    ['croquisFijado', 'fondoPlano'].forEach(propiedad => {
      const clave = referenciasRegistro[propiedad];
      if (clave) referenciasRegistro[propiedad] = claves.get(clave) || clave;
    });
    return { registro, adjuntos };
  }

  async function guardarRegistroAtomico(db, registro, validarExistentes) {
    if (!db || !db.objectStoreNames.contains(STORE)) {
      throw new Error('El almacén local de anexos no está inicializado. No se modificó la pericia.');
    }
    // Conversión y SHA se realizan antes de abrir la transacción: IndexedDB no
    // debe quedar inactiva mientras se esperan operaciones asíncronas.
    const preparado = await prepararRegistroParaPersistencia(registro);
    const tx = db.transaction(['informes', STORE], 'readwrite');
    const storeInformes = tx.objectStore('informes');
    const storeAdjuntos = tx.objectStore(STORE);
    const anteriores = storeAdjuntos.index('periciaId').getAll(IDBKeyRange.only(String(registro.id)));
    const existentes = storeInformes.getAll();
    let anterioresListos = false;
    let existentesListos = false;
    let aplicacionIniciada = false;
    let rechazoValidacion = false;
    let errorOperacion = null;

    const aplicar = () => {
      if (aplicacionIniciada || !anterioresListos || !existentesListos) return;
      aplicacionIniciada = true;
      try {
        if (typeof validarExistentes === 'function' && validarExistentes(existentes.result || []) === false) {
          rechazoValidacion = true;
          try { tx.abort(); } catch (_) {}
          return;
        }
        const clavesNuevas = new Set(preparado.adjuntos.map(adjunto => adjunto.clave));
        const clavesOriginalesConservadas = new Set(
          (preparado.registro.fotos || [])
            .map(foto => foto && foto.referenciasAdjuntos && foto.referenciasAdjuntos['foto-original'])
            .filter(clave => clave && !clavesNuevas.has(clave))
        );
        const clavesAnteriores = new Set((anteriores.result || []).map(adjunto => adjunto.clave));
        for (const clave of clavesOriginalesConservadas) {
          if (!clavesAnteriores.has(clave)) throw new Error('No se pudo conservar el original de una fotografía: falta su adjunto binario local.');
        }
        (anteriores.result || []).forEach(adjunto => {
          if (!clavesOriginalesConservadas.has(adjunto.clave)) storeAdjuntos.delete(adjunto.clave);
        });
        preparado.adjuntos.forEach(adjunto => storeAdjuntos.put(adjunto));
        storeInformes.put(preparado.registro);
      } catch (error) {
        errorOperacion = error;
        try { tx.abort(); } catch (_) {}
      }
    };

    anteriores.onsuccess = () => { anterioresListos = true; aplicar(); };
    existentes.onsuccess = () => { existentesListos = true; aplicar(); };
    anteriores.onerror = () => {
      errorOperacion = anteriores.error || new Error('No se pudieron consultar los anexos anteriores.');
      try { tx.abort(); } catch (_) {}
    };
    existentes.onerror = () => {
      errorOperacion = existentes.error || new Error('No se pudieron comprobar las pericias existentes.');
      try { tx.abort(); } catch (_) {}
    };

    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve({ guardado: true, registro: preparado.registro });
      tx.onerror = () => reject(errorOperacion || tx.error || new Error('No se pudo guardar la pericia y sus anexos.'));
      tx.onabort = () => {
        if (rechazoValidacion) {
          resolve({ guardado: false, registro: preparado.registro });
          return;
        }
        reject(errorOperacion || tx.error || new Error('Se canceló el guardado atómico de la pericia.'));
      };
    });
  }

  async function leerAdjuntosPorPericia(db, registros) {
    const ids = [...new Set((Array.isArray(registros) ? registros : [])
      .filter(registro => Number(registro?.versionAlmacenamientoAdjuntos) === 1)
      .map(registro => String(registro.id)))];
    if (!ids.length) return new Map();
    if (!db || !db.objectStoreNames.contains(STORE)) {
      throw new Error('No está disponible el almacén de anexos para recuperar esta pericia.');
    }

    const tx = db.transaction([STORE], 'readonly');
    const indice = tx.objectStore(STORE).index('periciaId');
    const resultado = new Map();
    await new Promise((resolve, reject) => {
      let errorLectura = null;
      ids.forEach(id => {
        const req = indice.getAll(IDBKeyRange.only(id));
        req.onsuccess = () => resultado.set(id, req.result || []);
        req.onerror = () => {
          errorLectura = req.error || new Error('No se pudieron leer los anexos de la pericia.');
          try { tx.abort(); } catch (_) {}
          reject(errorLectura);
        };
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(errorLectura || tx.error || new Error('No se pudieron confirmar los anexos leídos.'));
      tx.onabort = () => reject(errorLectura || tx.error || new Error('Se canceló la lectura de anexos.'));
    });
    return resultado;
  }

  async function hidratarRegistroConAdjuntos(registro, adjuntos, opciones = {}) {
    if (!registro) return null;
    if (Number(registro.versionAlmacenamientoAdjuntos) !== 1) return clonarRegistro(registro);
    const mapa = new Map((adjuntos || []).map(adjunto => [adjunto.clave, adjunto]));
    const incluirOriginales = opciones.incluirOriginales === true;
    const recuperar = async clave => {
      if (!clave) return null;
      const adjunto = mapa.get(clave);
      if (!adjunto || !(adjunto.blob instanceof Blob) ||
          adjunto.blob.size !== Number(adjunto.tamano) ||
          !MIME_PERMITIDOS.test(String(adjunto.mimeType || '')) ||
          adjunto.blob.type !== adjunto.mimeType) {
        throw new Error('Falta un anexo o su metadata no coincide. La pericia no se abrió parcialmente.');
      }
      const huella = await calcularHuellaBlob(adjunto.blob);
      if (huella.toLowerCase() !== String(adjunto.sha256 || '').toLowerCase()) {
        throw new Error('La verificación SHA-256 de un anexo falló. La pericia no se abrió parcialmente.');
      }
      const dataUrl = await leerBlobComo(adjunto.blob, 'dataurl');
      if (adjunto.rol === 'foto-preview' && adjunto.blob.size <= 1024 * 1024) {
        cachearAdjunto(adjunto.clave, dataUrl, adjunto);
      }
      return dataUrl;
    };

    const resultado = clonarRegistro(registro);
    if (!resultado.referenciasAdjuntos || resultado.referenciasAdjuntos.version !== 1) {
      throw new Error('Las referencias de anexos de la pericia están incompletas.');
    }
    if (Array.isArray(resultado.fotos)) {
      for (const foto of resultado.fotos) {
        const refs = foto.referenciasAdjuntos || {};
        foto.dataUrl = await recuperar(refs['foto-preview']);
        if (!foto.dataUrl) throw new Error('Una fotografía no tiene vista optimizada asociada.');
        if (refs['foto-original']) {
          const adjuntoOriginal = mapa.get(refs['foto-original']);
          if (!adjuntoOriginal || !(adjuntoOriginal.blob instanceof Blob)) {
            throw new Error('El original de la fotografía ' + String(foto.id || '') + ' no está disponible en IndexedDB.');
          }
          foto.sha256Original = String(adjuntoOriginal.sha256 || '');
          if (incluirOriginales) {
            foto.dataUrlOriginal = await recuperar(refs['foto-original']);
            delete foto.referenciasAdjuntos;
          } else {
            foto.referenciasAdjuntos = { 'foto-original': refs['foto-original'] };
          }
        } else {
          foto.referenciasAdjuntos = {};
          delete foto.sha256Original;
        }
      }
    }
    const refs = resultado.referenciasAdjuntos;
    resultado.croquisFijadoDataUrl = await recuperar(refs.croquisFijado);
    resultado.fondoPlanoDataUrl = await recuperar(refs.fondoPlano);
    delete resultado.referenciasAdjuntos;
    delete resultado.versionAlmacenamientoAdjuntos;
    return resultado;
  }

  async function hidratarRegistroDesdeAdjuntos(db, registro, opciones = {}) {
    if (!registro) return null;
    if (Number(registro.versionAlmacenamientoAdjuntos) !== 1) return clonarRegistro(registro);
    const adjuntos = await leerAdjuntosPorPericia(db, [registro]);
    return hidratarRegistroConAdjuntos(registro, adjuntos.get(String(registro.id)) || [], opciones);
  }

  async function hidratarRegistrosDesdeAdjuntos(db, registros, opciones = {}) {
    if (!Array.isArray(registros)) throw new Error('La lista de pericias para hidratar no es válida.');
    const salida = [];
    for (let inicio = 0; inicio < registros.length; inicio += 1) {
      const bloque = registros.slice(inicio, inicio + 1);
      const adjuntos = await leerAdjuntosPorPericia(db, bloque);
      const registro = bloque[0];
      const hidratado = Number(registro?.versionAlmacenamientoAdjuntos) === 1
        ? await hidratarRegistroConAdjuntos(registro, adjuntos.get(String(registro.id)) || [], opciones)
        : clonarRegistro(registro);
      salida.push(hidratado);
      adjuntos.clear();
    }
    return salida;
  }

  async function estimarTamanoAdjuntos(db) {
    if (!db) throw new Error('La base local no está disponible para estimar el respaldo.');
    return new Promise((resolve, reject) => {
      let bytes = 0;
      let cantidad = 0;
      const tx = db.transaction([STORE], 'readonly');
      const request = tx.objectStore(STORE).openCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        const valor = cursor.value || {};
        const tamano = Number(valor.tamano || valor.blob?.size || 0);
        if (Number.isFinite(tamano) && tamano > 0) bytes += tamano;
        cantidad += 1;
        cursor.continue();
      };
      request.onerror = () => reject(request.error || new Error('No se pudo estimar el tamaño de los adjuntos.'));
      tx.oncomplete = () => resolve({ bytes, cantidad });
      tx.onerror = () => reject(tx.error || new Error('Falló la estimación de adjuntos.'));
      tx.onabort = () => reject(tx.error || new Error('Se canceló la estimación de adjuntos.'));
    });
  }

  async function obtenerAdjuntoPorClave(db, clave) {
    if (!db || !clave) throw new Error('No se indicó una referencia de adjunto válida.');
    const adjunto = await new Promise((resolve, reject) => {
      const tx = db.transaction([STORE], 'readonly');
      const request = tx.objectStore(STORE).get(String(clave));
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error || new Error('No se pudo leer el original desde IndexedDB.'));
      tx.onerror = () => reject(tx.error || new Error('Falló la lectura del original desde IndexedDB.'));
    });
    if (!adjunto || !(adjunto.blob instanceof Blob) ||
        adjunto.blob.size !== Number(adjunto.tamano) ||
        !MIME_PERMITIDOS.test(String(adjunto.mimeType || '')) ||
        adjunto.blob.type !== adjunto.mimeType) {
      throw new Error('El original fotográfico referenciado no existe o su metadata está dañada.');
    }
    const huella = await calcularHuellaBlob(adjunto.blob);
    if (huella.toLowerCase() !== String(adjunto.sha256 || '').toLowerCase()) {
      throw new Error('La verificación SHA-256 del original fotográfico falló.');
    }
    return adjunto.blob;
  }

  function eliminarAdjuntosEnTransaccion(tx, idPericia) {
    const store = tx.objectStore(STORE);
    const req = store.index('periciaId').getAllKeys(IDBKeyRange.only(String(idPericia)));
    req.onsuccess = () => (req.result || []).forEach(clave => store.delete(clave));
    return req;
  }

  global.AutoPeritIAAdjuntosLocales = Object.freeze({
    STORE,
    claveAdjunto,
    dataUrlABlob,
    calcularHuellaBlob,
    prepararRegistroParaPersistencia,
    guardarRegistroAtomico,
    reubicarRegistroPreparado,
    hidratarRegistroDesdeAdjuntos,
    hidratarRegistrosDesdeAdjuntos,
    obtenerAdjuntoPorClave,
    estimarTamanoAdjuntos,
    eliminarAdjuntosEnTransaccion
  });
})(window);
