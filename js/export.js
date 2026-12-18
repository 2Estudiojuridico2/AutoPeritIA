// ==========================================
// 3. FOJAS, ANEXOS, NOTA DE ELEVACIÓN Y DOC/PDF
// ==========================================
function calcularPaginacionFotos() {
  const modo = document.getElementById('fotosPorPagina')?.value || '6';
  const cols = Math.max(2, Math.min(3, parseInt(document.getElementById('columnasFoto')?.value || '2', 10)));
  const campoAlto = document.getElementById('altoFotoMM');
  let altoSolicitado = parseInt(campoAlto?.value || '50', 10);
  if (!Number.isFinite(altoSolicitado)) altoSolicitado = 50;

  // Automático: tres filas de fotografías con epígrafe compacto.
  const porPagina = modo === 'auto'
    ? cols * 3
    : Math.max(cols, Math.min(8, parseInt(modo, 10) || 6));

  const filas = Math.ceil(porPagina / cols);
  const espacioVerticalMM = 205;
  const altoMaximo = Math.max(30, Math.floor(espacioVerticalMM / filas - 14));
  const altoMM = Math.max(30, Math.min(105, altoSolicitado, altoMaximo));
  if (campoAlto) campoAlto.value = String(altoMM);

  const totalPagsAnexo = fotosAnexo.length ? Math.ceil(fotosAnexo.length / porPagina) : 0;
  const info = document.getElementById('paginasAnexoInfo');
  if (info) info.value = `${totalPagsAnexo} hoja(s) (${porPagina} fotos/hoja)`;
  return { porPagina, cols, altoMM, totalPagsAnexo };
}

function recalcularLayoutFotos() {
  calcularPaginacionFotos();
  recalcularFojasTotales();
}

function obtenerTextoInformeParaExportar() {
  if (typeof obtenerTextoInformePlano === 'function') return obtenerTextoInformePlano();
  return document.getElementById('resultadoInforme')?.innerText || '';
}

function recalcularFojasTotales() {
  const texto = obtenerTextoInformeParaExportar();
  const lineasEstimadas = texto.split('\n').reduce((acc, linea) => acc + Math.max(1, Math.ceil(linea.length / 72)), 0);

  // Solo se computan los anexos seleccionados para la elevación e impresión conjunta.
  const paginasInforme = texto.startsWith('Completá los datos')
    ? 1
    : Math.max(1, Math.ceil((lineasEstimadas + 8) / 25));
  const { totalPagsAnexo } = calcularPaginacionFotos();
  const opciones = obtenerSeleccionDocumentalElevacion();
  const paginasFotosSeleccionadas = opciones.fotos ? totalPagsAnexo : 0;
  const hayCroquis = Boolean(croquisFijadoDataUrl || (Array.isArray(elementosCroquis) && elementosCroquis.length > 0));
  const paginasCroquisSeleccionadas = opciones.croquis && hayCroquis ? 1 : 0;

  // Anverso y reverso son caras de una misma foja física.
  const totalCarasImpresas = paginasInforme + paginasFotosSeleccionadas + paginasCroquisSeleccionadas;
  const totalFojasFisicas = Math.max(1, Math.ceil(totalCarasImpresas / 2));

  const campoFojas = document.getElementById('cantFojas');
  if (campoFojas) campoFojas.value = String(totalFojasFisicas);
  actualizarNotaElevacion();
}

function numeroALetrasFojas(n) {
  const map = {1:"UNA (01)", 2:"DOS (02)", 3:"TRES (03)", 4:"CUATRO (04)", 5:"CINCO (05)", 6:"SEIS (06)", 7:"SIETE (07)", 8:"OCHO (08)", 9:"NUEVE (09)", 10:"DIEZ (10)", 11:"ONCE (11)", 12:"DOCE (12)"};
  return map[n] || `${n} (${n < 10 ? '0'+n : n})`;
}

function actualizarNotaElevacion() {
  actualizarDisponibilidadOpcionesElevacion();

  const num = document.getElementById('numInforme').value || '[XXXX]';
  const sum = document.getElementById('sumario').value || '[XXXXXX]';
  const cv = document.getElementById('comisaria').value || '[XX]';
  const fisc = document.getElementById('fiscalia').value || 'OESTE';
  const carat = document.getElementById('caratula').value || 'LESIONES CULPOSAS';
  const fojas = parseInt(document.getElementById('cantFojas').value || '2', 10);
  const resumenLineas = (document.getElementById('elevacionResumenVehiculos').value || '').trim();

  const dia = document.getElementById('elevDia').value.trim() || '____';
  const mes = document.getElementById('elevMes').value.trim() || '____________';
  const anio = document.getElementById('elevAnio').value.trim() || '2026';

  const seleccion = obtenerSeleccionDocumentalElevacion();
  const documentacion = ['[✓] Informe Técnico'];
  if (seleccion.fotos) documentacion.push('[✓] Anexo I — Registro fotográfico (' + fotosAnexo.length + ' fotografías)');
  if (seleccion.croquis) documentacion.push('[✓] Anexo II — Croquis ilustrativo');
  if (seleccion.otros) {
    const detalleOtros = document.getElementById('elevacionOtrosDetalle')?.value.trim();
    documentacion.push('[✓] ' + (detalleOtros || 'Otra documentación complementaria (se adjunta por separado)'));
  }

  const nota = `Sección Investigación Científica Vial
Informe Técnico Nº ${num}/2026

Ciudad Autónoma de Buenos Aires, ${dia} de ${mes} de ${anio}.

A la Fiscalía Flagrancia ${fisc}
S................/................D.

Tengo el agrado de dirigirme a Ud., en relación al Sumario N° ${sum}/2026, instruidas por la CV ${cv}, caratulado ${carat}, con el fin de remitir el trabajo realizado por el Oficial Mayor, Legajo Nº 11500, Lionel Nicolás ZURITA, numerario de esta Sección Investigación Científica Vial,

${resumenLineas}

Documentación que se eleva:
${documentacion.join('\n')}

En tal sentido se adjunta un Informe Técnico, el cual consta de ${numeroALetrasFojas(fojas)} fojas útiles. Sin otro particular, saludo a Ud. muy atte.-`;

  document.getElementById('vistaNotaElevacion').innerText = nota;
}
function cargarFotos(event, sectorTomaForzado = null) {
  const files = Array.from(event?.target?.files || []).filter(file =>
    file && /^image\/(jpeg|png|webp)$/i.test(file.type || '')
  );
  const sectorToma = sectorTomaForzado === null
    ? obtenerSectorTomaFotografica()
    : String(sectorTomaForzado || '').trim();
  const vehiculoId = obtenerVehiculoActivoParaProximasTomas();
  fotosPendientesProcesamiento += files.length;
  actualizarEstadoColaFotos();

  files.forEach(file => {
    let finalizado = false;
    const finalizar = () => {
      if (finalizado) return;
      finalizado = true;
      fotosPendientesProcesamiento = Math.max(0, fotosPendientesProcesamiento - 1);
      actualizarEstadoColaFotos();
    };
    const procesarImagen = async () => {
      let objectUrl = null;
      try {
        let imagen;
        if (typeof createImageBitmap === 'function') imagen = await createImageBitmap(file);
        else {
          objectUrl = URL.createObjectURL(file);
          imagen = await new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => reject(new Error('No se pudo decodificar la fotografía.'));
            img.src = objectUrl;
          });
        }
        const maxW = 1600;
        const escala = imagen.width > maxW ? maxW / imagen.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(imagen.width * escala));
        canvas.height = Math.max(1, Math.round(imagen.height * escala));
        const contexto = canvas.getContext('2d');
        if (!contexto) throw new Error('No se pudo preparar la copia optimizada.');
        contexto.drawImage(imagen, 0, 0, canvas.width, canvas.height);
        if (typeof imagen.close === 'function') imagen.close();
        const blobOptimizado = await new Promise((resolve, reject) => {
          canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('No se pudo comprimir la fotografía.')), 'image/jpeg', 0.82);
        });
        const dataUrlOptimizada = await convertirBlobFotoADataURL(blobOptimizado);
        fotosAnexo.push({
          id: (window.crypto?.randomUUID?.() || (Date.now() + '-' + Math.random())),
          dataUrl: dataUrlOptimizada,
          nombreOriginal: String(file.name || 'fotografia'),
          tipoOriginal: String(file.type || ''),
          tamanoOriginal: Number(file.size || 0),
          fechaCapturaArchivo: Number(file.lastModified || Date.now()),
          origenCaptura: 'archivo-dispositivo',
          sectorToma,
          vehiculoId,
          epigrafe: construirEpigrafeFoto(sectorToma)
        });
        recalcularFojasTotales();
        renderizarGaleria();
        const estado = document.getElementById('estadoCapturaCamara');
        if (estado) estado.textContent = 'Copia optimizada incorporada. El archivo original no se modifica; conservá el original en el dispositivo.';
      } catch (error) {
        console.error('No se pudo procesar la fotografía:', error);
        const estado = document.getElementById('estadoCapturaCamara');
        if (estado) estado.textContent = 'No se pudo procesar la fotografía. El archivo fuente no fue modificado; intentá incorporarlo nuevamente.';
      } finally {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        finalizar();
      }
    };
    procesarImagen();
  });
  if (files.length === 0) {
    const estado = document.getElementById('estadoCapturaCamara');
    if (estado && event?.target?.files?.length) estado.textContent = 'Formato no admitido. Utilizá JPEG, PNG o WebP.';
  }
}

// Cámara desplegable para captura directa desde dispositivos móviles.
let flujoCamaraFotografica = null;
function obtenerVehiculoActivoParaProximasTomas() {
  const selector = document.getElementById('vehiculoActivoFotografico');
  const vehiculoId = String(selector?.value || '');
  return vehiculosList.some(vehiculo => String(vehiculo.vehiculoId || '') === vehiculoId)
    ? vehiculoId
    : '';
}

function actualizarSelectorVehiculoToma() {
  const selector = document.getElementById('vehiculoActivoFotografico');
  if (!selector) return;

  const seleccionAnterior = String(selector.value || '');
  const opciones = [
    '<option value="">Sin vehículo asociado</option>',
    ...vehiculosList.map((vehiculo, indice) => {
      const id = String(vehiculo.vehiculoId || '');
      return '<option value="' + escapeAttr(id) + '">' +
        escapeHTML(construirEtiquetaVehiculoFoto(vehiculo, indice)) +
        '</option>';
    })
  ];

  selector.innerHTML = opciones.join('');
  selector.value = vehiculosList.some(vehiculo =>
    String(vehiculo.vehiculoId || '') === seleccionAnterior
  ) ? seleccionAnterior : '';
}

function obtenerSectorTomaFotografica() {
  const selector = document.getElementById('sectorTomaFotografica');
  if (!selector) return '';

  if (selector.value === '__otro__') {
    return document.getElementById('detalleSectorToma')?.value.trim() || 'Otro';
  }
  return selector.value.trim();
}

function construirEpigrafeFoto(sectorToma = '') {
  const epigrafeBase = 'Vista ilustrativa del relevamiento pericial.';
  return sectorToma
    ? epigrafeBase + ' Punto de toma: ' + sectorToma + '.'
    : epigrafeBase;
}

let colaProcesamientoFotos = Promise.resolve();
let fotosPendientesProcesamiento = 0;
let secuenciaCapturaFotos = 0;

function convertirBlobFotoADataURL(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || new Error('No se pudo leer la fotografía procesada.'));
    reader.readAsDataURL(blob);
  });
}

function actualizarEstadoColaFotos() {
  const estado = document.getElementById('estadoCapturaCamara');
  if (estado) {
    estado.textContent = fotosPendientesProcesamiento > 0
      ? `${fotosPendientesProcesamiento} foto(s) en procesamiento; ${fotosAnexo.length} lista(s) en el Anexo I. Podés seguir tomando fotografías.`
      : `${fotosAnexo.length} fotografía(s) listas. Cámara disponible para la siguiente toma.`;
  }
  const resumenFotos = document.getElementById('estadoFotosTrabajo');
  const puntoFotos = document.getElementById('estadoFotosDot');
  if (resumenFotos) {
    resumenFotos.textContent = fotosPendientesProcesamiento > 0
      ? `Procesando ${fotosPendientesProcesamiento} · ${fotosAnexo.length} listas`
      : `${fotosAnexo.length} listas · sin pendientes`;
  }
  if (puntoFotos) {
    puntoFotos.className = 'estado-trabajo-dot ' +
      (fotosPendientesProcesamiento > 0 ? 'is-warn' : 'is-ok');
  }

  // Evita guardar o exportar mientras existan capturas todavía no incorporadas.
  const accionesDependientesDeFotos = /guardarEnBD|descargarWordSoloAnexo|imprimirPDFCompleto|imprimirAnexoFotosSolo/;
  document.querySelectorAll('button[onclick]').forEach(boton => {
    if (!accionesDependientesDeFotos.test(boton.getAttribute('onclick') || '')) return;

    if (fotosPendientesProcesamiento > 0) {
      if (boton.dataset.bloqueadoPorColaFotos !== 'true') {
        boton.dataset.disabledAntesDeColaFotos = String(boton.disabled);
        boton.dataset.bloqueadoPorColaFotos = 'true';
      }
      boton.disabled = true;
      boton.title = 'Esperá a que termine el procesamiento de las fotografías.';
    } else if (boton.dataset.bloqueadoPorColaFotos === 'true') {
      boton.disabled = boton.dataset.disabledAntesDeColaFotos === 'true';
      delete boton.dataset.disabledAntesDeColaFotos;
      delete boton.dataset.bloqueadoPorColaFotos;
      boton.removeAttribute('title');
    }
  });
}

function encolarProcesamientoFoto(
  canvas,
  sectorToma = obtenerSectorTomaFotografica(),
  vehiculoId = obtenerVehiculoActivoParaProximasTomas()
) {
  const numeroCaptura = ++secuenciaCapturaFotos;
  fotosPendientesProcesamiento += 1;
  actualizarEstadoColaFotos();

  // La cámara nativa es la vía principal. Esta cámara integrada queda como compatibilidad y solo genera copia optimizada.
  const canvasVista = document.createElement('canvas');
  const escalaVista = canvas.width > 1600 ? 1600 / canvas.width : 1;
  canvasVista.width = Math.max(1, Math.round(canvas.width * escalaVista));
  canvasVista.height = Math.max(1, Math.round(canvas.height * escalaVista));
  const contextoVista = canvasVista.getContext('2d');
  if (!contextoVista) throw new Error('No se pudo preparar la copia optimizada.');
  contextoVista.drawImage(canvas, 0, 0, canvasVista.width, canvasVista.height);
  const blobVistaPendiente = new Promise(resolve => {
    if (typeof canvasVista.toBlob !== 'function') {
      resolve({ dataUrl: canvasVista.toDataURL('image/jpeg', 0.82) });
      return;
    }
    canvasVista.toBlob(blob => resolve({ blob }), 'image/jpeg', 0.82);
  });

  // La cola serializa la conversión final y conserva el orden exacto de las tomas.
  colaProcesamientoFotos = colaProcesamientoFotos.then(async () => {
    try {
      const resultadoVista = await blobVistaPendiente;
      const dataUrl = resultadoVista.dataUrl || (resultadoVista.blob
        ? await convertirBlobFotoADataURL(resultadoVista.blob)
        : null);
      if (!dataUrl) throw new Error('El navegador no pudo preparar la copia optimizada.');
      fotosAnexo.push({
        id: Date.now() + Math.random(),
        dataUrl,
        origenCaptura: 'camara-integrada',
        sectorToma,
        vehiculoId,
        epigrafe: construirEpigrafeFoto(sectorToma)
      });

      recalcularFojasTotales();
      renderizarGaleria();
    } catch (error) {
      console.error('No se pudo procesar la captura fotográfica ' + numeroCaptura + ':', error);
      const estado = document.getElementById('estadoCapturaCamara');
      if (estado) estado.textContent = `No se pudo procesar la toma ${numeroCaptura}. La cámara sigue disponible; repetí esa fotografía.`;
    } finally {
      fotosPendientesProcesamiento = Math.max(0, fotosPendientesProcesamiento - 1);
      actualizarEstadoColaFotos();
    }
  });

  return colaProcesamientoFotos;
}

function inicializarCamaraFotografica() {
  const tab = document.getElementById('tab-anexo');
  const encabezado = tab?.querySelector('h2');
  if (!tab || !encabezado || document.getElementById('panelCamaraFotografica')) return;

  const panel = document.createElement('section');
  panel.id = 'panelCamaraFotografica';
  panel.style.cssText = 'margin:10px 0 14px;padding:12px;border:1px solid var(--border);border-radius:9px;background:#172033;';
  panel.innerHTML = `
    <div style="margin-bottom:12px;">
      <label for="sectorTomaFotografica" style="display:block;margin-bottom:5px;font-weight:700;">Punto / sector activo para las próximas tomas</label>
      <select id="sectorTomaFotografica" style="width:100%;max-width:440px;padding:9px;background:#0f172a;color:#f8fafc;border:1px solid var(--border);border-radius:6px;">
        <option value="Lugar del relevamiento" selected>Lugar del relevamiento</option>
        <option value="Frente">Frente</option>
        <option value="Posterior">Posterior</option>
        <option value="Lateral derecho">Lateral derecho</option>
        <option value="Lateral izquierdo">Lateral izquierdo</option>
        <option value="Panorámica">Panorámica</option>
        <option value="Vista general">Vista general</option>
        <option value="Varios">Varios</option>
        <option value="Calzada">Calzada</option>
        <option value="Vereda">Vereda</option>
        <option value="Intersección">Intersección</option>
        <option value="Zona de impacto">Zona de impacto</option>
        <option value="Posición final">Posición final</option>
        <option value="Entorno / perímetro">Entorno / perímetro</option>
        <option value="Sector del vehículo">Sector del vehículo</option>
        <option value="__otro__">Otro (especificar)</option>
      </select>
      <input type="text" id="detalleSectorToma" placeholder="Especificar punto o sector" hidden
        style="display:none;width:100%;max-width:440px;margin-top:7px;padding:9px;background:#0f172a;color:#f8fafc;border:1px solid var(--border);border-radius:6px;">
      <small id="resumenSectorToma" aria-live="polite" style="display:block;margin-top:6px;color:var(--muted);">Se aplicará «Lugar del relevamiento» hasta que cambies el sector. Las tomas anteriores no se modifican.</small>
    </div>
    <div style="margin-bottom:12px;">
      <label for="vehiculoActivoFotografico" style="display:block;margin-bottom:5px;font-weight:700;">Vehículo activo para las próximas tomas</label>
      <select id="vehiculoActivoFotografico" style="width:100%;max-width:440px;padding:9px;background:#0f172a;color:#f8fafc;border:1px solid var(--border);border-radius:6px;">
        <option value="">Sin vehículo asociado</option>
      </select>
      <small style="display:block;margin-top:6px;color:var(--muted);">Las próximas fotos de cámara y archivos quedarán asociadas a este vehículo. Podés corregir cada placa individualmente en la galería.</small>
    </div>
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
      <button type="button" id="btnAbrirCamara" class="btn-primary" style="min-width:0;">📷 Abrir cámara nativa del equipo</button>
      <small style="color:var(--muted);">Abre la cámara del dispositivo cuando el navegador lo permite. La conservación del original depende del sistema y sus ajustes.</small>
    </div>
    <div id="visorCamaraFotografica" hidden style="margin-top:12px;">
      <video id="videoCamaraFotografica" autoplay muted playsinline
        style="display:block;width:100%;max-height:55vh;object-fit:contain;background:#000;border-radius:8px;"></video>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:9px;">
        <button type="button" id="btnCapturarFoto" class="btn-success" style="min-width:0;">● Tomar fotografía</button>
        <button type="button" id="btnCerrarCamara" class="btn-warning" style="min-width:0;">Cerrar cámara</button>
      </div>
      <p id="estadoCapturaCamara" aria-live="polite" style="font-size:.85rem;color:var(--muted);margin:8px 0 0;">Cámara lista. Podés realizar varias tomas consecutivas.</p>
    </div>
    <div id="alternativaCamaraFotografica" hidden style="margin-top:10px;">
      <p id="estadoCamaraFotografica" style="font-size:.85rem;color:var(--muted);margin:0 0 8px;"></p>
      <button type="button" id="btnCamaraNativa" class="btn-primary" style="min-width:0;">📸 Usar cámara nativa del teléfono</button>
      <input type="file" id="inputCamaraNativa" accept="image/*" capture="environment" hidden>
    </div>
  `;

  encabezado.insertAdjacentElement('afterend', panel);
  if (typeof asegurarIdentificadoresVehiculos === 'function') asegurarIdentificadoresVehiculos();
  actualizarSelectorVehiculoToma();
  const selectorSector = document.getElementById('sectorTomaFotografica');
  const detalleSector = document.getElementById('detalleSectorToma');
  const resumenSector = document.getElementById('resumenSectorToma');
  const actualizarSectorVisible = () => {
    const esOtro = selectorSector.value === '__otro__';
    detalleSector.hidden = !esOtro;
    detalleSector.style.display = esOtro ? 'block' : 'none';
    const sectorActual = obtenerSectorTomaFotografica();
    resumenSector.textContent = 'Sector activo: «' + sectorActual + '». Se aplicará a las próximas tomas; las anteriores conservan su referencia.';
  };
  selectorSector.addEventListener('change', actualizarSectorVisible);
  detalleSector.addEventListener('input', actualizarSectorVisible);
  actualizarSectorVisible();

  document.getElementById('btnAbrirCamara').addEventListener('click', () => {
    document.getElementById('inputCamaraNativa')?.click();
  });
  document.getElementById('btnCapturarFoto').addEventListener('click', capturarFotoDesdeCamara);
  document.getElementById('btnCerrarCamara').addEventListener('click', cerrarCamaraFotografica);
  document.getElementById('btnCamaraNativa').addEventListener('click', () => {
    document.getElementById('inputCamaraNativa')?.click();
  });
  document.getElementById('inputCamaraNativa').addEventListener('change', event => {
    const archivo = event.target.files?.[0];
    if (archivo) cargarFotos({ target: { files: [archivo] } });
    event.target.value = '';
  });
}

async function abrirCamaraFotografica() {
  const visor = document.getElementById('visorCamaraFotografica');
  const alternativa = document.getElementById('alternativaCamaraFotografica');
  const estado = document.getElementById('estadoCamaraFotografica');
  const video = document.getElementById('videoCamaraFotografica');
  if (!visor || !video) return;

  if (!navigator.mediaDevices?.getUserMedia) {
    alternativa.hidden = false;
    estado.textContent = 'Este navegador no permite abrir la cámara en directo. Podés usar la cámara nativa del teléfono.';
    return;
  }

  try {
    cerrarCamaraFotografica();
    flujoCamaraFotografica = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' } }
    });
    video.srcObject = flujoCamaraFotografica;
    visor.hidden = false;
    alternativa.hidden = true;
    await video.play();
  } catch (error) {
    cerrarCamaraFotografica();
    alternativa.hidden = false;
    estado.textContent = 'No se pudo abrir la cámara (' + (error?.name || 'permiso o dispositivo no disponible') + '). También podés tomar la fotografía con la cámara nativa.';
  }
}

function cerrarCamaraFotografica() {
  if (flujoCamaraFotografica) {
    flujoCamaraFotografica.getTracks().forEach(track => track.stop());
    flujoCamaraFotografica = null;
  }
  const video = document.getElementById('videoCamaraFotografica');
  if (video) video.srcObject = null;
  const visor = document.getElementById('visorCamaraFotografica');
  if (visor) visor.hidden = true;
}

function capturarFotoDesdeCamara() {
  const video = document.getElementById('videoCamaraFotografica');
  if (!video || !video.videoWidth || !video.videoHeight) {
    alert('La cámara todavía no está lista. Esperá un instante e intentá nuevamente.');
    return;
  }

  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    alert('No se pudo preparar la fotografía.');
    return;
  }
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  encolarProcesamientoFoto(canvas);
}

function construirEtiquetaVehiculoFoto(vehiculo, indice) {
  const descripcion = [vehiculo.tipo, vehiculo.marcaModelo].filter(Boolean).join(' ');
  const dominio = vehiculo.dominio ? ' · Dominio ' + vehiculo.dominio : '';
  return 'VEHÍCULO ' + (indice + 1) + (descripcion ? ' — ' + descripcion : '') + dominio;
}

function actualizarEtiquetasVehiculosEnGaleria() {
  document.querySelectorAll('#galeriaFotos select[data-vehiculo-asociado="true"]').forEach(selector => {
    Array.from(selector.options).forEach(opcion => {
      const id = opcion.getAttribute('data-vehiculo-id');
      if (!id) return;
      const indice = vehiculosList.findIndex(vehiculo => String(vehiculo.vehiculoId) === id);
      if (indice >= 0) opcion.textContent = construirEtiquetaVehiculoFoto(vehiculosList[indice], indice);
    });
  });
}

function obtenerEtiquetaVehiculoAsociado(foto) {
  const indice = vehiculosList.findIndex(vehiculo =>
    String(vehiculo.vehiculoId || '') === String(foto.vehiculoId || '')
  );
  return indice >= 0 ? construirEtiquetaVehiculoFoto(vehiculosList[indice], indice) : '';
}

function renderizarGaleria() {
  document.getElementById('fotoCount').textContent = fotosAnexo.length;
  const galeria = document.getElementById('galeriaFotos');
  galeria.innerHTML = '';
  const sectoresDisponibles = [
    'Lugar del relevamiento',
    'Frente',
    'Posterior',
    'Lateral derecho',
    'Lateral izquierdo',
    'Panorámica',
    'Vista general',
    'Varios',
    'Calzada',
    'Vereda',
    'Intersección',
    'Zona de impacto',
    'Posición final',
    'Entorno / perímetro',
    'Sector del vehículo'
  ];

  fotosAnexo.forEach((foto, idx) => {
    const div = document.createElement('div');
    div.className = 'photo-item';
    const sectorActual = String(foto.sectorToma || '');
    const sectoresFoto = sectoresDisponibles.slice();
    // Conserva y muestra cualquier clasificación personalizada ya existente.
    if (sectorActual && !sectoresFoto.includes(sectorActual)) sectoresFoto.push(sectorActual);
    const opcionesSector = [
      `<option value="" ${sectorActual ? '' : 'selected'}>Sin clasificar</option>`,
      ...sectoresFoto.map(sector =>
        `<option value="${escapeAttr(sector)}" ${sector === sectorActual ? 'selected' : ''}>${escapeHTML(sector)}</option>`
      )
    ].join('');
    const vehiculoActualId = String(foto.vehiculoId || '');
    const existeVehiculoActual = vehiculosList.some(vehiculo =>
      String(vehiculo.vehiculoId || '') === vehiculoActualId
    );
    const opcionesVehiculo = [
      `<option value="" ${vehiculoActualId ? '' : 'selected'}>Sin vehículo asociado</option>`,
      ...vehiculosList.map((vehiculo, indiceVehiculo) => {
        const id = String(vehiculo.vehiculoId || '');
        return `<option value="${escapeAttr(id)}" data-vehiculo-id="${escapeAttr(id)}" ${id === vehiculoActualId ? 'selected' : ''}>${escapeHTML(construirEtiquetaVehiculoFoto(vehiculo, indiceVehiculo))}</option>`;
      })
    ];
    if (vehiculoActualId && !existeVehiculoActual) {
      opcionesVehiculo.push(`<option value="${escapeAttr(vehiculoActualId)}" selected>Referencia no disponible</option>`);
    }

    div.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <strong style="font-size:0.85rem; color:var(--accent);">PLACA N° ${idx + 1}</strong>
        <button type="button" class="btn-danger" onclick="eliminarFoto(${idx})">✕</button>
      </div>
      <img src="${foto.dataUrl}">
      <label for="clasificacionFoto-${idx}" style="display:block;margin:7px 0 4px;font-size:0.8rem;font-weight:700;">Vista / sector de toma</label>
      <select id="clasificacionFoto-${idx}" onchange="actualizarSectorTomaFoto(${idx}, this.value)" style="width:100%;margin-bottom:7px;padding:8px;">
        ${opcionesSector}
      </select>
      <label for="vehiculoFoto-${idx}" style="display:block;margin:7px 0 4px;font-size:0.8rem;font-weight:700;">Vehículo asociado</label>
      <select id="vehiculoFoto-${idx}" data-vehiculo-asociado="true" onchange="actualizarVehiculoAsociadoFoto(${idx}, this.value)" style="width:100%;margin-bottom:7px;padding:8px;">
        ${opcionesVehiculo.join('')}
      </select>
      <input type="text" value="${escapeAttr(foto.epigrafe)}" aria-label="Epígrafe de la placa ${idx + 1}" onchange="actualizarEpigrafe(${idx}, this.value)">
    `;
    galeria.appendChild(div);
  });
  // Mantiene el resumen superior actualizado también al recuperar una pericia guardada.
  actualizarEstadoColaFotos();
}

function actualizarSectorTomaFoto(idx, val) {
  const foto = fotosAnexo[idx];
  if (!foto) return;

  const epigrafeAutomaticoAnterior = construirEpigrafeFoto(foto.sectorToma || '');
  const epigrafeSinEdicionManual = !foto.epigrafe || foto.epigrafe === epigrafeAutomaticoAnterior;

  foto.sectorToma = String(val || '').trim();
  // Actualiza el texto generado automáticamente, pero nunca pisa un epígrafe editado.
  if (epigrafeSinEdicionManual) {
    foto.epigrafe = construirEpigrafeFoto(foto.sectorToma);
  }
  renderizarGaleria();
}

function actualizarVehiculoAsociadoFoto(idx, vehiculoId) {
  if (!fotosAnexo[idx]) return;
  fotosAnexo[idx].vehiculoId = String(vehiculoId || '');
}

function actualizarEpigrafe(idx, val) {
  if (fotosAnexo[idx]) fotosAnexo[idx].epigrafe = val;
}
function eliminarFoto(idx) {
  fotosAnexo.splice(idx, 1);
  recalcularFojasTotales();
  renderizarGaleria();
}

function escapeHTML(str) {
  return String(str || '').replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function generarHeaderHTML() {
  const tpls = getTemplates();
  return escapeHTML(tpls.encabezado).split('\n').map((l, i, arr) =>
    i === arr.length - 1 ? `<i>${l}</i>` : `<b>${l}</b>`
  ).join('<br>');
}

function construirHTMLCuerpoInforme(textoInforme) {
  const texto = typeof textoInforme === 'string'
    ? textoInforme
    : obtenerTextoInformeParaExportar();
  const tpls = getTemplates();
  const headerHTML = generarHeaderHTML();
  const firmaHTML = escapeHTML(tpls.firma).split('\n').map((l, i) => i === 0 ? `<b>${l}</b>` : l).join('<br>');

  let html = `<div style="text-align:center; font-size:12pt; line-height:1.5; margin-bottom:14pt;">${headerHTML}</div>`;

  texto.split('\n').forEach(linea => {
    const l = linea.trim();
    if (!l) return;

    const esNumInforme = l.startsWith('Informe Técnico Vial preliminar Nro.') || l.startsWith('INFORME TÉCNICO');
    const esReferenciaSrio = l.startsWith('Ref. Srio.');
    const esLugarFecha = l.startsWith('Ciudad Autónoma de Buenos Aires,');
    const esDestinatario = l === 'Sr. jefe' || l === 'División ingeniería Vial' ||
      l === 'Ciudad Autónoma de Buenos Aires' || l === 'S/D' ||
      l.startsWith('AL SEÑOR JEFE') || l.startsWith('S...');
    const tituloNormalizado = l
      .replace(/^#{1,6}\s*/, '')
      .replace(/^\*\*(.*)\*\*$/, '$1')
      .replace(/:\s*$/, '')
      .trim()
      .toLocaleUpperCase('es-AR');
    const titulosPrincipales = new Set([
      'OBJETOS DE LA INSPECCIÓN',
      'ELEMENTOS OFRECIDOS PARA ESTUDIO',
      'DILIGENCIAS PRACTICADAS',
      'CONCLUSIÓN'
    ]);
    const esTitulo = titulosPrincipales.has(tituloNormalizado);
    const esSubtitulo = /^(RELEVAMIENTO DEL ESCENARIO|INSPECCIÓN TÉCNICA DE LOS VEHÍCULOS|INSPECCION TÉCNICA DE LOS VEHÍCULOS|DAÑOS ESTRUCTURALES Y VESTIGIOS|SISTEMAS DE SEGURIDAD|ESTADO MECÁNICO|POSICIÓN FINAL Y ORIENTACIÓN)/i.test(tituloNormalizado);
    const identificacionVehiculo = l.match(/^((?:[a-z]\)\s*)?(?:•\s*)?)(VEHÍCULO\s+\d+\s*[—–-]\s*IDENTIFICACIÓN)\s*:\s*(.*)$/i);
    const apartadoVehiculo = l.match(/^(?:[b-d]\)\s*)?(Posición final y orientación|Daños estructurales y vestigios constatados|Sistemas de seguridad\s*\/\s*estado mecánico)\s*:\s*(.*)$/i);
    const apartadoEscenario = l.match(/^(Ubicación del relevamiento|Características y condiciones de la calzada|Iluminación|Estado de preservación de la escena|Observaciones y vestigios)\s*:\s*(.*)$/i);
    const esItemVehiculo = Boolean(identificacionVehiculo) || l.startsWith('•') || l.startsWith('VEHÍCULO') || l.startsWith('LUGAR DEL RELEVAMIENTO');

    if (esNumInforme) {
      html += `<p style="text-align:right; font-weight:normal; text-indent:0; margin:0; line-height:1.1;">${escapeHTML(l)}</p>`;
    } else if (esReferenciaSrio) {
      html += `<p style="text-align:right; font-weight:bold; text-decoration:underline; text-indent:0; margin:0; line-height:1.1;">${escapeHTML(l)}</p>`;
    } else if (esLugarFecha) {
      html += `<p style="text-align:right; text-indent:0; margin-bottom:16pt;">${escapeHTML(l)}</p>`;
    } else if (esDestinatario) {
      html += `<p style="text-align:left; font-weight:normal; text-indent:0; margin:0 0 2pt; line-height:1.15;">${escapeHTML(l)}</p>`;
    } else if (esTitulo) {
      html += `<p style="text-align:left; font-weight:bold; text-indent:0; margin-top:12pt; margin-bottom:6pt; text-transform:uppercase;">${escapeHTML(l)}</p>`;
    } else if (esSubtitulo) {
      html += `<p style="text-align:left; font-weight:bold; text-decoration:underline; text-indent:0; margin-top:8pt; margin-bottom:4pt;">${escapeHTML(l)}</p>`;
    } else if (identificacionVehiculo) {
      html += `<p style="text-align:justify; text-indent:0; margin-left:18pt; margin-bottom:6pt; line-height:1.5;">${escapeHTML(identificacionVehiculo[1])}<b>${escapeHTML(identificacionVehiculo[2])}:</b> ${escapeHTML(identificacionVehiculo[3])}</p>`;
    } else if (apartadoVehiculo) {
      html += `<p style="text-align:justify; text-indent:0; margin-left:18pt; margin-bottom:5pt; line-height:1.5;"><b>${escapeHTML(apartadoVehiculo[1])}:</b> ${escapeHTML(apartadoVehiculo[2])}</p>`;
    } else if (apartadoEscenario) {
      html += `<p style="text-align:justify; text-indent:0; margin-left:12pt; margin-bottom:5pt; line-height:1.5;"><b>${escapeHTML(apartadoEscenario[1])}:</b> ${escapeHTML(apartadoEscenario[2])}</p>`;
    } else if (esItemVehiculo) {
      html += `<p style="text-align:justify; text-indent:0; margin-left:18pt; margin-bottom:6pt; line-height:1.5;">${escapeHTML(l)}</p>`;
    } else {
      html += `<p style="text-align:justify; text-indent:1.25cm; margin-bottom:8pt; line-height:1.5;">${escapeHTML(l)}</p>`;
    }
  });

  html += `<div style="text-align:right; font-size:12pt; line-height:1.5; margin-top:20pt;">${firmaHTML}</div>`;
  return html;
}

function construirHTMLAnexoFotos(usarRutasMHTML) {
  const tpls = getTemplates();
  const headerHTML = generarHeaderHTML();
  const firmaHTML = escapeHTML(tpls.firma).split('\n').map((linea, indice) => indice === 0 ? '<b>' + linea + '</b>' : linea).join('<br>');
  const { porPagina, cols, altoMM } = calcularPaginacionFotos();
  const numInf = document.getElementById('numInforme').value || '[XXXX]';
  const sumInf = document.getElementById('sumario').value || 'N/A';
  let htmlAnexo = '';

  for (let p = 0; p < fotosAnexo.length; p += porPagina) {
    const grupo = fotosAnexo.slice(p, p + porPagina);
    const salto = (usarRutasMHTML && p === 0) ? 'auto' : 'always';
    htmlAnexo += '<div class="anexo-fotos-pagina" style="page-break-before:' + salto + ';break-before:' + (salto === 'auto' ? 'auto' : 'page') + ';page-break-inside:avoid;break-inside:avoid;width:100%;">';
    htmlAnexo += '<div class="anexo-fotos-encabezado">' + headerHTML + '</div>';
    htmlAnexo += '<p class="anexo-fotos-titulo">ANEXO I — REGISTRO FOTOGRÁFICO</p>';
    htmlAnexo += '<p class="anexo-fotos-referencia">Informe Técnico N° ' + escapeHTML(numInf) + ' · Sumario N° ' + escapeHTML(sumInf) + '</p>';

    // Cada fila usa una tabla independiente: permite variar anchos y alturas
    // sin perder compatibilidad con Word ni alterar el orden correlativo.
    for (let r = 0; r < grupo.length; r += cols) {
      const fila = grupo.slice(r, r + cols);
      const fase = Math.floor(r / cols) % 3;
      let proporciones;
      let alturas;

      if (fila.length === 1) {
        proporciones = [100];
        alturas = [1.18];
      } else if (cols === 2) {
        proporciones = fase % 2 === 0 ? [62, 38] : [38, 62];
        alturas = fase % 2 === 0 ? [1.08, 0.84] : [0.84, 1.08];
      } else if (fila.length === 2) {
        proporciones = fase % 2 === 0 ? [60, 40] : [40, 60];
        alturas = fase % 2 === 0 ? [1.05, 0.86] : [0.86, 1.05];
      } else {
        const patronesAncho = [
          [46, 31, 23],
          [25, 43, 32],
          [32, 24, 44]
        ];
        const patronesAlto = [
          [0.94, 1.08, 0.78],
          [0.78, 1.05, 0.90],
          [0.87, 0.76, 1.08]
        ];
        proporciones = patronesAncho[fase];
        alturas = patronesAlto[fase];
      }

      const anchoTabla = fila.length === 1 ? 72 : 100;
      const sumaProporciones = proporciones.slice(0, fila.length).reduce((total, valor) => total + valor, 0);
      htmlAnexo += '<table class="anexo-fotos-tabla" align="center" style="width:' + anchoTabla + '%;table-layout:fixed;border-collapse:separate;border-spacing:5pt 4pt;margin:0 auto 3pt;">';
      htmlAnexo += '<tbody><tr style="page-break-inside:avoid;break-inside:avoid;">';

      for (let c = 0; c < fila.length; c++) {
        const idxGlobal = p + r + c;
        const foto = fila[c];
        const mime = String(foto.dataUrl || '').split(';')[0].slice(5) || 'image/jpeg';
        const extension = mime.includes('png') ? 'png' : (mime.includes('webp') ? 'webp' : 'jpg');
        const srcImg = usarRutasMHTML ? 'file:///C:/pericia_img_' + (idxGlobal + 1) + '.' + extension : foto.dataUrl;
        const factorAltura = alturas[c] || 1;
        const altoImagenMM = Math.max(30, Math.min(105, Math.round(altoMM * factorAltura)));
        const altoImgPx = Math.floor(altoImagenMM * 3.78);
        const anchoCelda = Math.round((proporciones[c] / sumaProporciones) * 100);
        const atributoAlto = usarRutasMHTML ? 'height="' + altoImgPx + '"' : '';
        const imgStyle = 'display:block;width:auto;max-width:100%;height:' + altoImagenMM + 'mm;object-fit:contain;margin:0 auto;border:0.5pt solid #444;';
        htmlAnexo += '<td width="' + anchoCelda + '%" style="width:' + anchoCelda + '%;border:0.8pt solid #111;padding:5pt 5pt 6pt;text-align:center;vertical-align:middle;page-break-inside:avoid;break-inside:avoid;">';
        htmlAnexo += '<img class="anexo-foto-img" src="' + srcImg + '" ' + atributoAlto + ' style="' + imgStyle + '">';
        const vehiculoAsociado = obtenerEtiquetaVehiculoAsociado(foto);
        const referenciaVehiculoHTML = vehiculoAsociado
          ? '<br><span style="font-size:8pt;">' + escapeHTML(vehiculoAsociado) + '</span>'
          : '';
        htmlAnexo += '<p class="anexo-foto-epigrafe" style="font-family:\'Times New Roman\',serif;font-size:9pt;line-height:1.1;margin:2pt 0 0;text-align:center;page-break-inside:avoid;break-inside:avoid;"><b>PLACA N° ' + (idxGlobal + 1) + ':</b> ' + escapeHTML(foto.epigrafe) + referenciaVehiculoHTML + '</p>';
        htmlAnexo += '</td>';
      }

      htmlAnexo += '</tr></tbody></table>';
    }

    htmlAnexo += '<div class="anexo-fotos-firma">' + firmaHTML + '</div>';
    htmlAnexo += '</div>';
  }
  return htmlAnexo;
}
function construirHTMLCroquisAnexo(usarRutaMHTML) {
  const imgData = capturarCroquisParaExportacion();
  const headerHTML = generarHeaderHTML();
  const leer = id => document.getElementById(id)?.value?.trim() || '';
  const numInf = leer('numInforme') || '[XXXX]';
  const sumInf = leer('sumario') || 'N/A';
  const cv = leer('comisaria') || '[XX]';
  const fisc = leer('fiscalia') || '—';
  const carat = leer('caratula') || '—';
  const lugar = leer('lugarHecho') || '—';
  const cond = leer('croquisCondicion') || '—';
  const coop = leer('croquisCooperacion') || '—';
  const consigna = leer('consigna') || '—';
  const actuante = leer('croquisActuante') || '—';
  const orientacionCroquis = leer('croquisOrientacion') || 'portrait';
  const anchoRotulo = orientacionCroquis === 'landscape' ? '54%' : '48%';
  const maxAlturaImagen = orientacionCroquis === 'landscape' ? '145mm' : '205mm';
  const fechaRaw = leer('fechaInformeInput');
  const fecha = fechaRaw
    ? fechaRaw.replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3/$2/$1')
    : (document.getElementById('usarFechaSistema')?.checked
        ? new Intl.DateTimeFormat('es-AR').format(new Date())
        : '—');
  const srcImg = usarRutaMHTML ? 'file:///C:/pericia_croquis_anexo2.png' : imgData;

  return `
    <div class="pagina-anexo croquis-anexo-pagina">
      <div class="croquis-encabezado">${headerHTML}</div>
      <div class="croquis-titulo-anexo">ANEXO II — CROQUIS ILUSTRATIVO</div>
      <div class="croquis-marco-export">
        <img src="${srcImg}" ${usarRutaMHTML ? 'width="620" height="390"' : ''}
          style="display:block;width:100%;height:auto;max-height:${maxAlturaImagen};object-fit:contain;margin:0 auto;">
      </div>
      <table class="croquis-rotulo-export" style="width:${anchoRotulo};max-width:520px;margin:4pt 0 0 auto;border-collapse:collapse;font-family:'Times New Roman',Times,serif;font-size:9pt;line-height:1;">
        <tr>
          <td><b>Informe:</b> ${escapeHTML(numInf)}</td>
          <td><b>Fecha:</b> ${escapeHTML(fecha)}</td>
        </tr>
        <tr>
          <td><b>Sumario:</b> ${escapeHTML(sumInf)}</td>
          <td><b>Comisaría:</b> ${escapeHTML(cv)}</td>
        </tr>
        <tr>
          <td><b>Fiscalía:</b> UFLA ${escapeHTML(fisc)}</td>
          <td><b>Carátula:</b> ${escapeHTML(carat)}</td>
        </tr>
        <tr><td colspan="2"><b>Cooperación:</b> ${escapeHTML(coop)}</td></tr>
        <tr><td colspan="2"><b>Actuante / Perito:</b> ${escapeHTML(actuante)}</td></tr>
        <tr><td colspan="2"><b>Efectivo de consigna:</b> ${escapeHTML(consigna)}</td></tr>
        <tr><td colspan="2"><b>Lugar:</b> ${escapeHTML(lugar)}</td></tr>
        <tr><td colspan="2"><b>Condición:</b> ${escapeHTML(cond)}</td></tr>
        <tr><td colspan="2" class="croquis-firma-rotulo"><b>Firma:</b> ______________________________</td></tr>
        <tr><td colspan="2" class="croquis-area-rotulo">SECCIÓN INVESTIGACIÓN CIENTÍFICA VIAL</td></tr>
      </table>
    </div>`;
}

function envolverEnMHTML(htmlBody, imagenesArr) {
  const boundary = "----=_NextPart_Pericias_CABA_2026";
  let mhtml = `MIME-Version: 1.0\r\nContent-Type: multipart/related; boundary="${boundary}"\r\n\r\n`;
  mhtml += `--${boundary}\r\nContent-Type: text/html; charset="utf-8"\r\nContent-Transfer-Encoding: 8bit\r\n\r\n${htmlBody}\r\n\r\n`;
  imagenesArr.forEach(imgObj => {
    const base64Clean = imgObj.dataUrl.replace(/^data:image\/\w+;base64,/, '');
    const lineas76 = base64Clean.match(/.{1,76}/g).join('\r\n');
    mhtml += `--${boundary}\r\nContent-Location: ${imgObj.location}\r\nContent-Transfer-Encoding: base64\r\nContent-Type: ${imgObj.mime}\r\n\r\n${lineas76}\r\n\r\n`;
  });
  mhtml += `--${boundary}--`;
  return mhtml;
}

function descargarWordSoloInforme() {
  const texto = obtenerTextoInformeParaExportar();
  if (!texto || texto.startsWith('Completá los datos')) return alert('Primero redactá el informe.');
  const htmlInforme = construirHTMLCuerpoInforme();
  const docSource = `<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'><head><meta charset='utf-8'><style>@page SectionInforme { size: 21.0cm 29.7cm; margin: 4.0cm 1.0cm 2.0cm 3.0cm; } div.SectionInforme { page: SectionInforme; } body { font-family: "Times New Roman", Times, serif; font-size: 12pt; line-height: 1.5; color: #000; }</style></head><body><div class="SectionInforme">${htmlInforme}</div></body></html>`;
  const numArchivo = (document.getElementById('numInforme').value || 'S-N').replace(/[^a-zA-Z0-9_-]/g, '-');
  const blob = new Blob(['\ufeff', docSource], { type: 'application/msword;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `Informe_Tecnico_${numArchivo}_2026.doc`;
  link.click();
}


function imprimirInformeSolo() {
  const texto = obtenerTextoInformeParaExportar();
  if (!texto.trim() || texto.startsWith('Completá los datos')) {
    alert('Primero redactá el informe.');
    return;
  }

  const cuerpoHTML = construirHTMLCuerpoInforme();
  const numero = document.getElementById('numInforme')?.value || 'S-N';
  const win = window.open('', '_blank', 'width=900,height=1100');
  if (!win) {
    alert('El navegador bloqueó la ventana de impresión. Permití las ventanas emergentes para este sitio y volvé a intentarlo.');
    return;
  }

  // Cada cara de una foja física recibe su leyenda: anverso numerado y reverso.
  // El contador alternado permite que las páginas 1/2 sean Foja 1/Vuelta,
  // las páginas 3/4 Foja 2/Vuelta, y así sucesivamente.
  const simbolosFojas = Array.from({ length: 200 }, (_, indice) =>
    indice % 2 === 0 ? String(Math.floor(indice / 2) + 1) : 'VUELTA'
  ).map(simbolo => '"' + simbolo + '"').join(' ');

  win.document.write(`<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>Informe Técnico ${escapeHTML(numero)}</title>
<style>
  @counter-style fojas-cara {
    system: fixed;
    symbols: ${simbolosFojas};
    suffix: "";
  }
  @page {
    size: A4 portrait;
    margin: 4.0cm 1.0cm 2.0cm 3.0cm;
  }
  @page :right {
    @bottom-center {
      content: "FOJA " counter(page, fojas-cara);
      font-family: "Times New Roman", Times, serif;
      font-size: 10pt;
    }
  }
  @page :left {
    @bottom-center {
      content: "VUELTA";
      font-family: "Times New Roman", Times, serif;
      font-size: 10pt;
    }
  }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    font-family: "Times New Roman", Times, serif;
    font-size: 12pt;
    line-height: 1.5;
    color: #000;
  }
  p { orphans: 3; widows: 3; }
  @media print {
    body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  }
</style>
</head>
<body>${cuerpoHTML}</body>
</html>`);
  win.document.close();
  win.focus();
  setTimeout(() => {
    if (!win.closed) win.print();
  }, 400);
}

function instalarBotonImprimirInforme() {
  const botonDescarga = Array.from(document.querySelectorAll('.btn-group button'))
    .find(boton => (boton.getAttribute('onclick') || '').trim() === 'descargarWordSoloInforme()');

  if (!botonDescarga || document.getElementById('btnImprimirInformeSolo')) return;

  const botonImprimir = document.createElement('button');
  botonImprimir.type = 'button';
  botonImprimir.id = 'btnImprimirInformeSolo';
  botonImprimir.className = 'btn-warning';
  botonImprimir.textContent = '🖨️ Imprimir Informe';
  botonImprimir.title = 'Imprime únicamente el informe técnico, sin anexos';
  botonImprimir.addEventListener('click', imprimirInformeSolo);
  botonDescarga.insertAdjacentElement('afterend', botonImprimir);
}

function descargarWordSoloAnexo() {
  if (fotosAnexo.length === 0) return alert('Cargá al menos una fotografía.');
  const htmlAnexo = construirHTMLAnexoFotos(true);
  const htmlCompleto = `<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'><head><meta charset='utf-8'><style>
  @page SectionAnexo { size:21cm 29.7cm;margin:1.2cm 1.4cm; }
  div.SectionAnexo { page:SectionAnexo; }
  body { font-family:"Times New Roman",Times,serif;font-size:12pt;line-height:1.5;color:#000; }
  .anexo-fotos-pagina { page-break-inside:avoid;break-inside:avoid;width:100%; }
  .anexo-fotos-encabezado { text-align:center;font-size:9pt;line-height:1.05;margin:0 0 3pt; }
  .anexo-fotos-titulo { text-align:center;font-size:12pt;font-weight:bold;text-decoration:underline;margin:0 0 3pt; }
  .anexo-fotos-firma { text-align:right;font-size:9pt;line-height:1;margin-top:3pt; }
  .anexo-fotos-referencia { text-align:center;font-size:9pt;line-height:1;margin:0 0 5pt; }
  .anexo-fotos-tabla { width:100%;table-layout:fixed;border-collapse:separate;border-spacing:5pt 4pt; }
  .anexo-fotos-tabla tr,.anexo-fotos-tabla td { page-break-inside:avoid;break-inside:avoid; }
  .anexo-foto-img { display:block;object-fit:contain; }
  .anexo-foto-epigrafe { font-family:"Times New Roman",serif;font-size:9pt;line-height:1.1;margin:2pt 0 0;text-align:center; }
  </style></head><body><div class="SectionAnexo">${htmlAnexo}</div></body></html>`;
  const imgsMhtml = fotosAnexo.map((f, i) => {
    const mime = String(f.dataUrl || '').split(';')[0].slice(5) || 'image/jpeg';
    const extension = mime.includes('png') ? 'png' : (mime.includes('webp') ? 'webp' : 'jpg');
    return {
      dataUrl: f.dataUrl,
      location: `file:///C:/pericia_img_${i + 1}.${extension}`,
      mime
    };
  });
  const mhtmlFinal = envolverEnMHTML(htmlCompleto, imgsMhtml);
  const numArchivo = (document.getElementById('numInforme').value || 'S-N').replace(/[^a-zA-Z0-9_-]/g, '-');
  const blob = new Blob([mhtmlFinal], { type: 'application/msword;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `Anexo_Fotografico_${numArchivo}_2026.doc`;
  link.click();
}

function descargarWordSoloCroquis() {
  dibujarCroquis();
  if(typeof actualizarFichaCroquis==='function')actualizarFichaCroquis();
  const dataUrl = capturarCroquisParaExportacion();
  const htmlCroquis = construirHTMLCroquisAnexo(true);
  const papel=document.getElementById('croquisPapel')?.value||'A4';
  const orientacion=document.getElementById('croquisOrientacion')?.value||'portrait';
  const dimensiones={A4:'21cm 29.7cm',A3:'29.7cm 42cm',A5:'14.8cm 21cm',Letter:'21.59cm 27.94cm',Legal:'21.59cm 35.56cm'};
  const tamanoBase=dimensiones[papel]||dimensiones.A4;
  const [anchoBase,altoBase]=tamanoBase.split(' ');
  const tamano=orientacion==='landscape' ? `${altoBase} ${anchoBase}` : tamanoBase;
  const htmlCompleto = `<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'><head><meta charset='utf-8'><style>
  @page SectionCroquis { size: ${tamano}; margin: 1.2cm; }
  div.SectionCroquis { page: SectionCroquis; }
  body { font-family:"Times New Roman",Times,serif;font-size:12pt;line-height:1.5;color:#000;margin:0; }
  .pagina-anexo{font-family:"Times New Roman",Times,serif;font-size:12pt;line-height:1.5;page-break-inside:avoid}
  .croquis-encabezado{text-align:center;font-size:10pt;line-height:1.1;margin-bottom:3pt}
  .croquis-titulo-anexo{text-align:center;font-size:12pt;font-weight:bold;text-decoration:underline;margin:0 0 4pt}
  .croquis-marco-export{border:1pt solid #111;padding:3pt;text-align:center;width:100%;box-sizing:border-box}
  .croquis-rotulo-export{font-family:"Times New Roman",Times,serif;font-size:9pt;line-height:1;border:1pt solid #222;border-collapse:collapse;width:48%;margin:4pt 0 0 auto}
  .croquis-rotulo-export td{border:.5pt solid #777;padding:1.5pt 3pt;line-height:1;vertical-align:top}
  .croquis-firma-rotulo{height:18pt;text-align:right;vertical-align:bottom!important}
  .croquis-area-rotulo{text-align:center;font-size:9pt;font-weight:bold;line-height:1;border-top:1pt solid #111}
  </style></head><body><div class="SectionCroquis">${htmlCroquis}</div></body></html>`;
  const mhtmlFinal = envolverEnMHTML(htmlCompleto, [{
    dataUrl,
    location: 'file:///C:/pericia_croquis_anexo2.png',
    mime: 'image/png'
  }]);
  const numArchivo = (document.getElementById('numInforme').value || 'S-N').replace(/[^a-zA-Z0-9_-]/g, '-');
  const blob = new Blob([mhtmlFinal], { type: 'application/msword;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `Anexo_II_Croquis_${numArchivo}_2026.doc`;
  link.click();
}

function descargarWordElevacion() {
  const texto = document.getElementById('vistaNotaElevacion').innerText;
  const headerHTML = generarHeaderHTML();
  let htmlNota = `<div style="text-align:center; font-size:12pt; line-height:1.5; margin-bottom:14pt;">${headerHTML}</div>`;
  texto.split('\n').forEach((linea, idx) => {
    const l = linea.trim();
    if (!l) return;
    if (idx <= 1) {
      htmlNota += `<p style="text-align:left; font-weight:bold; text-indent:0; margin-bottom:2pt;">${escapeHTML(l)}</p>`;
    } else if (l.startsWith('Ciudad Autónoma de Buenos Aires,')) {
      htmlNota += `<p style="text-align:right; text-indent:0; margin-top:8pt; margin-bottom:12pt;">${escapeHTML(l)}</p>`;
    } else if (l.startsWith('A la Fiscalía') || l.startsWith('S...')) {
      htmlNota += `<p style="text-align:left; font-weight:bold; text-indent:0; margin-bottom:4pt;">${escapeHTML(l)}</p>`;
    } else if (l.startsWith('VEHÍCULO') || l.startsWith('LUGAR DEL RELEVAMIENTO')) {
      htmlNota += `<p style="text-align:left; text-indent:0; margin-left:18pt; margin-bottom:4pt; line-height:1.5;">${escapeHTML(l)}</p>`;
    } else {
      htmlNota += `<p style="text-align:justify; text-indent:1.25cm; margin-bottom:8pt; line-height:1.5;">${escapeHTML(l)}</p>`;
    }
  });

  const docSource = `<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'><head><meta charset='utf-8'><style>@page SectionElevacion { size: 21.0cm 29.7cm; margin: 2.5cm 2.0cm 2.0cm 2.5cm; } div.SectionElevacion { page: SectionElevacion; } body { font-family: "Times New Roman", Times, serif; font-size: 12pt; line-height: 1.5; color: #000; }</style></head><body><div class="SectionElevacion">${htmlNota}</div></body></html>`;
  const numArchivo = (document.getElementById('numInforme').value || 'S-N').replace(/[^a-zA-Z0-9_-]/g, '-');
  const blob = new Blob(['\ufeff', docSource], { type: 'application/msword;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `Nota_Elevacion_${numArchivo}_2026.doc`;
  link.click();
}

function imprimirPDFCompleto() {
  const texto = obtenerTextoInformeParaExportar();
  if (!texto || texto.startsWith('Completá los datos')) return alert('Primero redactá el informe.');
  const cuerpoHTML = construirHTMLCuerpoInforme();
  const opcionesDocumentales = obtenerSeleccionDocumentalElevacion();
  const anexoFotosHTML = opcionesDocumentales.fotos && fotosAnexo.length > 0 ? construirHTMLAnexoFotos(false) : '';
  const hayCroquis = Boolean(croquisFijadoDataUrl || (Array.isArray(elementosCroquis) && elementosCroquis.length > 0));
  const anexoCroquisHTML = opcionesDocumentales.croquis && hayCroquis ? construirHTMLCroquisAnexo(false) : '';

  const papelCroquis = document.getElementById('croquisPapel')?.value || 'A4';
  const orientacionCroquis = document.getElementById('croquisOrientacion')?.value || 'portrait';
  const dimensionesCroquis = { A4: '21cm 29.7cm', A3: '29.7cm 42cm', A5: '14.8cm 21cm', Letter: '21.59cm 27.94cm', Legal: '21.59cm 35.56cm' };
  const tamanoBaseCroquis = dimensionesCroquis[papelCroquis] || dimensionesCroquis.A4;
  const [anchoBaseCroquis,altoBaseCroquis] = tamanoBaseCroquis.split(' ');
  const tamanoCroquis = orientacionCroquis === 'landscape' ? `${altoBaseCroquis} ${anchoBaseCroquis}` : tamanoBaseCroquis;
  const win = window.open('', '_blank', 'width=900,height=1100');
  win.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Informe Técnico</title><style>@page { size: A4 portrait; margin: 4.0cm 1.0cm 2.0cm 3.0cm; } @page fotos { size:A4 portrait; margin:1.2cm 1.4cm; } @page anexo { size: ${tamanoCroquis}; margin: 1.2cm; } * { box-sizing: border-box; } html, body { margin: 0; padding: 0; font-family: "Times New Roman", Times, serif; font-size: 12pt; line-height: 1.5; color: #000; } .pagina-anexo { page: anexo; page-break-before: always; break-before: page; width: 100%; }
  .croquis-encabezado{text-align:center;font-size:10pt;line-height:1.1;margin-bottom:3pt}
  .croquis-titulo-anexo{text-align:center;font-size:12pt;font-weight:bold;text-decoration:underline;margin:0 0 4pt}
  .croquis-marco-export{border:1pt solid #111;padding:3pt;text-align:center;width:100%;box-sizing:border-box}
  .croquis-rotulo-export{font-family:"Times New Roman",Times,serif;font-size:9pt;line-height:1;border:1pt solid #222;border-collapse:collapse;width:48%;margin:4pt 0 0 auto}
  .croquis-rotulo-export td{border:.5pt solid #777;padding:1.5pt 3pt;line-height:1;vertical-align:top}
  .croquis-firma-rotulo{height:18pt;text-align:right;vertical-align:bottom}
  .croquis-area-rotulo{text-align:center;font-size:9pt;font-weight:bold;line-height:1;border-top:1pt solid #111}
  .anexo-fotos-pagina{page:fotos;page-break-inside:avoid;break-inside:avoid;width:100%}
  .anexo-fotos-encabezado{text-align:center;font-size:9pt;line-height:1.05;margin:0 0 3pt}
  .anexo-fotos-titulo{text-align:center;font-size:12pt;font-weight:bold;text-decoration:underline;margin:0 0 3pt}
  .anexo-fotos-firma{text-align:right;font-size:9pt;line-height:1;margin-top:3pt}
  .anexo-fotos-referencia{text-align:center;font-size:9pt;line-height:1;margin:0 0 5pt}
  .anexo-fotos-tabla{width:100%;table-layout:fixed;border-collapse:separate;border-spacing:5pt 4pt}
  .anexo-fotos-tabla tr,.anexo-fotos-tabla td{page-break-inside:avoid;break-inside:avoid}
  .anexo-foto-img{display:block;object-fit:contain}
  .anexo-foto-epigrafe{font-family:"Times New Roman",serif;font-size:9pt;line-height:1.1;margin:2pt 0 0;text-align:center}
  </style></head><body>${cuerpoHTML}${anexoFotosHTML}${anexoCroquisHTML}</body></html>`);
  win.document.close();
  win.focus();
  setTimeout(() => { win.print(); }, 450);
}

function imprimirElevacion() {
  const texto = document.getElementById('vistaNotaElevacion').innerText;
  const headerHTML = generarHeaderHTML();
  let htmlNota = `<div style="text-align:center; font-size:12pt; line-height:1.5; margin-bottom:14pt;">${headerHTML}</div>`;
  texto.split('\n').forEach((linea, idx) => {
    const l = linea.trim();
    if (!l) return;
    if (idx <= 1) {
      htmlNota += `<p style="text-align:left; font-weight:bold; text-indent:0; margin:0 0 2pt;">${escapeHTML(l)}</p>`;
    } else if (l.startsWith('Ciudad Autónoma de Buenos Aires,')) {
      htmlNota += `<p style="text-align:right; text-indent:0; margin:8pt 0 12pt;">${escapeHTML(l)}</p>`;
    } else if (l.startsWith('A la Fiscalía') || l.startsWith('S...')) {
      htmlNota += `<p style="text-align:left; font-weight:bold; text-indent:0; margin:0 0 4pt;">${escapeHTML(l)}</p>`;
    } else if (l.startsWith('VEHÍCULO') || l.startsWith('LUGAR DEL RELEVAMIENTO')) {
      htmlNota += `<p style="text-align:left; text-indent:0; margin:0 0 4pt 18pt; line-height:1.5;">${escapeHTML(l)}</p>`;
    } else {
      htmlNota += `<p style="text-align:justify; text-indent:1.25cm; margin:0 0 8pt; line-height:1.5;">${escapeHTML(l)}</p>`;
    }
  });

  const win = window.open('', '_blank', 'width=850,height=1000');
  win.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Nota de Elevación</title><style>@page { size: A4 portrait; margin: 2.5cm 2.0cm 2.0cm 2.5cm; } body { margin: 0; font-family: "Times New Roman", Times, serif; font-size: 12pt; line-height: 1.5; color: #000; }</style></head><body>${htmlNota}</body></html>`);
  win.document.close();
  win.focus();
  setTimeout(() => { win.print(); }, 350);
}

// ==========================================
// DOCUMENTACIÓN SELECCIONABLE PARA ELEVACIÓN
// ==========================================
function obtenerSeleccionDocumentalElevacion() {
  return {
    fotos: Boolean(document.getElementById('elevacionIncluirFotos')?.checked),
    croquis: Boolean(document.getElementById('elevacionIncluirCroquis')?.checked),
    otros: Boolean(document.getElementById('elevacionIncluirOtros')?.checked)
  };
}

function actualizarDisponibilidadOpcionesElevacion() {
  const fotos = document.getElementById('elevacionIncluirFotos');
  const croquis = document.getElementById('elevacionIncluirCroquis');
  if (!fotos || !croquis) return;

  const hayFotos = Array.isArray(fotosAnexo) && fotosAnexo.length > 0;
  const hayCroquis = Boolean(croquisFijadoDataUrl || (Array.isArray(elementosCroquis) && elementosCroquis.length > 0));

  if (fotos.dataset.disponible !== String(hayFotos)) {
    fotos.checked = hayFotos;
    fotos.dataset.disponible = String(hayFotos);
  }
  if (croquis.dataset.disponible !== String(hayCroquis)) {
    croquis.checked = hayCroquis;
    croquis.dataset.disponible = String(hayCroquis);
  }

  fotos.disabled = !hayFotos;
  croquis.disabled = !hayCroquis;
  const estadoFotos = document.getElementById('elevacionEstadoFotos');
  const estadoCroquis = document.getElementById('elevacionEstadoCroquis');
  if (estadoFotos) estadoFotos.textContent = hayFotos ? fotosAnexo.length + ' fotografía(s) disponibles' : 'Sin fotografías cargadas';
  if (estadoCroquis) estadoCroquis.textContent = hayCroquis ? 'Croquis disponible' : 'Sin croquis fijado';
}

function inicializarOpcionesDocumentacionElevacion() {
  const resumen = document.getElementById('elevacionResumenVehiculos');
  if (!resumen || document.getElementById('elevacionDocumentacionOpciones')) return;

  const panel = document.createElement('div');
  panel.id = 'elevacionDocumentacionOpciones';
  panel.style.cssText = 'margin:12px 0;padding:12px 14px;border:1px solid var(--border);border-radius:8px;background:#172033;';
  panel.innerHTML = `
    <div style="font-weight:700;margin-bottom:9px;">Documentación que se incluye en la elevación y en la impresión conjunta</div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:9px;">
      <label style="display:flex;align-items:center;gap:8px;margin:0;">
        <input type="checkbox" id="elevacionIncluirInforme" checked disabled>
        <span>Informe Técnico (incluido)</span>
      </label>
      <label style="display:flex;align-items:center;gap:8px;margin:0;">
        <input type="checkbox" id="elevacionIncluirFotos">
        <span>Anexo I — Registro fotográfico <small id="elevacionEstadoFotos" style="display:block;color:var(--muted);font-weight:400;">Sin fotografías cargadas</small></span>
      </label>
      <label style="display:flex;align-items:center;gap:8px;margin:0;">
        <input type="checkbox" id="elevacionIncluirCroquis">
        <span>Anexo II — Croquis ilustrativo <small id="elevacionEstadoCroquis" style="display:block;color:var(--muted);font-weight:400;">Sin croquis fijado</small></span>
      </label>
      <label style="display:flex;align-items:center;gap:8px;margin:0;">
        <input type="checkbox" id="elevacionIncluirOtros">
        <span>Otra documentación (se adjunta por separado)</span>
      </label>
    </div>
    <div style="margin-top:9px;">
      <input type="text" id="elevacionOtrosDetalle" placeholder="Detalle de la otra documentación (opcional)" disabled style="width:100%;">
    </div>
    <small style="display:block;margin-top:7px;color:var(--muted);">Desmarcá los anexos que no correspondan. La selección también determina qué anexos se incorporan al PDF conjunto y al cálculo de fojas.</small>
  `;

  resumen.parentElement.insertAdjacentElement('beforebegin', panel);

  ['elevacionIncluirFotos', 'elevacionIncluirCroquis', 'elevacionIncluirOtros'].forEach(id => {
    document.getElementById(id)?.addEventListener('change', () => {
      const otros = document.getElementById('elevacionIncluirOtros');
      const detalle = document.getElementById('elevacionOtrosDetalle');
      if (detalle) detalle.disabled = !otros?.checked;
      recalcularFojasTotales();
    });
  });
  document.getElementById('elevacionOtrosDetalle')?.addEventListener('input', actualizarNotaElevacion);

  actualizarDisponibilidadOpcionesElevacion();
}

// El script se carga al final del documento; los controles se crean con el DOM disponible.
inicializarOpcionesDocumentacionElevacion();
inicializarCamaraFotografica();
instalarBotonImprimirInforme();

