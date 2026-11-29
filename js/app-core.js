// ==========================================
// 1. ESTADO GLOBAL, PLANTILLAS Y NAVEGACIÓN
// ==========================================
const DEFAULT_TEMPLATES = {
  encabezado: `POLICÍA DE LA CIUDAD\nGOBIERNO DE LA CIUDAD AUTÓNOMA DE BUENOS AIRES\nMINISTERIO DE SEGURIDAD\n"2026 - Año del 30º Aniversario de la sanción de la Constitución de la Ciudad Autónoma de Buenos Aires."`,
  objetos: `Efectuar la inspección técnica detallada de los vehículos precedentemente identificados, consignando la descripción de daños estructurales, el relevamiento de vestigios accidentológicos y la inspección ocular del escenario del hecho, complementado con la correspondiente fijación fotográfica.\nSe hace constar que la ubicación analítica de los daños se consigna desde la posición del conductor (de atrás hacia adelante y de izquierda a derecha).-`,
  remision: `Se sugiere respetuosamente al magistrado actuante que, de requerirse la determinación de la mecánica secuencial del hecho, atribución de roles (embestidor/embestido) o cálculo de velocidades de impacto, se gire copia íntegra de las actuaciones y material de videograbación disponible a la División Ingeniería Vial (ingenieriavialcaba@gmail.com, Av. Ramón Castillo 1720, 9° piso, CABA).-`,
  firma: `OFL Mayor LIONEL ZURITA LP 11500\nTec. Superior en Criminalística con especialidad en Accidentología Vial\nPOLICÍA DE LA CIUDAD`
};

// Variables compartidas entre módulos
let db = null;
let fotosAnexo = [];
let informeActualId = null;
let croquisFijadoDataUrl = null;
let textoEditadoManualmente = false;
let notaEditadaManualmente = false;

let vehiculosList = [
  {
    tipo: '',
    marcaModelo: '',
    dominio: '',
    posicionFinal: '',
    danos: '',
    sistemas: 'Los sistemas de seguridad activa y pasiva evaluados estáticamente se hallaban en condiciones operativas.'
  }
];

function detectarOrigenDispositivo() {
  const esMovil = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  return esMovil ? 'Móvil (Vía Pública)' : 'PC (Oficina)';
}

function getTemplates() {
  try {
    const raw = localStorage.getItem('pericias_caba_templates_v6');
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === 'object' ? { ...DEFAULT_TEMPLATES, ...parsed } : DEFAULT_TEMPLATES;
  } catch (_) {
    return DEFAULT_TEMPLATES;
  }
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
  localStorage.setItem('pericias_caba_templates_v6', JSON.stringify(data));
  actualizarBanners();
  alert('Configuración guardada.');
}

function actualizarBanners() {
  const tpls = getTemplates();
  const htmlBanner = tpls.encabezado.split('\n').map((l, i, arr) =>
    i === arr.length - 1 ? `<em>${l}</em>` : `<strong>${l}</strong>`
  ).join('<br>');
  document.getElementById('bannerPrimeraPagina').innerHTML = htmlBanner;
  document.getElementById('bannerElevacion').innerHTML = htmlBanner;
}

function guardarApiKey() {
  const key = document.getElementById('apiKeyInput').value.trim();
  if (!key) return alert('Ingresá una API Key válida.');
  localStorage.setItem('gemini_api_key_caba', key);
  document.getElementById('apiStatus').textContent = '✓ Clave guardada';
}

function cambiarTab(tab, btnEl) {
  ['editor', 'anexo', 'croquis', 'elevacion', 'plantillas', 'basedatos'].forEach(t => {
    document.getElementById(`tab-${t}`).classList.add('hidden');
  });
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.getElementById(`tab-${tab}`).classList.remove('hidden');
  if (btnEl) btnEl.classList.add('active');

  if (tab === 'croquis' && typeof inicializarMapaCallejero === 'function') {
    inicializarMapaCallejero();
    dibujarCroquis();
  }
  if (tab === 'basedatos' && typeof renderizarBD === 'function') {
    renderizarBD();
  }
  if (tab === 'elevacion' && typeof actualizarNotaElevacion === 'function') {
    actualizarNotaElevacion(false);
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

window.addEventListener('load', () => {
  document.getElementById('origenDispositivo').textContent = detectarOrigenDispositivo();
  const savedKey = localStorage.getItem('gemini_api_key_caba');
  if (savedKey) {
    document.getElementById('apiKeyInput').value = savedKey;
    document.getElementById('apiStatus').textContent = '✓ Clave lista';
  }

  let syncCfg = {};
  try {
    syncCfg = JSON.parse(localStorage.getItem('pericias_caba_sync_cfg') || '{}');
  } catch (_) {}
  if (syncCfg.sala) document.getElementById('syncSalaInput').value = syncCfg.sala;
  if (syncCfg.url) document.getElementById('syncUrlInput').value = syncCfg.url;
  if (typeof actualizarEstadoSyncUI === 'function') actualizarEstadoSyncUI();

  if (typeof toggleFechaSistema === 'function') toggleFechaSistema();
  cargarPlantillasGenericas();
  if (typeof renderizarVehiculos === 'function') renderizarVehiculos();
  if (typeof actualizarNotaElevacion === 'function') actualizarNotaElevacion(true);
  if (typeof dibujarCroquis === 'function') dibujarCroquis();
});
