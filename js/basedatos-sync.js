// ==========================================
// 5. INDEXEDDB Y SINCRONIZACIÓN DINÁMICA
// ==========================================
const requestDB = indexedDB.open("PericiasVialesCABA_DB", 1);
requestDB.onupgradeneeded = (e) => {
  db = e.target.result;
  if (!db.objectStoreNames.contains("informes")) {
    db.createObjectStore("informes", { keyPath: "id" });
  }
};
requestDB.onsuccess = (e) => {
  db = e.target.result;
  actualizarContadorBD();
  sincronizarAhora(true);
};

function getEliminadosIds() {
  try {
    const arr = JSON.parse(localStorage.getItem('pericias_caba_eliminados') || '[]');
    return new Set(Array.isArray(arr) ? arr.map(String) : []);
  } catch (_) {
    return new Set();
  }
}

function registrarEliminadoId(id) {
  const set = getEliminadosIds();
  set.add(String(id));
  localStorage.setItem('pericias_caba_eliminados', JSON.stringify(Array.from(set)));
}

function guardarConfigSync() {
  const cfg = {
    sala: document.getElementById('syncSalaInput').value.trim(),
    url: document.getElementById('syncUrlInput').value.trim()
  };
  localStorage.setItem('pericias_caba_sync_cfg', JSON.stringify(cfg));
  actualizarEstadoSyncUI();
  sincronizarAhora(false);
}

function actualizarEstadoSyncUI() {
  let cfg = {};
  try {
    cfg = JSON.parse(localStorage.getItem('pericias_caba_sync_cfg') || '{}');
  } catch (_) {}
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
  let cfg = {};
  try {
    cfg = JSON.parse(localStorage.getItem('pericias_caba_sync_cfg') || '{}');
  } catch (_) {}
  if (!db) return;

  const tx = db.transaction(["informes"], "readonly");
  const locales = await new Promise(resolve => {
    const req = tx.objectStore("informes").getAll();
    req.onsuccess = () => resolve(req.result || []);
  });

  if (!cfg.url || !cfg.sala) {
    if (!silencioso) alert('Configurá una Sala y URL de sincronización o usá Exportar/Importar Respaldo.');
    return;
  }

  try {
    const getResp = await fetch(`${cfg.url}?sala=${encodeURIComponent(cfg.sala)}`);
    let remotos = [];
    if (getResp.ok) {
      const dataRemota = await getResp.json();
      remotos = Array.isArray(dataRemota) ? dataRemota : (dataRemota.informes || []);
    }

    const eliminados = getEliminadosIds();
    const mapaFusion = new Map();
    locales.forEach(item => {
      if (!eliminados.has(String(item.id))) {
        mapaFusion.set(String(item.id), item);
      }
    });

    remotos.forEach(rem => {
      const key = String(rem.id);
      if (eliminados.has(key)) return;
      const loc = mapaFusion.get(key);
      if (!loc) {
        mapaFusion.set(key, { ...rem, estadoSync: 'Sincronizado (PC/Móvil)' });
      } else {
        const tsLoc = loc.actualizadoEn || 0;
        const tsRem = rem.actualizadoEn || 0;
        if (tsRem > tsLoc) {
          mapaFusion.set(key, { ...rem, estadoSync: 'Actualizado desde remoto' });
        }
      }
    });

    const fusionados = Array.from(mapaFusion.values());
    const txW = db.transaction(["informes"], "readwrite");
    const storeW = txW.objectStore("informes");
    fusionados.forEach(item => storeW.put(item));

    await fetch(cfg.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sala: cfg.sala, informes: fusionados })
    });

    actualizarContadorBD();
    renderizarBD();
    if (!silencioso) alert('Sincronización completada.');
  } catch (e) {
    if (!silencioso) alert('No se pudo conectar al endpoint remoto; los datos siguen seguros en tu base local.');
  }
}

function guardarEnBD(silencioso = false) {
  if (!db) return;
  const ahoraTs = Date.now();
  const registro = {
    id: informeActualId || ahoraTs,
    actualizadoEn: ahoraTs,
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
    usarFechaSistema: document.getElementById('usarFechaSistema').checked,
    consigna: document.getElementById('consigna').value,
    lugarHecho: document.getElementById('lugarHecho').value,
    ocularCalzada: document.getElementById('ocularCalzada').value,
    ocularLuz: document.getElementById('ocularLuz').value,
    ocularEscena: document.getElementById('ocularEscena').value,
    ocularDetalle: document.getElementById('ocularDetalle').value,
    vehiculosList: vehiculosList,
    notasExtra: document.getElementById('notasExtra').value,
    textoFinal: document.getElementById('resultadoInforme').innerText,
    fotos: fotosAnexo,
    croquisElementos: elementosCroquis,
    croquisCondicion: document.getElementById('croquisCondicion').value,
    croquisCooperacion: document.getElementById('croquisCooperacion').value,
    croquisFijadoDataUrl: croquisFijadoDataUrl,
    fondoPlanoDataUrl: typeof fondoPlanoDataUrl !== 'undefined' ? fondoPlanoDataUrl : null,
    puntoInteresMapa: puntoInteresMapa
  };
  informeActualId = registro.id;

  const tx = db.transaction(["informes"], "readwrite");
  tx.objectStore("informes").put(registro);
  tx.oncomplete = () => {
    actualizarContadorBD();
    if (!silencioso) alert('Informe guardado en la base local.');
  };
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
    const registros = req.result.sort((a, b) => (b.actualizadoEn || b.id) - (a.actualizadoEn || a.id)).filter(r =>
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
        <div style="display:flex; gap:8px;">
          <button type="button" class="btn-primary" style="padding:6px 12px; font-size:0.82rem; min-width:auto;" onclick="cargarDesdeBD(${r.id})">Abrir</button>
          <button type="button" class="btn-danger" onclick="eliminarDeBD(${r.id})">Eliminar</button>
        </div>
      `;
      lista.appendChild(div);
    });
  };
}

function cargarDesdeBD(id) {
  const tx = db.transaction(["informes"], "readonly");
  const req = tx.objectStore("informes").get(id);
  req.onsuccess = () => {
    const r = req.result;
    if (!r) return;
    informeActualId = r.id;
    document.getElementById('numInforme').value = r.numInforme || '';
    document.getElementById('sumario').value = r.sumario || '';
    document.getElementById('comisaria').value = r.comisaria || '';
    document.getElementById('fiscalia').value = r.fiscalia || 'OESTE';
    document.getElementById('caratula').value = r.caratula || '';
    document.getElementById('horaArribo').value = r.horaArribo || '';
    document.getElementById('usarFechaSistema').checked = r.usarFechaSistema !== false;
    toggleFechaSistema();
    if (r.fechaInformeInput) document.getElementById('fechaInformeInput').value = r.fechaInformeInput;
    document.getElementById('consigna').value = r.consigna || '';
    document.getElementById('lugarHecho').value = r.lugarHecho || '';
    if (r.ocularCalzada) document.getElementById('ocularCalzada').value = r.ocularCalzada;
    if (r.ocularLuz) document.getElementById('ocularLuz').value = r.ocularLuz;
    if (r.ocularEscena) document.getElementById('ocularEscena').value = r.ocularEscena;
    document.getElementById('ocularDetalle').value = r.ocularDetalle || '';
    vehiculosList = r.vehiculosList && r.vehiculosList.length ? r.vehiculosList : [{ tipo: '', marcaModelo: '', dominio: '', posicionFinal: '', danos: '', sistemas: '' }];
    renderizarVehiculos();
    document.getElementById('notasExtra').value = r.notasExtra || '';
    document.getElementById('resultadoInforme').innerText = r.textoFinal || 'Completá los datos por solapas a la izquierda y presioná "Redactar Informe Completo"...';
    textoEditadoManualmente = false;
    notaEditadaManualmente = false;
    fotosAnexo = r.fotos || [];
    elementosCroquis = r.croquisElementos || [];
    elementoSeleccionadoIdx = -1;
    arrastrandoIdx = -1;
    puntoInicioTrazo = null;
    if (r.puntoInteresMapa) {
      puntoInteresMapa = r.puntoInteresMapa;
      if (typeof actualizarEnlaceMapaOficial === 'function') {
        actualizarEnlaceMapaOficial(puntoInteresMapa.lat, puntoInteresMapa.lng);
      }
    }
    document.getElementById('croquisCondicion').value = r.croquisCondicion || 'Escena removida al arribo • Posición constatada en el lugar';
    document.getElementById('croquisCooperacion').value = r.croquisCooperacion || '';
    croquisFijadoDataUrl = r.croquisFijadoDataUrl || null;
    if (typeof aplicarFondoDesdeDataUrl === 'function') {
      aplicarFondoDesdeDataUrl(r.fondoPlanoDataUrl || null);
    }
    sincronizarControlesElementoSeleccionado();
    dibujarCroquis();
    recalcularFojasTotales();
    renderizarGaleria();
    actualizarNotaElevacion(true);
    cambiarTab('editor', document.querySelectorAll('.tab-btn')[0]);
  };
}

function eliminarDeBD(id) {
  if (!confirm('¿Eliminar este informe?')) return;
  registrarEliminadoId(id);
  const tx = db.transaction(["informes"], "readwrite");
  tx.objectStore("informes").delete(id);
  tx.oncomplete = () => {
    renderizarBD();
    actualizarContadorBD();
  };
}

function nuevoInforme() {
  informeActualId = null;
  textoEditadoManualmente = false;
  notaEditadaManualmente = false;
  croquisFijadoDataUrl = null;
  elementosCroquis = [];
  elementoSeleccionadoIdx = -1;
  arrastrandoIdx = -1;
  puntoInicioTrazo = null;
  puntoInteresMapa = {
    lat: -34.6037,
    lng: -58.3816,
    zoom: 17,
    etiqueta: 'Centro CABA',
    callesDetectadas: []
  };
  if (typeof limpiarFondoCroquis === 'function') limpiarFondoCroquis();
  if (typeof actualizarEnlaceMapaOficial === 'function') actualizarEnlaceMapaOficial();

  ['numInforme', 'sumario', 'comisaria', 'horaArribo', 'consigna', 'lugarHecho', 'ocularDetalle', 'notasExtra', 'croquisCooperacion', 'elevDia', 'elevMes', 'buscarCalleMapa'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  document.getElementById('elevAnio').value = '2026';
  document.getElementById('croquisCondicion').value = 'Escena removida al arribo • Posición constatada en el lugar';
  document.getElementById('caratula').value = 'LESIONES CULPOSAS';
  document.getElementById('usarFechaSistema').checked = true;
  toggleFechaSistema();
  vehiculosList = [{
    tipo: '',
    marcaModelo: '',
    dominio: '',
    posicionFinal: '',
    danos: '',
    sistemas: 'Los sistemas de seguridad activa y pasiva evaluados estáticamente se hallaban en condiciones operativas.'
  }];
  renderizarVehiculos();
  document.getElementById('resultadoInforme').innerText = 'Completá los datos por solapas a la izquierda y presioná "Redactar Informe Completo"...';
  fotosAnexo = [];
  sincronizarControlesElementoSeleccionado();
  dibujarCroquis();
  recalcularFojasTotales();
  renderizarGaleria();
  actualizarNotaElevacion(true);
}

async function compartirBackupMovil() {
  if (!db) return;
  const tx = db.transaction(["informes"], "readonly");
  const req = tx.objectStore("informes").getAll();
  req.onsuccess = async () => {
    const jsonStr = JSON.stringify(req.result);
    const fileName = `Backup_Pericias_CABA_${new Date().toISOString().slice(0, 10)}.json`;
    const file = new File([jsonStr], fileName, { type: "application/json" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: 'Backup Pericias CABA',
          text: 'Respaldo de informes periciales para importar en PC.'
        });
        return;
      } catch (e) {}
    }
    const blob = new Blob([jsonStr], { type: "application/json" });
    descargarBlobArchivo(blob, fileName);
  };
}

function importarBackupJSON(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const parsed = JSON.parse(e.target.result);
      const datos = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.informes) ? parsed.informes : null);
      if (!datos) throw new Error('Formato inválido');

      const tx = db.transaction(["informes"], "readwrite");
      const store = tx.objectStore("informes");
      datos.forEach(item => {
        if (item && item.id) {
          store.put({ ...item, estadoSync: item.estadoSync || 'Importado en PC' });
        }
      });
      tx.oncomplete = () => {
        actualizarContadorBD();
        renderizarBD();
        alert(`Se importaron ${datos.length} informes correctamente.`);
      };
    } catch (err) {
      alert('Archivo de respaldo inválido.');
    } finally {
      event.target.value = '';
    }
  };
  reader.readAsText(file);
}
