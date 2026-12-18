// ==========================================
// 1. PLANTILLAS, NAVEGACIÓN, VEHÍCULOS E IA
// ==========================================
const almacenamientoLocalCore = () => window.AutoPeritIALocalStorage || localStorage;

const DEFAULT_TEMPLATES = {
  encabezado: `POLICÍA DE LA CIUDAD\nGOBIERNO DE LA CIUDAD AUTÓNOMA DE BUENOS AIRES\nMINISTERIO DE SEGURIDAD\n"2026 - Año del 30º Aniversario de la sanción de la Constitución de la Ciudad Autónoma de Buenos Aires."`,
  objetos: `Efectuar la inspección técnica detallada de los vehículos precedentemente identificados, consignando la descripción de daños estructurales, el relevamiento de vestigios accidentológicos y la inspección ocular del escenario del hecho, complementado con la correspondiente fijación fotográfica.\nSe hace constar que la ubicación analítica de los daños se consigna desde la posición del conductor (de atrás hacia adelante y de izquierda a derecha).-`,
  remision: `Se sugiere respetuosamente al magistrado actuante que, de requerirse la determinación de la mecánica secuencial del hecho, atribución de roles (embestidor/embestido) o cálculo de velocidades de impacto, se gire copia íntegra de las actuaciones y material de videograbación disponible a la División Ingeniería Vial (ingenieriavialcaba@gmail.com, Av. Ramón Castillo 1720, 9° piso, CABA).-`,
  firma: `OFL Mayor LIONEL ZURITA LP 11500\nTec. Superior en Criminalística con especialidad en Accidentología Vial\nPOLICÍA DE LA CIUDAD`
};

let db;
let fotosAnexo = [];
let informeActualId = null;
let croquisFijadoDataUrl = null;
let textoEditadoManualmente = false;

let vehiculosList = [
  { tipo: '', marcaModelo: '', dominio: '', posicionFinal: '', danos: '', sistemas: '' }
];

function detectarOrigenDispositivo() {
  const esMovil = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  return esMovil ? 'Móvil (Vía Pública)' : 'PC (Oficina)';
}

function obtenerClavePlantillasActiva() {
  const cuenta = window.AutoPeritIAIdentity || null;
  if (!cuenta?.uid) return 'pericias_caba_templates_v6';
  const clave = 'pericias_caba_templates_v6_' + cuenta.uid;
  // Conserva las plantillas genéricas históricas del administrador al migrar
  // sus preferencias locales; nunca copia su membrete ni su firma a clientes.
  if (cuenta.role === 'admin' && !almacenamientoLocalCore().getItem(clave)) {
    const legado = almacenamientoLocalCore().getItem('pericias_caba_templates_v6');
    if (legado) almacenamientoLocalCore().setItem(clave, legado);
  }
  return clave;
}

function getTemplates() {
  const identidad = window.AutoPeritIAIdentity?.getProfile?.() || null;
  const snapshotPericia = window.AutoPeritIAFirmaPericiaActual || null;
  const guardadas = JSON.parse(almacenamientoLocalCore().getItem(obtenerClavePlantillasActiva()) || 'null') || {};
  if (identidad) {
    return {
      ...DEFAULT_TEMPLATES,
      ...guardadas,
      encabezado: String(snapshotPericia?.encabezado || identidad.encabezado || DEFAULT_TEMPLATES.encabezado),
      firma: String(snapshotPericia?.firma || identidad.firma || DEFAULT_TEMPLATES.firma)
    };
  }
  return { ...DEFAULT_TEMPLATES, ...guardadas };
}

function cargarPlantillasGenericas() {
  const saved = getTemplates();
  document.getElementById('tplEncabezado').value = saved.encabezado;
  document.getElementById('tplObjetos').value = saved.objetos;
  document.getElementById('tplRemision').value = saved.remision;
  document.getElementById('tplFirma').value = saved.firma;
  actualizarBanners();
}

function guardarPlantillasGenericas() {
  const data = {
    encabezado: document.getElementById('tplEncabezado').value.trim(),
    objetos: document.getElementById('tplObjetos').value.trim(),
    remision: document.getElementById('tplRemision').value.trim(),
    firma: document.getElementById('tplFirma').value.trim()
  };
  const identidad = window.AutoPeritIAIdentity?.getProfile?.() || null;
  if (identidad) {
    data.encabezado = identidad.encabezado || DEFAULT_TEMPLATES.encabezado;
    data.firma = identidad.firma || DEFAULT_TEMPLATES.firma;
  }
  almacenamientoLocalCore().setItem(obtenerClavePlantillasActiva(), JSON.stringify(data));
  actualizarBanners();
  alert(identidad
    ? 'Textos genéricos guardados. Para modificar tu membrete o firma profesional, ingresá en «Mi perfil».'
    : 'Configuración guardada.');
}

function actualizarBanners() {
  const tpls = getTemplates();
  const encabezado = String(tpls.encabezado || '');
  ['bannerPrimeraPagina', 'bannerElevacion'].forEach(id => {
    const banner = document.getElementById(id);
    if (!banner) return;
    const fragmento = document.createDocumentFragment();
    const lineas = encabezado.split('\n');
    lineas.forEach((linea, indice) => {
      const elemento = document.createElement(indice === lineas.length - 1 ? 'em' : 'strong');
      elemento.textContent = linea;
      fragmento.appendChild(elemento);
      if (indice < lineas.length - 1) fragmento.appendChild(document.createElement('br'));
    });
    banner.replaceChildren(fragmento);
  });
}

function escapeAttr(str) {
  return String(str || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function generarIdentificadorVehiculo() {
  return 'vehiculo-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

function asegurarIdentificadoresVehiculos() {
  const idsUtilizados = new Set();
  vehiculosList.forEach(vehiculo => {
    let id = String(vehiculo.vehiculoId || '');
    if (!id || idsUtilizados.has(id)) {
      do {
        id = generarIdentificadorVehiculo();
      } while (idsUtilizados.has(id));
    }
    vehiculo.vehiculoId = id;
    idsUtilizados.add(id);
  });
}

function renderizarVehiculos() {
  asegurarIdentificadoresVehiculos();
  if (typeof actualizarSelectorVehiculoToma === 'function') actualizarSelectorVehiculoToma();
  document.getElementById('vehiculosCount').textContent = vehiculosList.length;
  const cont = document.getElementById('contenedorVehiculos');
  cont.innerHTML = '';

  vehiculosList.forEach((v, idx) => {
    const box = document.createElement('div');
    box.className = 'vehiculo-box';
    box.innerHTML = `
      <div class="vehiculo-header">
        <span>VEHÍCULO ${idx + 1}</span>
        ${vehiculosList.length > 1 ? `<button type="button" class="btn-danger" onclick="eliminarVehiculo(${idx})">Quitar</button>` : ''}
      </div>
      <div class="row-3">
        <div>
          <label>Tipo de Unidad</label>
          <input type="text" value="${escapeAttr(v.tipo)}" placeholder="Ej: Automóvil / Motovehículo" oninput="actualizarCampoVehiculo(${idx}, 'tipo', this.value, true)">
        </div>
        <div>
          <label>Marca y Modelo</label>
          <input type="text" value="${escapeAttr(v.marcaModelo)}" placeholder="Ej: Volkswagen Gol" oninput="actualizarCampoVehiculo(${idx}, 'marcaModelo', this.value, true)">
        </div>
        <div>
          <label>Dominio Colocado</label>
          <input type="text" value="${escapeAttr(v.dominio)}" placeholder="Ej: LSS546" oninput="actualizarCampoVehiculo(${idx}, 'dominio', this.value, true)">
        </div>
      </div>
      <div>
        <label>Posición Final y Orientación</label>
        <input type="text" value="${escapeAttr(v.posicionFinal)}" placeholder="Ej: Detenido sobre calzada orientado hacia el sentido Sur" oninput="actualizarCampoVehiculo(${idx}, 'posicionFinal', this.value, false)">
      </div>
      <div>
        <label>Daños Estructurales y Vestigios Constatados</label>
        <textarea style="min-height:65px;" placeholder="Describí deformaciones, roces, transferencias, desprendimientos..." oninput="actualizarCampoVehiculo(${idx}, 'danos', this.value, false)">${escapeHTML(v.danos)}</textarea>
      </div>
      <div>
        <label>Sistemas de Seguridad / Estado Mecánico</label>
        <input type="text" value="${escapeAttr(v.sistemas)}" placeholder="Consignar solo sistemas efectivamente examinados; dejar vacío si no fueron evaluados" oninput="actualizarCampoVehiculo(${idx}, 'sistemas', this.value, false)">
      </div>
    `;
    cont.appendChild(box);
  });
  sincronizarResumenVehiculos();
}

function actualizarCampoVehiculo(idx, campo, valor, actualizaResumen) {
  if (!vehiculosList[idx]) return;
  vehiculosList[idx][campo] = valor;
  if (actualizaResumen) {
    sincronizarResumenVehiculos();
    if (typeof actualizarEtiquetasVehiculosEnGaleria === 'function') {
      actualizarEtiquetasVehiculosEnGaleria();
    }
    if (typeof actualizarSelectorVehiculoToma === 'function') {
      actualizarSelectorVehiculoToma();
    }
  }
}

function agregarVehiculo() {
  vehiculosList.push({
    vehiculoId: generarIdentificadorVehiculo(),
    tipo: '', marcaModelo: '', dominio: '', posicionFinal: '', danos: '',
    sistemas: ''
  });
  renderizarVehiculos();
  if (typeof renderizarGaleria === 'function') renderizarGaleria();
}

function eliminarVehiculo(idx) {
  const vehiculoEliminado = vehiculosList[idx];
  if (!vehiculoEliminado) return;

  vehiculosList.splice(idx, 1);
  if (Array.isArray(fotosAnexo)) {
    fotosAnexo.forEach(foto => {
      if (foto.vehiculoId === vehiculoEliminado.vehiculoId) foto.vehiculoId = '';
    });
  }
  renderizarVehiculos();
  if (typeof renderizarGaleria === 'function') renderizarGaleria();
}

function sincronizarResumenVehiculos() {
  const lineas = vehiculosList.map((v, i) => {
    const desc = [v.tipo, v.marcaModelo, v.dominio ? `dominio colocado ${v.dominio}` : ''].filter(Boolean).join(' ');
    return `VEHÍCULO ${i + 1}: ${desc || '[Completar]'}.`;
  });
  const lugar = document.getElementById('lugarHecho').value.trim();
  lineas.push(`LUGAR DEL RELEVAMIENTO: ${lugar || '[Completar]'}.`);
  document.getElementById('elevacionResumenVehiculos').value = lineas.join('\n');
  actualizarNotaElevacion();
}

function toggleFechaSistema() {
  const usarSys = document.getElementById('usarFechaSistema').checked;
  const inputDate = document.getElementById('fechaInformeInput');
  if (usarSys) {
    const hoy = new Date();
    const anio = hoy.getFullYear();
    const mes = String(hoy.getMonth() + 1).padStart(2, '0');
    const dia = String(hoy.getDate()).padStart(2, '0');
    inputDate.value = `${anio}-${mes}-${dia}`;
    inputDate.disabled = true;
  } else {
    inputDate.disabled = false;
  }
}

function obtenerFechaFormateadaInforme() {
  const meses = ["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
  const val = document.getElementById('fechaInformeInput').value;
  if (!val) {
    const hoy = new Date();
    return `${hoy.getDate()} de ${meses[hoy.getMonth()]} del ${hoy.getFullYear()}`;
  }
  const [anio, mes, dia] = val.split('-');
  return `${parseInt(dia, 10)} de ${meses[parseInt(mes, 10) - 1]} del ${anio}`;
}

window.addEventListener('autoperitia:identity-ready', () => {
  const syncCfg = JSON.parse(almacenamientoLocalCore().getItem('pericias_caba_sync_cfg') || '{}');
  const sala = document.getElementById('syncSalaInput');
  const url = document.getElementById('syncUrlInput');
  if (sala) sala.value = syncCfg.sala || '';
  if (url) url.value = syncCfg.url || '';
  cargarPlantillasGenericas();
});

window.onload = () => {
  document.getElementById('origenDispositivo').textContent = detectarOrigenDispositivo();
  window.AutoPeritIAAI?.initialize();
  const syncCfg = JSON.parse(almacenamientoLocalCore().getItem('pericias_caba_sync_cfg') || '{}');
  if (syncCfg.sala) document.getElementById('syncSalaInput').value = syncCfg.sala;
  if (syncCfg.url) document.getElementById('syncUrlInput').value = syncCfg.url;
  actualizarEstadoSyncUI();

  toggleFechaSistema();
  cargarPlantillasGenericas();
  renderizarVehiculos();
  actualizarNotaElevacion();
  dibujarCroquis();
};

function guardarApiKey() {
  try {
    const config = window.AutoPeritIAAI.saveConfig();
    document.getElementById('apiStatus').textContent = `✓ ${config.providerLabel} · ${config.model} guardado en este dispositivo`;
  } catch (error) {
    document.getElementById('apiStatus').textContent = error.message;
  }
}

function cambiarTab(tab, btnEl) {
  ['editor', 'anexo', 'croquis', 'elevacion', 'plantillas', 'basedatos'].forEach(t => {
    document.getElementById(`tab-${t}`).classList.add('hidden');
  });
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.getElementById(`tab-${tab}`).classList.remove('hidden');
  if (btnEl) btnEl.classList.add('active');
 if (tab === 'croquis') {
  requestAnimationFrame(() => {
    const mapa = inicializarMapaCallejero();

    if (mapa) {
      setTimeout(() => {
        mapa.invalidateSize({ pan: false });
      }, 200);
    }
  });
}
  if (tab === 'basedatos') renderizarBD();
  if (tab === 'elevacion') actualizarNotaElevacion();

  const etapas = {
    editor: ['Informe Técnico', 'Completá los datos y el relevamiento'],
    anexo: ['Anexo I · Fotografías', 'Cargá y clasificá las imágenes del relevamiento'],
    croquis: ['Anexo II · Croquis', 'Ubicá el escenario y representá los elementos relevados'],
    elevacion: ['Nota de Elevación', 'Revisá los datos de remisión a Fiscalía'],
    plantillas: ['Textos Genéricos', 'Administrá los textos institucionales reutilizables'],
    basedatos: ['Base de Datos y Respaldos', 'Guardá, consultá y protegé tus pericias']
  };
  const orden = ['editor', 'anexo', 'croquis', 'elevacion', 'plantillas', 'basedatos'];
  const indice = orden.indexOf(tab);
  const titulo = document.getElementById('workflowStepTitle');
  const ayuda = document.getElementById('workflowStepHint');
  const barra = document.getElementById('workflowProgressBar');
  if (indice >= 0) {
    if (titulo) titulo.textContent = `Etapa ${indice + 1} de 6 · ${etapas[tab][0]}`;
    if (ayuda) ayuda.textContent = etapas[tab][1];
    if (barra) barra.style.width = `${((indice + 1) / orden.length) * 100}%`;
  }
}

function cambiarSubTab(sub, btnEl) {
  ['generales', 'ocular', 'vehiculos'].forEach(s => {
    document.getElementById(`sub-${s}`).classList.add('hidden');
  });
  document.querySelectorAll('.sub-btn').forEach(b => b.classList.remove('active'));
  document.getElementById(`sub-${sub}`).classList.remove('hidden');
  if (btnEl) btnEl.classList.add('active');
}

function insertarEnCampo(idCampo, texto) {
  const area = document.getElementById(idCampo);
  area.value += (area.value && !area.value.endsWith(' ') ? ' ' : '') + texto;
}

function obtenerGPS() {
  if (!navigator.geolocation) return alert('GPS no disponible.');
  const input = document.getElementById('lugarHecho');
  const prev = input.value;
  input.value = 'Obteniendo GPS...';
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const coords = `(GPS: ${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)})`;
      input.value = prev ? `${prev} ${coords}` : coords;
      sincronizarResumenVehiculos();
    },
    () => { input.value = prev; alert('Permiso de GPS denegado.'); }
  );
}

let recognition;
let grabando = false;
if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  recognition = new SpeechRecognition();
  recognition.lang = 'es-AR';
  recognition.continuous = true;
  recognition.interimResults = false;
  recognition.onresult = (event) => {
    const texto = event.results[event.results.length - 1][0].transcript;
    const area = document.getElementById('notasExtra');
    area.value += (area.value ? ' ' : '') + texto;
  };
  recognition.onend = () => {
    grabando = false;
    const btn = document.getElementById('btnVoz');
    btn.classList.remove('recording');
    btn.textContent = '🎤 Dictar por Voz';
  };
}

function toggleDictado() {
  if (!recognition) return alert('Dictado por voz no soportado.');
  const btn = document.getElementById('btnVoz');
  if (!grabando) {
    recognition.start();
    grabando = true;
    btn.classList.add('recording');
    btn.textContent = '⏹ Detener Dictado';
  } else {
    recognition.stop();
  }
}

function construirIdentificacionProfesionalActuante() {
  const perfil = window.AutoPeritIAFirmaPericiaActual?.perfil || window.AutoPeritIAIdentity?.getProfile?.() || null;
  if (!perfil) {
    return 'Oficial Mayor, Legajo Nº 11500, Lionel Nicolás ZURITA, Técnico Superior en Criminalística con especialización en Accidentología Vial, numerario de la Sección Investigación Científica Vial, dependiente de la División Ingeniería Vial, Superintendencia de Policía Científica POLICÍA DE LA CIUDAD DE BUENOS AIRES';
  }
  const partes = [];
  if (perfil.rank) partes.push(perfil.rank);
  if (perfil.license) partes.push((perfil.licenseLabel || 'Legajo Nº') + ' ' + perfil.license);
  if (perfil.displayName) partes.push(perfil.displayName);
  if (perfil.professionalTitle) partes.push(perfil.professionalTitle);
  if (perfil.specialty) partes.push('con ' + perfil.specialty);
  if (perfil.section) partes.push('con desempeño en ' + perfil.section);
  if (perfil.division) partes.push('dependiente de ' + perfil.division);
  if (perfil.superintendence) partes.push(perfil.superintendence);
  if (perfil.agency) partes.push(perfil.agency);
  return partes.join(', ');
}

function construirEncabezadoAdministrativoInforme(fechaEscrito) {
  const leer = id => document.getElementById(id)?.value ?? '';
  const numInforme = leer('numInforme').trim() || '[Completar]';
  const sumario = leer('sumario').trim() || '[Completar]';
  const comisariaRaw = leer('comisaria').trim() || '[Completar]';
  const caratula = leer('caratula').trim() || '[Completar]';
  const fiscaliaRaw = leer('fiscalia').trim() || '[Completar]';
  const perfilProfesional = window.AutoPeritIAFirmaPericiaActual?.perfil || window.AutoPeritIAIdentity?.getProfile?.() || null;
  const destinatarioHabitual = String(perfilProfesional?.addressee || 'AL SEÑOR JEFE DE SECCION INVESTIGACION CIENTIFICA VIAL').trim().replace(/[.]+$/, '');
  // El encabezado administrativo no incorpora el sello aclaratorio;
  // ese bloque se agrega únicamente al pie del informe durante la exportación.
  const fechaModelo = String(fechaEscrito || '').replace(/^(\d{1,2}) de /, '$1 ');

  const comisaria = /^(CV|Comisaría Vecinal)\b/i.test(comisariaRaw)
    ? comisariaRaw
    : 'CV ' + comisariaRaw;

  const fiscalia = /^Fiscalía/i.test(fiscaliaRaw)
    ? fiscaliaRaw
    : 'Fiscalía de Flagrancia ' + fiscaliaRaw.charAt(0).toUpperCase() + fiscaliaRaw.slice(1).toLowerCase();

  const rodados = vehiculosList.map((vehiculo, indice) => {
    const tipo = String(vehiculo.tipo || '').trim();
    const marcaModelo = String(vehiculo.marcaModelo || '').trim();
    const dominio = String(vehiculo.dominio || '').trim();

    const esFemenino = /motocicleta|moto|camioneta|bicicleta/i.test(tipo);
    const articulo = esFemenino ? 'una' : 'un';
    const partes = [];

    if (tipo) partes.push(articulo + ' ' + tipo.toLowerCase());
    if (marcaModelo) {
      partes.push(/^marca\s/i.test(marcaModelo) ? marcaModelo : 'marca ' + marcaModelo);
    }
    if (dominio) partes.push('dominio colocado ' + dominio);

    return partes.length
      ? partes.join(' ')
      : 'vehículo ' + (indice + 1) + ' [identificación pendiente]';
  });

  const descripcionRodados = rodados.length > 1
    ? rodados.slice(0, -1).join('; ') + ' y ' + rodados[rodados.length - 1]
    : (rodados[0] || '[Identificación pendiente]');

  const lineas = [
    'Ciudad Autónoma de Buenos Aires, ' + fechaModelo + '.',
    '',
    'INFORME TECNICO Nº ' + numInforme + '.',
    '',
    destinatarioHabitual + '.',
    '',
    'S…………./…………….D.',
    '',
    'Quien suscribe, ' + construirIdentificacionProfesionalActuante() + ', tiene el agrado de dirigirse a Ud., en el marco de las actuaciones sumariales N° ' + sumario + ', instruidas por la ' + comisaria + ', caratuladas: “' + caratula + '”, con intervención de la ' + fiscalia + '. Atento a lo ordenado por el magistrado actuante, se procede a efectuar el Informe Técnico de los siguientes rodados: ' + descripcionRodados + '.'
  ];

  return lineas.join('\n');
}

// La conclusión se fija fuera del modelo para mantener el alcance de la intervención
// y conservar la orientación institucional para eventuales estudios complementarios.
function aplicarConclusionDeAlcanceLimitado(texto) {
  const lineas = String(texto || '').replace(/\r\n?/g, '\n').split('\n');
  const esCierre = linea => /^\s*Es todo cuanto (?:tengo|se) para informar\b/i.test(linea);
  const normalizarTitulo = linea => linea.trim()
    .replace(/^#{1,6}\s*/, '')
    .replace(/^\*+|\*+$/g, '')
    .replace(/^_+|_+$/g, '')
    .replace(/:\s*$/, '')
    .trim();

  // Si Gemini devuelve una o varias conclusiones, se descarta todo desde
  // el primer título. El programa inserta después una única conclusión oficial.
  const indiceConclusion = lineas.findIndex(linea =>
    /^CONCLUSI[ÓO]N(?:ES)?$/i.test(normalizarTitulo(linea))
  );

  const cuerpoAnterior = (indiceConclusion >= 0 ? lineas.slice(0, indiceConclusion) : lineas)
    .filter(linea => !esCierre(linea))
    .join('\n')
    .trim();

  const hayDatosDanios = Array.isArray(vehiculosList) &&
    vehiculosList.some(vehiculo => String(vehiculo?.danos || '').trim().length > 0);
  const conclusion = hayDatosDanios
    ? 'Los datos relativos a daños estructurales y vestigios que fueron consignados se desarrollan en los apartados individuales correspondientes. Respecto de las unidades o aspectos sobre los que no se aportó información, no corresponde formular conclusiones sobre la presencia o ausencia de daños.'
    : 'No se incorporaron datos específicos sobre daños estructurales o vestigios en los campos de inspección de los vehículos; por lo tanto, no corresponde formular una conclusión sobre su presencia o ausencia.';
  const derivacion = 'Se sugiere respetuosamente al magistrado actuante que, de requerirse la determinación de la mecánica secuencial del hecho, atribución de roles (embestidor/embestido) o cálculo de velocidades de impacto, se gire copia íntegra de las actuaciones y material de videograbación disponible a la División Ingeniería Vial (ingenieriavialcaba@gmail.com, Av. Ramón Castillo 1720, 9° piso, CABA).-';
  const cierre = 'Es todo cuanto tengo para informar.-';

  return [
    cuerpoAnterior,
    'CONCLUSIÓN',
    '',
    conclusion,
    '',
    derivacion,
    '',
    cierre
  ].filter((linea, indice, arr) => linea !== '' || (indice > 0 && arr[indice - 1] !== ''))
    .join('\n')
    .trim();
}

function obtenerModeloGeminiSeleccionado() {
  const select = document.getElementById('modeloSelect');
  const modelos = [
    { value: 'gemini-3-flash-preview', label: 'Gemini 3 Flash Preview (modelo anterior)' },
    { value: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash (estable)' },
    { value: 'gemini-3.1-pro-preview', label: 'Gemini 3.1 Pro Preview (razonamiento avanzado)' }
  ];
  const permitidos = new Set(modelos.map(item => item.value));
  if (!select) return 'gemini-3-flash-preview';

  if (!permitidos.has(select.value)) {
    select.replaceChildren(...modelos.map(item => {
      const option = document.createElement('option');
      option.value = item.value;
      option.textContent = item.label;
      return option;
    }));
    select.value = 'gemini-3-flash-preview';
  }
  return select.value;
}

function interpretarErrorGemini(status, mensaje, codigo) {
  const detalle = String(mensaje || 'Sin detalle devuelto por Google.');
  switch (Number(status)) {
    case 400: return `Solicitud rechazada (HTTP 400). Revisá el modelo y el formato de los datos. Detalle: ${detalle}`;
    case 401: return `API Key inválida o vencida (HTTP 401). Volvé a guardarla desde Google AI Studio. Detalle: ${detalle}`;
    case 402: return `La cuenta no tiene crédito disponible (HTTP 402). Revisá la facturación de Google AI Studio. Detalle: ${detalle}`;
    case 403: return `Google rechazó los permisos de la clave o del proyecto (HTTP 403). Revisá las restricciones de la API Key, la verificación del proyecto y la facturación. Detalle: ${detalle}`;
    case 404: return `El modelo o recurso no está disponible para esta clave (HTTP 404). Probá Gemini 3 Flash Preview o Gemini 3.8 Flash; verificá también que el modelo esté habilitado para el proyecto. Detalle: ${detalle}`;
    case 429: return `Se alcanzó el límite de solicitudes o cuota (HTTP 429). Esperá el restablecimiento o revisá los límites del proyecto. Detalle: ${detalle}`;
    case 503: return `El servicio de Google está temporalmente sobrecargado (HTTP 503). Intentá nuevamente en unos minutos. Detalle: ${detalle}`;
    case 504: return `Google demoró más de lo permitido en responder (HTTP 504). El informe puede requerir un nuevo intento. Detalle: ${detalle}`;
    default: return `Error de Google (HTTP ${status || 'desconocido'}; ${codigo || 'sin código'}). ${detalle}`;
  }
}

async function leerRespuestaGemini(response) {
  const texto = await response.text();
  let data;
  try {
    data = texto ? JSON.parse(texto) : {};
  } catch (_) {
    data = { raw: texto.slice(0, 1200) };
  }
  if (!response.ok || data.error) {
    const err = data.error || {};
    const detalle = [
      err.message,
      err.status ? `Estado Google: ${err.status}` : '',
      err.code ? `Código: ${err.code}` : '',
      data.raw,
      (!err.message && !data.raw && texto) ? texto.slice(0, 1200) : ''
    ].filter(Boolean).join(' | ') || response.statusText || 'Google no devolvió información adicional.';
    throw new Error(interpretarErrorGemini(response.status, detalle, err.status || err.code));
  }
  return data;
}

function extraerTextoGenerateContent(data) {
  const candidatos = Array.isArray(data?.candidates) ? data.candidates : [];
  const textos = candidatos
    .flatMap(candidato => candidato?.content?.parts || [])
    .filter(parte => typeof parte?.text === 'string')
    .map(parte => parte.text);
  return textos.join('\n').trim();
}

function extraerCuerpoInformeGenerado(texto) {
  let cuerpo = String(texto || '').trim();
  cuerpo = cuerpo
    .replace(/^```(?:markdown|md|text)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();

  const inicio = cuerpo.search(/(?:^|\n)\s*(?:#{1,6}\s*)?(?:\*\*)?OBJETOS\s+DE\s+LA\s+INSPECCI[ÓO]N\b/i);
  if (inicio >= 0) return cuerpo.slice(inicio).trim();

  // Si el modelo no devuelve el título esperado, conservar íntegra la respuesta.
  return cuerpo;
}

async function probarConexionIA() {
  const estado = document.getElementById('apiStatus');
  const boton = document.querySelector('button[onclick="probarConexionIA()"]');
  let config;
  try {
    config = window.AutoPeritIAAI.getConfig();
    if (!config.apiKey) throw new Error('Ingresá la clave API del proveedor seleccionado.');
    if (boton) { boton.disabled = true; boton.textContent = 'Probando…'; }
    if (estado) estado.textContent = `Probando ${config.providerLabel} · ${config.model}…`;
    const controlador = new AbortController();
    const temporizador = window.setTimeout(() => controlador.abort(), 45000);
    try {
      await window.AutoPeritIAAI.generate({
        ...config,
        systemPrompt: 'Respondé de forma breve y directa.',
        userPrompt: 'Respondé únicamente: CONEXIÓN OK.',
        signal: controlador.signal
      });
      if (estado) estado.textContent = `✓ Conexión correcta · ${config.providerLabel} · ${config.model} · respuesta recibida`;
    } finally {
      window.clearTimeout(temporizador);
    }
  } catch (error) {
    if (estado) estado.textContent = error.name === 'AbortError' ? 'La prueba superó 45 segundos. Revisá la conexión.' : error.message;
  } finally {
    if (boton) { boton.disabled = false; boton.textContent = '🔌 Probar conexión'; }
  }
}
async function probarConexionGemini() { return probarConexionIA(); }

async function generarInforme() {
  if (textoEditadoManualmente) {
    const seguir = confirm('Ya realizaste ediciones manuales en el texto del informe. ¿Deseás regenerar con IA de todos modos?');
    if (!seguir) return;
  }

  const aiConfig = window.AutoPeritIAAI.getConfig();
  const apiKey = aiConfig.apiKey;
  if (!apiKey) return alert('Ingresá y guardá la clave API del proveedor seleccionado.');

  const tpls = getTemplates();
  const fechaEscrito = obtenerFechaFormateadaInforme();

  const bloquesVehiculos = vehiculosList.map((v, i) => `
VEHÍCULO ${i + 1}:
- Tipo: ${v.tipo || '[Completar]'}
- Marca y Modelo: ${v.marcaModelo || '[Completar]'}
- Dominio colocado: ${v.dominio || '[Completar]'}
- Posición final: ${v.posicionFinal || 'No consignada'}
- Daños constatados: ${v.danos || 'No se aportaron datos sobre daños.'}
- Sistemas de seguridad / mecánica: ${v.sistemas || 'No evaluados'}
`).join('\n');

  const SYSTEM_PROMPT = `Actúa como un Perito Oficial en Accidentología Vial de la Policía de la Ciudad Autónoma de Buenos Aires (CABA). Tu función es redactar el Informe Técnico Pericial mejorando la sintaxis, cohesión técnica y ortografía, SIN REDUCIR NI OMITIR NINGÚN DATO técnico proporcionado.

REGLAS ESTRICTAS DE FIDELIDAD Y CANTIDAD DE VEHÍCULOS:
1. NO resumas ni recortes información: desarrolla íntegramente todos los detalles de inspección ocular, posición final, daños y sistemas aportados.
2. Cantidad exacta de vehículos: Se proporcionan exactamente ${vehiculosList.length} vehículo(s). Si hay 1 vehículo, redacta ÚNICAMENTE "VEHÍCULO 1" (prohibido agregar VEHÍCULO 2). Si hay 2, 3 o más, numéralos correlativamente (VEHÍCULO 1, VEHÍCULO 2, VEHÍCULO 3...).
3. NO inventes datos técnicos no mencionados. Si falta un dato administrativo obligatorio, escribe "[Completar]".

TEXTOS GENÉRICOS LITERALES OBLIGATORIOS:
- En OBJETOS DE LA INSPECCIÓN:
${tpls.objetos}

- No incluyas sello, firma, conclusión ni fórmula de cierre. El sistema incorporará una única conclusión institucional, la recomendación de derivación y la fórmula final después del cuerpo técnico.

DATOS IDENTIFICATORIOS DEL ACTUANTE:
La identificación institucional y profesional del actuante se incorpora automáticamente en el encabezado desde la plantilla configurada de firma. No agregues ni sustituyas jerarquía, legajo, nombre, título o dependencia dentro del cuerpo del informe.

ESTRUCTURA Y ORDEN OBLIGATORIO DEL CUERPO:
NO redactes ni repitas el encabezado administrativo, los números de informe, la referencia de sumario, la fecha, el destinatario ni el párrafo introductorio. Esos datos se insertan automáticamente desde el formulario y no deben ser generados por IA.
Comenzá directamente con el título "OBJETOS DE LA INSPECCIÓN" y continuá con las secciones siguientes, respetando su orden.
No agregues membretes, datos identificatorios ni líneas administrativas dentro del cuerpo.
[Texto genérico]

ELEMENTOS OFRECIDOS PARA ESTUDIO
• VEHÍCULO 1: ...
(y solo si existen más vehículos: • VEHÍCULO 2: ..., etc.)
• LUGAR DEL RELEVAMIENTO: ...

DILIGENCIAS PRACTICADAS
[Relatá la intervención pericial con los datos efectivamente aportados: hora de arribo, cuando esté consignada, y contacto con el efectivo de consigna, cuando se haya identificado. No atribuyas la comisión a Sala de Situación ni indiques una fecha de intervención si esos datos no fueron expresamente proporcionados.]
Relevamiento del Escenario e Infraestructura Vial:
[Desarrollá en apartados breves, con rótulos y en el siguiente orden, únicamente los aspectos que cuenten con información: UBICACIÓN DEL RELEVAMIENTO; CARACTERÍSTICAS Y CONDICIONES DE LA CALZADA; ILUMINACIÓN; ESTADO DE PRESERVACIÓN DE LA ESCENA; OBSERVACIONES Y VESTIGIOS. Cada apartado debe redactarse en prosa técnica completa, sin formato telegráfico. No generes rótulos vacíos ni repitas el mismo dato en más de un apartado. Si un aspecto no fue informado, omitilo.]
A continuación, describí el examen técnico analítico de las unidades, describiendo cada una de ellas mediante el siguiente orden. No afirmes que se realizó fijación fotográfica de los rodados por el solo hecho de existir fotografías en el Anexo I.
a) • VEHÍCULO 1 — IDENTIFICACIÓN: [Tipo de unidad, marca, modelo y dominio colocado, según los datos aportados].
b) Posición final y orientación: [Descripción de la posición y orientación, únicamente si fueron informadas].
c) Daños estructurales y vestigios constatados: [Descripción individual de los daños efectivamente consignados, sin agregar causas ni ubicaciones no informadas].
d) Sistemas de seguridad / estado mecánico: [Detalle de los sistemas efectivamente examinados y sus resultados; indicar cuando no hayan sido evaluados].
Repetí íntegramente este mismo bloque, con numeración correlativa, para cada uno de los restantes vehículos cargados. No agrupes varias unidades en un mismo bloque ni omitas apartados por abreviar; cuando un aspecto no cuente con información, respetá la indicación de dato no consignado o no evaluado que corresponda.
Consigná el lugar y las condiciones en que se efectuó el examen únicamente cuando estén expresamente indicados en los datos aportados. No presupongas que las unidades estaban inmovilizadas ni que todas las constataciones se realizaron en el lugar del relevamiento.

CRITERIOS DE DESARROLLO TÉCNICO Y RIGOR DESCRIPTIVO:
1. Redactá el cuerpo en prosa técnica, clara, cohesionada y suficientemente desarrollada. No conviertas las observaciones en una lista telegráfica ni las reduzcas a frases genéricas. Evitá también reiteraciones y fórmulas vacías.
2. En DILIGENCIAS PRACTICADAS, narrá cronológicamente la intervención, el arribo, el contacto con la consigna y el inicio de las tareas, utilizando exclusivamente los datos proporcionados. El formulario aporta hora de arribo y datos de consigna, pero no una fecha específica del procedimiento: nunca tomes la fecha de emisión del informe como fecha de intervención. Tampoco afirmes que la comisión fue cursada por Sala de Situación, salvo que esa circunstancia esté expresamente indicada en las notas aportadas. No inventes fechas, horarios, nombres, jerarquías ni circunstancias.
3. En el Relevamiento del Escenario e Infraestructura Vial, desarrollá por separado y en este orden lógico: ubicación del relevamiento; características y condiciones de la calzada; iluminación; estado de preservación de la escena; observaciones y vestigios. Utilizá esos rótulos solo cuando el campo correspondiente tenga información y redactá cada apartado en prosa técnica completa. No generes apartados vacíos, no dupliques datos y no supongas señalización, sentidos de circulación, dimensiones, visibilidad, clima ni condiciones que no hayan sido consignadas.
4. En la inspección de cada vehículo, mantené un bloque individual, separado de los demás, y respetá exactamente la cantidad y numeración de unidades cargadas. Presentá los datos siempre en este orden y con estas etiquetas, cada una en una línea o párrafo independiente:
   a) • VEHÍCULO N — IDENTIFICACIÓN: consigná tipo, marca, modelo y dominio colocado, únicamente con los datos suministrados.
   b) Posición final y orientación: describí la ubicación y orientación de la unidad solo con la información aportada.
   c) Daños estructurales y vestigios constatados: desarrollá individualmente cada daño informado, respetando componente, sector, ubicación y características morfológicas.
   d) Sistemas de seguridad / estado mecánico: consigná únicamente los sistemas que hayan sido efectivamente examinados y el resultado que surja de los datos.
   Repetí esta misma secuencia para cada vehículo, sin mezclar observaciones entre unidades. Dentro de cada apartado redactá en prosa técnica completa, no en frases telegráficas. No elimines detalles para abreviar.
   Si la información de entrada indica “No consignada”, “No se aportaron datos sobre daños” o “No evaluados”, mantené ese alcance: no lo conviertas en una constatación de ausencia de daños ni en una afirmación de funcionamiento correcto.
5. Desarrollá cada daño de manera individual y precisa: componente o pieza afectada, sector o lateral, ubicación y características morfológicas —por ejemplo, deformación, hundimiento, abrasión, roce o transferencia de material— únicamente cuando esos datos surjan de la observación cargada. Conservá la terminología y los detalles originales; no cambies la ubicación ni atribuyas una causa al daño. Si el campo está vacío, indicá que no se aportaron datos sobre daños; nunca lo interpretes como ausencia de daños.
6. Describí los sistemas de seguridad, frenos, dirección, iluminación y neumáticos solo en la medida en que hayan sido efectivamente consignados como examinados. Diferenciá expresamente entre un sistema evaluado y uno no evaluado. La falta de información nunca permite afirmar que funciona correctamente.
7. Incorporá las notas adicionales o el dictado de campo en la sección que corresponda por su contenido, sin duplicarlas ni alterar su sentido. Si una nota no permite determinar con certeza dónde ubicarla, conservá su contenido sin asignarle una interpretación técnica.
8. Diferenciá lo observado directamente de la información aportada por terceros. No transformes una referencia de la consigna policial o de otra persona en una constatación propia del perito.
9. No infieras mecánica del hecho, causalidad, compatibilidad física o mecánica, transferencia de energía, punto de impacto, velocidad, trayectoria ni atribución de roles. La tarea es describir técnicamente lo relevado, no reconstruir el suceso.
10. La precisión prevalece sobre la extensión: ampliá la redacción para hacerla comprensible y completa, pero nunca agregues datos para darle apariencia de mayor desarrollo. Todo dato debe poder rastrearse a un campo o nota proporcionada.

CIERRE DEL CUERPO TÉCNICO
No redactes una sección CONCLUSIÓN, no incluyas una recomendación de derivación institucional y no agregues la fórmula “Es todo cuanto tengo para informar.-”. AutoPeritIA incorpora esos tres elementos una sola vez, después del cuerpo técnico. No repitas la recomendación institucional en ninguna otra sección.`;

  const cantidadFotosAnexo = Array.isArray(fotosAnexo) ? fotosAnexo.length : 0;

  const datosUsuario = `
DATOS ADMINISTRATIVOS LITERALES — NO MODIFICAR, NORMALIZAR, COMPLETAR NI REESCRIBIR:
- Número de Informe Técnico: ${document.getElementById('numInforme').value || '[Completar]'}
- Referencia de Sumario: ${document.getElementById('sumario').value || '[Completar]'}
- Comisaría Vecinal: ${document.getElementById('comisaria').value || '[Completar]'}
- Fiscalía: UFLA ${document.getElementById('fiscalia').value}
- Carátula: ${document.getElementById('caratula').value || '[Completar]'}
Conservá exactamente cada número, guion, sigla, nombre propio, patente, fecha, denominación y texto tal como fue suministrado. No agregues el año "/2026" ni cambies el formato de un número. Si un dato está vacío, no inventes un valor.

Fecha del informe: ${fechaEscrito}
N° Informe Técnico: ${document.getElementById('numInforme').value || '[Completar]'}
Sumario: ${document.getElementById('sumario').value || '[Completar]'}
Comisaría Vecinal: ${document.getElementById('comisaria').value || '[Completar]'}
Fiscalía: UFLA ${document.getElementById('fiscalia').value}
Carátula: ${document.getElementById('caratula').value || '[Completar]'}
Hora de arribo: ${document.getElementById('horaArribo').value || '[Completar]'}
Consigna policial: ${document.getElementById('consigna').value || '[Completar]'}

INSPECCIÓN OCULAR DEL ESCENARIO:
- Lugar del relevamiento: ${document.getElementById('lugarHecho').value || '[Completar]'}
- Calzada: ${document.getElementById('ocularCalzada').value || 'No informada'}
- Iluminación: ${document.getElementById('ocularLuz').value || 'No informada'}
- Estado de preservación de escena: ${document.getElementById('ocularEscena').value || 'No informado'}
- Detalles y vestigios observados en inspección ocular: ${document.getElementById('ocularDetalle').value || 'No se aportó información adicional sobre observaciones o vestigios.'}

REGISTRO FOTOGRÁFICO — ANEXO I: ${cantidadFotosAnexo} fotografía(s) incorporada(s).
Si el total es mayor que cero, podés mencionar únicamente que se incorpora registro fotográfico en el Anexo I, sin atribuir contenido ni afirmar que todas las imágenes corresponden a vehículos. Si el total es cero, no menciones fijación fotográfica ni Anexo I.

VEHÍCULOS PERITADOS (TOTAL: ${vehiculosList.length}):
${bloquesVehiculos}

NOTAS ADICIONALES / DICTADO EN CAMPO:
${document.getElementById('notasExtra').value || 'Ninguna.'}
  `.trim();

  const modelo = aiConfig.model;
  const btn = document.getElementById('btnGenerar');
  const output = document.getElementById('resultadoInforme');
  btn.disabled = true;
  btn.textContent = '⏳ Redactando...';
  output.textContent = `Procesando con ${aiConfig.providerLabel} · ${modelo}...`;

  try {
    const controlador = new AbortController();
    const temporizador = window.setTimeout(() => controlador.abort(), 150000);
    let texto;
    try {
      texto = await window.AutoPeritIAAI.generate({
        ...aiConfig,
        systemPrompt: SYSTEM_PROMPT,
        userPrompt: datosUsuario,
        signal: controlador.signal
      });
    } catch (error) {
      if (error.name === 'AbortError') {
        throw new Error('La solicitud superó los 150 segundos. Revisá tu conexión y volvé a intentar; no se modificaron los datos cargados.');
      }
      if (error.name === 'TypeError') {
        throw new Error(`No se pudo conectar con ${aiConfig.providerLabel}. Revisá Internet, VPN, firewall y permisos de acceso del navegador.`);
      }
      throw error;
    } finally {
      window.clearTimeout(temporizador);
    }

    const cuerpoExtraido = extraerCuerpoInformeGenerado(texto);
    const cuerpoInforme = aplicarConclusionDeAlcanceLimitado(cuerpoExtraido);
    const encabezadoAdministrativo = construirEncabezadoAdministrativoInforme(fechaEscrito);
    const limpio = `${encabezadoAdministrativo}\n\n${cuerpoInforme}`;
    // Usar innerText para materializar los saltos como <br> en el editor contenteditable.
    // Así los párrafos no dependen exclusivamente de la interpretación CSS de \n.
    output.innerText = limpio;
    textoEditadoManualmente = false;

    const matchElem = limpio.match(/ELEMENTOS OFRECIDOS PARA ESTUDIO([\s\S]*?)DILIGENCIAS PRACTICADAS/);
    if (matchElem && matchElem[1]) {
      const lineasElem = matchElem[1].split('\n')
        .map(l => l.replace(/^[•\-]\s*/, '').trim())
        .filter(Boolean)
        .join('\n');
      document.getElementById('elevacionResumenVehiculos').value = lineasElem;
    }
    recalcularFojasTotales();
    const guardado = await guardarEnBD(true);
    if (!guardado) {
      alert('El informe fue redactado, pero no pudo guardarse en la base local. Conservá o exportá el texto antes de cerrar la aplicación.');
    }
  } catch (error) {
    output.textContent = `No se pudo completar la redacción:\n${error.message}`;
  } finally {
    btn.disabled = false;
    btn.textContent = '✨ Redactar Informe Completo';
  }
}

function copiarInforme() {
  navigator.clipboard.writeText(document.getElementById('resultadoInforme').innerText);
  alert('Informe copiado al portapapeles.');
}
