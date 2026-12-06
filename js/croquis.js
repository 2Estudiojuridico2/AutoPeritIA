// ============================================================
// ANEXO II — MOTOR MODULAR DE CROQUIS Y DISEÑOS PERICIALES 2.0
// Compatible con la estructura anterior del proyecto.
// ============================================================

// ------------------------------------------------------------
// 1. ESTADO GENERAL
// ------------------------------------------------------------

let mapaLeaflet = null;
let marcadorMapa = null;
let ultimaInterseccionInfo = null;

// Orientación absoluta del dispositivo para ajustar la rosa del Norte.
let manejadorOrientacionNorteCroquis = null;
let ultimoRumboNorteCroquis = null;
let ultimoRedibujadoBrújula = 0;
let solicitandoPermisoBrujulaCroquis = false;

let herramientaActual = 'mover';
let elementosCroquis = [];
let elementoSeleccionadoIdx = -1;
let elementosSeleccionadosCroquis = [];
let elementoHoverIdx = -1;
let arrastrandoIdx = -1;
let verticeViaSeleccionado = null;
let zoomCroquisVial = 1;
// Desplazamiento de cámara en píxeles del lienzo; no altera coordenadas de objetos.
let desplazamientoVistaCroquis = { x: 0, y: 0 };
let offsetArrastre = { x: 0, y: 0 };

let fondoPlanoImg = null;
let lineaEnCurso = null;

let nivelDetalleCroquis = 'simple';
let secuenciaBusquedaMapa = 0;
let controladorBusquedaMapa = null;
let ultimoAccesoNominatim = 0;

const CONFIG_CROQUIS = {
  simple: {
    nombre: 'Simple',
    descripcion: 'Croquis básico de ubicación y elementos principales.',
    herramientas: [
      'mover', 'vehiculo', 'flecha', 'vestigio', 'senda', 'detencion', 'flechaVial', 'dobleAmarilla',
      'cota', 'cartel', 'texto', 'linea', 'via', 'plantillaVial'
    ],
    escalaGrafica: false,
    leyenda: false,
    referencias: false
  },

  intermedio: {
    nombre: 'Intermedio',
    descripcion: 'Croquis con cotas, trayectorias y elementos viales.',
    herramientas: [
      'mover', 'vehiculo', 'moto', 'peaton',
      'flecha', 'vestigio', 'senda', 'detencion', 'flechaVial', 'dobleAmarilla', 'cota', 'cartel', 'marcaCarril',
      'frenada', 'impacto', 'texto', 'linea', 'via', 'plantillaVial'
    ],
    escalaGrafica: true,
    leyenda: true,
    referencias: true
  },

  pericial: {
    nombre: 'Pericial',
    descripcion: 'Representación técnica con referencias y mayor detalle.',
    herramientas: [
      'mover', 'vehiculo', 'moto', 'camion', 'camioneta', 'colectivo', 'camionAcoplado', 'peaton',
      'flecha', 'vestigio', 'senda', 'detencion', 'flechaVial', 'dobleAmarilla', 'cota', 'cartel', 'marcaCarril',
      'frenada', 'arrastre', 'impacto', 'texto', 'linea', 'via', 'plantillaVial'
    ],
    escalaGrafica: true,
    leyenda: true,
    referencias: true
  }
};

const TIPOS_CROQUIS = {
  vehiculo: { nombre: 'Automóvil', radio: 46 },
  moto: { nombre: 'Motocicleta', radio: 38 },
  camion: { nombre: 'Camión', radio: 72 },
  camioneta: { nombre: 'Camioneta / Pick-up', radio: 68 },
  colectivo: { nombre: 'Colectivo', radio: 78 },
  camionAcoplado: { nombre: 'Camión con acoplado', radio: 142 },
  peaton: { nombre: 'Peatón', radio: 20 },
  flecha: { nombre: 'Trayectoria', radio: 38 },
  vestigio: { nombre: 'Vestigio', radio: 22 },
  cota: { nombre: 'Cota métrica', radio: 48 },
  norte: { nombre: 'Rosa del Norte', radio: 22 },
  cartel: { nombre: 'Cartelería', radio: 45 },
  frenada: { nombre: 'Huella de frenado', radio: 40 },
  arrastre: { nombre: 'Arrastre', radio: 40 },
  impacto: { nombre: 'Punto de impacto', radio: 24 },
  texto: { nombre: 'Referencia', radio: 40 },
  linea: { nombre: 'Línea', radio: 12 },
  senda: { nombre: 'Senda peatonal', radio: 42 },
  detencion: { nombre: 'Línea de detención', radio: 30 },
  flechaVial: { nombre: 'Flecha direccional vial', radio: 38 },
  dobleAmarilla: { nombre: 'Doble línea amarilla', radio: 42 },
  marcaCarril: { nombre: 'Demarcación de carril', radio: 58 },
  via: { nombre: 'Tramo vial importado', radio: 20 },
  plantillaVial: { nombre: 'Plantilla vial editable', radio: 160 }
};


// ------------------------------------------------------------
// 2. CONFIGURACIÓN DEL NIVEL DE DETALLE
// Compatible con los botones originales del index.html.
// ------------------------------------------------------------

function obtenerHerramientaDeBoton(btn) {
  if (!btn) return '';

  // Primero intenta obtener data-tool, si existe.
  if (btn.dataset && btn.dataset.tool) {
    return btn.dataset.tool;
  }

  // Compatibilidad con el HTML original:
  // onclick="seleccionarHerramienta('vehiculo', this)"
  const onclick = btn.getAttribute('onclick') || '';

  const coincidencia = onclick.match(
    /seleccionarHerramienta\s*\(\s*['"]([^'"]+)['"]/
  );

  return coincidencia ? coincidencia[1] : '';
}

function configurarNivelDetalleCroquis(nivel = 'simple') {
  if (!CONFIG_CROQUIS[nivel]) {
    console.warn('Nivel de detalle desconocido:', nivel);
    return;
  }

  nivelDetalleCroquis = nivel;

  const config = CONFIG_CROQUIS[nivel];

  // Mantener compatibilidad con botones existentes.
  document.querySelectorAll('.tool-btn').forEach(btn => {
    const herramienta = obtenerHerramientaDeBoton(btn);

    // El HTML actual identifica las herramientas mediante onclick,
    // no mediante data-tool. Si no se lee ese atributo, todos los
    // botones quedan deshabilitados al iniciar el motor.
    btn.disabled = herramienta !== 'mover' &&
      !config.herramientas.includes(herramienta);

    btn.classList.toggle('inactiva-por-nivel', btn.disabled);
  });

  if (!config.herramientas.includes(herramientaActual)) {
    herramientaActual = 'mover';
    document.querySelectorAll('.tool-btn').forEach(btn => {
      btn.classList.toggle(
        'active',
        obtenerHerramientaDeBoton(btn) === 'mover'
      );
    });
  }

  dibujarCroquis();

  const estado = document.getElementById('estadoNivelCroquis');

  if (estado) {
    estado.textContent =
      `${config.nombre}: ${config.descripcion}`;
  }

  return config;
}

// Alias para facilitar la integración con otros módulos.
function establecerNivelCroquis(nivel) {
  return configurarNivelDetalleCroquis(nivel);
}

// ------------------------------------------------------------
// 3. ESTADO Y UTILIDADES
// ------------------------------------------------------------

function setEstadoMapa(msg, color = 'var(--muted)') {
  const el = document.getElementById('estadoBusquedaMapa');

  if (!el) return;

  el.textContent = msg;
  el.style.color = color;
}

function esperar(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function obtenerElemento(id) {
  return document.getElementById(id);
}

function obtenerTextoLugar() {
  return (
    ultimaInterseccionInfo?.etiqueta ||
    obtenerElemento('buscarCalleMapa')?.value?.trim() ||
    obtenerElemento('lugarHecho')?.value?.trim() ||
    'Ubicación no especificada'
  );
}

function normalizarCoordenada(valor) {
  const numero = Number(valor);
  return Number.isFinite(numero) ? numero : null;
}

// ------------------------------------------------------------
// 4. MAPA LEAFLET
// ------------------------------------------------------------

function inicializarMapaCallejero() {
  const contenedor = document.getElementById('mapaBaseCABA');

  if (!contenedor) {
    console.error('No se encontró el contenedor mapaBaseCABA.');
    return null;
  }

  // Comprobar que Leaflet esté disponible.
  if (typeof L === 'undefined') {
    setEstadoMapa(
      'ERROR: no se pudo cargar Leaflet. Verificá la conexión a Internet.',
      'var(--danger)'
    );

    console.error('Leaflet no está disponible. Revisar la carga del CDN.');
    return null;
  }

  // Si el mapa ya existe, actualizar sus dimensiones.
  if (mapaLeaflet) {
    requestAnimationFrame(() => {
      mapaLeaflet.invalidateSize({ pan: false });
    });

    return mapaLeaflet;
  }

  try {
    setEstadoMapa(
      'Conectando con el mapa callejero...',
      'var(--warning)'
    );

    mapaLeaflet = L.map(contenedor, {
      zoomControl: true,
      preferCanvas: true
    }).setView([-34.6037, -58.3816], 15);

    // Capa cartográfica de OpenStreetMap.
    const capaCalles = L.tileLayer(
      'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors'
      }
    );

    capaCalles.on('tileload', function () {
      setEstadoMapa(
        'Mapa callejero conectado correctamente.',
        'var(--success)'
      );
    });

    capaCalles.on('tileerror', function (evento) {
      console.error('Error al cargar mosaico cartográfico:', evento);

      setEstadoMapa(
        'El mapa se inicializó, pero no se pudieron descargar las calles. Revisá la conexión.',
        'var(--danger)'
      );
    });

    capaCalles.addTo(mapaLeaflet);

    // Permitir marcar puntos manualmente.
    mapaLeaflet.on('click', function (evento) {
      colocarMarcadorEnMapa(
        evento.latlng.lat,
        evento.latlng.lng,
        mapaLeaflet.getZoom(),
        'Punto marcado en mapa'
      );

      setEstadoMapa(
        `Punto seleccionado: ${evento.latlng.lat.toFixed(5)}, ${evento.latlng.lng.toFixed(5)}.`,
        'var(--success)'
      );
    });

    // Importante: recalcular el tamaño cuando la pestaña ya está visible.
    setTimeout(() => {
      if (mapaLeaflet) {
        mapaLeaflet.invalidateSize({ pan: false });
      }
    }, 250);

    return mapaLeaflet;

  } catch (error) {
    console.error('Error inicializando el mapa:', error);

    mapaLeaflet = null;

    setEstadoMapa(
      'No se pudo inicializar el mapa: ' + error.message,
      'var(--danger)'
    );

    return null;
  }
}
function colocarMarcadorEnMapa(lat, lng, zoom = 17, etiqueta = '') {
  lat = normalizarCoordenada(lat);
  lng = normalizarCoordenada(lng);

  if (lat === null || lng === null) return;

  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    console.error('Coordenadas geográficas inválidas.');
    return;
  }

  inicializarMapaCallejero();

  if (!mapaLeaflet) return;

  mapaLeaflet.setView([lat, lng], zoom);

  if (!marcadorMapa) {
    marcadorMapa = L.circleMarker([lat, lng], {
      radius: 7,
      color: '#1d4ed8',
      weight: 2,
      fillColor: '#3b82f6',
      fillOpacity: 0.85
    }).addTo(mapaLeaflet);
  } else {
    marcadorMapa.setLatLng([lat, lng]);
  }

  if (etiqueta) {
    marcadorMapa.bindPopup(escapeHTML(etiqueta)).openPopup();
  }

  ultimaInterseccionInfo = {
    lat,
    lng,
    etiqueta: etiqueta ||
      ultimaInterseccionInfo?.etiqueta || ''
  };
}

// ------------------------------------------------------------
// 5. GEOLOCALIZACIÓN GPS
// ------------------------------------------------------------

function centrarMapaGPS() {
  if (!navigator.geolocation) {
    alert('GPS no disponible en este dispositivo.');
    return;
  }

  setEstadoMapa('Obteniendo ubicación GPS...', 'var(--warning)');

  navigator.geolocation.getCurrentPosition(
    pos => {
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;

      colocarMarcadorEnMapa(
        lat,
        lng,
        18,
        'Ubicación GPS'
      );

      // El GPS también puede informar el curso sobre el terreno,
      // pero sólo cuando el equipo se desplaza. No equivale al rumbo
      // hacia el que apunta el teléfono y no reemplaza la brújula.
      const velocidadGPS = pos.coords.speed;
      const rumboGPS = pos.coords.heading;
      const detalleRumboGPS =
        typeof rumboGPS === 'number' && Number.isFinite(rumboGPS) && rumboGPS >= 0 &&
        typeof velocidadGPS === 'number' && Number.isFinite(velocidadGPS) && velocidadGPS > 1.5
          ? ` Rumbo de desplazamiento GPS: ${Math.round(rumboGPS)}°.`
          : '';

      setEstadoMapa(
        `GPS: ${lat.toFixed(6)}, ${lng.toFixed(6)}.` + detalleRumboGPS,
        'var(--success)'
      );
    },

    error => {
      const mensajes = {
        1: 'Permiso de GPS denegado.',
        2: 'Ubicación GPS no disponible.',
        3: 'Tiempo de espera agotado.'
      };

      const mensaje =
        mensajes[error.code] || 'No se pudo obtener la ubicación.';

      setEstadoMapa(mensaje, 'var(--danger)');
      alert(mensaje);
    },

    {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 0
    }
  );
}

// ------------------------------------------------------------
// 5 bis. ORIENTACIÓN DEL NORTE MEDIANTE BRÚJULA DEL DISPOSITIVO
// El GPS ubica el teléfono; el sensor de orientación determina el rumbo
// aun cuando el equipo está detenido.
// ------------------------------------------------------------

function normalizarAnguloBrújula(grados) {
  return ((Number(grados) % 360) + 360) % 360;
}

function actualizarEstadoBrujulaCroquis(mensaje, color) {
  const estado = obtenerElemento('estadoBrujulaCroquis');
  if (estado) {
    estado.textContent = mensaje;
    estado.style.color = color || 'var(--muted)';
  }
}

function obtenerRosaNorteCroquis() {
  let rosa = elementosCroquis.find(el => el.tipo === 'norte');
  if (rosa) return rosa;

  const canvas = obtenerElemento('canvasCroquis');
  if (!canvas) return null;

  rosa = {
    id: 'rosa-norte-principal',
    tipo: 'norte',
    x: canvas.width - 48,
    y: 48,
    texto: 'N',
    rotacion: 0,
    ancho: 1,
    fijo: false
  };
  elementosCroquis.push(rosa);
  return rosa;
}

function obtenerAnguloPantallaCroquis() {
  const anguloModerno = window.screen?.orientation?.angle;
  if (typeof anguloModerno === 'number' && Number.isFinite(anguloModerno)) {
    return normalizarAnguloBrújula(anguloModerno);
  }

  // Compatibilidad con versiones de Safari móvil que exponen window.orientation.
  const anguloAnterior = window.orientation;
  if (typeof anguloAnterior === 'number' && Number.isFinite(anguloAnterior)) {
    return normalizarAnguloBrújula(anguloAnterior);
  }

  return 0;
}

function obtenerRotacionNorteEnPantallaCroquis(evento) {
  const anguloPantalla = obtenerAnguloPantallaCroquis();

  // Safari/iOS ofrece directamente el rumbo magnético del borde superior.
  if (typeof evento?.webkitCompassHeading === 'number' &&
      Number.isFinite(evento.webkitCompassHeading) &&
      evento.webkitCompassHeading >= 0 &&
      !(typeof evento.webkitCompassAccuracy === 'number' &&
        evento.webkitCompassAccuracy < 0)) {
    return normalizarAnguloBrújula(
      360 - evento.webkitCompassHeading + anguloPantalla
    );
  }

  // Para orientar una flecha dentro del plano se proyecta el vector Norte
  // terrestre sobre la superficie de la pantalla usando alpha, beta y gamma.
  // Los datos deben ser absolutos; los valores relativos no sirven como brújula.
  const esAbsoluto = evento?.absolute === true ||
    evento?.type === 'deviceorientationabsolute';
  const valores = [evento?.alpha, evento?.beta, evento?.gamma];
  if (!esAbsoluto || !valores.every(valor =>
    typeof valor === 'number' && Number.isFinite(valor)
  )) return null;

  const rad = Math.PI / 180;
  const alpha = evento.alpha * rad;
  const beta = evento.beta * rad;
  const gamma = evento.gamma * rad;

  const cX = Math.cos(beta), sX = Math.sin(beta);
  const cY = Math.cos(gamma), sY = Math.sin(gamma);
  const cZ = Math.cos(alpha), sZ = Math.sin(alpha);

  // Componentes del Norte proyectadas sobre los ejes horizontal y vertical
  // del dispositivo. Math.atan2 conserva correctamente los cuatro cuadrantes.
  const norteX = cY * sZ + cZ * sX * sY;
  const norteY = cZ * cX;

  // Si el teléfono está casi vertical y el Norte apunta perpendicular a la
  // pantalla, no existe una orientación 2D estable para dibujar la flecha.
  if (Math.hypot(norteX, norteY) < 0.12) return null;

  const rotacionPlano = Math.atan2(norteX, norteY) / rad;
  return normalizarAnguloBrújula(rotacionPlano + anguloPantalla);
}

function detenerBrujulaCroquis() {
  if (manejadorOrientacionNorteCroquis) {
    window.removeEventListener('deviceorientationabsolute', manejadorOrientacionNorteCroquis, true);
    window.removeEventListener('deviceorientation', manejadorOrientacionNorteCroquis, true);
    manejadorOrientacionNorteCroquis = null;
  }

  const boton = obtenerElemento('btnBrujulaCroquis');
  if (boton) boton.textContent = '🧭 Detectar Norte';

  actualizarEstadoBrujulaCroquis(
    ultimoRumboNorteCroquis === null
      ? 'Brújula detenida. No se recibió una orientación válida.'
      : 'Brújula detenida. Se conserva la última orientación detectada.',
    'var(--muted)'
  );
}

async function alternarBrujulaCroquis() {
  if (solicitandoPermisoBrujulaCroquis) return;
  if (manejadorOrientacionNorteCroquis) {
    detenerBrujulaCroquis();
    return;
  }

  if (!window.isSecureContext &&
      location.hostname !== 'localhost' &&
      location.hostname !== '127.0.0.1') {
    actualizarEstadoBrujulaCroquis(
      'La brújula requiere abrir la aplicación mediante HTTPS.',
      'var(--danger)'
    );
    return;
  }

  const APIOrientacion = window.DeviceOrientationEvent;
  if (!APIOrientacion) {
    actualizarEstadoBrujulaCroquis(
      'Este navegador no ofrece acceso a la brújula del dispositivo.',
      'var(--danger)'
    );
    return;
  }

  solicitandoPermisoBrujulaCroquis = true;
  try {
    // iOS exige solicitar autorización desde una acción explícita del usuario.
    if (typeof APIOrientacion.requestPermission === 'function') {
      const permiso = await APIOrientacion.requestPermission(true);
      if (permiso !== 'granted') {
        actualizarEstadoBrujulaCroquis(
          'Permiso de brújula denegado. Habilitalo en los ajustes del navegador.',
          'var(--danger)'
        );
        return;
      }
    }

    ultimoRumboNorteCroquis = null;
    ultimoRedibujadoBrújula = 0;

    manejadorOrientacionNorteCroquis = evento => {
      const rotacionNorte = obtenerRotacionNorteEnPantallaCroquis(evento);
      if (rotacionNorte === null) {
        if (ultimoRumboNorteCroquis === null) {
          actualizarEstadoBrujulaCroquis(
            'No hay una lectura estable. Sostené el teléfono más horizontal y alejalo de imanes o estructuras metálicas.',
            'var(--warning)'
          );
        }
        return;
      }

      const rosa = obtenerRosaNorteCroquis();
      if (!rosa) return;

      // La brújula informa el Norte magnético respecto del borde superior
      // del teléfono. La corrección a Norte verdadero requiere declinación.
      rosa.rotacion = rotacionNorte;

      const ahora = Date.now();
      const cambio = ultimoRumboNorteCroquis === null
        ? 360
        : Math.abs(((rotacionNorte - ultimoRumboNorteCroquis + 540) % 360) - 180);

      ultimoRumboNorteCroquis = rotacionNorte;

      if (cambio >= 0.7 || ahora - ultimoRedibujadoBrújula >= 250) {
        ultimoRedibujadoBrújula = ahora;
        dibujarCroquis();
      }

      const salida = String(Math.round(rotacionNorte) % 360).padStart(3, '0');
      const precision = Number(evento.webkitCompassAccuracy);
      const detallePrecision = Number.isFinite(precision) && precision > 0
        ? ' (precisión aproximada ±' + Math.round(precision) + '°)'
        : '';
      actualizarEstadoBrujulaCroquis(
        'Rosa orientada al Norte magnético. Giro en pantalla: ' + salida + '°' +
        detallePrecision + '.',
        'var(--success)'
      );
    };

    window.addEventListener('deviceorientationabsolute', manejadorOrientacionNorteCroquis, true);
    window.addEventListener('deviceorientation', manejadorOrientacionNorteCroquis, true);

    const boton = obtenerElemento('btnBrujulaCroquis');
    if (boton) boton.textContent = '⏹ Detener brújula';

    actualizarEstadoBrujulaCroquis(
      'Brújula activada. Esperando datos absolutos del sensor...',
      'var(--warning)'
    );
  } catch (error) {
    manejadorOrientacionNorteCroquis = null;
    console.error('No se pudo activar la brújula:', error);
    actualizarEstadoBrujulaCroquis(
      'No se pudo activar la brújula. Revisá los permisos del dispositivo.',
      'var(--danger)'
    );
  } finally {
    solicitandoPermisoBrujulaCroquis = false;
  }
}

// ------------------------------------------------------------
// 6. BÚSQUEDA GEOGRÁFICA CABA
// ------------------------------------------------------------

// Formato Nominatim:
// izquierda, arriba, derecha, abajo.

const BBOX_CABA =
  '-58.5315,-34.5265,-58.3351,-34.7052';

function construirVariantesBusquedaCABA(consulta) {
  const limpia = consulta
    .replace(/\(.*?\)/g, ' ')
    .replace(/\b(esq\.?|esquina|cruce|bajada)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const sinCABA = limpia
    .replace(
      /,?\s*(caba|ciudad aut[oó]noma de buenos aires|capital federal|argentina)\s*$/i,
      ''
    )
    .trim();

  const variantes = new Set();

  if (!sinCABA) return [];

  variantes.add(
    `${sinCABA}, Ciudad Autónoma de Buenos Aires, Argentina`
  );

  const partes = sinCABA
    .split(/\s+(?:y|e|&|\/)\s+/i)
    .map(p => p.trim())
    .filter(Boolean);

  if (partes.length >= 2) {
    variantes.add(
      `${partes[0]} and ${partes[1]}, Buenos Aires, Argentina`
    );

    variantes.add(
      `${partes[0]}, Buenos Aires, Argentina`
    );

    variantes.add(
      `${partes[1]}, Buenos Aires, Argentina`
    );
  }

  return [...variantes];
}


// ------------------------------------------------------------
// BÚSQUEDA DE INTERSECCIONES REALES EN OPENSTREETMAP
// ------------------------------------------------------------

function extraerCallesInterseccion(consulta) {
  const limpio = String(consulta || '')
    .replace(/\(.*?\)/g, ' ')
    .replace(/,\s*(?:caba|ciudad aut[oó]noma de buenos aires|capital federal|buenos aires|argentina).*$/i, ' ')
    .replace(/\s+(?:caba|ciudad aut[oó]noma de buenos aires|capital federal|argentina)\s*$/i, '')
    .trim();

  const partes = limpio
    .split(/\s+(?:y|e|&|\/|esquina|esq\.?|cruce)\s+/i)
    .map(parte => parte.trim())
    .filter(Boolean);

  return partes.length === 2 ? partes : [];
}

function crearRegexNombreCalle(calle) {
  let nombre = String(calle || '').toLowerCase();

  nombre = nombre
    .replace(/\bav(?:enida|da)?\.?/g, ' avenida ')
    .replace(/\bgral\.?/g, ' general ')
    .replace(/\bdr\.?/g, ' doctor ')
    .replace(/\bdiag(?:onal)?\.?/g, ' diagonal ')
    .replace(/\bbv\.?/g, ' boulevard ')
    .replace(/\bpje\.?/g, ' pasaje ')
    .replace(/\bing\.?/g, ' ingeniero ')
    .replace(/\btte\.?/g, ' teniente ');

  nombre = nombre
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

  const palabras = nombre.split(/\s+/).filter(Boolean);
  if (!palabras.length) return '';

  // Las clases contemplan nombres con y sin tildes en los datos OSM.
  const equivalencias = {
    a: '[aáàäâã]',
    e: '[eéèëê]',
    i: '[iíìïî]',
    o: '[oóòöôõ]',
    u: '[uúùüû]',
    n: '[nñ]',
    c: '[cç]'
  };

  const palabrasRegex = palabras.map(palabra =>
    Array.from(palabra)
      .map(letra => equivalencias[letra] || letra)
      .join('')
  );

  // No se exige prefijo de tipo de vía: por ejemplo, "Rivadavia"
  // también puede encontrar el nombre oficial "Avenida Rivadavia".
  return '.*' + palabrasRegex.join('.*') + '.*';
}

async function buscarInterseccionOverpass(calleA, calleB, signal) {
  const regexA = crearRegexNombreCalle(calleA);
  const regexB = crearRegexNombreCalle(calleB);

  if (!regexA || !regexB) return [];

  // Overpass recibe el bbox en orden: sur, oeste, norte, este.
  const bbox = '(-34.7052,-58.5315,-34.5265,-58.3351)';

  const query = [
    '[out:json][timeout:20];',
    'way["highway"]["name"~"' + regexA + '",i]' + bbox + '->.via1;',
    'way["highway"]["name"~"' + regexB + '",i]' + bbox + '->.via2;',
    'node(w.via1)(w.via2);',
    'out body;'
  ].join('\n');

  const endpoints = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter'
  ];

  const controlador = new AbortController();
  const temporizador = setTimeout(() => controlador.abort(), 22000);
  const abortarPorBusqueda = () => controlador.abort();

  if (signal) {
    if (signal.aborted) controlador.abort();
    else signal.addEventListener('abort', abortarPorBusqueda, { once: true });
  }

  try {
    for (const endpoint of endpoints) {
      try {
        const respuesta = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8'
          },
          body: 'data=' + encodeURIComponent(query),
          signal: controlador.signal
        });

        if (!respuesta.ok) continue;

        const datos = await respuesta.json();
        const nodos = Array.isArray(datos.elements)
          ? datos.elements.filter(elemento =>
              elemento.type === 'node' &&
              Number.isFinite(Number(elemento.lat)) &&
              Number.isFinite(Number(elemento.lon))
            )
          : [];

        if (nodos.length) return nodos;
      } catch (error) {
        if (error.name === 'AbortError') throw error;
        console.warn('Falló un servidor Overpass:', endpoint, error);
      }
    }

    return [];
  } finally {
    clearTimeout(temporizador);
    if (signal) signal.removeEventListener('abort', abortarPorBusqueda);
  }
}

async function consultarNominatimCABA(
  textoConsulta,
  signal
) {
  // La instancia pública de Nominatim exige respetar
  // su política de uso y limitar la frecuencia de consultas.

  const tiempoRestante =
    1100 - (Date.now() - ultimoAccesoNominatim);

  if (tiempoRestante > 0) {
    await esperar(tiempoRestante);
  }

  if (signal?.aborted) return null;

  ultimoAccesoNominatim = Date.now();

  const parametros = new URLSearchParams({
    format: 'jsonv2',
    countrycodes: 'ar',
    viewbox: BBOX_CABA,
    bounded: '1',
    q: textoConsulta,
    limit: '1',
    addressdetails: '1'
  });

  const url =
    `https://nominatim.openstreetmap.org/search?${parametros}`;

  const resp = await fetch(url, {
    method: 'GET',
    headers: {
      'Accept-Language': 'es-AR,es;q=0.9'
    },
    signal
  });

  if (!resp.ok) {
    throw new Error(`Nominatim respondió ${resp.status}`);
  }

  const resultados = await resp.json();

  return Array.isArray(resultados) && resultados.length
    ? resultados[0]
    : null;
}

async function buscarEnMapaCallejero() {
  const input = obtenerElemento('buscarCalleMapa');
  const consulta = input?.value?.trim();

  if (!consulta) return;

  inicializarMapaCallejero();
  if (!mapaLeaflet) return;

  const idBusqueda = ++secuenciaBusquedaMapa;

  if (controladorBusquedaMapa) {
    controladorBusquedaMapa.abort();
  }

  controladorBusquedaMapa = new AbortController();
  const signal = controladorBusquedaMapa.signal;

  setEstadoMapa('Buscando ubicación e intersección...', 'var(--warning)');

  try {
    const calles = extraerCallesInterseccion(consulta);

    // Si se ingresan dos calles, se busca el nodo compartido por ambas.
    // No se confunde la ubicación aproximada de una vía con el cruce exacto.
    if (calles.length === 2) {
      setEstadoMapa(
        'Buscando el cruce exacto de ambas calles en OpenStreetMap...',
        'var(--warning)'
      );

      const nodos = await buscarInterseccionOverpass(
        calles[0],
        calles[1],
        signal
      );

      if (idBusqueda !== secuenciaBusquedaMapa) return;

      if (!nodos.length) {
        setEstadoMapa(
          'No se encontró un cruce conectado para esas dos calles en CABA. Verificá los nombres o marcá el punto manualmente.',
          'var(--warning)'
        );
        return;
      }

      const centroActual = mapaLeaflet.getCenter();

      // Si hay más de un nodo común, se elige el más cercano al centro
      // actual del mapa; el usuario puede modificarlo con un clic manual.
      nodos.sort((a, b) =>
        mapaLeaflet.distance(
          [Number(a.lat), Number(a.lon)],
          centroActual
        ) -
        mapaLeaflet.distance(
          [Number(b.lat), Number(b.lon)],
          centroActual
        )
      );

      const nodo = nodos[0];
      const etiqueta = calles[0] + ' y ' + calles[1];

      colocarMarcadorEnMapa(
        Number(nodo.lat),
        Number(nodo.lon),
        18,
        etiqueta
      );

      setEstadoMapa(
        'Intersección localizada: ' + etiqueta +
        (nodos.length > 1
          ? ' (se seleccionó el cruce más cercano al centro del mapa).'
          : '.'),
        'var(--success)'
      );
      return;
    }

    // Para direcciones o búsquedas de una sola calle se conserva Nominatim.
    const variantes = construirVariantesBusquedaCABA(consulta);

    for (const variante of variantes) {
      if (idBusqueda !== secuenciaBusquedaMapa) return;

      const hallado = await consultarNominatimCABA(variante, signal);

      if (hallado) {
        const lat = Number(hallado.lat);
        const lng = Number(hallado.lon);

        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

        colocarMarcadorEnMapa(lat, lng, 18, consulta);

        setEstadoMapa(
          'Ubicación encontrada: ' + hallado.display_name
            .split(',')
            .slice(0, 4)
            .join(', ') +
          '. Para un cruce exacto, ingresá las dos calles separadas por “y”.',
          'var(--success)'
        );
        return;
      }
    }

    if (idBusqueda !== secuenciaBusquedaMapa) return;

    setEstadoMapa(
      'No se encontró la ubicación. Podés marcarla manualmente en el mapa.',
      'var(--warning)'
    );
  } catch (error) {
    if (error.name === 'AbortError') return;

    console.error('Error de búsqueda geográfica:', error);

    setEstadoMapa(
      'Error al consultar el callejero. Podés ubicar el punto manualmente.',
      'var(--danger)'
    );
  }
}

// ------------------------------------------------------------
// 7. CONSULTA OVERPASS: GEOMETRÍA DE CALLES
// ------------------------------------------------------------

async function obtenerCallesCercanasOverpass(lat, lng, radioMetros = 220) {
  lat = normalizarCoordenada(lat);
  lng = normalizarCoordenada(lng);
  if (lat === null || lng === null) throw new Error('Coordenadas inválidas.');
  const query = `
    [out:json][timeout:25];
    way["highway"](around:${radioMetros},${lat},${lng});
    out body geom;
  `;
  const endpoints = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter'
  ];
  const errores = [];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 55000);
  try {
    for (const endpoint of endpoints) {
      for (const metodo of ['POST', 'GET']) {
        try {
          const opciones = metodo === 'POST'
            ? { method: 'POST', headers: {
                'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
                'Accept': 'application/json'
              }, body: 'data=' + encodeURIComponent(query), signal: controller.signal }
            : { method: 'GET', headers: { 'Accept': 'application/json' }, signal: controller.signal };
          const url = metodo === 'GET' ? endpoint + '?data=' + encodeURIComponent(query) : endpoint;
          const resp = await fetch(url, opciones);
          if (!resp.ok) {
            errores.push(new Error(new URL(endpoint).hostname + ' ' + metodo + ': HTTP ' + resp.status));
            continue;
          }
          const data = await resp.json();
          if (data.remark) errores.push(new Error(String(data.remark).slice(0, 180)));
          const vias = Array.isArray(data.elements) ? data.elements.filter(w =>
            w.type === 'way' && Array.isArray(w.geometry) && w.geometry.length >= 2 &&
            w.geometry.every(p => Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lon)))
          ) : [];
          if (vias.length) return vias;
          errores.push(new Error(new URL(endpoint).hostname + ' respondió sin geometrías viales (método ' + metodo + ').'));
        } catch (error) {
          if (error.name === 'AbortError') throw error;
          errores.push(new Error(new URL(endpoint).hostname + ' ' + metodo + ': ' + (error.message || 'error de red/CORS')));
        }
      }
    }
    throw new Error(errores.map(e => e.message).join(' | ') || 'Los servidores cartográficos no devolvieron datos.');
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('Overpass superó el tiempo máximo de espera (55 segundos).');
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

// ------------------------------------------------------------
// 8. REPRESENTACIÓN CARTOGRÁFICA CON ESCALA UNIFORME
// ------------------------------------------------------------

function dibujarCallesRealesEnCanvas(
  ctx,
  width,
  height,
  latCenter,
  lngCenter,
  ways,
  lugarTexto,
  alcanceMetros = 50
) {
  const topMargin = 42;
  const bottomMargin = 48;
  const sideMargin = 35;

  const drawW = width - sideMargin * 2;
  const drawH = height - topMargin - bottomMargin;

  const metersPerDegLat = 111320;

  const metersPerDegLng =
    111320 * Math.cos(latCenter * Math.PI / 180);

  const halfSpanMeters = Math.max(5, Number(alcanceMetros) || 50);

  // MISMA ESCALA EN LOS DOS EJES.
  const escala = Math.min(
    drawW / (halfSpanMeters * 2),
    drawH / (halfSpanMeters * 2)
  );

  const toCanvasPt = pt => {
    const dx =
      (pt.lon - lngCenter) * metersPerDegLng;

    const dy =
      (pt.lat - latCenter) * metersPerDegLat;

    return {
      x: sideMargin + drawW / 2 + dx * escala,
      y: topMargin + drawH / 2 - dy * escala
    };
  };

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, width, height);

  // Grilla.
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;

  for (let x = 0; x < width; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }

  for (let y = 0; y < height; y += 40) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  const etiquetasDibujadas = new Set();

  ways.forEach(way => {
    if (!Array.isArray(way.geometry) ||
        way.geometry.length < 2) return;

    const hw = way.tags?.highway || '';

    const esAvenida =
      /^(motorway|trunk|primary|secondary)$/.test(hw);

    const ancho = esAvenida ? 18 : 11;

    const puntos = way.geometry
      .map(p => ({
        lat: Number(p.lat),
        lon: Number(p.lon)
      }))
      .filter(p =>
        Number.isFinite(p.lat) &&
        Number.isFinite(p.lon)
      )
      .map(toCanvasPt);

    if (puntos.length < 2) return;

    const trazar = () => {
      ctx.beginPath();

      puntos.forEach((p, i) => {
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
    };

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Borde de calzada.
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = ancho + 3;
    trazar();
    ctx.stroke();

    // Interior de calzada.
    ctx.strokeStyle = esAvenida
      ? '#e2e8f0'
      : '#f1f5f9';

    ctx.lineWidth = ancho;
    trazar();
    ctx.stroke();

    // Eje.
    ctx.save();
    ctx.setLineDash([7, 6]);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1;
    trazar();
    ctx.stroke();
    ctx.restore();

    const nombre = (way.tags?.name || '').trim();

    if (nombre && !etiquetasDibujadas.has(nombre.toLowerCase())) {
      const puntoMedio = puntos[
        Math.floor(puntos.length / 2)
      ];

      if (
        puntoMedio.x > 45 &&
        puntoMedio.x < width - 45 &&
        puntoMedio.y > topMargin &&
        puntoMedio.y < height - bottomMargin
      ) {
        etiquetasDibujadas.add(nombre.toLowerCase());

        ctx.save();

        ctx.font = 'bold 11px Arial';

        const texto = nombre.length > 32
          ? nombre.slice(0, 29) + '...'
          : nombre;

        const anchoTexto = ctx.measureText(texto).width + 12;

        ctx.fillStyle = 'rgba(255,255,255,.94)';
        ctx.fillRect(
          puntoMedio.x - anchoTexto / 2,
          puntoMedio.y - 10,
          anchoTexto,
          20
        );

        ctx.strokeStyle = '#94a3b8';
        ctx.strokeRect(
          puntoMedio.x - anchoTexto / 2,
          puntoMedio.y - 10,
          anchoTexto,
          20
        );

        ctx.fillStyle = '#0f172a';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(texto, puntoMedio.x, puntoMedio.y);

        ctx.restore();
      }
    }
  });

  // Centro geográfico.
  const centro = toCanvasPt({
    lat: latCenter,
    lon: lngCenter
  });

  ctx.save();
  ctx.strokeStyle = '#2563eb';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(centro.x, centro.y, 9, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(37,99,235,.18)';
  ctx.fill();
  ctx.restore();

  dibujarEncabezadoPlano(
    ctx,
    width,
    lugarTexto,
    'TRAZADO VIAL OBTENIDO DE OPENSTREETMAP'
  );
}

// ------------------------------------------------------------
// 9. PLANO ESQUEMÁTICO DE RESPALDO
// ------------------------------------------------------------

function dibujarEncabezadoPlano(ctx, width, lugar, titulo) {
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 12px Arial';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  ctx.fillText(
    `${titulo} — ${lugar}`,
    16,
    21,
    width - 32
  );
}

// ------------------------------------------------------------
// 10. IMPORTAR PLANO AL LIENZO
// ------------------------------------------------------------

async function importarPlanoCallejeroAlLienzo() {
  if (!mapaLeaflet) {
    alert('Abrí o buscá primero en el mapa callejero.');
    return;
  }

  const hayPuntoSeleccionado = ultimaInterseccionInfo &&
    normalizarCoordenada(ultimaInterseccionInfo.lat) !== null &&
    normalizarCoordenada(ultimaInterseccionInfo.lng) !== null;

  const centro = hayPuntoSeleccionado
    ? { lat: Number(ultimaInterseccionInfo.lat), lng: Number(ultimaInterseccionInfo.lng) }
    : mapaLeaflet.getCenter();

  setEstadoMapa('Obteniendo geometría vial editable...', 'var(--warning)');

  try {
    const inputAlcance = obtenerElemento('alcanceRecorteMetros');
    const alcanceMetros = Math.max(5, Math.min(500, Number(inputAlcance?.value) || 50));
    if (inputAlcance) inputAlcance.value = String(alcanceMetros);

    const ways = await obtenerCallesCercanasOverpass(centro.lat, centro.lng, alcanceMetros);
    const validas = ways.filter(w =>
      Array.isArray(w.geometry) &&
      w.geometry.filter(p => Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lon))).length >= 2
    );
    if (!validas.length) throw new Error('No se encontraron segmentos viales editables para el punto.');

    const canvas = obtenerElemento('canvasCroquis');
    if (!canvas) throw new Error('No se encontró el lienzo del Anexo II.');
    const width = canvas.width, height = canvas.height;
    const topMargin = 42, bottomMargin = 48, sideMargin = 35;
    const drawW = width - sideMargin * 2;
    const drawH = height - topMargin - bottomMargin;
    const metersLat = 111320;
    const metersLng = 111320 * Math.cos(centro.lat * Math.PI / 180);
    // Zoom moderado sobre la intersección: conserva proporciones y centra el punto.
    // 1.35x permite distinguir mejor la calzada sin perder demasiado entorno.
    const zoomCalzada = 1.35 * zoomCroquisVial;
    const escala = Math.min(drawW / (alcanceMetros * 2), drawH / (alcanceMetros * 2)) * zoomCalzada;

    const aPuntoCanvas = p => ({
      x: sideMargin + drawW / 2 + (Number(p.lon) - centro.lng) * metersLng * escala,
      y: topMargin + drawH / 2 - (Number(p.lat) - centro.lat) * metersLat * escala
    });

    const nuevos = [];
    validas.forEach((way, indice) => {
      // out body geom devuelve en paralelo las referencias OSM de cada nodo
      // y las coordenadas. Se conserva esa correspondencia para mantener
      // conectadas las calles cuando se edita un tramo o un vértice.
      const geometriaConNodos = way.geometry
        .map((p, indicePunto) => ({
          lat: Number(p.lat),
          lon: Number(p.lon),
          nodoOSM: Array.isArray(way.nodes) ? way.nodes[indicePunto] ?? null : null
        }))
        .filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lon));

      const puntosAbsolutos = geometriaConNodos.map(aPuntoCanvas);
      if (puntosAbsolutos.length < 2) return;

      const minX = Math.min(...puntosAbsolutos.map(p => p.x));
      const maxX = Math.max(...puntosAbsolutos.map(p => p.x));
      const minY = Math.min(...puntosAbsolutos.map(p => p.y));
      const maxY = Math.max(...puntosAbsolutos.map(p => p.y));
      const x = (minX + maxX) / 2;
      const y = (minY + maxY) / 2;
      const highway = way.tags?.highway || 'residential';
      const anchoBase = /^(motorway|trunk|primary|secondary)$/.test(highway) ? 18 : 11;
      const ancho = anchoBase * zoomCalzada;

      nuevos.push({
        id: 'via-osm-' + (way.id || indice) + '-' + Date.now(),
        tipo: 'via',
        x, y,
        puntos: puntosAbsolutos.map(p => ({ x: p.x - x, y: p.y - y })),
        nodosOSM: geometriaConNodos.map(p => p.nodoOSM),
        nombre: way.tags?.name || '',
        highway,
        ancho,
        texto: way.tags?.name || '',
        rotacion: 0,
        origen: 'OpenStreetMap',
        osmId: way.id || null
      });
    });

    if (!nuevos.length) throw new Error('La respuesta cartográfica no contiene geometrías válidas.');

    // El mapa se incorpora como objetos vectoriales independientes.
    // Cada tramo conserva sus vértices y puede moverse o editarse.
    elementosCroquis.push(...nuevos);
    elementoSeleccionadoIdx = -1;
    fondoPlanoImg = null;
    dibujarCroquis();

    setEstadoMapa(
      'Se incorporaron ' + nuevos.length +
      ' tramos viales editables. Seleccioná Mover / Arrastrar para desplazar un tramo o uno de sus vértices.',
      'var(--success)'
    );
  } catch (error) {
    console.error('Error importando geometría vial editable:', error);
    setEstadoMapa(
      'No se pudo importar el trazado editable: ' + (error.message || 'error desconocido') +
      '. No se modificó el croquis.',
      'var(--danger)'
    );
  }
}

function limpiarFondoCroquis() {
  fondoPlanoImg = null;
  dibujarCroquis();
}

// ------------------------------------------------------------
// 11. HERRAMIENTAS DE DIBUJO
// ------------------------------------------------------------

function instalarHerramientasPlantillasViales() {
  const fila = document.getElementById('tool-linea')?.parentElement;
  if (!fila || document.getElementById('tool-plantillaVial')) return;

  const selector = document.createElement('select');
  selector.id = 'croquisPlantillaVialTipo';
  selector.setAttribute('aria-label', 'Tipo de plantilla vial');
  selector.style.cssText = [
    'min-width:220px',
    'max-width:100%',
    'padding:7px 9px',
    'border:1px solid var(--border)',
    'border-radius:6px',
    'background:#0f172a',
    'color:#e2e8f0',
    'font-size:0.82rem'
  ].join(';');

  [
    ['calleReferencia', 'Calle con extremo de referencia'],
    ['cruce', 'Cruce en cruz'],
    ['desplazadaDerecha', 'Intersección desplazada a la derecha'],
    ['desplazadaIzquierda', 'Intersección desplazada a la izquierda']
  ].forEach(([valor, texto]) => {
    const opcion = document.createElement('option');
    opcion.value = valor;
    opcion.textContent = texto;
    selector.appendChild(opcion);
  });

  const boton = document.createElement('button');
  boton.type = 'button';
  boton.className = 'tool-btn';
  boton.id = 'tool-plantillaVial';
  boton.textContent = '🛣️ Insertar plantilla vial';
  boton.setAttribute('onclick', "seleccionarHerramienta('plantillaVial', this)");

  selector.addEventListener('change', () => {
    if (herramientaActual === 'plantillaVial') {
      const etiqueta = obtenerElemento('croquisEtiqueta');
      if (etiqueta) etiqueta.value = obtenerNombrePlantillaVial(selector.value);
    }
  });

  fila.appendChild(selector);
  fila.appendChild(boton);

  // Controles independientes de largo y ancho para plantillas viales.
  const dimensiones = document.createElement('div');
  dimensiones.id = 'croquisPlantillaDimensiones';
  dimensiones.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:6px 10px;border:1px solid var(--border);border-radius:8px;';
  dimensiones.innerHTML = '<label style="font-size:.78rem">Largo <input id="croquisPlantillaLargo" type="range" min="50" max="200" step="5" value="100" disabled></label><output id="croquisPlantillaLargoValor">100%</output><label style="font-size:.78rem">Ancho <input id="croquisPlantillaAncho" type="range" min="50" max="200" step="5" value="100" disabled></label><output id="croquisPlantillaAnchoValor">100%</output>';
  fila.appendChild(dimensiones);

  const enlazarDimension = (id, propiedad, salidaId) => {
    const control = document.getElementById(id);
    control.addEventListener('input', () => {
      const el = elementosCroquis[elementoSeleccionadoIdx];
      if (!el || el.tipo !== 'plantillaVial') return;
      const porcentaje = Math.max(50, Math.min(200, Number(control.value) || 100));
      el[propiedad] = porcentaje / 100;
      document.getElementById(salidaId).textContent = porcentaje + '%';
      dibujarCroquis();
    });
  };
  enlazarDimension('croquisPlantillaLargo', 'largoVisual', 'croquisPlantillaLargoValor');
  enlazarDimension('croquisPlantillaAncho', 'anchoVisual', 'croquisPlantillaAnchoValor');
}

function obtenerNombrePlantillaVial(tipo) {
  const nombres = {
    calleReferencia: 'REFERENCIA DE CALLE',
    cruce: 'INTERSECCIÓN',
    desplazadaDerecha: 'INTERSECCIÓN DESPLAZADA',
    desplazadaIzquierda: 'INTERSECCIÓN DESPLAZADA'
  };
  return nombres[tipo] || 'REFERENCIA DE CALLE';
}

function seleccionarHerramienta(tool, btnEl) {
  const config = CONFIG_CROQUIS[nivelDetalleCroquis];

  if (
    tool !== 'mover' &&
    !config.herramientas.includes(tool)
  ) {
    alert(
      `La herramienta ${TIPOS_CROQUIS[tool]?.nombre || tool} ` +
      `no está disponible en el nivel ${config.nombre}.`
    );
    return;
  }

  herramientaActual = tool;

  document.querySelectorAll('.tool-btn').forEach(btn => {
    btn.classList.remove('active');
  });

  if (btnEl) {
    btnEl.classList.add('active');
  }

  const etiqueta = obtenerElemento('croquisEtiqueta');

  if (!etiqueta) return;

  if (tool === 'vehiculo') {
    const numero =
      elementosCroquis.filter(e => e.tipo === 'vehiculo').length + 1;

    etiqueta.value = `V${numero}`;

  } else if (tool === 'moto') {
    const numero =
      elementosCroquis.filter(e => e.tipo === 'moto').length + 1;

    etiqueta.value = `M${numero}`;

  } else if (tool === 'camion') {
    const numero =
      elementosCroquis.filter(e => e.tipo === 'camion').length + 1;

    etiqueta.value = `C${numero}`;

  } else if (tool === 'camioneta') {
    const numero =
      elementosCroquis.filter(e => e.tipo === 'camioneta').length + 1;
    etiqueta.value = `CM${numero}`;

  } else if (tool === 'colectivo') {
    const numero =
      elementosCroquis.filter(e => e.tipo === 'colectivo').length + 1;
    etiqueta.value = `CO${numero}`;

  } else if (tool === 'camionAcoplado') {
    const numero =
      elementosCroquis.filter(e => e.tipo === 'camionAcoplado').length + 1;
    etiqueta.value = `CA${numero}`;

  } else if (tool === 'cota') {
    etiqueta.value = '3,20 m';

  } else if (tool === 'impacto') {
    etiqueta.value = 'PI';

  } else if (tool === 'cartel') {
    etiqueta.value =
      obtenerElemento('croquisCartelTipo')?.value || 'SEÑAL';

  } else if (tool === 'marcaCarril') {
    etiqueta.value = obtenerElemento('croquisMarcaCarrilTipo')?.value || 'CARRIL DISCONTINUO';

  } else if (tool === 'frenada') {
    etiqueta.value = 'HF1';

  } else if (tool === 'arrastre') {
    etiqueta.value = 'HA1';

  } else if (tool === 'vestigio') {
    etiqueta.value = 'VESTIGIO';

  } else if (tool === 'plantillaVial') {
    const tipo = obtenerElemento('croquisPlantillaVialTipo')?.value || 'calleReferencia';
    etiqueta.value = obtenerNombrePlantillaVial(tipo);
  }
}

// ------------------------------------------------------------
// 12. ROTACIÓN, BORRADO Y LIMPIEZA
// ------------------------------------------------------------

function rotarElementoSeleccionado() {
  const el = elementosCroquis[elementoSeleccionadoIdx];

  if (!el) return;

  const control = obtenerElemento('croquisRotacion');

  el.rotacion = Number(control?.value || 0);

  dibujarCroquis();
}

function borrarUltimoElementoCroquis() {
  if (!elementosCroquis.length) return;

  elementosCroquis.pop();

  elementoSeleccionadoIdx = elementosCroquis.length - 1;
  elementosSeleccionadosCroquis = [];
  actualizarPanelEscalaCroquis(elementosCroquis[elementoSeleccionadoIdx] || null);
  sincronizarCoordenadasPanelCroquis(elementosCroquis[elementoSeleccionadoIdx] || null, true);
  dibujarCroquis();
}

function eliminarElementoSeleccionado() {
  const seleccion = elementosSeleccionadosCroquis.filter(el => elementosCroquis.includes(el));
  if (seleccion.length > 1) {
    elementosCroquis = elementosCroquis.filter(el => !seleccion.includes(el));
  } else if (elementosCroquis[elementoSeleccionadoIdx]) {
    elementosCroquis.splice(elementoSeleccionadoIdx, 1);
  } else {
    return;
  }

  elementoSeleccionadoIdx = -1;
  elementosSeleccionadosCroquis = [];
  arrastrandoIdx = -1;
  actualizarPanelEscalaCroquis(null);
  sincronizarCoordenadasPanelCroquis(null, true);
  dibujarCroquis();
}

function limpiarElementosCroquis() {
  elementosCroquis = [];
  elementoSeleccionadoIdx = -1;
  elementosSeleccionadosCroquis = [];
  arrastrandoIdx = -1;
  actualizarPanelEscalaCroquis(null);
  sincronizarCoordenadasPanelCroquis(null, true);

  dibujarCroquis();
}

// ------------------------------------------------------------
// 13. COORDENADAS DEL CANVAS
// ------------------------------------------------------------

function getCanvasCoords(e) {
  const canvas = obtenerElemento('canvasCroquis');
  if (!canvas) return null;
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const puntoVista = {
    x: ((e.clientX - rect.left) / rect.width) * canvas.width,
    y: ((e.clientY - rect.top) / rect.height) * canvas.height
  };
  return transformarPuntoVistaAModelo(puntoVista, canvas);
}

// ------------------------------------------------------------
// 14. SELECCIÓN GEOMÉTRICA



// ------------------------------------------------------------
// 14. SELECCIÓN GEOMÉTRICA
// ------------------------------------------------------------

function obtenerRadioSeleccion(el) {
  const base = TIPOS_CROQUIS[el.tipo]?.radio || 30;
  const largo = Number(el.ancho || 1);
  return base * Math.max(1, largo);
}


// Control gráfico para girar el elemento seleccionado directamente con el puntero.
// Se excluyen por ahora los tramos viales importados: girar una sola vía OSM
// podría desenganchar los nodos que comparte con las calles vecinas.
function obtenerRadioBaseRotacionCroquis(el) {
  if (!el || el.tipo === 'via') return null;
  if (el.tipo === 'linea') {
    const dx = Number(el.x2) - Number(el.x);
    const dy = Number(el.y2) - Number(el.y);
    return Math.max(28, Math.min(90, Math.hypot(dx, dy) * 0.35));
  }
  if (el.tipo === 'cota') {
    const ax = Number.isFinite(Number(el.ax)) ? Number(el.ax) : -34;
    const ay = Number(el.ay) || 0;
    const bx = Number.isFinite(Number(el.bx)) ? Number(el.bx) : 34;
    const by = Number(el.by) || 0;
    return Math.max(30, Math.min(75, Math.max(Math.hypot(ax, ay), Math.hypot(bx, by))));
  }
  return Math.max(22, TIPOS_CROQUIS[el.tipo]?.radio || 30);
}

function obtenerPuntoControlRotacionCroquis(el) {
  const radio = obtenerRadioBaseRotacionCroquis(el);
  if (radio === null) return null;
  const escala = obtenerEscalaVisualCroquis(el);
  const distancia = (radio + 20) * escala;
  const angulo = (Number(el.rotacion) || 0) * Math.PI / 180;
  return {
    x: el.x + Math.sin(angulo) * distancia,
    y: el.y - Math.cos(angulo) * distancia
  };
}

function dibujarControlRotacionCroquis(ctx, el, escala) {
  const radio = obtenerRadioBaseRotacionCroquis(el);
  if (radio === null) return;
  const y = -(radio + 20);
  ctx.save();
  // Las dimensiones se compensan para mantener un asa fácil de tomar
  // aunque el símbolo tenga otra escala individual.
  ctx.strokeStyle = '#0f766e';
  ctx.fillStyle = '#ffffff';
  ctx.lineWidth = 1.8 / escala;
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(0, -Math.max(8, radio * 0.45));
  ctx.lineTo(0, y);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, y, 6 / escala, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, y, 2 / escala, 0, Math.PI * 2);
  ctx.fillStyle = '#0f766e';
  ctx.fill();
  ctx.restore();
}

function localizarControlRotacionCroquis(pt) {
  const el = elementosCroquis[elementoSeleccionadoIdx];
  if (!el || el.tipo === 'via') return null;
  const control = obtenerPuntoControlRotacionCroquis(el);
  if (!control) return null;
  const tolerancia = Math.max(7, 12 / zoomCroquisVial);
  return Math.hypot(pt.x - control.x, pt.y - control.y) <= tolerancia
    ? { idx: elementoSeleccionadoIdx }
    : null;
}



function localizarExtremoCotaEnPunto(pt) {
  const tolerancia = Math.max(2.5, 14 / zoomCroquisVial);
  for(let i=elementosCroquis.length-1;i>=0;i--){
    const el=elementosCroquis[i]; if(el.tipo!=='cota')continue;
    const ang=(Number(el.rotacion)||0)*Math.PI/180,escala=obtenerEscalaVisualCroquis(el);
    const punto=(x,y)=>({x:el.x+escala*(x*Math.cos(ang)-y*Math.sin(ang)),y:el.y+escala*(x*Math.sin(ang)+y*Math.cos(ang))});
    const extremos=[
      {nombre:'a',p:punto(Number.isFinite(Number(el.ax))?Number(el.ax):-34,Number(el.ay)||0)},
      {nombre:'b',p:punto(Number.isFinite(Number(el.bx))?Number(el.bx):34,Number(el.by)||0)}
    ];
    for(const extremo of extremos)if(Math.hypot(pt.x-extremo.p.x,pt.y-extremo.p.y)<=tolerancia)return{idx:i,extremo:extremo.nombre};
  }
  return null;
}



function actualizarValorCotaSeleccionada(valor) {
  const el = elementosCroquis[elementoSeleccionadoIdx];
  if (!el) return;
  if (el.tipo === 'via') {
    el.nombre = valor;
    el.texto = valor;
  } else {
    el.texto = valor;
  }
  dibujarCroquis();
}
function actualizarTipoCartelSeleccionado(valor) {
  const input = obtenerElemento('croquisEtiqueta');
  if (input) input.value = valor;
  const el = elementosCroquis[elementoSeleccionadoIdx];
  if (el && el.tipo === 'cartel') {
    el.texto = valor;
    dibujarCroquis();
  }
}

function actualizarTipoMarcaCarrilSeleccionada(valor) {
  const input = obtenerElemento('croquisEtiqueta');
  if (input) input.value = valor;
  const el = elementosCroquis[elementoSeleccionadoIdx];
  if (el && el.tipo === 'marcaCarril') {
    el.texto = valor;
    dibujarCroquis();
  }
}
function actualizarEscalaVisualSeleccionada(valor) {
  const el = elementosCroquis[elementoSeleccionadoIdx];
  if (!el) return;

  const porcentaje = Math.max(50, Math.min(150, Number(valor) || 100));
  el.escalaVisual = porcentaje / 100;

  const out = obtenerElemento('croquisEscalaValor');
  if (out) out.textContent = porcentaje + '%';

  dibujarCroquis();
}

function limitarDimensionDirectaCroquis(valor, minimo = 0.4, maximo = 3.5) {
  return Math.max(minimo, Math.min(maximo, Number(valor) || 1));
}

function obtenerPuntoLocalElementoCroquis(el, puntoGlobal) {
  const angulo = -((Number(el.rotacion) || 0) * Math.PI / 180);
  const escala = obtenerEscalaVisualCroquis(el);
  const dx = puntoGlobal.x - Number(el.x || 0);
  const dy = puntoGlobal.y - Number(el.y || 0);
  return {
    x: (dx * Math.cos(angulo) - dy * Math.sin(angulo)) / escala,
    y: (dx * Math.sin(angulo) + dy * Math.cos(angulo)) / escala
  };
}

function obtenerControlesDimensionCroquis(el) {
  if (!el) return [];
  if (el.tipo === 'flecha') {
    const largo = limitarDimensionDirectaCroquis(el.largoVisual);
    const ancho = limitarDimensionDirectaCroquis(el.anchoVisual);
    return [
      { dimension: 'largo', x: 35 * largo, y: 0, color: '#0369a1' },
      { dimension: 'ancho', x: 0, y: 11 * ancho, color: '#7c3aed' }
    ];
  }
  if (el.tipo === 'senda') {
    const largo = limitarDimensionDirectaCroquis(el.largoVisual);
    const ancho = limitarDimensionDirectaCroquis(el.anchoVisual);
    return [
      { dimension: 'largo', x: 45 * largo, y: 0, color: '#0369a1' },
      { dimension: 'ancho', x: 0, y: 24 * ancho, color: '#7c3aed' }
    ];
  }
  if (el.tipo === 'linea') {
    const dx = Number(el.x2) - Number(el.x);
    const dy = Number(el.y2) - Number(el.y);
    const longitud = Math.hypot(dx, dy);
    if (longitud < 0.001) return [];
    const grosor = Math.max(0.5, Math.min(4, Number(el.grosorVisual) || 1));
    const normalX = -dy / longitud;
    const normalY = dx / longitud;
    return [{
      dimension: 'ancho',
      x: dx / 2 + normalX * 11 * grosor,
      y: dy / 2 + normalY * 11 * grosor,
      color: '#7c3aed'
    }];
  }
  if (el.tipo === 'detencion') {
    const largo = limitarDimensionDirectaCroquis(el.largoVisual);
    const ancho = limitarDimensionDirectaCroquis(el.anchoVisual);
    return [
      { dimension: 'largo', x: 0, y: 32 * largo, color: '#0369a1' },
      { dimension: 'ancho', x: 8 * ancho, y: 0, color: '#7c3aed' }
    ];
  }
  if (el.tipo === 'flechaVial') {
    const largo = limitarDimensionDirectaCroquis(el.largoVisual);
    const ancho = limitarDimensionDirectaCroquis(el.anchoVisual);
    return [
      { dimension: 'largo', x: 38 * largo, y: 0, color: '#0369a1' },
      { dimension: 'ancho', x: 0, y: 15 * ancho, color: '#7c3aed' }
    ];
  }
  if (el.tipo === 'dobleAmarilla') {
    const largo = limitarDimensionDirectaCroquis(el.largoVisual);
    const ancho = limitarDimensionDirectaCroquis(el.anchoVisual);
    return [
      { dimension: 'largo', x: 48 * largo, y: 0, color: '#0369a1' },
      { dimension: 'ancho', x: 0, y: 9 * ancho, color: '#7c3aed' }
    ];
  }
  if (el.tipo === 'marcaCarril') {
    const largo = limitarDimensionDirectaCroquis(el.largoVisual);
    const ancho = limitarDimensionDirectaCroquis(el.anchoVisual);
    return [
      { dimension: 'largo', x: 50 * largo, y: 0, color: '#0369a1' },
      { dimension: 'ancho', x: 0, y: 9 * ancho, color: '#7c3aed' }
    ];
  }
  return [];
}

function dibujarAsaDimensionCroquis(ctx, x, y, color, escalaSimbolo = 1) {
  const radio = 6.5 / Math.max(0.5, escalaSimbolo);
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, radio, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 2 / Math.max(0.5, escalaSimbolo);
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, radio * 0.28, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function dibujarControlesDimensionCroquis(ctx, el, escalaSimbolo = 1) {
  obtenerControlesDimensionCroquis(el).forEach(control => {
    dibujarAsaDimensionCroquis(ctx, control.x, control.y, control.color, escalaSimbolo);
  });
}

function localizarControlDimensionCroquis(pt) {
  const idx = elementoSeleccionadoIdx;
  const el = elementosCroquis[idx];
  if (!el || !['flecha', 'senda', 'linea', 'detencion', 'flechaVial', 'dobleAmarilla', 'marcaCarril'].includes(el.tipo)) return null;

  const local = obtenerPuntoLocalElementoCroquis(el, pt);
  const escala = obtenerEscalaVisualCroquis(el);
  const tolerancia = Math.max(3, 13 / (zoomCroquisVial * escala));
  const control = obtenerControlesDimensionCroquis(el)
    .find(item => Math.hypot(local.x - item.x, local.y - item.y) <= tolerancia);

  return control ? { idx, dimension: control.dimension } : null;
}

function localizarExtremoLineaEnPunto(pt) {
  const el=elementosCroquis[elementoSeleccionadoIdx];if(!el||el.tipo!=='linea')return null;
  const ang=(Number(el.rotacion)||0)*Math.PI/180,escala=obtenerEscalaVisualCroquis(el);
  const dx=(Number(el.x2)-Number(el.x))*escala,dy=(Number(el.y2)-Number(el.y))*escala;
  const fin={x:el.x+dx*Math.cos(ang)-dy*Math.sin(ang),y:el.y+dx*Math.sin(ang)+dy*Math.cos(ang)};
  const tol=Math.max(3,11/zoomCroquisVial);
  if(Math.hypot(pt.x-el.x,pt.y-el.y)<=tol)return'a';
  if(Math.hypot(pt.x-fin.x,pt.y-fin.y)<=tol)return'b';
  return null;
}



function actualizarPanelEscalaCroquis(el) {
  const esVia = el?.tipo === 'via';
  const etiqueta = document.querySelector('label[for="croquisEscala"]');
  const subtitulo = document.querySelector('.croquis-escala-valor label');
  const control = obtenerElemento('croquisEscala');

  if (etiqueta) {
    etiqueta.textContent = esVia
      ? 'Ancho visual de la calzada'
      : 'Tamaño gráfico del elemento seleccionado';
  }
  if (subtitulo) {
    subtitulo.textContent = esVia ? 'Ajuste de ancho' : 'Escala individual';
  }
  if (control) {
    control.disabled = !el;
    control.value = String(Math.round((Number(el?.escalaVisual) || 1) * 100));
  }

  const salida = obtenerElemento('croquisEscalaValor');
  if (salida) salida.textContent = (Number(control?.value) || 100) + '%';

  const esPlantilla = el?.tipo === 'plantillaVial';
  [['croquisPlantillaLargo', 'largoVisual', 'croquisPlantillaLargoValor'],
   ['croquisPlantillaAncho', 'anchoVisual', 'croquisPlantillaAnchoValor']].forEach(([id, propiedad, salidaId]) => {
    const dimension = obtenerElemento(id);
    const valor = Math.round((Number(el?.[propiedad]) || 1) * 100);
    if (dimension) {
      dimension.disabled = !esPlantilla;
      dimension.value = String(valor);
    }
    const etiqueta = obtenerElemento(salidaId);
    if (etiqueta) etiqueta.textContent = valor + '%';
  });
}

function sincronizarCoordenadasPanelCroquis(el = elementosCroquis[elementoSeleccionadoIdx], forzar = false) {
  const campoX = obtenerElemento('croquisPosicionX');
  const campoY = obtenerElemento('croquisPosicionY');
  const activo = document.activeElement;

  [campoX, campoY].forEach((campo, indice) => {
    if (!campo || (!forzar && activo === campo)) return;
    campo.disabled = !el;
    campo.value = el
      ? String(Math.round((Number(indice === 0 ? el.x : el.y) || 0) * 10) / 10)
      : '';
  });
}

function actualizarPosicionElementoSeleccionado() {
  const el = elementosCroquis[elementoSeleccionadoIdx];
  if (!el) return;

  const x = Number(obtenerElemento('croquisPosicionX')?.value);
  const y = Number(obtenerElemento('croquisPosicionY')?.value);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;

  const dx = x - Number(el.x || 0);
  const dy = y - Number(el.y || 0);
  if (el.tipo === 'via') propagarTraslacionViaCompartida(el, dx, dy);
  if (el.tipo === 'linea') {
    el.x2 = Number(el.x2) + dx;
    el.y2 = Number(el.y2) + dy;
  }
  el.x = x;
  el.y = y;
  dibujarCroquis();
}

function enfocarElementoCroquis(el) {
  const idx = elementosCroquis.indexOf(el);
  if (idx < 0) return;
  elementoSeleccionadoIdx = idx;
  verticeViaSeleccionado = null;
  herramientaActual = 'mover';
  document.querySelectorAll('.tool-btn').forEach(btn => {
    btn.classList.toggle('active', obtenerHerramientaDeBoton(btn) === 'mover');
  });
  const etiqueta = obtenerElemento('croquisEtiqueta');
  if (etiqueta) etiqueta.value = el.tipo === 'via' ? (el.nombre || '') : (el.texto || '');
  const rotacion = obtenerElemento('croquisRotacion');
  if (rotacion) rotacion.value = Number(el.rotacion) || 0;
  actualizarPanelEscalaCroquis(el);
  sincronizarCoordenadasPanelCroquis(el);
  if (el.tipo === 'cartel') {
    const selector = obtenerElemento('croquisCartelTipo');
    if (selector && [...selector.options].some(o => o.value === el.texto)) selector.value = el.texto;
  }
  if (el.tipo === 'marcaCarril') {
    const selector = obtenerElemento('croquisMarcaCarrilTipo');
    if (selector && [...selector.options].some(o => o.value === el.texto)) selector.value = el.texto;
  }
}

function seleccionarElementoParaEdicion(idx) {
  const el = elementosCroquis[idx];
  if (!el) return;
  elementosSeleccionadosCroquis = [el];
  enfocarElementoCroquis(el);
}



function obtenerElementosEnPunto(pt) {
  const tolerancia = Math.max(2, 10 / zoomCroquisVial);
  const resultados = [];

  // El orden coincide con la representación visual: símbolos primero
  // (de arriba hacia abajo) y luego tramos viales.
  [false, true].forEach(esVia => {
    for (let i = elementosCroquis.length - 1; i >= 0; i--) {
      const el = elementosCroquis[i];
      if ((el.tipo === 'via') !== esVia) continue;

      const dx = pt.x - el.x;
      const dy = pt.y - el.y;
      const ang = -((Number(el.rotacion) || 0) * Math.PI / 180);
      const local = {
        x: dx * Math.cos(ang) - dy * Math.sin(ang),
        y: dx * Math.sin(ang) + dy * Math.cos(ang)
      };

      if (el.tipo === 'via' && Array.isArray(el.puntos) && el.puntos.length >= 2) {
        const anchoVisual = (Number(el.ancho) || 11) * obtenerEscalaVisualCroquis(el);
        let coincide = false;
        for (let j = 1; j < el.puntos.length; j++) {
          if (
            distanciaPuntoSegmento(
              local,
              el.puntos[j - 1],
              el.puntos[j]
            ) <= Math.max(tolerancia, anchoVisual / 2 + 4)
          ) {
            coincide = true;
            break;
          }
        }
        if (coincide) resultados.push(i);
        continue;
      }

      const escala = obtenerEscalaVisualCroquis(el);
      const localSimbolo = { x: local.x / escala, y: local.y / escala };

      if (el.tipo === 'linea') {
        const fin = {
          x: Number(el.x2) - Number(el.x),
          y: Number(el.y2) - Number(el.y)
        };
        if (distanciaPuntoSegmento(localSimbolo, { x: 0, y: 0 }, fin) <= tolerancia + 2) {
          resultados.push(i);
        }
        continue;
      }

      if (el.tipo === 'colectivo' || el.tipo === 'camionAcoplado') {
        const limites = el.tipo === 'colectivo'
          ? { minX: -66, maxX: 66, minY: -20, maxY: 20 }
          : { minX: -114, maxX: 112, minY: -23, maxY: 23 };
        if (
          localSimbolo.x >= limites.minX - tolerancia &&
          localSimbolo.x <= limites.maxX + tolerancia &&
          localSimbolo.y >= limites.minY - tolerancia &&
          localSimbolo.y <= limites.maxY + tolerancia
        ) resultados.push(i);
        continue;
      }

      if (el.tipo === 'cota') {
        const a = {
          x: Number.isFinite(Number(el.ax)) ? Number(el.ax) : -34,
          y: Number(el.ay) || 0
        };
        const b = {
          x: Number.isFinite(Number(el.bx)) ? Number(el.bx) : 34,
          y: Number(el.by) || 0
        };
        if (
          distanciaPuntoSegmento(localSimbolo, a, b) <= tolerancia + 3 ||
          (Math.abs(localSimbolo.x) <= 42 && localSimbolo.y >= -35 && localSimbolo.y <= 8)
        ) {
          resultados.push(i);
        }
        continue;
      }

      const radio = Math.max(12, obtenerRadioSeleccion(el));
      if (Math.abs(localSimbolo.x) <= radio && Math.abs(localSimbolo.y) <= radio) {
        resultados.push(i);
      }
    }
  });

  return resultados;
}

function localizarElementoEnPunto(pt) {
  const candidatos = obtenerElementosEnPunto(pt);
  return candidatos.length ? candidatos[0] : -1;
}

// ------------------------------------------------------------
// 15. EVENTOS DEL LIENZO — POINTER EVENTS



// ------------------------------------------------------------
// 15. EVENTOS DEL LIENZO — POINTER EVENTS
// ------------------------------------------------------------

let dibujoCroquisPendiente = false;

function programarDibujoCroquis() {
  if (dibujoCroquisPendiente) return;
  dibujoCroquisPendiente = true;
  requestAnimationFrame(() => {
    dibujoCroquisPendiente = false;
    dibujarCroquis();
  });
}

function inicializarEventosCanvas() {
  const canvas = obtenerElemento('canvasCroquis');
  if (!canvas || canvas.dataset.eventosInicializados) return;
  canvas.dataset.eventosInicializados = 'true';
  canvas.style.touchAction = 'pan-y';
  instalarHerramientasPlantillasViales();

  let extremoCotaArrastrado = null;
  let extremoLineaArrastrado = null;
  let dimensionCroquisArrastrada = null;
  let verticeViaArrastrado = null;
  let rotandoElementoIdx = -1;
  let anguloInicialGiro = 0;
  let rotacionInicialGiro = 0;
  let arrastrandoGrupoCroquis = null;
  let ultimoPuntoArrastreGrupo = null;

  function actualizarSeleccionTrasToggle(el) {
    if (elementosSeleccionadosCroquis.includes(el)) {
      elementosSeleccionadosCroquis = elementosSeleccionadosCroquis.filter(item => item !== el);
    } else {
      elementosSeleccionadosCroquis.push(el);
    }

    if (!elementosSeleccionadosCroquis.length) {
      elementoSeleccionadoIdx = -1;
      actualizarPanelEscalaCroquis(null);
      sincronizarCoordenadasPanelCroquis(null, true);
      return;
    }

    const principal = elementosSeleccionadosCroquis.includes(el)
      ? el
      : elementosSeleccionadosCroquis[elementosSeleccionadosCroquis.length - 1];
    enfocarElementoCroquis(principal);
  }

  function duplicarSeleccionCroquis() {
    const originales = elementosSeleccionadosCroquis.filter(el =>
      elementosCroquis.includes(el) && el.tipo !== 'via' && !el.fijo
    );
    if (!originales.length) return;

    const copias = originales.map((el, indice) => {
      const copia = JSON.parse(JSON.stringify(el));
      copia.id = 'croquis-dup-' + Date.now() + '-' +
        indice + '-' + Math.random().toString(36).slice(2, 7);
      copia.x = Number(copia.x) + 20;
      copia.y = Number(copia.y) + 20;
      if (copia.tipo === 'linea') {
        copia.x2 = Number(copia.x2) + 20;
        copia.y2 = Number(copia.y2) + 20;
      }
      return copia;
    });

    elementosCroquis.push(...copias);
    elementosSeleccionadosCroquis = copias;
    enfocarElementoCroquis(copias[copias.length - 1]);
    dibujarCroquis();
  }

  function obtenerSeleccionOrganizableCroquis() {
    // Las vías importadas mantienen su geometría y no participan
    // en las operaciones automáticas de alineación/distribución.
    return elementosSeleccionadosCroquis.filter(el =>
      elementosCroquis.includes(el) && el.tipo !== 'via'
    );
  }

  function obtenerAnclaOrganizacionCroquis(el, eje) {
    // Las líneas se organizan por su punto medio visual, contemplando
    // la rotación y la escala que aplica el motor de dibujo.
    if (el.tipo === 'linea') {
      const dx = Number(el.x2) - Number(el.x);
      const dy = Number(el.y2) - Number(el.y);
      const angulo = (Number(el.rotacion) || 0) * Math.PI / 180;
      const escala = obtenerEscalaVisualCroquis(el);
      const medioX = Number(el.x) + escala * (dx * Math.cos(angulo) - dy * Math.sin(angulo)) / 2;
      const medioY = Number(el.y) + escala * (dx * Math.sin(angulo) + dy * Math.cos(angulo)) / 2;
      return eje === 'x' ? medioX : medioY;
    }
    return Number(el[eje]) || 0;
  }

  function trasladarElementoOrganizacionCroquis(el, dx, dy) {
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
    if (el.tipo === 'linea') {
      el.x2 = Number(el.x2) + dx;
      el.y2 = Number(el.y2) + dy;
    }
    el.x = Number(el.x) + dx;
    el.y = Number(el.y) + dy;
  }

  function alinearSeleccionCroquis(eje) {
    const seleccion = obtenerSeleccionOrganizableCroquis();
    if (seleccion.length < 2) return;

    // Si el elemento principal es una vía excluida, se toma el último
    // elemento organizable de la selección como referencia.
    const principal = elementosCroquis[elementoSeleccionadoIdx];
    const referencia = seleccion.includes(principal)
      ? principal
      : seleccion[seleccion.length - 1];
    const destino = obtenerAnclaOrganizacionCroquis(referencia, eje);

    seleccion.forEach(el => {
      const delta = destino - obtenerAnclaOrganizacionCroquis(el, eje);
      if (Math.abs(delta) < 0.001) return;
      trasladarElementoOrganizacionCroquis(el, eje === 'x' ? delta : 0, eje === 'y' ? delta : 0);
    });

    dibujarCroquis();
  }

  function distribuirSeleccionCroquis(eje) {
    const seleccion = obtenerSeleccionOrganizableCroquis();
    if (seleccion.length < 3) return;

    // Distribuye los puntos de referencia a intervalos iguales.
    // Los elementos de los extremos permanecen en su posición.
    const ordenados = seleccion
      .map(el => ({ el, posicion: obtenerAnclaOrganizacionCroquis(el, eje) }))
      .sort((a, b) => a.posicion - b.posicion);

    const inicio = ordenados[0].posicion;
    const fin = ordenados[ordenados.length - 1].posicion;
    if (!Number.isFinite(inicio) || !Number.isFinite(fin) || fin - inicio < 0.001) return;

    const intervalo = (fin - inicio) / (ordenados.length - 1);
    for (let i = 1; i < ordenados.length - 1; i++) {
      const item = ordenados[i];
      const destino = inicio + intervalo * i;
      const delta = destino - item.posicion;
      if (Math.abs(delta) < 0.001) continue;
      trasladarElementoOrganizacionCroquis(
        item.el,
        eje === 'x' ? delta : 0,
        eje === 'y' ? delta : 0
      );
    }

    dibujarCroquis();
  }

  // Menú contextual: modifica el orden sólo dentro del grupo de dibujo
  // correspondiente (vías o símbolos), sin alterar geometría ni propiedades.
  let menuOrdenCapas = null;

  function cerrarMenuOrdenCapas() {
    if (menuOrdenCapas) {
      menuOrdenCapas.remove();
      menuOrdenCapas = null;
    }
  }

  function ordenarElementoCroquis(idx, destino) {
    const elemento = elementosCroquis[idx];
    if (!elemento) return;

    const esVia = elemento.tipo === 'via';
    const posiciones = [];
    elementosCroquis.forEach((item, posicion) => {
      if ((item.tipo === 'via') === esVia) posiciones.push(posicion);
    });

    const posicionGrupo = posiciones.indexOf(idx);
    if (posicionGrupo < 0) return;

    let nuevoGrupo = posicionGrupo;
    if (destino === 'frente') nuevoGrupo = posiciones.length - 1;
    else if (destino === 'fondo') nuevoGrupo = 0;
    else if (destino === 'adelante') nuevoGrupo = Math.min(posiciones.length - 1, posicionGrupo + 1);
    else if (destino === 'atras') nuevoGrupo = Math.max(0, posicionGrupo - 1);
    else return;

    if (posicionGrupo === nuevoGrupo) return;

    const ordenGrupo = posiciones.map(posicion => elementosCroquis[posicion]);
    ordenGrupo.splice(posicionGrupo, 1);
    ordenGrupo.splice(nuevoGrupo, 0, elemento);
    posiciones.forEach((posicion, i) => {
      elementosCroquis[posicion] = ordenGrupo[i];
    });

    elementoSeleccionadoIdx = elementosCroquis.indexOf(elemento);
    arrastrandoIdx = -1;
    verticeViaSeleccionado = null;
    actualizarPanelEscalaCroquis(elemento);
    dibujarCroquis();
  }

  function mostrarMenuOrdenCapas(e) {
    e.preventDefault();
    cerrarMenuOrdenCapas();

    const punto = getCanvasCoords(e);
    if (!punto) return;
    const idx = localizarElementoEnPunto(punto);
    if (idx < 0) return;

    const objetivo = elementosCroquis[idx];
    if (elementosSeleccionadosCroquis.includes(objetivo)) enfocarElementoCroquis(objetivo);
    else seleccionarElementoParaEdicion(idx);
    dibujarCroquis();

    const menu = document.createElement('div');
    menuOrdenCapas = menu;
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', 'Orden de superposición');
    Object.assign(menu.style, {
      position: 'fixed',
      zIndex: '10000',
      minWidth: '178px',
      padding: '5px',
      background: '#ffffff',
      border: '1px solid #cbd5e1',
      borderRadius: '8px',
      boxShadow: '0 8px 24px rgba(15,23,42,.2)',
      font: '13px Arial, sans-serif'
    });

    const crearOpcion = (texto, accion) => {
      const boton = document.createElement('button');
      boton.type = 'button';
      boton.textContent = texto;
      boton.setAttribute('role', 'menuitem');
      Object.assign(boton.style, {
        display: 'block',
        width: '100%',
        padding: '9px 11px',
        border: '0',
        borderRadius: '5px',
        background: '#ffffff',
        color: '#0f172a',
        textAlign: 'left',
        cursor: 'pointer',
        font: 'inherit'
      });
      boton.addEventListener('mouseenter', () => {
        boton.style.background = '#f1f5f9';
      });
      boton.addEventListener('mouseleave', () => {
        boton.style.background = '#ffffff';
      });
      boton.addEventListener('click', () => {
        if (typeof accion === 'function') accion();
        else ordenarElementoCroquis(elementoSeleccionadoIdx, accion);
        cerrarMenuOrdenCapas();
      });
      menu.appendChild(boton);
    };

    crearOpcion('Traer al frente', 'frente');
    crearOpcion('Adelantar un nivel', 'adelante');
    crearOpcion('Retroceder un nivel', 'atras');
    crearOpcion('Enviar al fondo', 'fondo');

    const separador = document.createElement('div');
    Object.assign(separador.style, {
      borderTop: '1px solid #e2e8f0',
      margin: '5px 2px'
    });
    menu.appendChild(separador);

    crearOpcion('Duplicar selección', duplicarSeleccionCroquis);

    const seleccionOrganizable = obtenerSeleccionOrganizableCroquis();
    if (seleccionOrganizable.length > 1) {
      const tituloOrganizacion = document.createElement('div');
      tituloOrganizacion.textContent = 'Organizar selección';
      Object.assign(tituloOrganizacion.style, {
        padding: '7px 10px 3px',
        color: '#64748b',
        fontSize: '11px',
        fontWeight: '700',
        textTransform: 'uppercase',
        letterSpacing: '.04em'
      });
      menu.appendChild(tituloOrganizacion);

      crearOpcion('Alinear a la misma altura', () => alinearSeleccionCroquis('y'));
      crearOpcion('Alinear en la misma vertical', () => alinearSeleccionCroquis('x'));
    }
    if (seleccionOrganizable.length > 2) {
      crearOpcion('Distribuir horizontalmente', () => distribuirSeleccionCroquis('x'));
      crearOpcion('Distribuir verticalmente', () => distribuirSeleccionCroquis('y'));
    }
    document.body.appendChild(menu);

    const margen = 8;
    const ancho = menu.offsetWidth;
    const alto = menu.offsetHeight;
    menu.style.left = Math.max(margen, Math.min(e.clientX, window.innerWidth - ancho - margen)) + 'px';
    menu.style.top = Math.max(margen, Math.min(e.clientY, window.innerHeight - alto - margen)) + 'px';
  }

  canvas.addEventListener('contextmenu', mostrarMenuOrdenCapas);
  document.addEventListener('pointerdown', function(e) {
    if (menuOrdenCapas && !menuOrdenCapas.contains(e.target)) cerrarMenuOrdenCapas();
  });
  document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape') cerrarMenuOrdenCapas();
  });

  function onDown(e) {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    const pt = getCanvasCoords(e);
    if (!pt) return;

    // Alt + clic recorre los objetos superpuestos, del más alto al inferior.
    // No inicia un arrastre, para evitar mover accidentalmente el elemento.
    if (e.altKey) {
      const candidatos = obtenerElementosEnPunto(pt);
      if (candidatos.length) {
        const posicionActual = candidatos.indexOf(elementoSeleccionadoIdx);
        const siguienteIdx = posicionActual >= 0
          ? candidatos[(posicionActual + 1) % candidatos.length]
          : candidatos[0];
        seleccionarElementoParaEdicion(siguienteIdx);
        elementoHoverIdx = siguienteIdx;
        dibujarCroquis();
        return;
      }
    }

    // Ctrl/Cmd + clic agrega o quita símbolos de la selección conjunta.
    // Las vías importadas se mantienen individuales por sus nodos OSM compartidos.
    if (e.ctrlKey || e.metaKey) {
      const idxConjunto = localizarElementoEnPunto(pt);
      if (idxConjunto >= 0) {
        const elConjunto = elementosCroquis[idxConjunto];
        if (elConjunto.tipo === 'via') {
          seleccionarElementoParaEdicion(idxConjunto);
        } else {
          actualizarSeleccionTrasToggle(elConjunto);
        }
        dibujarCroquis();
        return;
      }
    }

    // Las asas de dimensión se toman directamente sobre el objeto seleccionado.
    const controlDimension = localizarControlDimensionCroquis(pt);
    if (controlDimension) {
      dimensionCroquisArrastrada = controlDimension;
      canvas.style.cursor = 'grabbing';
      canvas.setPointerCapture(e.pointerId);
      dibujarCroquis();
      return;
    }

    // El asa circular superior permite girar el objeto arrastrando el puntero.
    const controlRotacion = localizarControlRotacionCroquis(pt);
    if (controlRotacion) {
      seleccionarElementoParaEdicion(controlRotacion.idx);
      const el = elementosCroquis[controlRotacion.idx];
      rotandoElementoIdx = controlRotacion.idx;
      anguloInicialGiro = Math.atan2(pt.y - el.y, pt.x - el.x);
      rotacionInicialGiro = Number(el.rotacion) || 0;
      canvas.style.cursor = 'grabbing';
      canvas.setPointerCapture(e.pointerId);
      return;
    }

    // Un extremo de línea visible se modifica individualmente.
    extremoLineaArrastrado = localizarExtremoLineaEnPunto(pt);
    if (extremoLineaArrastrado) {
      canvas.setPointerCapture(e.pointerId);
      dibujarCroquis();
      return;
    }

    // Los controles de edición tienen prioridad sobre el cuerpo del objeto.
    verticeViaArrastrado = localizarVerticeViaEnPunto(pt);
    if (verticeViaArrastrado) {
      seleccionarElementoParaEdicion(verticeViaArrastrado.idx);
      verticeViaSeleccionado = { ...verticeViaArrastrado };
      canvas.setPointerCapture(e.pointerId);
      dibujarCroquis();
      return;
    }
    extremoCotaArrastrado = localizarExtremoCotaEnPunto(pt);
    if (extremoCotaArrastrado) {
      seleccionarElementoParaEdicion(extremoCotaArrastrado.idx);
      canvas.setPointerCapture(e.pointerId);
      dibujarCroquis();
      return;
    }

    // Selección por clic con prioridad según el orden visual de las capas.
    const idxExistente = localizarElementoEnPunto(pt);
    if (idxExistente >= 0) {
      const el = elementosCroquis[idxExistente];
      if (elementosSeleccionadosCroquis.includes(el)) enfocarElementoCroquis(el);
      else seleccionarElementoParaEdicion(idxExistente);

      if (elementosSeleccionadosCroquis.length > 1 &&
          elementosSeleccionadosCroquis.includes(el)) {
        arrastrandoGrupoCroquis = elementosSeleccionadosCroquis.slice();
        ultimoPuntoArrastreGrupo = { x: pt.x, y: pt.y };
        arrastrandoIdx = -1;
      } else {
        arrastrandoGrupoCroquis = null;
        arrastrandoIdx = idxExistente;
        offsetArrastre = { x: pt.x - el.x, y: pt.y - el.y };
      }
      canvas.setPointerCapture(e.pointerId);
      dibujarCroquis();
      return;
    }

    // Un clic vacío no crea nada cuando está activa la herramienta de selección.
    if (herramientaActual === 'mover') {
      elementoSeleccionadoIdx = -1;
      elementosSeleccionadosCroquis = [];
      verticeViaSeleccionado = null;
      actualizarPanelEscalaCroquis(null);
      sincronizarCoordenadasPanelCroquis(null, true);
      dibujarCroquis();
      return;
    }
    if (herramientaActual === 'linea') {
      lineaEnCurso = { x: pt.x, y: pt.y, x2: pt.x, y2: pt.y };
      canvas.setPointerCapture(e.pointerId);
      dibujarCroquis();
      return;
    }

    const etiqueta = obtenerElemento('croquisEtiqueta')?.value?.trim() || 'ITEM';
    const rotacion = Number(obtenerElemento('croquisRotacion')?.value || 0);
    const nuevo = {
      id: `croquis-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            tipo: herramientaActual, x: pt.x, y: pt.y, texto: etiqueta,
      rotacion, ancho: 1, escalaVisual: 1,

      ...(herramientaActual === 'cota' ? { ax: -34, ay: 0, bx: 34, by: 0 } : {}),
      ...(herramientaActual === 'marcaCarril' ? { largoVisual: 1, anchoVisual: 1 } : {}),
      ...(herramientaActual === 'plantillaVial' ? {
        plantillaVialTipo: obtenerElemento('croquisPlantillaVialTipo')?.value || 'calleReferencia',
        largoVisual: 1, anchoVisual: 1
      } : {})
    };
    elementosCroquis.push(nuevo);
    elementosSeleccionadosCroquis = [nuevo];
    elementoSeleccionadoIdx = elementosCroquis.length - 1;
    actualizarPanelEscalaCroquis(nuevo);
    if (['vehiculo', 'moto', 'camion', 'camioneta', 'colectivo', 'camionAcoplado'].includes(herramientaActual)) {
      const siguiente = elementosCroquis.filter(item => item.tipo === herramientaActual).length + 1;
      const prefijos = {
        vehiculo: 'V',
        moto: 'M',
        camion: 'C',
        camioneta: 'CM',
        colectivo: 'CO',
        camionAcoplado: 'CA'
      };
      const input = obtenerElemento('croquisEtiqueta');
      if (input) input.value = `${prefijos[herramientaActual]}${siguiente}`;
    }
    dibujarCroquis();
  }

  function onMove(e) {
    if (dimensionCroquisArrastrada) {
      e.preventDefault();
      const punto = getCanvasCoords(e);
      const el = elementosCroquis[dimensionCroquisArrastrada.idx];
      if (!punto || !el) return;

      const local = obtenerPuntoLocalElementoCroquis(el, punto);
      if (el.tipo === 'flecha') {
        if (dimensionCroquisArrastrada.dimension === 'largo') {
          el.largoVisual = limitarDimensionDirectaCroquis(local.x / 35);
        } else {
          el.anchoVisual = limitarDimensionDirectaCroquis(Math.abs(local.y) / 11);
        }
      } else if (el.tipo === 'senda') {
        if (dimensionCroquisArrastrada.dimension === 'largo') {
          el.largoVisual = limitarDimensionDirectaCroquis(local.x / 45);
        } else {
          el.anchoVisual = limitarDimensionDirectaCroquis(Math.abs(local.y) / 24);
        }
      } else if (el.tipo === 'linea' && dimensionCroquisArrastrada.dimension === 'ancho') {
        const dx = Number(el.x2) - Number(el.x);
        const dy = Number(el.y2) - Number(el.y);
        const longitud = Math.hypot(dx, dy);
        if (longitud > 0.001) {
          const normalX = -dy / longitud;
          const normalY = dx / longitud;
          const distancia = Math.abs(
            (local.x - dx / 2) * normalX +
            (local.y - dy / 2) * normalY
          );
          el.grosorVisual = Math.max(0.5, Math.min(4, distancia / 11));
        }
      } else if (['detencion', 'flechaVial', 'dobleAmarilla', 'marcaCarril'].includes(el.tipo)) {
        const dimension = dimensionCroquisArrastrada.dimension;
        let valor = 1;
        if (el.tipo === 'detencion') {
          valor = dimension === 'largo' ? Math.abs(local.y) / 32 : Math.abs(local.x) / 8;
        } else if (el.tipo === 'flechaVial') {
          valor = dimension === 'largo' ? Math.abs(local.x) / 38 : Math.abs(local.y) / 15;
        } else if (el.tipo === 'dobleAmarilla') {
          valor = dimension === 'largo' ? Math.abs(local.x) / 48 : Math.abs(local.y) / 9;
        } else if (el.tipo === 'marcaCarril') {
          valor = dimension === 'largo' ? Math.abs(local.x) / 50 : Math.abs(local.y) / 9;
        }
        el[dimension === 'largo' ? 'largoVisual' : 'anchoVisual'] =
          limitarDimensionDirectaCroquis(valor);
      }
      programarDibujoCroquis();
      return;
    }

    if (rotandoElementoIdx >= 0) {
      e.preventDefault();
      const p = getCanvasCoords(e);
      const el = elementosCroquis[rotandoElementoIdx];
      if (!p || !el) return;
      const anguloActual = Math.atan2(p.y - el.y, p.x - el.x);
      let delta = anguloActual - anguloInicialGiro;
      if (delta > Math.PI) delta -= Math.PI * 2;
      if (delta < -Math.PI) delta += Math.PI * 2;
      el.rotacion = ((rotacionInicialGiro + delta * 180 / Math.PI) % 360 + 360) % 360;
      const control = obtenerElemento('croquisRotacion');
      if (control && elementoSeleccionadoIdx === rotandoElementoIdx) {
        control.value = String(Math.round(el.rotacion * 10) / 10);
      }
      programarDibujoCroquis();
      return;
    }

    if (!verticeViaArrastrado && !extremoCotaArrastrado && !extremoLineaArrastrado &&
        !lineaEnCurso && arrastrandoIdx < 0 && !arrastrandoGrupoCroquis) {
      const hover = getCanvasCoords(e);
      const nuevoHoverIdx = hover ? localizarElementoEnPunto(hover) : -1;
      if (nuevoHoverIdx !== elementoHoverIdx) {
        elementoHoverIdx = nuevoHoverIdx;
        programarDibujoCroquis();
      }
      canvas.style.cursor = nuevoHoverIdx >= 0 ? 'grab' :
        (herramientaActual === 'mover' ? 'default' : 'crosshair');
      return;
    }
    if (verticeViaArrastrado) {
      e.preventDefault();
      const p = getCanvasCoords(e);
      if (!p) return;
      const el = elementosCroquis[verticeViaArrastrado.idx];
      if (!el) return;
      const ang = -((Number(el.rotacion) || 0) * Math.PI / 180);
      const dx = p.x - el.x, dy = p.y - el.y;
      const nodoOSM = el.nodosOSM?.[verticeViaArrastrado.vertice];
      actualizarNodoVialCompartido(nodoOSM, p, el);
      el.puntos[verticeViaArrastrado.vertice] = {
        x: dx * Math.cos(ang) - dy * Math.sin(ang),
        y: dx * Math.sin(ang) + dy * Math.cos(ang)
      };
      programarDibujoCroquis();
      return;
    }
    if (extremoCotaArrastrado) {
      e.preventDefault();
      const p = getCanvasCoords(e);
      const el = elementosCroquis[extremoCotaArrastrado.idx];
      if (!p || !el) return;
      const ang = -((Number(el.rotacion) || 0) * Math.PI / 180);
      const escala = obtenerEscalaVisualCroquis(el);
      const dx = p.x - el.x, dy = p.y - el.y;
      const lx = (dx * Math.cos(ang) - dy * Math.sin(ang)) / escala;
      const ly = (dx * Math.sin(ang) + dy * Math.cos(ang)) / escala;
      el[extremoCotaArrastrado.extremo + 'x'] = lx;
      el[extremoCotaArrastrado.extremo + 'y'] = ly;
      programarDibujoCroquis();
      return;
    }
    if (extremoLineaArrastrado) {
      e.preventDefault();
      const p=getCanvasCoords(e),el=elementosCroquis[elementoSeleccionadoIdx];
      if(!p||!el||el.tipo!=='linea')return;
      const escala=obtenerEscalaVisualCroquis(el);
      if(extremoLineaArrastrado==='a'){
        const ang=(Number(el.rotacion)||0)*Math.PI/180;
        const dx=(Number(el.x2)-Number(el.x))*escala,dy=(Number(el.y2)-Number(el.y))*escala;
        const fin={x:el.x+dx*Math.cos(ang)-dy*Math.sin(ang),y:el.y+dx*Math.sin(ang)+dy*Math.cos(ang)};
        el.x=p.x;el.y=p.y;
        const wx=fin.x-el.x,wy=fin.y-el.y,lx=wx*Math.cos(-ang)-wy*Math.sin(-ang),ly=wx*Math.sin(-ang)+wy*Math.cos(-ang);
        el.x2=el.x+lx/escala;el.y2=el.y+ly/escala;
      }else{
        const ang=-((Number(el.rotacion)||0)*Math.PI/180),dx=p.x-el.x,dy=p.y-el.y;
        const lx=dx*Math.cos(ang)-dy*Math.sin(ang),ly=dx*Math.sin(ang)+dy*Math.cos(ang);
        el.x2=el.x+lx/escala;el.y2=el.y+ly/escala;
      }
      programarDibujoCroquis();return;
    }
    if (lineaEnCurso) {
      e.preventDefault();
      const p = getCanvasCoords(e);
      if (!p) return;
      lineaEnCurso.x2 = p.x; lineaEnCurso.y2 = p.y;
      programarDibujoCroquis();
      return;
    }
    if (arrastrandoGrupoCroquis && arrastrandoGrupoCroquis.length > 1) {
      e.preventDefault();
      const ptGrupo = getCanvasCoords(e);
      if (!ptGrupo || !ultimoPuntoArrastreGrupo) return;
      const deltaX = ptGrupo.x - ultimoPuntoArrastreGrupo.x;
      const deltaY = ptGrupo.y - ultimoPuntoArrastreGrupo.y;
      arrastrandoGrupoCroquis.forEach(elGrupo => {
        if (elGrupo.tipo === 'linea') {
          elGrupo.x2 = Number(elGrupo.x2) + deltaX;
          elGrupo.y2 = Number(elGrupo.y2) + deltaY;
        }
        elGrupo.x = Number(elGrupo.x) + deltaX;
        elGrupo.y = Number(elGrupo.y) + deltaY;
      });
      ultimoPuntoArrastreGrupo = { x: ptGrupo.x, y: ptGrupo.y };
      programarDibujoCroquis();
      return;
    }

    if (arrastrandoIdx < 0) return;
    e.preventDefault();
    const pt = getCanvasCoords(e);
    if (!pt) return;
    const el = elementosCroquis[arrastrandoIdx];
    if (!el) { arrastrandoIdx = -1; return; }
    const nuevoX = pt.x - offsetArrastre.x, nuevoY = pt.y - offsetArrastre.y;
    if (el.tipo === 'via') {
      propagarTraslacionViaCompartida(el, nuevoX - el.x, nuevoY - el.y);
    }
    if (el.tipo === 'linea') {
      const deltaX = nuevoX - el.x, deltaY = nuevoY - el.y;
      el.x2 = Number(el.x2) + deltaX;
      el.y2 = Number(el.y2) + deltaY;
    }
    el.x = nuevoX; el.y = nuevoY;
    programarDibujoCroquis();
  }

  function onUp(e) {
    dimensionCroquisArrastrada = null;
    extremoCotaArrastrado = null;
    extremoLineaArrastrado = null;
    verticeViaArrastrado = null;
    if (rotandoElementoIdx >= 0) {
      rotandoElementoIdx = -1;
      canvas.style.cursor = 'grab';
    }
    if (lineaEnCurso) {
      const linea = lineaEnCurso;
      lineaEnCurso = null;
      if (Math.hypot(linea.x2 - linea.x, linea.y2 - linea.y) >= 3) {
        elementosCroquis.push({
          id: 'linea-' + Date.now(), tipo: 'linea',
          x: linea.x, y: linea.y, x2: linea.x2, y2: linea.y2,
          texto: '', rotacion: 0, ancho: 1
        });
        elementoSeleccionadoIdx = elementosCroquis.length - 1;
        actualizarPanelEscalaCroquis(elementosCroquis[elementoSeleccionadoIdx]);
      }
      dibujarCroquis();
    }
    arrastrandoIdx = -1;
    arrastrandoGrupoCroquis = null;
    ultimoPuntoArrastreGrupo = null;
    if (canvas.hasPointerCapture && canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
  }

  canvas.addEventListener('dblclick', function(e) {
    if (herramientaActual !== 'mover') return;
    e.preventDefault();
    const pt = getCanvasCoords(e);
    if (pt && !insertarVerticeViaEnPunto(pt)) {
      const estado = obtenerElemento('estadoBusquedaMapa');
      if (estado) estado.textContent = 'Hacé doble clic directamente sobre el trazado de una calle importada.';
    }
  });

  // Ctrl + rueda sobre el lienzo ofrece un zoom adicional sin quitar scroll a la página.
  canvas.addEventListener('wheel', function(e) {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    ajustarZoomCalzada(e.deltaY < 0 ? 1.08 : 1 / 1.08);
  }, { passive: false });

  // Gestos con dos dedos: pinza para zoom y desplazamiento conjunto para
  // recorrer el plano ampliado. Un solo dedo sigue reservado a la edición.
  const puntosTactilesCroquis = new Map();
  let gestoPinzaCroquisActivo = false;
  let distanciaPinzaCroquisAnterior = 0;
  let centroPinzaCroquisAnterior = null;

  canvas.addEventListener('pointerdown', function(e) {
    if (e.pointerType !== 'touch' || herramientaActual !== 'mover') return;
    puntosTactilesCroquis.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (puntosTactilesCroquis.size >= 2) {
      const puntos = Array.from(puntosTactilesCroquis.values()).slice(0, 2);
      distanciaPinzaCroquisAnterior = Math.hypot(
        puntos[1].x - puntos[0].x,
        puntos[1].y - puntos[0].y
      );
      centroPinzaCroquisAnterior = {
        x: (puntos[0].x + puntos[1].x) / 2,
        y: (puntos[0].y + puntos[1].y) / 2
      };
      gestoPinzaCroquisActivo = distanciaPinzaCroquisAnterior > 0;

      // Cancelar el arrastre de selección iniciado con el primer dedo.
      arrastrandoIdx = -1;
      arrastrandoGrupoCroquis = null;
      ultimoPuntoArrastreGrupo = null;
      rotandoElementoIdx = -1;
      extremoCotaArrastrado = null;
      extremoLineaArrastrado = null;
      verticeViaArrastrado = null;
      lineaEnCurso = null;
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, { passive: false });

  canvas.addEventListener('pointermove', function(e) {
    if (!gestoPinzaCroquisActivo || !puntosTactilesCroquis.has(e.pointerId)) return;
    puntosTactilesCroquis.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const puntos = Array.from(puntosTactilesCroquis.values()).slice(0, 2);
    if (puntos.length < 2) return;

    const distanciaActual = Math.hypot(
      puntos[1].x - puntos[0].x,
      puntos[1].y - puntos[0].y
    );
    const centroActual = {
      x: (puntos[0].x + puntos[1].x) / 2,
      y: (puntos[0].y + puntos[1].y) / 2
    };

    let cambioVista = false;
    if (distanciaPinzaCroquisAnterior > 0 && distanciaActual > 0) {
      const factor = distanciaActual / distanciaPinzaCroquisAnterior;
      if (Number.isFinite(factor) && Math.abs(factor - 1) > 0.002) {
        zoomCroquisVial = Math.max(0.7, Math.min(5, zoomCroquisVial * factor));
        actualizarIndicadorZoomCroquis();
        cambioVista = true;
      }
    }

    // El movimiento conjunto desplaza sólo la cámara, nunca las coordenadas
    // de vehículos, calles, cotas ni demás elementos del modelo.
    if (zoomCroquisVial > 1.02 && centroPinzaCroquisAnterior) {
      const canvasActual = obtenerElemento('canvasCroquis');
      const rect = canvasActual?.getBoundingClientRect();
      if (rect?.width && rect?.height) {
        const escalaX = canvasActual.width / rect.width;
        const escalaY = canvasActual.height / rect.height;
        const deltaX = (centroActual.x - centroPinzaCroquisAnterior.x) * escalaX;
        const deltaY = (centroActual.y - centroPinzaCroquisAnterior.y) * escalaY;
        if (Math.abs(deltaX) > 0.05 || Math.abs(deltaY) > 0.05) {
          desplazamientoVistaCroquis.x += deltaX;
          desplazamientoVistaCroquis.y += deltaY;
          cambioVista = true;
        }
      }
    }

    limitarDesplazamientoVistaCroquis();
    if (cambioVista) programarDibujoCroquis();

    distanciaPinzaCroquisAnterior = distanciaActual;
    centroPinzaCroquisAnterior = centroActual;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, { passive: false });

  function finalizarGestoPinzaCroquis(e) {
    if (!puntosTactilesCroquis.has(e.pointerId)) return;
    puntosTactilesCroquis.delete(e.pointerId);
    if (gestoPinzaCroquisActivo) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (puntosTactilesCroquis.size < 2) {
        gestoPinzaCroquisActivo = false;
        distanciaPinzaCroquisAnterior = 0;
        centroPinzaCroquisAnterior = null;
      }
    }
  }
  canvas.addEventListener('pointerup', finalizarGestoPinzaCroquis, { passive: false });
  canvas.addEventListener('pointercancel', finalizarGestoPinzaCroquis, { passive: false });

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerleave', function() {
    if (arrastrandoIdx >= 0 || rotandoElementoIdx >= 0 ||
        verticeViaArrastrado || extremoCotaArrastrado || extremoLineaArrastrado || lineaEnCurso) return;
    if (elementoHoverIdx !== -1) {
      elementoHoverIdx = -1;
      canvas.style.cursor = herramientaActual === 'mover' ? 'default' : 'crosshair';
      dibujarCroquis();
    }
  });
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('lostpointercapture', onUp);
  document.addEventListener('keydown', function(e) {
    const tag = e.target && e.target.tagName;
    const estaEditandoTexto = tag === 'INPUT' || tag === 'TEXTAREA' ||
      tag === 'SELECT' || e.target?.isContentEditable;

    if (!estaEditandoTexto && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
      e.preventDefault();
      duplicarSeleccionCroquis();
      return;
    }

    // Flechas: ajuste fino de posición. Shift aumenta el desplazamiento a 10 px.
    const desplazamientos = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1]
    };
    if (!estaEditandoTexto && desplazamientos[e.key] &&
        elementoSeleccionadoIdx >= 0 && arrastrandoIdx < 0) {
      const el = elementosCroquis[elementoSeleccionadoIdx];
      if (el) {
        e.preventDefault();
        const paso = e.shiftKey ? 10 : 1;
        const [unidadX, unidadY] = desplazamientos[e.key];
        const dx = unidadX * paso;
        const dy = unidadY * paso;
        const seleccion = elementosSeleccionadosCroquis.filter(item =>
          elementosCroquis.includes(item)
        );

        if (seleccion.length > 1) {
          // Mantener el mismo comportamiento que el arrastre grupal:
          // desplazar cada elemento por el mismo delta, incluidas las líneas.
          seleccion.forEach(item => {
            if (item.tipo === 'linea') {
              item.x2 = Number(item.x2) + dx;
              item.y2 = Number(item.y2) + dy;
            }
            item.x = Number(item.x) + dx;
            item.y = Number(item.y) + dy;
          });
        } else {
          if (el.tipo === 'via') {
            propagarTraslacionViaCompartida(el, dx, dy);
          }
          if (el.tipo === 'linea') {
            el.x2 = Number(el.x2) + dx;
            el.y2 = Number(el.y2) + dy;
          }
          el.x = Number(el.x) + dx;
          el.y = Number(el.y) + dy;
        }
        sincronizarCoordenadasPanelCroquis(elementosCroquis[elementoSeleccionadoIdx], true);
        dibujarCroquis();
        return;
      }
    }

    if (e.key !== 'Delete' && e.key !== 'Backspace') return;
    if (estaEditandoTexto) return;
    if (verticeViaSeleccionado) { e.preventDefault(); eliminarVerticeViaSeleccionado(); return; }
    if (elementoSeleccionadoIdx >= 0 && elementosCroquis[elementoSeleccionadoIdx]) {
      e.preventDefault(); eliminarElementoSeleccionado();
    }
  });
}

// ------------------------------------------------------------
// 16. DIBUJO DE SÍMBOLOS



// ------------------------------------------------------------
// 16. DIBUJO DE SÍMBOLOS
// ------------------------------------------------------------

function dibujarTextoCroquisLegible(ctx, el, x, y, dibujar) {
  // La figura conserva su rotación, pero el texto compensa ese giro alrededor
  // de su propio punto de anclaje. Así la etiqueta se desplaza con el objeto
  // sin quedar invertida cuando éste supera los 90°.
  const angulo = (Number(el?.rotacion) || 0) * Math.PI / 180;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-angulo);
  dibujar();
  ctx.restore();
}

function dibujarVehiculo(ctx, el, color = '#2563eb') {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#0f172a';

  // Silueta superior de automóvil: capó hacia +X, baúl hacia -X.
  ctx.beginPath();
  ctx.moveTo(-27, -8);
  ctx.quadraticCurveTo(-25, -14, -15, -14);
  ctx.lineTo(13, -14);
  ctx.quadraticCurveTo(25, -13, 28, -6);
  ctx.lineTo(30, -3);
  ctx.lineTo(30, 3);
  ctx.lineTo(28, 6);
  ctx.quadraticCurveTo(25, 13, 13, 14);
  ctx.lineTo(-15, 14);
  ctx.quadraticCurveTo(-25, 14, -27, 8);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.stroke();

  // Parabrisas, techo y luneta.
  ctx.fillStyle = '#bfdbfe';
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-9, -10);
  ctx.lineTo(12, -10);
  ctx.quadraticCurveTo(20, -9, 22, -4);
  ctx.lineTo(22, 4);
  ctx.quadraticCurveTo(20, 9, 12, 10);
  ctx.lineTo(-9, 10);
  ctx.quadraticCurveTo(-14, 7, -14, 0);
  ctx.quadraticCurveTo(-14, -7, -9, -10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-1, -10);
  ctx.lineTo(-1, 10);
  ctx.stroke();

  // Ruedas y luces.
  [-16, 17].forEach(x => {
    [-15, 15].forEach(y => {
      ctx.fillStyle = '#111827';
      ctx.fillRect(x - 5, y - 2.8, 10, 5.6);
    });
  });
  ctx.fillStyle = '#fef3c7';
  [-8, 8].forEach(y => {
    ctx.fillRect(27, y - 2, 2.5, 4);
  });
  ctx.fillStyle = '#dc2626';
  [-8, 8].forEach(y => {
    ctx.fillRect(-28, y - 2, 2.5, 4);
  });
  ctx.restore();

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 9px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  dibujarTextoCroquisLegible(ctx, el, 5, 0, () => ctx.fillText(el.texto || '', 0, 0));
}

function dibujarMotocicleta(ctx, el) {
  ctx.save();
  // Vista superior: rueda delantera hacia +X, rueda trasera hacia -X.
  const dibujarRueda = (x, radio) => {
    ctx.beginPath();
    ctx.ellipse(x, 0, radio, 4.2, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#111827';
    ctx.fill();
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1;
    ctx.stroke();
  };
  dibujarRueda(-20, 6.5);
  dibujarRueda(21, 7.5);

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-15, 0);
  ctx.lineTo(-5, -5);
  ctx.lineTo(12, -4);
  ctx.lineTo(18, 0);
  ctx.lineTo(12, 4);
  ctx.lineTo(-5, 5);
  ctx.closePath();
  ctx.stroke();

  ctx.fillStyle = '#64748b';
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(-2, 0, 8, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-11, -3.5, 9, 7); // asiento
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.ellipse(9, 0, 5, 3.8, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(18, -7);
  ctx.lineTo(24, -7);
  ctx.moveTo(18, 7);
  ctx.lineTo(24, 7);
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(25, 0, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 10px Arial';
  ctx.textAlign = 'center';
  dibujarTextoCroquisLegible(ctx, el, 0, -22, () => ctx.fillText(el.texto || '', 0, 0));
}

function dibujarCamion(ctx, el) {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#1f2937';

  // Caja de carga.
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(-47, -14, 56, 28);
  ctx.strokeRect(-47, -14, 56, 28);
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1;
  ctx.strokeRect(-42, -10, 46, 20);

  // Cabina y parabrisas delantero.
  ctx.fillStyle = '#f59e0b';
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 2;
  ctx.fillRect(12, -14, 30, 28);
  ctx.strokeRect(12, -14, 30, 28);
  ctx.fillStyle = '#bfdbfe';
  ctx.fillRect(29, -10, 9, 20);
  ctx.strokeStyle = '#475569';
  ctx.strokeRect(29, -10, 9, 20);

  // Ruedas dobles traseras y delanteras.
  const rueda = (x, y) => {
    ctx.fillStyle = '#111827';
    ctx.fillRect(x - 5, y - 3, 10, 6);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1;
    ctx.strokeRect(x - 5, y - 3, 10, 6);
  };
  [-32, -20, 25].forEach(x => {
    rueda(x, -17);
    rueda(x, 17);
  });
  ctx.restore();

  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 10px Arial';
  ctx.textAlign = 'center';
  dibujarTextoCroquisLegible(ctx, el, -19, 0, () => ctx.fillText(el.texto || '', 0, 0));
}

function dibujarCamioneta(ctx, el) {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#1f2937';

  // Caja de carga abierta en la parte posterior.
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(-43, -13, 34, 26);
  ctx.strokeRect(-43, -13, 34, 26);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(-38, -9, 24, 18);
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(-38, -9, 24, 18);
  ctx.beginPath();
  ctx.moveTo(-9, -13);
  ctx.lineTo(-9, 13);
  ctx.stroke();

  // Cabina doble y parabrisas delantero.
  ctx.fillStyle = '#2563eb';
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-7, -14);
  ctx.lineTo(19, -14);
  ctx.quadraticCurveTo(29, -13, 31, -5);
  ctx.lineTo(31, 5);
  ctx.quadraticCurveTo(29, 13, 19, 14);
  ctx.lineTo(-7, 14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#bfdbfe';
  ctx.fillRect(17, -10, 9, 20);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1;
  ctx.strokeRect(17, -10, 9, 20);

  // Ruedas y luces.
  [-27, 20].forEach(x => {
    [-16, 16].forEach(y => {
      ctx.fillStyle = '#111827';
      ctx.fillRect(x - 5, y - 3, 10, 6);
    });
  });
  ctx.fillStyle = '#fef3c7';
  [-8, 8].forEach(y => ctx.fillRect(29, y - 2, 3, 4));
  ctx.restore();

  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 9px Arial';
  ctx.textAlign = 'center';
  dibujarTextoCroquisLegible(ctx, el, -25, 0, () => ctx.fillText(el.texto || '', 0, 0));
}

function dibujarColectivo(ctx, el) {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#1f2937';

  // Carrocería principal con frente definido hacia +X.
  ctx.beginPath();
  ctx.moveTo(-59, -13);
  ctx.lineTo(47, -13);
  ctx.quadraticCurveTo(61, -13, 61, 0);
  ctx.quadraticCurveTo(61, 13, 47, 13);
  ctx.lineTo(-59, 13);
  ctx.quadraticCurveTo(-64, 13, -64, 7);
  ctx.lineTo(-64, -7);
  ctx.quadraticCurveTo(-64, -13, -59, -13);
  ctx.closePath();
  ctx.fillStyle = '#f8fafc';
  ctx.fill();
  ctx.stroke();

  // Banda de ventanillas laterales.
  ctx.fillStyle = '#93c5fd';
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.2;
  for (let x = -48; x <= 26; x += 15) {
    ctx.fillRect(x, -9, 11, 18);
    ctx.strokeRect(x, -9, 11, 18);
  }

  // Puerta delantera y sector de cabina.
  ctx.fillStyle = '#dbeafe';
  ctx.fillRect(31, -9, 11, 18);
  ctx.strokeRect(31, -9, 11, 18);
  ctx.fillStyle = '#60a5fa';
  ctx.fillRect(47, -9, 8, 18);
  ctx.strokeRect(47, -9, 8, 18);

  // Ruedas de los dos ejes.
  [-39, 39].forEach(x => {
    [-16, 16].forEach(y => {
      ctx.fillStyle = '#111827';
      ctx.fillRect(x - 6, y - 3.3, 12, 6.6);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1;
      ctx.strokeRect(x - 6, y - 3.3, 12, 6.6);
    });
  });

  // Frente/paragolpes y luces.
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(59, -8);
  ctx.lineTo(63, -8);
  ctx.moveTo(59, 8);
  ctx.lineTo(63, 8);
  ctx.stroke();
  ctx.fillStyle = '#fef08a';
  [-8, 8].forEach(y => {
    ctx.beginPath();
    ctx.arc(58, y, 2, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();

  ctx.fillStyle = '#1e3a8a';
  ctx.font = 'bold 9px Arial';
  ctx.textAlign = 'center';
  dibujarTextoCroquisLegible(ctx, el, -8, 0, () => ctx.fillText(el.texto || '', 0, 0));
}

// Camión tractor con semirremolque/acoplado en vista superior.
function dibujarCamionAcoplado(ctx, el) {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#1f2937';

  // Acoplado/caja: cuerpo largo detrás de la unidad tractora.
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(-111, -15, 139, 30);
  ctx.strokeRect(-111, -15, 139, 30);
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(-105, -10, 127, 20);
  ctx.beginPath();
  ctx.moveTo(22, -12);
  ctx.lineTo(22, 12);
  ctx.stroke();

  // Quinta rueda y lanza/unión articulada.
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(28, 0);
  ctx.lineTo(42, 0);
  ctx.stroke();
  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.arc(42, 0, 4, 0, Math.PI * 2);
  ctx.fill();

  // Chasis y cabina tractora.
  ctx.fillStyle = '#64748b';
  ctx.fillRect(43, -9, 31, 18);
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 2;
  ctx.strokeRect(43, -9, 31, 18);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(73, -15, 35, 30);
  ctx.strokeStyle = '#1f2937';
  ctx.strokeRect(73, -15, 35, 30);
  ctx.fillStyle = '#bfdbfe';
  ctx.fillRect(94, -10, 9, 20);
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1;
  ctx.strokeRect(94, -10, 9, 20);

  // Ejes del acoplado y de la tractora.
  const rueda = (x, y) => {
    ctx.fillStyle = '#111827';
    ctx.fillRect(x - 5, y - 3.5, 10, 7);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1;
    ctx.strokeRect(x - 5, y - 3.5, 10, 7);
  };
  [-31, -18].forEach(x => {
    rueda(x, -18);
    rueda(x, 18);
  });
  [56, 64, 92].forEach(x => {
    rueda(x, -17);
    rueda(x, 17);
  });

  ctx.restore();

  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 10px Arial';
  ctx.textAlign = 'center';
  dibujarTextoCroquisLegible(ctx, el, -42, 0, () => ctx.fillText(el.texto || '', 0, 0));
}

function dibujarPeaton(ctx, el) {
  ctx.fillStyle = '#7c3aed';

  ctx.beginPath();
  ctx.arc(0, -10, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#7c3aed';
  ctx.lineWidth = 3;

  ctx.beginPath();
  ctx.moveTo(0, -5);
  ctx.lineTo(0, 9);
  ctx.moveTo(0, 0);
  ctx.lineTo(-9, 7);
  ctx.moveTo(0, 0);
  ctx.lineTo(9, 7);
  ctx.moveTo(0, 9);
  ctx.lineTo(-7, 19);
  ctx.moveTo(0, 9);
  ctx.lineTo(7, 19);
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 10px Arial';
  ctx.textAlign = 'center';
  dibujarTextoCroquisLegible(ctx, el, 0, -23, () => ctx.fillText(el.texto || '', 0, 0));
}

function dibujarFlecha(ctx, el) {
  const escalaLargo = Math.max(0.4, Math.min(3.5, Number(el.largoVisual) || 1));
  const escalaAncho = Math.max(0.4, Math.min(3.5, Number(el.anchoVisual) || 1));

  ctx.save();
  ctx.scale(escalaLargo, escalaAncho);
  ctx.strokeStyle = '#047857';
  ctx.fillStyle = '#047857';
  ctx.lineWidth = 3;

  ctx.beginPath();
  ctx.moveTo(-28, 0);
  ctx.lineTo(22, 0);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(30, 0);
  ctx.lineTo(18, -8);
  ctx.lineTo(18, 8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.font = 'bold 11px Arial';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#064e3b';
  dibujarTextoCroquisLegible(ctx, el, 0, -13 * escalaAncho, () => ctx.fillText(el.texto || '', 0, 0));
}

function dibujarVestigio(ctx, el) {
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.arc(0, 0, 7, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#7f1d1d';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#991b1b';
  ctx.font = 'bold 11px Arial';
  ctx.textAlign = 'center';
  dibujarTextoCroquisLegible(ctx, el, 0, -14, () => ctx.fillText(el.texto || '', 0, 0));
}

function dibujarCota(ctx, el) {
  const ax = Number.isFinite(Number(el.ax)) ? Number(el.ax) : -34;
  const ay = Number.isFinite(Number(el.ay)) ? Number(el.ay) : 0;
  const bx = Number.isFinite(Number(el.bx)) ? Number(el.bx) : 34;
  const by = Number.isFinite(Number(el.by)) ? Number(el.by) : 0;
  const mx = (ax + bx) / 2;
  const my = (ay + by) / 2;
  const angulo = Math.atan2(by - ay, bx - ax);
  const nx = -Math.sin(angulo) * 6;
  const ny = Math.cos(angulo) * 6;

  ctx.save();
  ctx.strokeStyle = '#7c3aed';
  ctx.fillStyle = '#7c3aed';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.moveTo(ax - nx, ay - ny);
  ctx.lineTo(ax + nx, ay + ny);
  ctx.moveTo(bx - nx, by - ny);
  ctx.lineTo(bx + nx, by + ny);
  ctx.stroke();

  const etiqueta = String(el.texto || '0,00 m');
  ctx.font = 'bold 11px Arial';
  const w = Math.max(58, ctx.measureText(etiqueta).width + 12);
  ctx.fillStyle = '#f5f3ff';
  ctx.fillRect(mx - w / 2, my - 25, w, 18);
  ctx.strokeRect(mx - w / 2, my - 25, w, 18);
  ctx.fillStyle = '#4c1d95';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  dibujarTextoCroquisLegible(ctx, el, mx, my - 16, () => ctx.fillText(etiqueta, 0, 0));

  // Asas de edición directa: mayor tamaño y contraste para mouse y pantalla táctil.
  [ [ax, ay], [bx, by] ].forEach(([x, y]) => {
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#5b21b6';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = '#5b21b6';
    ctx.fill();
  });
  ctx.restore();
}

function dibujarRosaNorte(ctx, el) {
  ctx.save();
  ctx.strokeStyle = '#0f172a';
  ctx.fillStyle = '#0f172a';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(0, -22);
  ctx.lineTo(0, 18);
  ctx.moveTo(-18, 0);
  ctx.lineTo(18, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -25);
  ctx.lineTo(7, -7);
  ctx.lineTo(0, -11);
  ctx.lineTo(-7, -7);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, 22);
  ctx.lineTo(4, 12);
  ctx.lineTo(0, 15);
  ctx.lineTo(-4, 12);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = 'bold 11px Arial';
  ctx.textAlign = 'center';
  dibujarTextoCroquisLegible(ctx, el, 0, -30, () => ctx.fillText('N', 0, 0));
  ctx.restore();
}

function dibujarCartel(ctx, el) {
  const tipo = String(el.texto || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  ctx.save();
  ctx.lineWidth = 2.5;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (tipo.includes('PARE')) {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = Math.PI / 8 + i * Math.PI / 4;
      const x = Math.cos(a) * 29, y = Math.sin(a) * 29;
      if (!i) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = '#dc2626'; ctx.strokeStyle = '#ffffff'; ctx.fill(); ctx.stroke();
    ctx.lineWidth = 1; ctx.strokeStyle = '#991b1b'; ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 13px Arial';
    dibujarTextoCroquisLegible(ctx, el, 0, 1, () => ctx.fillText('PARE', 0, 0));

  } else if (tipo.includes('CEDA')) {
    ctx.beginPath(); ctx.moveTo(-32, -22); ctx.lineTo(32, -22); ctx.lineTo(0, 34); ctx.closePath();
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#dc2626'; ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#111827'; ctx.font = 'bold 7px Arial';
    dibujarTextoCroquisLegible(ctx, el, 0, -2, () => ctx.fillText('CEDA EL', 0, 0));
    dibujarTextoCroquisLegible(ctx, el, 0, 7, () => ctx.fillText('PASO', 0, 0));

  } else if (tipo.includes('CONTRAMANO')) {
    ctx.beginPath(); ctx.arc(0, 0, 29, 0, Math.PI * 2);
    ctx.fillStyle = '#dc2626'; ctx.strokeStyle = '#ffffff'; ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.fillRect(-18, -5, 36, 10);

  } else if (tipo.includes('PROHIBIDO ESTACIONAR') || tipo.includes('PROHIBIDO DETENERSE')) {
    ctx.beginPath(); ctx.arc(0, 0, 29, 0, Math.PI * 2);
    ctx.fillStyle = '#2563eb'; ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 5; ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 5;
    ctx.beginPath();
    if (tipo.includes('DETENERSE')) {
      ctx.moveTo(-18, -18); ctx.lineTo(18, 18);
      ctx.moveTo(18, -18); ctx.lineTo(-18, 18);
    } else {
      ctx.moveTo(-19, 19); ctx.lineTo(19, -19);
    }
    ctx.stroke();

  } else if (tipo.includes('PROHIBIDO GIRAR')) {
    ctx.beginPath(); ctx.arc(0, 0, 29, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#dc2626'; ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#111827'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(13, 10); ctx.lineTo(13, -8); ctx.lineTo(-11, -8);
    ctx.lineTo(-4, -15); ctx.moveTo(-11, -8); ctx.lineTo(-4, -1); ctx.stroke();
    ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-20, 20); ctx.lineTo(20, -20); ctx.stroke();

  } else if (tipo.includes('ESTACIONAMIENTO')) {
    ctx.fillStyle = '#2563eb'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
    ctx.fillRect(-29, -29, 58, 58); ctx.strokeRect(-29, -29, 58, 58);
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 42px Arial';
    dibujarTextoCroquisLegible(ctx, el, 0, 1, () => ctx.fillText('P', 0, 0));

  } else if (tipo.includes('SENTIDO OBLIGATORIO')) {
    ctx.beginPath(); ctx.arc(0, 0, 29, 0, Math.PI * 2);
    ctx.fillStyle = '#2563eb'; ctx.strokeStyle = '#ffffff'; ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(0, 19); ctx.lineTo(0, -15);
    ctx.moveTo(-11, -4); ctx.lineTo(0, -17); ctx.lineTo(11, -4); ctx.stroke();

  } else if (tipo.includes('VEL. MAXIMA') || tipo.includes('VEL MAXIMA')) {
    ctx.beginPath(); ctx.arc(0, 0, 29, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 5; ctx.fill(); ctx.stroke();
    const coincidencia = String(el.texto).match(/\d+/);
    const numero = coincidencia ? coincidencia[0] : 'MAX';
    ctx.fillStyle = '#111827'; ctx.font = coincidencia ? 'bold 19px Arial' : 'bold 12px Arial';
    dibujarTextoCroquisLegible(ctx, el, 0, 1, () => ctx.fillText(numero, 0, 0));

  } else if (tipo.includes('CURVA') || tipo.includes('TRAZA')) {
    ctx.save(); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#facc15'; ctx.strokeStyle = '#111827';
    ctx.fillRect(-22, -22, 44, 44); ctx.strokeRect(-22, -22, 44, 44);
    ctx.restore();
    ctx.strokeStyle = '#111827'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-10, 12); ctx.quadraticCurveTo(12, 12, 10, -11); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(2, -6); ctx.lineTo(10, -14); ctx.lineTo(17, -5); ctx.stroke();

  } else if (tipo.includes('ESCUELA') || tipo.includes('CRUCE PEATONAL') || tipo.includes('CRUCE FERROVIARIO')) {
    ctx.save(); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#facc15'; ctx.strokeStyle = '#111827'; ctx.lineWidth = 2.5;
    ctx.fillRect(-21, -21, 42, 42); ctx.strokeRect(-21, -21, 42, 42);
    ctx.restore();
    ctx.strokeStyle = '#111827'; ctx.fillStyle = '#111827'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    if (tipo.includes('FERROVIARIO')) {
      ctx.beginPath(); ctx.moveTo(-15, -15); ctx.lineTo(15, 15);
      ctx.moveTo(15, -15); ctx.lineTo(-15, 15); ctx.stroke();
      ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-20, 19); ctx.lineTo(20, 19); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(-5, -12, 4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-5, -7); ctx.lineTo(-5, 7); ctx.moveTo(-5, -2); ctx.lineTo(-13, 3);
      ctx.moveTo(-5, -2); ctx.lineTo(3, 3); ctx.moveTo(-5, 7); ctx.lineTo(-11, 17);
      ctx.moveTo(-5, 7); ctx.lineTo(2, 16); ctx.stroke();
      if (tipo.includes('ESCUELA')) {
        ctx.beginPath(); ctx.arc(10, -9, 3, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.moveTo(10, -5); ctx.lineTo(10, 6); ctx.moveTo(10, 0); ctx.lineTo(5, 5);
        ctx.moveTo(10, 6); ctx.lineTo(6, 15); ctx.moveTo(10, 6); ctx.lineTo(15, 14); ctx.stroke();
      }
    }

  } else if (tipo.includes('SEMAFORO')) {
    ctx.strokeStyle = '#111827'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, 34); ctx.lineTo(0, 47); ctx.stroke();
    ctx.fillStyle = '#1f2937'; ctx.fillRect(-16, -35, 32, 70); ctx.strokeRect(-16, -35, 32, 70);
    [['#ef4444', -22], ['#facc15', 0], ['#22c55e', 22]].forEach(([color, y]) => {
      ctx.beginPath(); ctx.arc(0, y, 7.5, 0, Math.PI * 2);
      ctx.fillStyle = color; ctx.fill(); ctx.strokeStyle = '#030712'; ctx.lineWidth = 1.2; ctx.stroke();
    });

  } else if (tipo.includes('SENDA')) {
    ctx.fillStyle = '#2563eb'; ctx.strokeStyle = '#ffffff';
    ctx.fillRect(-29, -29, 58, 58); ctx.strokeRect(-29, -29, 58, 58);
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, -14, 5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(0, 9); ctx.moveTo(0, -2); ctx.lineTo(-10, 5);
    ctx.moveTo(0, -2); ctx.lineTo(9, 4); ctx.moveTo(0, 9); ctx.lineTo(-8, 20);
    ctx.moveTo(0, 9); ctx.lineTo(8, 20); ctx.stroke();

  } else {
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#dc2626';
    ctx.beginPath(); ctx.arc(0, 0, 29, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#111827'; ctx.font = 'bold 8px Arial';
    dibujarTextoCroquisLegible(ctx, el, 0, 0, () => ctx.fillText(String(el.texto || 'SEÑAL'), 0, 0, 48));
  }
  ctx.restore();
}
function dibujarSendaPeatonal(ctx, el = {}) {
  const escalaLargo = Math.max(0.4, Math.min(3.5, Number(el.largoVisual) || 1));
  const escalaAncho = Math.max(0.4, Math.min(3.5, Number(el.anchoVisual) || 1));
  ctx.save();
  ctx.scale(escalaLargo, escalaAncho);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1.1;
  for (let i = 0; i < 8; i++) {
    const x = -39 + i * 11;
    ctx.fillRect(x, -19, 6, 38);
    ctx.strokeRect(x, -19, 6, 38);
  }
  ctx.restore();
}
function dibujarLineaDetencion(ctx, el = {}) {
  const largo = limitarDimensionDirectaCroquis(el.largoVisual);
  const ancho = limitarDimensionDirectaCroquis(el.anchoVisual);
  ctx.save();
  ctx.scale(ancho, largo);
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(0, -24);
  ctx.lineTo(0, 24);
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 8;
  ctx.stroke();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4.5;
  ctx.stroke();
  ctx.restore();
}
function dibujarFlechaVial(ctx, el = {}) {
  const largo = limitarDimensionDirectaCroquis(el.largoVisual);
  const ancho = limitarDimensionDirectaCroquis(el.anchoVisual);
  ctx.save();
  ctx.scale(largo, ancho);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.beginPath();
  ctx.moveTo(-28, 0);
  ctx.lineTo(25, 0);
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 8;
  ctx.stroke();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4.5;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(9, -13);
  ctx.lineTo(26, 0);
  ctx.lineTo(9, 13);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 2.5;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
function dibujarDobleAmarilla(ctx, el = {}) {
  const largo = limitarDimensionDirectaCroquis(el.largoVisual);
  const ancho = limitarDimensionDirectaCroquis(el.anchoVisual);
  const grosor = Math.max(0.6, Math.min(2.5, Number(el.grosorVisual) || 1));
  ctx.save();
  ctx.scale(largo, ancho);
  ctx.lineCap = 'butt';
  [-4, 4].forEach(y => {
    ctx.beginPath();
    ctx.moveTo(-40, y);
    ctx.lineTo(40, y);
    ctx.strokeStyle = '#422006';
    ctx.lineWidth = 5.5 * grosor;
    ctx.stroke();
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 2.8 * grosor;
    ctx.stroke();
  });
  ctx.restore();
}
function dibujarMarcaCarril(ctx, el = {}) {
  const tipo = String(el.texto || 'CARRIL DISCONTINUO').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const largo = limitarDimensionDirectaCroquis(el.largoVisual);
  const ancho = limitarDimensionDirectaCroquis(el.anchoVisual);
  const discontinua = tipo.includes('DISCONTINUA');
  const amarilla = tipo.includes('AMARILLA');
  ctx.save();
  ctx.scale(largo, ancho);
  ctx.lineCap = 'butt';
  ctx.setLineDash(discontinua ? [13, 10] : []);
  ctx.beginPath();
  ctx.moveTo(-50, 0);
  ctx.lineTo(50, 0);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 8;
  ctx.stroke();
  ctx.strokeStyle = amarilla ? '#eab308' : '#ffffff';
  ctx.lineWidth = 4.5;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

function limitarDesplazamientoVistaCroquis(canvas = obtenerElemento('canvasCroquis')) {
  if (!canvas || zoomCroquisVial <= 1.001) {
    desplazamientoVistaCroquis.x = 0;
    desplazamientoVistaCroquis.y = 0;
    return;
  }

  // Evita desplazar el área ampliada más allá de los límites de la hoja.
  const limiteX = canvas.width * (zoomCroquisVial - 1) / 2;
  const limiteY = canvas.height * (zoomCroquisVial - 1) / 2;
  desplazamientoVistaCroquis.x = Math.max(-limiteX, Math.min(limiteX, desplazamientoVistaCroquis.x));
  desplazamientoVistaCroquis.y = Math.max(-limiteY, Math.min(limiteY, desplazamientoVistaCroquis.y));
}

function establecerZoomCalzada(valor) {
  zoomCroquisVial = Math.max(0.7, Math.min(5, Number(valor) || 1));
  limitarDesplazamientoVistaCroquis();
  actualizarIndicadorZoomCroquis();
  dibujarCroquis();
}
function ajustarZoomCalzada(factor) {
  establecerZoomCalzada(zoomCroquisVial * Number(factor || 1));
}
function actualizarIndicadorZoomCroquis() {
  const control = obtenerElemento('zoomCroquisControl');
  const salida = obtenerElemento('zoomCroquisValor');
  if (control) control.value = String(zoomCroquisVial);
  if (salida) salida.textContent = Math.round(zoomCroquisVial * 100) + '%';
}
function transformarPuntoVistaAModelo(punto, canvas) {
  const cx = canvas.width / 2, cy = canvas.height / 2;
  return {
    x: cx + (punto.x - cx - desplazamientoVistaCroquis.x) / zoomCroquisVial,
    y: cy + (punto.y - cy - desplazamientoVistaCroquis.y) / zoomCroquisVial
  };
}

// ------------------------------------------------------------
// 16. DIBUJO DE SÍMBOLOS
// ------------------------------------------------------------



function dibujarFrenada(ctx, el) {
  ctx.save();

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 4;
  ctx.setLineDash([8, 5]);

  ctx.beginPath();
  ctx.moveTo(-32, -6);
  ctx.lineTo(32, -6);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-32, 6);
  ctx.lineTo(32, 6);
  ctx.stroke();

  ctx.restore();

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 10px Arial';
  ctx.textAlign = 'center';
  dibujarTextoCroquisLegible(ctx, el, 0, -17, () => ctx.fillText(el.texto || '', 0, 0));
}

function dibujarArrastre(ctx, el) {
  ctx.save();

  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 5;
  ctx.globalAlpha = 0.75;

  ctx.beginPath();
  ctx.moveTo(-30, 0);
  ctx.bezierCurveTo(-12, -8, 10, 9, 30, 0);
  ctx.stroke();

  ctx.restore();

  ctx.fillStyle = '#991b1b';
  ctx.font = 'bold 10px Arial';
  ctx.textAlign = 'center';
  dibujarTextoCroquisLegible(ctx, el, 0, -16, () => ctx.fillText(el.texto || '', 0, 0));
}

function dibujarImpacto(ctx, el) {
  ctx.strokeStyle = '#dc2626';
  ctx.fillStyle = '#fca5a5';
  ctx.lineWidth = 2;

  ctx.beginPath();

  for (let i = 0; i < 16; i++) {
    const radio = i % 2 === 0 ? 14 : 5;
    const angulo = i * Math.PI / 8;

    const x = Math.cos(angulo) * radio;
    const y = Math.sin(angulo) * radio;

    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }

  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#991b1b';
  ctx.font = 'bold 10px Arial';
  ctx.textAlign = 'center';
  dibujarTextoCroquisLegible(ctx, el, 0, 25, () => ctx.fillText(el.texto || '', 0, 0));
}

function crearMapaNodosCompartidosViales() {
  const nodos = new Map();

  elementosCroquis.forEach(el => {
    if (el.tipo !== 'via' || !Array.isArray(el.puntos)) return;

    const angulo = (Number(el.rotacion) || 0) * Math.PI / 180;
    const coseno = Math.cos(angulo);
    const seno = Math.sin(angulo);

    el.puntos.forEach(p => {
      const x = el.x + p.x * coseno - p.y * seno;
      const y = el.y + p.x * seno + p.y * coseno;
      const clave = Math.round(x * 2) + ':' + Math.round(y * 2);
      const nodo = nodos.get(clave) || { x, y, cantidad: 0 };
      nodo.cantidad += 1;
      nodos.set(clave, nodo);
    });
  });

  return nodos;
}

function construirTramosEjeVia(el, nodosCompartidos, ancho) {
  if (!Array.isArray(el.puntos) || el.puntos.length < 2) return [];

  const puntos = el.puntos;
  const acumuladas = [0];

  for (let i = 1; i < puntos.length; i++) {
    acumuladas.push(
      acumuladas[i - 1] + Math.hypot(
        puntos[i].x - puntos[i - 1].x,
        puntos[i].y - puntos[i - 1].y
      )
    );
  }

  const longitud = acumuladas[acumuladas.length - 1];
  if (!longitud) return [];

  const angulo = (Number(el.rotacion) || 0) * Math.PI / 180;
  const coseno = Math.cos(angulo);
  const seno = Math.sin(angulo);
  const cortes = [];
  const semiluz = Math.max(8, ancho * 0.85);

  puntos.forEach((p, indice) => {
    const x = el.x + p.x * coseno - p.y * seno;
    const y = el.y + p.x * seno + p.y * coseno;
    const clave = Math.round(x * 2) + ':' + Math.round(y * 2);

    if (nodosCompartidos.get(clave)?.cantidad > 1) {
      cortes.push([
        Math.max(0, acumuladas[indice] - semiluz),
        Math.min(longitud, acumuladas[indice] + semiluz)
      ]);
    }
  });

  if (!cortes.length) return [puntos];

  cortes.sort((a, b) => a[0] - b[0]);
  const unidos = [];
  cortes.forEach(corte => {
    const ultimo = unidos[unidos.length - 1];
    if (ultimo && corte[0] <= ultimo[1]) {
      ultimo[1] = Math.max(ultimo[1], corte[1]);
    } else {
      unidos.push([...corte]);
    }
  });

  function puntoEnDistancia(distancia) {
    if (distancia <= 0) return { ...puntos[0] };
    if (distancia >= longitud) return { ...puntos[puntos.length - 1] };

    for (let i = 1; i < acumuladas.length; i++) {
      if (distancia <= acumuladas[i]) {
        const tramo = acumuladas[i] - acumuladas[i - 1];
        const proporcion = tramo ? (distancia - acumuladas[i - 1]) / tramo : 0;
        return {
          x: puntos[i - 1].x + (puntos[i].x - puntos[i - 1].x) * proporcion,
          y: puntos[i - 1].y + (puntos[i].y - puntos[i - 1].y) * proporcion
        };
      }
    }
    return { ...puntos[puntos.length - 1] };
  }

  const tramos = [];
  let inicio = 0;

  unidos.forEach(([desde, hasta]) => {
    if (desde - inicio > 1) {
      const tramo = [puntoEnDistancia(inicio)];
      for (let i = 1; i < acumuladas.length - 1; i++) {
        if (acumuladas[i] > inicio && acumuladas[i] < desde) {
          tramo.push({ ...puntos[i] });
        }
      }
      tramo.push(puntoEnDistancia(desde));
      tramos.push(tramo);
    }
    inicio = Math.max(inicio, hasta);
  });

  if (longitud - inicio > 1) {
    const tramo = [puntoEnDistancia(inicio)];
    for (let i = 1; i < acumuladas.length - 1; i++) {
      if (acumuladas[i] > inicio && acumuladas[i] < longitud) {
        tramo.push({ ...puntos[i] });
      }
    }
    tramo.push(puntoEnDistancia(longitud));
    tramos.push(tramo);
  }

  return tramos;
}

function dibujarVia(ctx, el, seleccionado = false, nodosCompartidos = new Map(), fase = 'completa') {
  if (!Array.isArray(el.puntos) || el.puntos.length < 2) return;
  const avenida = /^(motorway|trunk|primary|secondary)$/.test(el.highway || '');
  const anchoBase = Number(el.ancho) || (avenida ? 18 : 11);
  const ancho = anchoBase * obtenerEscalaVisualCroquis(el);
  const trazar = () => {
    ctx.beginPath();
    el.puntos.forEach((p, i) => {
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
  };

  const dibujarBorde = fase === 'completa' || fase === 'borde';
  const dibujarSuperficie = fase === 'completa' || fase === 'superficie';
  const dibujarDetalles = fase === 'completa' || fase === 'detalles';

  ctx.save();
  // Todas las vías pintan primero sus bordes, luego todas las superficies.
  // Así el pavimento de una calle no tapa de forma arbitraria el cordón
  // de otra según el orden en que Overpass haya devuelto los tramos.
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'bevel';

  if (dibujarBorde) {
    trazar();
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = ancho + 3;
    ctx.stroke();
  }

  if (dibujarSuperficie) {
    trazar();
    ctx.strokeStyle = avenida ? '#e2e8f0' : '#f1f5f9';
    ctx.lineWidth = ancho;
    ctx.stroke();
  }

  if (dibujarDetalles) {
    // El eje discontinuo se interrumpe alrededor de nodos compartidos.
    const tramosEje = construirTramosEjeVia(el, nodosCompartidos, ancho);
    ctx.save();
    ctx.setLineDash([7, 6]);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1;
    tramosEje.forEach(tramo => {
      if (!tramo || tramo.length < 2) return;
      ctx.beginPath();
      tramo.forEach((p, indice) => {
        if (indice === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();
    });
    ctx.restore();

    if (el.nombre) {
      const medio = el.puntos[Math.floor(el.puntos.length / 2)];
      ctx.font = 'bold 10px Arial';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#ffffff';
      ctx.strokeText(el.nombre, medio.x, medio.y - ancho / 2 - 5);
      ctx.fillStyle = '#334155';
      ctx.fillText(el.nombre, medio.x, medio.y - ancho / 2 - 5);
    }

    if (seleccionado) {
      el.puntos.forEach((p, indice) => {
        const esVerticeActivo =
          verticeViaSeleccionado &&
          elementosCroquis[verticeViaSeleccionado.idx] === el &&
          verticeViaSeleccionado.vertice === indice;
        ctx.beginPath();
        ctx.arc(p.x, p.y, esVerticeActivo ? 6 : 4, 0, Math.PI * 2);
        ctx.fillStyle = esVerticeActivo ? '#facc15' : '#ffffff';
        ctx.strokeStyle = esVerticeActivo ? '#92400e' : '#dc2626';
        ctx.lineWidth = 1.5;
        ctx.fill();
        ctx.stroke();
      });
    }
  }

  ctx.restore();
}

function distanciaPuntoSegmento(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const largo2 = dx * dx + dy * dy;
  if (!largo2) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / largo2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function convertirPuntoLocalAGlobalVia(el, punto) {
  const angulo = (Number(el.rotacion) || 0) * Math.PI / 180;
  const coseno = Math.cos(angulo);
  const seno = Math.sin(angulo);
  return {
    x: el.x + punto.x * coseno - punto.y * seno,
    y: el.y + punto.x * seno + punto.y * coseno
  };
}

function convertirPuntoGlobalALocalVia(el, punto) {
  const angulo = -((Number(el.rotacion) || 0) * Math.PI / 180);
  const dx = punto.x - el.x;
  const dy = punto.y - el.y;
  return {
    x: dx * Math.cos(angulo) - dy * Math.sin(angulo),
    y: dx * Math.sin(angulo) + dy * Math.cos(angulo)
  };
}

// Actualiza en todos los tramos importados las apariciones del mismo nodo OSM.
function actualizarNodoVialCompartido(nodoOSM, puntoGlobal, viaOrigen) {
  if (nodoOSM === null || nodoOSM === undefined) return;

  const idNodo = String(nodoOSM);
  elementosCroquis.forEach(otraVia => {
    if (
      otraVia === viaOrigen ||
      otraVia.tipo !== 'via' ||
      !Array.isArray(otraVia.puntos) ||
      !Array.isArray(otraVia.nodosOSM)
    ) return;

    otraVia.nodosOSM.forEach((id, indice) => {
      if (id === null || id === undefined || String(id) !== idNodo) return;
      otraVia.puntos[indice] = convertirPuntoGlobalALocalVia(otraVia, puntoGlobal);
    });
  });
}

// Al trasladar una calle completa, los tramos vecinos acompañan sus nodos comunes.
function propagarTraslacionViaCompartida(el, deltaX, deltaY) {
  if (!Array.isArray(el.nodosOSM) || !Array.isArray(el.puntos)) return;
  if (!deltaX && !deltaY) return;

  el.nodosOSM.forEach((nodoOSM, indice) => {
    if (nodoOSM === null || nodoOSM === undefined || !el.puntos[indice]) return;
    const actual = convertirPuntoLocalAGlobalVia(el, el.puntos[indice]);
    actualizarNodoVialCompartido(nodoOSM, {
      x: actual.x + deltaX,
      y: actual.y + deltaY
    }, el);
  });
}

function localizarVerticeViaEnPunto(pt) {
  const i = elementoSeleccionadoIdx;
  const el = elementosCroquis[i];
  if (!el || el.tipo !== 'via' || !Array.isArray(el.puntos)) return null;
  const ang = -((Number(el.rotacion) || 0) * Math.PI / 180);
  const tolerancia = Math.max(2, 10 / zoomCroquisVial);
  for (let j = el.puntos.length - 1; j >= 0; j--) {
    const p = el.puntos[j];
    const x = el.x + p.x * Math.cos(-ang) - p.y * Math.sin(-ang);
    const y = el.y + p.x * Math.sin(-ang) + p.y * Math.cos(-ang);
    if (Math.hypot(pt.x - x, pt.y - y) <= tolerancia) return { idx: i, vertice: j };
  }
  return null;
}
// Inserta un vértice en el tramo más cercano al doble clic (coordenadas del modelo).
function insertarVerticeViaEnPunto(pt) {
  let mejor = null;
  let distanciaMinima = Math.max(3, 12 / zoomCroquisVial);
  for (let i = elementosCroquis.length - 1; i >= 0; i--) {
    const el = elementosCroquis[i];
    if (el.tipo !== 'via' || !Array.isArray(el.puntos) || el.puntos.length < 2) continue;
    const ang = (Number(el.rotacion) || 0) * Math.PI / 180;
    const c = Math.cos(ang), s = Math.sin(ang);
    const globales = el.puntos.map(p => ({
      x: el.x + p.x * c - p.y * s,
      y: el.y + p.x * s + p.y * c
    }));
    for (let j = 1; j < globales.length; j++) {
      const a = globales[j - 1], b = globales[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const l2 = dx * dx + dy * dy;
      if (!l2) continue;
      const t = Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / l2));
      const q = { x: a.x + t * dx, y: a.y + t * dy };
      const d = Math.hypot(pt.x - q.x, pt.y - q.y);
      if (d < distanciaMinima) {
        distanciaMinima = d;
        mejor = { idx: i, posicion: j, q, el, ang };
      }
    }
  }
  if (!mejor) return false;
  const dx = mejor.q.x - mejor.el.x, dy = mejor.q.y - mejor.el.y;
  const c = Math.cos(-mejor.ang), s = Math.sin(-mejor.ang);
  const puntoLocal = { x: dx * c - dy * s, y: dx * s + dy * c };
  mejor.el.puntos.splice(mejor.posicion, 0, puntoLocal);
  if (Array.isArray(mejor.el.nodosOSM)) {
    mejor.el.nodosOSM.splice(mejor.posicion, 0, null);
  }
  elementoSeleccionadoIdx = mejor.idx;
  seleccionarElementoParaEdicion(mejor.idx);
  verticeViaSeleccionado = { idx: mejor.idx, vertice: mejor.posicion };
  dibujarCroquis();
  return true;
}

function eliminarVerticeViaSeleccionado() {
  if (!verticeViaSeleccionado) { alert('Primero seleccioná un vértice de una calle importada.'); return; }
  const el=elementosCroquis[verticeViaSeleccionado.idx];
  if (!el || el.tipo!=='via' || !Array.isArray(el.puntos)) { verticeViaSeleccionado=null; return; }
  if (el.puntos.length<=2) { alert('Un tramo vial debe conservar al menos dos vértices.'); return; }
  el.puntos.splice(verticeViaSeleccionado.vertice, 1);
  if (Array.isArray(el.nodosOSM)) {
    el.nodosOSM.splice(verticeViaSeleccionado.vertice, 1);
  }
  verticeViaSeleccionado = null;
  dibujarCroquis();
}


function dibujarPlantillaVial(ctx, el) {
  const tipo = el.plantillaVialTipo || 'calleReferencia';
  const escalaAncho = Math.max(0.5, Math.min(2, Number(el.anchoVisual) || 1));
  const escalaLargo = Math.max(0.5, Math.min(2, Number(el.largoVisual) || 1));
  const ancho = 46 * escalaAncho;
  const mitad = ancho / 2;
  const largo = 145 * escalaLargo;
  const desplazamiento = 42 * escalaLargo;

  let brazos = [];
  let marcas = [];
  let posicionRotulo = { x: 0, y: -mitad - 15 };
  let extremoReferencia = false;

  if (tipo === 'calleReferencia') {
    brazos = [{ x1: -largo, y1: 0, x2: largo, y2: 0 }];
    marcas = [{ x1: -largo + 8, y1: 0, x2: largo - 12, y2: 0 }];
    posicionRotulo = { x: largo - 6, y: -mitad - 17 };
    extremoReferencia = true;
  } else if (tipo === 'cruce') {
    brazos = [
      { x1: -largo, y1: 0, x2: largo, y2: 0 },
      { x1: 0, y1: -largo, x2: 0, y2: largo }
    ];
    const hueco = mitad + 8;
    marcas = [
      { x1: -largo + 8, y1: 0, x2: -hueco, y2: 0 },
      { x1: hueco, y1: 0, x2: largo - 8, y2: 0 },
      { x1: 0, y1: -largo + 8, x2: 0, y2: -hueco },
      { x1: 0, y1: hueco, x2: 0, y2: largo - 8 }
    ];
  } else {
    const arriba = tipo === 'desplazadaDerecha' ? -desplazamiento : desplazamiento;
    const abajo = -arriba;
    brazos = [
      { x1: -largo, y1: 0, x2: largo, y2: 0 },
      { x1: arriba, y1: -largo, x2: arriba, y2: -mitad },
      { x1: abajo, y1: mitad, x2: abajo, y2: largo }
    ];
    const hueco = mitad + 8;
    const puntosUnion = [arriba, abajo].sort((a, b) => a - b);
    marcas = [
      { x1: -largo + 8, y1: 0, x2: puntosUnion[0] - hueco, y2: 0 },
      { x1: puntosUnion[0] + hueco, y1: 0, x2: puntosUnion[1] - hueco, y2: 0 },
      { x1: puntosUnion[1] + hueco, y1: 0, x2: largo - 8, y2: 0 },
      { x1: arriba, y1: -largo + 8, x2: arriba, y2: -mitad - 2 },
      { x1: abajo, y1: mitad + 2, x2: abajo, y2: largo - 8 }
    ];
  }

  ctx.save();
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'bevel';
  ctx.setLineDash([]);

  // Se dibujan todos los contornos antes de rellenar las superficies.
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = ancho + 5;
  brazos.forEach(b => {
    ctx.beginPath();
    ctx.moveTo(b.x1, b.y1);
    ctx.lineTo(b.x2, b.y2);
    ctx.stroke();
  });

  // El relleno común cubre los bordes internos de las uniones.
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = ancho;
  brazos.forEach(b => {
    ctx.beginPath();
    ctx.moveTo(b.x1, b.y1);
    ctx.lineTo(b.x2, b.y2);
    ctx.stroke();
  });

  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1.8;
  ctx.setLineDash([8, 7]);
  marcas.forEach(m => {
    ctx.beginPath();
    ctx.moveTo(m.x1, m.y1);
    ctx.lineTo(m.x2, m.y2);
    ctx.stroke();
  });
  ctx.setLineDash([]);

  if (extremoReferencia) {
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(largo, -mitad);
    ctx.lineTo(largo, mitad);
    ctx.stroke();
  }

  // Los nombres internos de las plantillas se conservan en el panel de edición,
  // pero no se imprimen sobre el lienzo para mantener el plano limpio.
  ctx.restore();
}

function dibujarLinea(ctx, el) {
  ctx.save();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2.5 * Math.max(0.5, Math.min(4, Number(el.grosorVisual) || 1));
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(Number(el.x2) - Number(el.x), Number(el.y2) - Number(el.y));
  ctx.stroke();
  ctx.restore();
}

function dibujarTexto(ctx, el) {
  const angulo = (Number(el?.rotacion) || 0) * Math.PI / 180;
  ctx.save();
  ctx.rotate(-angulo);

  ctx.fillStyle = '#fef9c3';
  ctx.strokeStyle = '#ca8a04';
  ctx.lineWidth = 1.5;

  ctx.font = 'bold 11px Arial';
  ctx.textAlign = 'center';

  const ancho = Math.max(
    72,
    Math.min(220, ctx.measureText(el.texto).width + 16)
  );

  ctx.fillRect(-ancho / 2, -13, ancho, 26);
  ctx.strokeRect(-ancho / 2, -13, ancho, 26);

  ctx.fillStyle = '#0f172a';
  ctx.textBaseline = 'middle';
  ctx.fillText(el.texto, 0, 0, ancho - 8);
  ctx.restore();
}

// ------------------------------------------------------------
// 17. ESCALA GRÁFICA Y LEYENDA
// ------------------------------------------------------------

function dibujarEscalaGrafica(ctx, canvas) {
  const x = 30;
  const y = canvas.height - 45;
  const longitud = 100;

  ctx.save();

  ctx.strokeStyle = '#0f172a';
  ctx.fillStyle = '#0f172a';
  ctx.lineWidth = 2;

  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + longitud, y);
  ctx.moveTo(x, y - 5);
  ctx.lineTo(x, y + 5);
  ctx.moveTo(x + longitud, y - 5);
  ctx.lineTo(x + longitud, y + 5);
  ctx.stroke();

  ctx.font = 'bold 10px Arial';
  ctx.textAlign = 'center';
  ctx.fillText('REFERENCIA GRÁFICA', x + longitud / 2, y - 10);

  ctx.restore();
}

function dibujarLeyendaCroquis(ctx, canvas) {
  const tipos = [...new Set(
    elementosCroquis.map(e => e.tipo)
  )];

  if (!tipos.length) return;

  const nombres = tipos.map(tipo =>
    `${TIPOS_CROQUIS[tipo]?.nombre || tipo}: ` +
    elementosCroquis.filter(e => e.tipo === tipo).length
  );

  ctx.save();

  ctx.font = '10px Arial';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#334155';

  const x = canvas.width - 18;
  let y = 18;

  nombres.forEach(nombre => {
    ctx.fillText(nombre, x, y);
    y += 14;
  });

  ctx.restore();
}

// ------------------------------------------------------------
// 18. MOTOR PRINCIPAL DE DIBUJO
// ------------------------------------------------------------

function calcularEnvolventeConvexaCroquis(puntos) {
  if (!Array.isArray(puntos) || puntos.length < 3) return puntos || [];

  const ordenados = puntos.slice().sort((a, b) =>
    a.x - b.x || a.y - b.y
  );

  const cruz = (origen, a, b) =>
    (a.x - origen.x) * (b.y - origen.y) -
    (a.y - origen.y) * (b.x - origen.x);

  const inferior = [];
  ordenados.forEach(punto => {
    while (
      inferior.length >= 2 &&
      cruz(inferior[inferior.length - 2], inferior[inferior.length - 1], punto) <= 0
    ) {
      inferior.pop();
    }
    inferior.push(punto);
  });

  const superior = [];
  for (let i = ordenados.length - 1; i >= 0; i--) {
    const punto = ordenados[i];
    while (
      superior.length >= 2 &&
      cruz(superior[superior.length - 2], superior[superior.length - 1], punto) <= 0
    ) {
      superior.pop();
    }
    superior.push(punto);
  }

  inferior.pop();
  superior.pop();
  return inferior.concat(superior);
}

function dibujarEncuentrosCordones(ctx) {
  const nodos = new Map();

  elementosCroquis.forEach(el => {
    if (el.tipo !== 'via' || !Array.isArray(el.puntos) || el.puntos.length < 2) return;

    const rad = (Number(el.rotacion) || 0) * Math.PI / 180;
    const coseno = Math.cos(rad);
    const seno = Math.sin(rad);
    const ancho = Number(el.ancho) || 11;
    const semiancho = (ancho * obtenerEscalaVisualCroquis(el)) / 2 + 1.5;

    const puntosGlobales = el.puntos.map(p => ({
      x: el.x + p.x * coseno - p.y * seno,
      y: el.y + p.x * seno + p.y * coseno
    }));

    puntosGlobales.forEach((punto, indice) => {
      const clave = Math.round(punto.x * 2) + ':' + Math.round(punto.y * 2);
      if (!nodos.has(clave)) {
        nodos.set(clave, {
          x: punto.x,
          y: punto.y,
          vias: new Set(),
          brazos: []
        });
      }

      const nodo = nodos.get(clave);
      nodo.vias.add(el.id);

      const vecinos = [];
      if (indice > 0) vecinos.push(puntosGlobales[indice - 1]);
      if (indice < puntosGlobales.length - 1) vecinos.push(puntosGlobales[indice + 1]);

      vecinos.forEach(vecino => {
        const dx = vecino.x - punto.x;
        const dy = vecino.y - punto.y;
        const longitud = Math.hypot(dx, dy);
        if (longitud < 0.001) return;

        nodo.brazos.push({
          dx: dx / longitud,
          dy: dy / longitud,
          semiancho
        });
      });
    });
  });

  nodos.forEach(nodo => {
    if (nodo.vias.size < 2 || nodo.brazos.length < 2) return;

    // Cada brazo aporta las dos esquinas exteriores de su extremo.
    // La envolvente resultante sigue la orientación real de las calles,
    // en lugar de imponer un círculo idéntico para cualquier intersección.
    const esquinas = [];
    nodo.brazos.forEach(brazo => {
      const alcance = brazo.semiancho;
      const centroX = nodo.x + brazo.dx * alcance;
      const centroY = nodo.y + brazo.dy * alcance;
      const normalX = -brazo.dy;
      const normalY = brazo.dx;

      esquinas.push(
        {
          x: centroX + normalX * brazo.semiancho,
          y: centroY + normalY * brazo.semiancho
        },
        {
          x: centroX - normalX * brazo.semiancho,
          y: centroY - normalY * brazo.semiancho
        }
      );
    });

    const contorno = calcularEnvolventeConvexaCroquis(esquinas);
    if (contorno.length < 3) return;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(contorno[0].x, contorno[0].y);
    for (let i = 1; i < contorno.length; i++) {
      ctx.lineTo(contorno[i].x, contorno[i].y);
    }
    ctx.closePath();
    ctx.fillStyle = '#f1f5f9';
    ctx.fill();
    ctx.restore();
  });
}

const ESCALA_BASE_SIMBOLOS_CROQUIS = {
  vehiculo:0.68, moto:0.74, camion:0.72, camioneta:0.68, colectivo:0.56, camionAcoplado:0.42, peaton:0.78,
  flecha:0.78, vestigio:0.82, cota:0.92, norte:0.78,
  cartel:0.72, frenada:0.82, arrastre:0.82, impacto:0.82,
  texto:0.88, linea:1, senda:0.82, detencion:0.9,
  flechaVial:0.82, dobleAmarilla:0.9
};
function obtenerEscalaVisualCroquis(el) {
  const base=ESCALA_BASE_SIMBOLOS_CROQUIS[el?.tipo]||1;
  const individual=Math.max(0.5,Math.min(1.5,Number(el?.escalaVisual)||1));
  return base*individual;
}

function dibujarCroquis() {
  const canvas = obtenerElemento('canvasCroquis');

  if (!canvas) return;

  const ctx = canvas.getContext('2d');

  if (!ctx) return;

  sincronizarCoordenadasPanelCroquis();
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if (fondoPlanoImg) {
    ctx.drawImage(
      fondoPlanoImg,
      0,
      0,
      canvas.width,
      canvas.height
    );
  } else {
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;

    for (let x = 0; x < canvas.width; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }

    for (let y = 0; y < canvas.height; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }
  }

  // Zoom de cámara reversible alrededor del centro del lienzo.
  ctx.save();
  ctx.translate(desplazamientoVistaCroquis.x, desplazamientoVistaCroquis.y);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.scale(zoomCroquisVial, zoomCroquisVial);
  ctx.translate(-canvas.width / 2, -canvas.height / 2);

  // Previsualización de línea mientras se traza con el puntero.
  if (lineaEnCurso) {
    ctx.save();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(lineaEnCurso.x, lineaEnCurso.y);
    ctx.lineTo(lineaEnCurso.x2, lineaEnCurso.y2);
    ctx.stroke();
    ctx.restore();
  }

  // La rosa del Norte forma parte de los elementos seleccionables.
  // Se crea una sola vez y luego puede moverse/rotarse con la herramienta Mover.
  if (!elementosCroquis.some(el => el.tipo === 'norte')) {
    elementosCroquis.push({
      id: 'rosa-norte-principal', tipo: 'norte',
      x: canvas.width - 48, y: 48,
      texto: 'N', rotacion: 0, ancho: 1, fijo: false
    });
  }

  // Se identifican una sola vez los nodos donde confluyen tramos viales.
  // El mismo mapa se comparte durante este ciclo de dibujo para evitar trabajo repetido.
  const nodosCompartidosViales = crearMapaNodosCompartidosViales();

  // No se pinta una envolvente convexa sobre los nodos: esa superficie
  // generaba parches blancos/cuadrados en las intersecciones. Las calzadas
  // se dibujan directamente hasta sus nodos compartidos.

  // Tres pasadas globales para que los cruces no dependan del orden de importación:
  // 1) bordes de todas las calles, 2) superficies de todas las calles,
  // 3) ejes, nombres y controles de edición.
  ['borde', 'superficie', 'detalles'].forEach(fase => {
    elementosCroquis.forEach((el, idx) => {
      if (el.tipo !== 'via') return;
      ctx.save();
      ctx.translate(el.x, el.y);
      ctx.rotate(((el.rotacion || 0) * Math.PI) / 180);
      dibujarVia(ctx, el, elementosSeleccionadosCroquis.includes(el) || idx === elementoSeleccionadoIdx, nodosCompartidosViales, fase);
      if (fase === 'detalles' && idx === elementoHoverIdx && idx !== elementoSeleccionadoIdx) {
        ctx.save();
        ctx.beginPath();
        el.puntos.forEach((punto, indice) => {
          if (indice === 0) ctx.moveTo(punto.x, punto.y);
          else ctx.lineTo(punto.x, punto.y);
        });
        ctx.strokeStyle = '#0ea5e9';
        ctx.globalAlpha = 0.9;
        ctx.lineWidth = 3;
        ctx.setLineDash([5, 4]);
        ctx.lineCap = 'round';
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    });
  });

  // El resto de los elementos queda por encima de la calzada.
  elementosCroquis.forEach((el, idx) => {
    if(el.tipo==='via')return;
    ctx.save();

    ctx.translate(el.x, el.y);

    ctx.rotate(
      ((el.rotacion || 0) * Math.PI) / 180
    );
    const escalaSimbolo=obtenerEscalaVisualCroquis(el);
    ctx.scale(escalaSimbolo,escalaSimbolo);

    switch (el.tipo) {
      case 'plantillaVial':
        dibujarPlantillaVial(ctx, el);
        break;

      case 'vehiculo':
        dibujarVehiculo(ctx, el);
        break;

      case 'moto':
        dibujarMotocicleta(ctx, el);
        break;

      case 'camion':
        dibujarCamion(ctx, el);
        break;

      case 'camioneta':
        dibujarCamioneta(ctx, el);
        break;

      case 'colectivo':
        dibujarColectivo(ctx, el);
        break;

      case 'camionAcoplado':
        dibujarCamionAcoplado(ctx, el);
        break;

      case 'peaton':
        dibujarPeaton(ctx, el);
        break;

      case 'flecha':
        dibujarFlecha(ctx, el);
        break;

      case 'vestigio':
        dibujarVestigio(ctx, el);
        break;

      case 'cota':
        dibujarCota(ctx, el);
        break;

      case 'norte':
        dibujarRosaNorte(ctx, el);
        break;

      case 'cartel':
        dibujarCartel(ctx, el);
        break;

      case 'frenada':
        dibujarFrenada(ctx, el);
        break;

      case 'arrastre':
        dibujarArrastre(ctx, el);
        break;

      case 'impacto':
        dibujarImpacto(ctx, el);
        break;

      case 'texto':
        dibujarTexto(ctx, el);
        break;

      case 'linea':
        dibujarLinea(ctx, el);
        break;

      case 'senda': dibujarSendaPeatonal(ctx, el); break;
      case 'detencion': dibujarLineaDetencion(ctx, el); break;
      case 'flechaVial': dibujarFlechaVial(ctx, el); break;
      case 'dobleAmarilla': dibujarDobleAmarilla(ctx, el); break;
      case 'marcaCarril': dibujarMarcaCarril(ctx, el); break;
    }

    // Previsualización de selección al pasar el puntero, sin cambiar el objeto activo.
    if (idx === elementoHoverIdx && idx !== elementoSeleccionadoIdx && el.tipo !== 'via') {
      ctx.save();
      ctx.strokeStyle = '#0ea5e9';
      ctx.lineWidth = 2;
      ctx.setLineDash([3, 3]);
      if (el.tipo === 'linea') {
        const dx = Number(el.x2) - Number(el.x);
        const dy = Number(el.y2) - Number(el.y);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(dx, dy);
        ctx.stroke();
      } else if (el.tipo === 'plantillaVial') {
        const escalaLargo = Math.max(0.5, Math.min(2, Number(el.largoVisual) || 1));
        const escalaAncho = Math.max(0.5, Math.min(2, Number(el.anchoVisual) || 1));
        ctx.strokeRect(
          -165 * escalaLargo,
          -165 * Math.max(escalaLargo, escalaAncho),
          330 * escalaLargo,
          330 * Math.max(escalaLargo, escalaAncho)
        );
      } else {
        ctx.strokeRect(-45, -30, 90, 60);
      }
      ctx.restore();
    }

    // Selección visual.
    if ((elementosSeleccionadosCroquis.includes(el) || idx === elementoSeleccionadoIdx) && el.tipo !== 'via') {
      const esPrincipal = idx === elementoSeleccionadoIdx;
      ctx.strokeStyle = esPrincipal ? '#ef4444' : '#0ea5e9';
      ctx.fillStyle = '#ffffff';
      ctx.setLineDash([4, 3]); ctx.lineWidth = 1.5;
      if (el.tipo === 'linea') {
        const dx = Number(el.x2) - Number(el.x), dy = Number(el.y2) - Number(el.y);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(dx, dy); ctx.stroke();
        // El contexto ya está trasladado y rotado al sistema local de la línea.
        [[0, 0], [dx, dy]].forEach(([x, y]) => {
          ctx.beginPath();
          ctx.arc(x, y, 6, 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = '#0369a1';
          ctx.stroke();
        });
      } else if (el.tipo === 'plantillaVial') {
        const escalaLargo = Math.max(0.5, Math.min(2, Number(el.largoVisual) || 1));
        const escalaAncho = Math.max(0.5, Math.min(2, Number(el.anchoVisual) || 1));
        ctx.strokeRect(-165 * escalaLargo, -165 * Math.max(escalaLargo, escalaAncho), 330 * escalaLargo, 330 * Math.max(escalaLargo, escalaAncho));
      } else ctx.strokeRect(-45, -30, 90, 60);
      ctx.setLineDash([]);
      if (esPrincipal) {
        dibujarControlRotacionCroquis(ctx, el, escalaSimbolo);
        dibujarControlesDimensionCroquis(ctx, el, escalaSimbolo);
      }
    }

    ctx.restore();
  });

  ctx.restore();

  const config = CONFIG_CROQUIS[nivelDetalleCroquis];

  if (config.escalaGrafica) {
    dibujarEscalaGrafica(ctx, canvas);
  }

  if (config.leyenda) {
    dibujarLeyendaCroquis(ctx, canvas);
  }

  // Pie documental.
  ctx.fillStyle = '#fef3c7';
  ctx.fillRect(0, canvas.height - 26, canvas.width, 26);

  ctx.strokeStyle = '#f59e0b';
  ctx.strokeRect(
    0,
    canvas.height - 26,
    canvas.width,
    26
  );

  ctx.fillStyle = '#78350f';
  ctx.font = 'bold 11px Arial';
  ctx.textAlign = 'center';

  ctx.fillText(
    `CROQUIS ILUSTRATIVO — NIVEL ${config.nombre.toUpperCase()} — SIN ESCALA MÉTRICA CERTIFICADA`,
    canvas.width / 2,
    canvas.height - 9
  );
}

// ------------------------------------------------------------
// 19. EXPORTACIÓN Y PERSISTENCIA
// ------------------------------------------------------------

function capturarCroquisParaExportacion() {
  const canvas = obtenerElemento('canvasCroquis');
  if (!canvas) throw new Error('No se encontró el lienzo del croquis.');
  const zoomAnterior = zoomCroquisVial;
  const seleccionadoAnterior = elementoSeleccionadoIdx;
  const seleccionMultipleAnterior = elementosSeleccionadosCroquis.slice();
  const verticeAnterior = verticeViaSeleccionado;
  try {
    // La ampliación es sólo una lupa de edición: el documento se exporta en encuadre base.
    zoomCroquisVial = 1;
    elementoSeleccionadoIdx = -1;
    elementosSeleccionadosCroquis = [];
    verticeViaSeleccionado = null;
    dibujarCroquis();
    return canvas.toDataURL('image/png');
  } finally {
    zoomCroquisVial = zoomAnterior;
    elementoSeleccionadoIdx = seleccionadoAnterior;
    elementosSeleccionadosCroquis = seleccionMultipleAnterior;
    verticeViaSeleccionado = verticeAnterior;
    actualizarIndicadorZoomCroquis();
    dibujarCroquis();
  }
}

function exportarCroquisPNG() {
  const canvas = obtenerElemento('canvasCroquis');

  if (!canvas) {
    alert('No existe el lienzo del croquis.');
    return;
  }

  dibujarCroquis();

  const enlace = document.createElement('a');

  enlace.download = 'croquis_anexo_II.png';
  enlace.href = canvas.toDataURL('image/png');

  enlace.click();
}

async function guardarCroquisEnAnexo() {
  const canvas = obtenerElemento('canvasCroquis');

  if (!canvas) {
    alert('No se encontró el lienzo del croquis.');
    return;
  }

  try {
    dibujarCroquis();

    croquisFijadoDataUrl = canvas.toDataURL('image/png');

    // Mantener accesible la imagen para integraciones externas.
    window.croquisFijadoDataUrl = croquisFijadoDataUrl;

    window.elementosCroquisAnexoII =
      JSON.parse(JSON.stringify(elementosCroquis));

    window.nivelDetalleCroquisAnexoII =
      nivelDetalleCroquis;

    if (typeof recalcularFojasTotales === 'function') {
      recalcularFojasTotales();
    }

    if (typeof guardarEnBD !== 'function') {
      throw new Error('La función de guardado local no está disponible.');
    }

    const guardado = await guardarEnBD(true);
    if (!guardado) {
      throw new Error('IndexedDB no confirmó la escritura del informe.');
    }

    alert('Croquis del Anexo II fijado y guardado.');

  } catch (error) {
    console.error('Error al guardar el croquis:', error);

    alert(
      'No se pudo guardar el croquis. ' +
      'Revisá la conexión y la función de persistencia.'
    );
  }
}


// ------------------------------------------------------------
// 20. INICIALIZACIÓN SEGURA
// ------------------------------------------------------------

function actualizarFichaCroquis() {
  const leer = id => document.getElementById(id)?.value?.trim() || '—';
  const fechaRaw = leer('fechaInformeInput');
  let fecha = fechaRaw;
  if (fechaRaw !== '—' && /^\d{4}-\d{2}-\d{2}$/.test(fechaRaw)) {
    const [y, m, d] = fechaRaw.split('-');
    fecha = d + '/' + m + '/' + y;
  } else if (document.getElementById('usarFechaSistema')?.checked) {
    fecha = new Intl.DateTimeFormat('es-AR').format(new Date());
  }
  const datos = {
    informe: leer('numInforme'),
    fecha,
    sumario: leer('sumario'),
    comisaria: leer('comisaria'),
    fiscalia: leer('fiscalia') === '—' ? '—' : 'UFLA ' + leer('fiscalia'),
    caratula: leer('caratula'),
    cooperacion: leer('croquisCooperacion'),
    actuante: leer('croquisActuante'),
    consigna: leer('consigna'),
    lugar: leer('lugarHecho'),
    condicion: leer('croquisCondicion')
  };
  document.querySelectorAll('#croquisFichaVista [data-ficha]').forEach(el => {
    el.textContent = datos[el.dataset.ficha] || '—';
  });
  const ficha = obtenerElemento('croquisFichaVista');
  if (ficha) ficha.classList.toggle('horizontal', leer('croquisOrientacion') === 'landscape');
}

function inicializarMotorCroquis() {
  inicializarEventosCanvas();
  configurarNivelDetalleCroquis('simple');

  // Liberar el sensor cuando la aplicación pasa a segundo plano para
  // evitar consumo innecesario de batería. Se reactiva desde el botón.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && manejadorOrientacionNorteCroquis) {
      detenerBrujulaCroquis();
    }
  }, { passive: true });

  ['numInforme','sumario','comisaria','fiscalia','caratula','fechaInformeInput','lugarHecho','usarFechaSistema','consigna','croquisActuante','croquisCooperacion','croquisOrientacion','croquisCondicion'].forEach(id=>{
    const campo=obtenerElemento(id);
    if(campo)campo.addEventListener('input',actualizarFichaCroquis);
    if(campo)campo.addEventListener('change',actualizarFichaCroquis);
  });
  actualizarFichaCroquis();
  actualizarIndicadorZoomCroquis();
  actualizarPanelEscalaCroquis(null);
  dibujarCroquis();
}

if (document.readyState === 'loading') {
  document.addEventListener(
    'DOMContentLoaded',
    inicializarMotorCroquis,
    { once: true }
  );
} else {
  inicializarMotorCroquis();
}

// ============================================================
// FIN DEL MOTOR DE CROQUIS 2.0
// ============================================================
