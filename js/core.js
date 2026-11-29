// ==========================================
// 1. PLANTILLAS, NAVEGACIÓN, VEHÍCULOS E IA
// ==========================================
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
  { tipo: '', marcaModelo: '', dominio: '', posicionFinal: '', danos: '', sistemas: 'Los sistemas de seguridad activa y pasiva evaluados estáticamente se hallaban en condiciones operativas.' }
];

function detectarOrigenDispositivo() {
  const esMovil = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  return esMovil ? 'Móvil (Vía Pública)' : 'PC (Oficina)';
}

function getTemplates() {
  return JSON.parse(localStorage.getItem('pericias_caba_templates_v6') || 'null') || DEFAULT_TEMPLATES;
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

function escapeAttr(str) {
  return String(str || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function renderizarVehiculos() {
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
        <input type="text" value="${escapeAttr(v.sistemas)}" oninput="actualizarCampoVehiculo(${idx}, 'sistemas', this.value, false)">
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
  }
}

function agregarVehiculo() {
  vehiculosList.push({
    tipo: '', marcaModelo: '', dominio: '', posicionFinal: '', danos: '',
    sistemas: 'Los sistemas de seguridad activa y pasiva evaluados estáticamente se hallaban en condiciones operativas.'
  });
  renderizarVehiculos();
}

function eliminarVehiculo(idx) {
  vehiculosList.splice(idx, 1);
  renderizarVehiculos();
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
    inputDate.value = hoy.toISOString().slice(0, 10);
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

window.onload = () => {
  document.getElementById('origenDispositivo').textContent = detectarOrigenDispositivo();
  const savedKey = localStorage.getItem('gemini_api_key_caba');
  if (savedKey) {
    document.getElementById('apiKeyInput').value = savedKey;
    document.getElementById('apiStatus').textContent = '✓ Clave lista';
  }
  const syncCfg = JSON.parse(localStorage.getItem('pericias_caba_sync_cfg') || '{}');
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

async function generarInforme() {
  if (textoEditadoManualmente) {
    const seguir = confirm('Ya realizaste ediciones manuales en el texto del informe. ¿Deseás regenerar con IA de todos modos?');
    if (!seguir) return;
  }

  const apiKey = document.getElementById('apiKeyInput').value.trim() || localStorage.getItem('gemini_api_key_caba');
  if (!apiKey) return alert('Pegá tu API Key de Google AI Studio arriba.');

  const tpls = getTemplates();
  const fechaEscrito = obtenerFechaFormateadaInforme();

  const bloquesVehiculos = vehiculosList.map((v, i) => `
VEHÍCULO ${i + 1}:
- Tipo: ${v.tipo || '[Completar]'}
- Marca y Modelo: ${v.marcaModelo || '[Completar]'}
- Dominio colocado: ${v.dominio || '[Completar]'}
- Posición final: ${v.posicionFinal || 'No consignada'}
- Daños constatados: ${v.danos || 'Sin daños constatados'}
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

- En el párrafo de remisión dentro de CONCLUSIÓN:
${tpls.remision}

- Al final del informe NO incluyas firma; termina exactamente con:
Es todo cuanto tengo para informar.-

DATOS FIJOS DEL PERITO:
Oficial Mayor, Legajo N° 11500, Lionel Nicolás ZURITA, Técnico Superior en Criminalística con especialización en Accidentología Vial, numerario de la Sección Investigación Científica Vial, dependiente de la División Ingeniería Vial, Superintendencia de Policía Científica POLICÍA DE LA CIUDAD DE BUENOS AIRES.

ESTRUCTURA Y ORDEN OBLIGATORIO (SIN membrete superior y SIN asteriscos ni numerales Markdown):
INFORME TÉCNICO N° [XXXX]/2026.
Ciudad Autónoma de Buenos Aires, ${fechaEscrito}.

AL SEÑOR JEFE DE SECCIÓN INVESTIGACIÓN CIENTÍFICA VIAL.
S......................./.......................D.

[Párrafo introductorio completo siguiendo el modelo oficial con sumario, comisaría, carátula, fiscalía y enumeración exacta de los rodados peritados]

OBJETOS DE LA INSPECCIÓN
[Texto genérico]

ELEMENTOS OFRECIDOS PARA ESTUDIO
• VEHÍCULO 1: ...
(y solo si existen más vehículos: • VEHÍCULO 2: ..., etc.)
• LUGAR DEL RELEVAMIENTO: ...

DILIGENCIAS PRACTICADAS
[Párrafo de comisión por Sala de Situación, arribo en fecha y hora, entrevista con consigna policial]
Relevamiento del Escenario e Infraestructura Vial:
[Redacción técnica completa de todos los datos de Inspección Ocular aportados]
Tras la correspondiente fijación fotográfica de los rodados, se procedió al examen técnico analítico de las unidades:
• VEHÍCULO 1 (...): [Descripción completa y detallada de posición final, daños y sistemas]
(y sucesivos vehículos si los hubiera)
La totalidad de las constataciones periciales fueron practicadas sobre las unidades inmovilizadas en el lugar de relevamiento.

CONCLUSIÓN
[Análisis técnico estricto de compatibilidad física y mecánica de los daños constatados]
Las descripciones vertidas en el presente cuerpo del informe recogen la totalidad de los daños y vestigios constatados en el lugar. Se adjunta el correspondiente anexo fotográfico ilustrativo.-
[Texto genérico de remisión]
Es todo cuanto tengo para informar.-`;

  const datosUsuario = `
Fecha del informe: ${fechaEscrito}
N° Informe Técnico: ${document.getElementById('numInforme').value || '[Completar]'}
Sumario: ${document.getElementById('sumario').value || '[Completar]'}
Comisaría Vecinal: ${document.getElementById('comisaria').value || '[Completar]'}
Fiscalía: UFLA ${document.getElementById('fiscalia').value}
Carátula: ${document.getElementById('caratula').value || 'LESIONES CULPOSAS'}
Hora de arribo: ${document.getElementById('horaArribo').value || '[Completar]'}
Consigna policial: ${document.getElementById('consigna').value || '[Completar]'}

INSPECCIÓN OCULAR DEL ESCENARIO:
- Lugar del relevamiento: ${document.getElementById('lugarHecho').value || '[Completar]'}
- Calzada: ${document.getElementById('ocularCalzada').value}
- Iluminación: ${document.getElementById('ocularLuz').value}
- Estado de preservación de escena: ${document.getElementById('ocularEscena').value}
- Detalles y vestigios observados en inspección ocular: ${document.getElementById('ocularDetalle').value || 'Sin observaciones adicionales.'}

VEHÍCULOS PERITADOS (TOTAL: ${vehiculosList.length}):
${bloquesVehiculos}

NOTAS ADICIONALES / DICTADO EN CAMPO:
${document.getElementById('notasExtra').value || 'Ninguna.'}
  `.trim();

  const modelo = document.getElementById('modeloSelect').value;
  const btn = document.getElementById('btnGenerar');
  const output = document.getElementById('resultadoInforme');
  btn.disabled = true;
  btn.textContent = '⏳ Redactando...';
  output.textContent = `Procesando con ${modelo}...`;

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [{ parts: [{ text: datosUsuario }] }],
        generationConfig: { temperature: 0.1 }
      })
    });

    const data = await response.json();
    if (!response.ok || data.error) throw new Error(`[HTTP ${response.status}] ${data.error?.message || JSON.stringify(data)}`);

    const texto = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!texto) throw new Error('Respuesta vacía.');

    const limpio = texto.replace(/\*\*/g, '').replace(/#/g, '').trim();
    output.textContent = limpio;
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
    guardarEnBD(true);
  } catch (error) {
    output.textContent = `Error de conexión:\n${error.message}`;
  } finally {
    btn.disabled = false;
    btn.textContent = '✨ Redactar Informe Completo';
  }
}

function copiarInforme() {
  navigator.clipboard.writeText(document.getElementById('resultadoInforme').innerText);
  alert('Informe copiado al portapapeles.');
}
