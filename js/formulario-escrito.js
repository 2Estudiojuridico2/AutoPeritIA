// ==========================================
// 2. GESTIÓN DE VEHÍCULOS, FECHA, VOZ E IA
// ==========================================
function escapeAttr(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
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
          <input type="text" value="${escapeAttr(v.tipo)}" placeholder="Ej: Automóvil / Motovehículo" oninput="vehiculosList[${idx}].tipo = this.value; sincronizarResumenVehiculos();">
        </div>
        <div>
          <label>Marca y Modelo</label>
          <input type="text" value="${escapeAttr(v.marcaModelo)}" placeholder="Ej: Volkswagen Gol" oninput="vehiculosList[${idx}].marcaModelo = this.value; sincronizarResumenVehiculos();">
        </div>
        <div>
          <label>Dominio Colocado</label>
          <input type="text" value="${escapeAttr(v.dominio)}" placeholder="Ej: LSS546" oninput="vehiculosList[${idx}].dominio = this.value; sincronizarResumenVehiculos();">
        </div>
      </div>
      <div>
        <label>Posición Final y Orientación</label>
        <input type="text" value="${escapeAttr(v.posicionFinal)}" placeholder="Ej: Detenido sobre calzada orientado hacia el sentido Sur" oninput="vehiculosList[${idx}].posicionFinal = this.value;">
      </div>
      <div>
        <label>Daños Estructurales y Vestigios Constatados</label>
        <textarea style="min-height:65px;" placeholder="Describí deformaciones, roces, transferencias, desprendimientos..." oninput="vehiculosList[${idx}].danos = this.value;">${escapeHTML(v.danos)}</textarea>
      </div>
      <div>
        <label>Sistemas de Seguridad / Estado Mecánico</label>
        <input type="text" value="${escapeAttr(v.sistemas)}" oninput="vehiculosList[${idx}].sistemas = this.value;">
      </div>
    `;
    cont.appendChild(box);
  });
  sincronizarResumenVehiculos();
}

function agregarVehiculo() {
  vehiculosList.push({
    tipo: '',
    marcaModelo: '',
    dominio: '',
    posicionFinal: '',
    danos: '',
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
  if (typeof actualizarNotaElevacion === 'function') {
    actualizarNotaElevacion(true);
  }
}

function toggleFechaSistema() {
  const usarSys = document.getElementById('usarFechaSistema').checked;
  const inputDate = document.getElementById('fechaInformeInput');
  if (usarSys) {
    const hoy = new Date();
    const yyyy = hoy.getFullYear();
    const mm = String(hoy.getMonth() + 1).padStart(2, '0');
    const dd = String(hoy.getDate()).padStart(2, '0');
    inputDate.value = `${yyyy}-${mm}-${dd}`;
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
    () => {
      input.value = prev;
      alert('Permiso de GPS denegado.');
    }
  );
}

// Dictado por Voz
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

// Redacción del Informe Técnico con IA (conservando formalismo oficial)
async function generarInforme() {
  if (textoEditadoManualmente) {
    const seguir = confirm('Ya realizaste ediciones manuales en el texto del informe. ¿Deseás regenerar con IA de todos modos?');
    if (!seguir) return;
  }

  const apiKey = document.getElementById('apiKeyInput').value.trim() || (window.AutoPeritIALocalStorage || localStorage).getItem('gemini_api_key_caba');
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

  const SYSTEM_PROMPT = `Actúa como un Perito Oficial en Accidentología Vial de la Policía de la Ciudad Autónoma de Buenos Aires (CABA). Tu función es redactar el Informe Técnico Pericial respetando el formalismo, giros y estructura del modelo oficial, SIN REDUCIR NI OMITIR NINGÚN DATO técnico proporcionado.

REGLAS ESTRICTAS DE FIDELIDAD Y CANTIDAD DE VEHÍCULOS:
1. NO resumas ni recortes información: conservá íntegramente todos los detalles de inspección ocular, posición final, daños y sistemas aportados.
2. Cantidad exacta de vehículos: Se proporcionan exactamente ${vehiculosList.length} vehículo(s). Si hay 1 vehículo, redacta ÚNICAMENTE "VEHÍCULO 1" (prohibido agregar VEHÍCULO 2). Si hay 2, 3 o más, numéralos correlativamente (VEHÍCULO 1, VEHÍCULO 2, VEHÍCULO 3...).
3. NO inventes datos técnicos no mencionados. Si falta un dato administrativo obligatorio, escribe "[Completar]".

TEXTOS GENÉRICOS LITERALES OBLIGATORIOS:
- En OBJETOS DE LA INSPECCIÓN:
${tpls.objetos}

- En CONCLUSIÓN, limitate a mencionar en forma general los daños descriptos previamente. No agregues análisis de compatibilidad física o mecánica ni remisiones a estudios ajenos a esta intervención.

- Al final del informe NO incluyas firma; termina exactamente con:
Es todo cuanto tengo para informar.-

DATOS FIJOS DEL PERITO:
Oficial Mayor, Legajo N° 11500, Lionel Nicolás ZURITA, Técnico Superior en Criminalística con especialización en Accidentología Vial, numerario de la Sección Investigación Científica Vial, dependiente de la División Ingeniería Vial, Superintendencia de Policía Científica POLICÍA DE LA CIUDAD DE BUENOS AIRES.

ESTRUCTURA Y ORDEN OBLIGATORIO (SIN membrete superior y SIN asteriscos ni numerales Markdown):
INFORME TÉCNICO N° [XXXX]/2026.
Ciudad Autónoma de Buenos Aires, ${fechaEscrito}.

AL SEÑOR JEFE DE SECCIÓN INVESTIGACIÓN CIENTÍFICA VIAL.
S......................./.......................D.

Quien suscribe, Oficial Mayor, Legajo N° 11500, Lionel Nicolás ZURITA, Técnico Superior en Criminalística con especialización en Accidentología Vial, numerario de la Sección Investigación Científica Vial, dependiente de la División Ingeniería Vial, Superintendencia de Policía Científica POLICÍA DE LA CIUDAD DE BUENOS AIRES, tiene el honor de dirigirse a Usted en relación al Sumario N° [Sumario], con intervención de la Comisaría Vecinal [Comisaría], caratulado [Carátula], con trámite ante la Fiscalía UFLA [Fiscalía], a efectos de elevar el resultado de la pericia accidentológica realizada sobre los rodados identificados como [enumeración exacta de vehículos].

OBJETOS DE LA INSPECCIÓN
[Texto genérico]

ELEMENTOS OFRECIDOS PARA ESTUDIO
- VEHÍCULO 1: ...
- VEHÍCULO 2: ... (solo si corresponde)
- LUGAR DEL RELEVAMIENTO: ...

DILIGENCIAS PRACTICADAS
En la fecha indicada, siendo las [Hora] horas, el suscripto se constituyó en el lugar del hecho, donde se encontraba de consigna [Consigna]. Se observó una [Calzada], bajo [Iluminación]. [Detalle de preservación de escena y vestigios].

Examen técnico analítico de las unidades:

VEHÍCULO 1 ([Modelo y Dominio]): [Posición final, daños y sistemas]
VEHÍCULO 2 ([Modelo y Dominio]): [Posición final, daños y sistemas] (solo si corresponde)

CONCLUSIÓN
Las descripciones vertidas en el presente cuerpo del informe recogen la totalidad de los daños y vestigios constatados en el lugar. Se adjunta el correspondiente Anexo I (Plantilla Fotográfica Ilustrativa) en foja aparte.-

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

    const limpio = texto.replace(/\*\*/g, '').replace(/^#+\s*/gm, '').trim();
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
    notaEditadaManualmente = false;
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
