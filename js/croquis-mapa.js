// ==========================================
// 3. ANEXO II: MAPA CALLEJERO CABA Y LIENZO
// ==========================================
let mapaLeaflet = null;
let marcadorMapa = null;
let circuloPrecisionGPS = null;
let herramientaActual = 'mover';
let elementosCroquis = [];
let elementoSeleccionadoIdx = -1;
let arrastrandoIdx = -1;
let offsetArrastre = { x: 0, y: 0 };
let puntoInicioTrazo = null;
let fondoPlanoImg = null;
let fondoPlanoDataUrl = null;

let puntoInteresMapa = {
  lat: -34.6037,
  lng: -58.3816,
  zoom: 17,
  etiqueta: 'Centro CABA',
  callesDetectadas: []
};

function actualizarEnlaceMapaOficial(lat = puntoInteresMapa.lat, lng = puntoInteresMapa.lng) {
  const enlace = document.getElementById('btnMapaOficial');
  if (!enlace) return;

  const url = new URL('https://mapa.buenosaires.gob.ar/comollego/');
  url.search = new URLSearchParams({
    lat: Number(lat).toFixed(6),
    lng: Number(lng).toFixed(6),
    zl: '16',
    modo: 'auto'
  }).toString();

  enlace.href = url.toString();
}

function inicializarMapaCallejero() {
  const contenedor = document.getElementById('mapaBaseCABA');
  if (!contenedor || typeof L === 'undefined') return;

  if (mapaLeaflet) {
    mapaLeaflet.setView([puntoInteresMapa.lat, puntoInteresMapa.lng], puntoInteresMapa.zoom || 17);
    setTimeout(() => mapaLeaflet.invalidateSize(), 150);
    return;
  }

  mapaLeaflet = L.map('mapaBaseCABA', {
    zoomControl: true
  }).setView([puntoInteresMapa.lat, puntoInteresMapa.lng], puntoInteresMapa.zoom);

  L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
    maxZoom: 19,
    subdomains: 'abcd',
    crossOrigin: 'anonymous',
    attribution: '&copy; OpenStreetMap &copy; CARTO'
  }).addTo(mapaLeaflet);

  mapaLeaflet.on('moveend', () => {
    const c = mapaLeaflet.getCenter();
    puntoInteresMapa.lat = c.lat;
    puntoInteresMapa.lng = c.lng;
    puntoInteresMapa.zoom = mapaLeaflet.getZoom();
    actualizarEnlaceMapaOficial(c.lat, c.lng);
  });

  mapaLeaflet.on('click', async (e) => {
    const { lat, lng } = e.latlng;
    const etiqueta = await obtenerDireccionDesdeCoords(lat, lng);
    actualizarMarcadorMapa(lat, lng, mapaLeaflet.getZoom(), null, etiqueta);
    const inputLugar = document.getElementById('lugarHecho');
    if (inputLugar) {
      inputLugar.value = etiqueta;
      sincronizarResumenVehiculos();
    }
  });

  actualizarEnlaceMapaOficial(puntoInteresMapa.lat, puntoInteresMapa.lng);
  setTimeout(() => mapaLeaflet.invalidateSize(), 150);
}

async function obtenerDireccionDesdeCoords(lat, lng) {
  try {
    const resp = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`);
    if (resp.ok) {
      const data = await resp.json();
      if (data && data.address) {
        const calle = data.address.road || data.address.pedestrian || '';
        const altura = data.address.house_number || '';
        if (calle) return `${calle}${altura ? ' ' + altura : ''}, CABA`;
      }
    }
  } catch (_) {}
  return `Coord. ${lat.toFixed(5)}, ${lng.toFixed(5)}, CABA`;
}

function actualizarMarcadorMapa(lat, lng, zoom = 18, precisionMetros = null, etiqueta = '') {
  inicializarMapaCallejero();
  if (!mapaLeaflet) return;

  const z = zoom || mapaLeaflet.getZoom() || 18;
  mapaLeaflet.setView([lat, lng], z);

  if (!marcadorMapa) {
    marcadorMapa = L.circleMarker([lat, lng], {
      radius: 8,
      color: '#1d4ed8',
      weight: 2.5,
      fillColor: '#3b82f6',
      fillOpacity: 0.9
    }).addTo(mapaLeaflet);
  } else {
    marcadorMapa.setLatLng([lat, lng]);
  }

  if (etiqueta) {
    marcadorMapa.bindPopup(`<b>Punto fijado:</b><br>${escapeHTML(etiqueta)}`).openPopup();
  }

  if (circuloPrecisionGPS) {
    mapaLeaflet.removeLayer(circuloPrecisionGPS);
    circuloPrecisionGPS = null;
  }

  if (typeof precisionMetros === 'number' && precisionMetros > 0) {
    circuloPrecisionGPS = L.circle([lat, lng], {
      radius: Math.min(precisionMetros, 120),
      color: '#059669',
      weight: 1.5,
      fillColor: '#10b981',
      fillOpacity: 0.15
    }).addTo(mapaLeaflet);
  }

  puntoInteresMapa.lat = lat;
  puntoInteresMapa.lng = lng;
  puntoInteresMapa.zoom = z;
  if (etiqueta) puntoInteresMapa.etiqueta = etiqueta;
  actualizarEnlaceMapaOficial(lat, lng);
}

function centrarMapaGPS() {
  if (!navigator.geolocation) {
    alert('El navegador no soporta geolocalización GPS.');
    return;
  }

  inicializarMapaCallejero();
  const btnGPS = document.getElementById('btnGPSMapa');
  if (btnGPS) btnGPS.classList.add('is-pulsing');

  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      if (btnGPS) btnGPS.classList.remove('is-pulsing');
      const { latitude, longitude, accuracy } = pos.coords;
      const dirDetectada = await obtenerDireccionDesdeCoords(latitude, longitude);
      actualizarMarcadorMapa(latitude, longitude, 18, accuracy, dirDetectada);

      const inputBuscar = document.getElementById('buscarCalleMapa');
      if (inputBuscar) inputBuscar.value = dirDetectada;

      const inputLugar = document.getElementById('lugarHecho');
      if (inputLugar && !inputLugar.value.trim()) {
        inputLugar.value = dirDetectada;
        sincronizarResumenVehiculos();
      }
    },
    (err) => {
      if (btnGPS) btnGPS.classList.remove('is-pulsing');
      const mensajes = {
        1: 'Permiso de ubicación denegado. Habilitá el GPS en el navegador.',
        2: 'No se pudo obtener la señal GPS en este momento.',
        3: 'Tiempo de espera agotado al buscar señal GPS.'
      };
      alert(mensajes[err.code] || 'No se pudo centrar el mapa con GPS.');
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
  );
}

// Buscador multicapa: 1) Normalizador Oficial GCBA (USIG) -> 2) Photon OSM
async function buscarEnMapaCallejero() {
  const inputBusqueda = document.getElementById('buscarCalleMapa');
  const contSug = document.getElementById('sugerenciasMapaCABA');
  const qRaw = (inputBusqueda ? inputBusqueda.value : '').trim();
  if (!qRaw) {
    alert('Ingresá una calle, altura o intersección (ej: Av. Francisco Beiró y Campana).');
    return;
  }

  inicializarMapaCallejero();
  if (contSug) contSug.innerHTML = '<span style="font-size:0.78rem; color:#94a3b8;">Buscando intersección en CABA...</span>';

  const qLimpia = qRaw.replace(/,?\s*(caba|capital federal|ciudad aut[oó]noma de buenos aires|argentina)\s*$/i, '').trim();

  try {
    const usigUrl = `https://servicios.usig.buenosaires.gob.ar/normalizar/?direccion=${encodeURIComponent(qLimpia)}&geocodificar=TRUE`;
    const respUsig = await fetch(usigUrl);
    if (respUsig.ok) {
      const dataUsig = await respUsig.json();
      const dirs = (dataUsig.direccionesNormalizadas || []).filter(d => d.coordenadas && d.coordenadas.y && d.coordenadas.x);
      if (dirs.length > 0) {
        const elegida = dirs[0];
        const lat = parseFloat(elegida.coordenadas.y);
        const lng = parseFloat(elegida.coordenadas.x);
        const etiqueta = `${elegida.direccion}, CABA`;

        puntoInteresMapa.callesDetectadas = [elegida.nombre_calle, elegida.nombre_calle_cruce].filter(Boolean);
        actualizarMarcadorMapa(lat, lng, 18, null, etiqueta);

        if (contSug) {
          contSug.innerHTML = '';
          dirs.slice(0, 3).forEach(d => {
            const chip = document.createElement('span');
            chip.className = 'chip';
            chip.textContent = d.direccion;
            chip.onclick = () => {
              const cLat = parseFloat(d.coordenadas.y);
              const cLng = parseFloat(d.coordenadas.x);
              puntoInteresMapa.callesDetectadas = [d.nombre_calle, d.nombre_calle_cruce].filter(Boolean);
              actualizarMarcadorMapa(cLat, cLng, 18, null, `${d.direccion}, CABA`);
              document.getElementById('lugarHecho').value = `${d.direccion}, CABA`;
              sincronizarResumenVehiculos();
            };
            contSug.appendChild(chip);
          });
        }

        const inputLugar = document.getElementById('lugarHecho');
        if (inputLugar) {
          inputLugar.value = etiqueta;
          sincronizarResumenVehiculos();
        }
        return;
      }
    }
  } catch (_) {}

  try {
    const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(qLimpia + ' Buenos Aires')}&lat=-34.6037&lon=-58.3816&limit=3`;
    const respPh = await fetch(photonUrl);
    if (respPh.ok) {
      const dataPh = await respPh.json();
      if (dataPh.features && dataPh.features.length > 0) {
        const feat = dataPh.features[0];
        const [lng, lat] = feat.geometry.coordinates;
        const props = feat.properties || {};
        const etiqueta = [props.street || props.name, props.housenumber, 'CABA'].filter(Boolean).join(' ');

        actualizarMarcadorMapa(lat, lng, 18, null, etiqueta);
        if (contSug) contSug.innerHTML = '';

        const inputLugar = document.getElementById('lugarHecho');
        if (inputLugar) {
          inputLugar.value = etiqueta;
          sincronizarResumenVehiculos();
        }
        return;
      }
    }
  } catch (_) {}

  if (contSug) contSug.innerHTML = '';
  alert('No se encontró la dirección. Probá escribir las dos calles sin abreviaturas (ej: "Francisco Beiro y Campana") o hacé clic directo en el mapa.');
}

function aplicarFondoDesdeDataUrl(dataUrl) {
  if (!dataUrl) {
    fondoPlanoImg = null;
    fondoPlanoDataUrl = null;
    dibujarCroquis();
    return;
  }
  const img = new Image();
  img.onload = () => {
    fondoPlanoImg = img;
    fondoPlanoDataUrl = dataUrl;
    dibujarCroquis();
  };
  img.src = dataUrl;
}

async function importarPlanoCallejeroAlLienzo() {
  inicializarMapaCallejero();
  if (!mapaLeaflet) return;

  const centro = mapaLeaflet.getCenter();
  const zoom = mapaLeaflet.getZoom();
  const inputLugar = document.getElementById('lugarHecho');
  const inputBusqueda = document.getElementById('buscarCalleMapa');

  const referenciaLugar =
    (inputLugar && inputLugar.value.trim()) ||
    (inputBusqueda && inputBusqueda.value.trim()) ||
    puntoInteresMapa.etiqueta ||
    `Coord. ${centro.lat.toFixed(5)}, ${centro.lng.toFixed(5)}`;

  const offCanvas = document.createElement('canvas');
  offCanvas.width = 820;
  offCanvas.height = 520;
  const ctx = offCanvas.getContext('2d');

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, offCanvas.width, offCanvas.height);

  const tileSize = 256;
  const project = (lat, lng, z) => {
    const siny = Math.min(Math.max(Math.sin((lat * Math.PI) / 180), -0.9999), 0.9999);
    const scale = tileSize * Math.pow(2, z);
    return {
      x: scale * (0.5 + lng / 360),
      y: scale * (0.5 - Math.log((1 + siny) / (1 - siny)) / (4 * Math.PI))
    };
  };

  const centerPx = project(centro.lat, centro.lng, zoom);
  const topLeftPx = {
    x: centerPx.x - offCanvas.width / 2,
    y: centerPx.y - offCanvas.height / 2
  };

  const minTileX = Math.floor(topLeftPx.x / tileSize);
  const maxTileX = Math.floor((topLeftPx.x + offCanvas.width) / tileSize);
  const minTileY = Math.floor(topLeftPx.y / tileSize);
  const maxTileY = Math.floor((topLeftPx.y + offCanvas.height) / tileSize);

  const promesasTiles = [];
  const subs = ['a', 'b', 'c', 'd'];

  for (let tx = minTileX; tx <= maxTileX; tx++) {
    for (let ty = minTileY; ty <= maxTileY; ty++) {
      const sub = subs[Math.abs(tx + ty) % subs.length];
      const urlTile = `https://${sub}.basemaps.cartocdn.com/rastertiles/voyager/${zoom}/${tx}/${ty}.png`;
      const dx = Math.round(tx * tileSize - topLeftPx.x);
      const dy = Math.round(ty * tileSize - topLeftPx.y);

      promesasTiles.push(
        new Promise((resolve) => {
          const imgTile = new Image();
          imgTile.crossOrigin = 'anonymous';
          imgTile.onload = () => {
            ctx.drawImage(imgTile, dx, dy, tileSize, tileSize);
            resolve(true);
          };
          imgTile.onerror = () => resolve(false);
          imgTile.src = urlTile;
        })
      );
    }
  }

  const resultados = await Promise.all(promesasTiles);
  const cargoAlgunTile = resultados.some(Boolean);

  if (!cargoAlgunTile) {
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    for (let x = 0; x <= offCanvas.width; x += 20) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, offCanvas.height); ctx.stroke();
    }
    for (let y = 0; y <= offCanvas.height; y += 20) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(offCanvas.width, y); ctx.stroke();
    }
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, 195, offCanvas.width, 115);
    ctx.fillRect(290, 0, 240, offCanvas.height);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 195, offCanvas.width, 115);
    ctx.strokeRect(290, 0, 240, offCanvas.height);
  }

  if (marcadorMapa) {
    const mLatLng = marcadorMapa.getLatLng();
    const mPx = project(mLatLng.lat, mLatLng.lng, zoom);
    const mx = mPx.x - topLeftPx.x;
    const my = mPx.y - topLeftPx.y;
    if (mx >= 0 && mx <= offCanvas.width && my >= 34 && my <= offCanvas.height - 26) {
      ctx.fillStyle = 'rgba(239, 68, 68, 0.18)';
      ctx.beginPath(); ctx.arc(mx, my, 18, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(mx, my, 5, 0, Math.PI * 2); ctx.stroke();
    }
  }

  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.fillRect(0, 0, offCanvas.width, 32);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 11px Arial';
  ctx.textAlign = 'left';
  ctx.fillText(
    `PLANO CALLEJERO BASE (SIN SATÉLITE) • ${referenciaLugar} • [${centro.lat.toFixed(5)}, ${centro.lng.toFixed(5)}] Z${zoom}`,
    12,
    20
  );

  aplicarFondoDesdeDataUrl(offCanvas.toDataURL('image/png'));
}

function limpiarFondoCroquis() {
  fondoPlanoImg = null;
  fondoPlanoDataUrl = null;
  dibujarCroquis();
}

function guardarCroquisEnAnexo() {
  dibujarCroquis();
  const canvas = document.getElementById('canvasCroquis');
  if (!canvas) return;
  croquisFijadoDataUrl = canvas.toDataURL('image/png');
  if (typeof recalcularFojasTotales === 'function') {
    recalcularFojasTotales();
  }
  if (typeof guardarEnBD === 'function') {
    guardarEnBD(true);
  }
  alert('Croquis fijado al caso actual para el Anexo II y el cálculo de fojas.');
}

function seleccionarHerramienta(tool, btnEl) {
  herramientaActual = tool;
  puntoInicioTrazo = null;
  document.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');

  const ayuda = document.getElementById('croquisAyudaEstado');
  if (tool === 'vehiculo') {
    const nextNum = elementosCroquis.filter(e => e.tipo === 'vehiculo').length + 1;
    document.getElementById('croquisEtiqueta').value = `V${nextNum}`;
    if (ayuda) ayuda.textContent = '🚗 Clic en el lienzo para ubicar el vehículo. Usá Rotación (°) para orientarlo según su sentido de marcha.';
  } else if (tool === 'cota') {
    document.getElementById('croquisEtiqueta').value = '3,20 m';
    if (ayuda) ayuda.textContent = '📏 Hacé clic en el PUNTO INICIAL de la medición y luego clic en el PUNTO FINAL para trazar la cota exacta.';
  } else if (tool === 'linea') {
    document.getElementById('croquisEtiqueta').value = 'Calzada';
    if (ayuda) ayuda.textContent = '✏️ Hacé clic en el inicio y clic en el final para dibujar cordón, borde de calzada o línea de referencia.';
  } else if (tool === 'cartel') {
    document.getElementById('croquisEtiqueta').value = document.getElementById('croquisCartelTipo').value;
    if (ayuda) ayuda.textContent = '🛑 Clic en el lienzo para colocar la señalización o demarcación vial.';
  } else if (tool === 'mover') {
    if (ayuda) ayuda.textContent = '✋ Arrastrá elementos libres, editá su etiqueta/rotación o presioná "Fijar Elemento" para bloquearlos.';
  }
}

function actualizarEtiquetaEnVivo() {
  if (elementoSeleccionadoIdx < 0 || !elementosCroquis[elementoSeleccionadoIdx]) return;
  const el = elementosCroquis[elementoSeleccionadoIdx];
  if (el.fijado) return;
  const val = document.getElementById('croquisEtiqueta').value;
  if (val.trim()) {
    el.texto = val.trim();
    dibujarCroquis();
  }
}

function sincronizarControlesElementoSeleccionado() {
  const inputEtiqueta = document.getElementById('croquisEtiqueta');
  const inputRotacion = document.getElementById('croquisRotacion');
  const inputEscala = document.getElementById('croquisEscala');
  const btnFijar = document.getElementById('btnFijarElemento');
  const btnTodos = document.getElementById('btnFijarTodos');

  if (elementoSeleccionadoIdx < 0 || !elementosCroquis[elementoSeleccionadoIdx]) {
    if (btnFijar) btnFijar.textContent = '🔒 Fijar Elemento';
    if (inputEscala) inputEscala.value = 100;
  } else {
    const el = elementosCroquis[elementoSeleccionadoIdx];
    if (inputEtiqueta) inputEtiqueta.value = el.texto || '';
    if (inputRotacion) inputRotacion.value = el.rotacion || 0;
    if (inputEscala) inputEscala.value = Math.round((el.escala || 1) * 100);
    if (btnFijar) {
      btnFijar.textContent = el.fijado ? '🔓 Desfijar Elemento' : '🔒 Fijar Elemento';
    }
  }

  if (btnTodos) {
    const todosFijados = elementosCroquis.length > 0 && elementosCroquis.every(item => item.fijado);
    btnTodos.textContent = todosFijados ? '🔓 Liberar Todos' : '🔐 Fijar Todos';
  }
}

function rotarElementoSeleccionado() {
  if (elementoSeleccionadoIdx < 0 || !elementosCroquis[elementoSeleccionadoIdx]) return;
  const el = elementosCroquis[elementoSeleccionadoIdx];
  const inputRotacion = document.getElementById('croquisRotacion');
  if (el.fijado) {
    if (inputRotacion) inputRotacion.value = el.rotacion || 0;
    alert('El elemento está fijado. Desfijalo primero para rotarlo.');
    return;
  }
  const val = parseInt(inputRotacion ? inputRotacion.value || '0' : '0', 10);
  el.rotacion = Number.isNaN(val) ? 0 : val;
  dibujarCroquis();
}

function escalarElementoSeleccionado() {
  if (elementoSeleccionadoIdx < 0 || !elementosCroquis[elementoSeleccionadoIdx]) return;
  const el = elementosCroquis[elementoSeleccionadoIdx];
  const inputEscala = document.getElementById('croquisEscala');
  if (el.fijado) {
    if (inputEscala) inputEscala.value = Math.round((el.escala || 1) * 100);
    alert('El elemento está fijado. Desfijalo primero para cambiar su tamaño.');
    return;
  }
  const pct = parseInt(inputEscala ? inputEscala.value || '100' : '100', 10);
  el.escala = Math.max(0.5, Math.min(2.5, (Number.isNaN(pct) ? 100 : pct) / 100));
  dibujarCroquis();
}

function fijarDesfijarElementoSeleccionado() {
  if (elementoSeleccionadoIdx < 0 || !elementosCroquis[elementoSeleccionadoIdx]) {
    alert('Seleccioná primero un elemento en el lienzo.');
    return;
  }
  const el = elementosCroquis[elementoSeleccionadoIdx];
  el.fijado = !el.fijado;
  if (el.fijado && arrastrandoIdx === elementoSeleccionadoIdx) arrastrandoIdx = -1;
  sincronizarControlesElementoSeleccionado();
  dibujarCroquis();
}

function alternarFijarTodosElementos() {
  if (elementosCroquis.length === 0) return;
  const todosFijados = elementosCroquis.every(item => item.fijado);
  elementosCroquis.forEach(item => { item.fijado = !todosFijados; });
  arrastrandoIdx = -1;
  sincronizarControlesElementoSeleccionado();
  dibujarCroquis();
}

function eliminarElementoSeleccionado() {
  if (elementoSeleccionadoIdx < 0 || !elementosCroquis[elementoSeleccionadoIdx]) {
    alert('Seleccioná primero un elemento en el lienzo.');
    return;
  }
  if (elementosCroquis[elementoSeleccionadoIdx].fijado) {
    alert('Este elemento está fijado. Desfijalo antes de eliminarlo.');
    return;
  }
  elementosCroquis.splice(elementoSeleccionadoIdx, 1);
  elementoSeleccionadoIdx = -1;
  sincronizarControlesElementoSeleccionado();
  dibujarCroquis();
}

function borrarUltimoElementoCroquis() {
  for (let i = elementosCroquis.length - 1; i >= 0; i--) {
    if (!elementosCroquis[i].fijado) {
      elementosCroquis.splice(i, 1);
      elementoSeleccionadoIdx = elementosCroquis.length - 1;
      sincronizarControlesElementoSeleccionado();
      dibujarCroquis();
      return;
    }
  }
  if (elementosCroquis.length > 0) {
    alert('Todos los elementos están fijados. Desfijá alguno para borrarlo.');
  }
}

function limpiarElementosCroquis() {
  elementosCroquis = elementosCroquis.filter(item => item.fijado);
  elementoSeleccionadoIdx = -1;
  arrastrandoIdx = -1;
  puntoInicioTrazo = null;
  sincronizarControlesElementoSeleccionado();
  dibujarCroquis();
}

function getCanvasCoords(e) {
  const canvas = document.getElementById('canvasCroquis');
  const rect = canvas.getBoundingClientRect();
  const clientX = e.touches && e.touches.length ? e.touches[0].clientX : e.clientX;
  const clientY = e.touches && e.touches.length ? e.touches[0].clientY : e.clientY;
  return {
    x: ((clientX - rect.left) / rect.width) * canvas.width,
    y: ((clientY - rect.top) / rect.height) * canvas.height
  };
}

function distanciaPuntoASegmento(px, py, x1, y1, x2, y2) {
  const l2 = (x2 - x1) ** 2 + (y2 - y1) ** 2;
  if (l2 === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * (x2 - x1)), py - (y1 + t * (y2 - y1)));
}

function obtenerIndiceElementoEnPunto(pt) {
  for (let i = elementosCroquis.length - 1; i >= 0; i--) {
    const el = elementosCroquis[i];
    if ((el.tipo === 'cota' || el.tipo === 'linea') && typeof el.x2 === 'number') {
      if (distanciaPuntoASegmento(pt.x, pt.y, el.x, el.y, el.x2, el.y2) <= 18) return i;
    } else {
      const radio = 36 * (el.escala || 1);
      if (Math.hypot(pt.x - el.x, pt.y - el.y) <= radio) return i;
    }
  }
  return -1;
}

function editarTextoRapidoElemento(idx) {
  if (idx < 0 || !elementosCroquis[idx]) return;
  const el = elementosCroquis[idx];
  if (el.fijado) {
    alert('Este elemento está fijado. Desfijalo primero para editar su texto.');
    return;
  }
  const inputEtiqueta = document.getElementById('croquisEtiqueta');
  const nuevoTexto = window.prompt('Editar etiqueta / medida / texto:', el.texto || '');
  if (nuevoTexto === null) return;
  const limpio = nuevoTexto.trim();
  if (!limpio) return;
  el.texto = limpio;
  elementoSeleccionadoIdx = idx;
  if (inputEtiqueta) inputEtiqueta.value = limpio;
  sincronizarControlesElementoSeleccionado();
  dibujarCroquis();
}

(function attachCanvasEvents() {
  const canvas = document.getElementById('canvasCroquis');
  if (!canvas) return;

  function onDown(e) {
    e.preventDefault();
    const pt = getCanvasCoords(e);

    if (herramientaActual === 'mover') {
      const idx = obtenerIndiceElementoEnPunto(pt);
      if (idx >= 0) {
        const el = elementosCroquis[idx];
        elementoSeleccionadoIdx = idx;
        arrastrandoIdx = el.fijado ? -1 : idx;
        offsetArrastre = { x: pt.x - el.x, y: pt.y - el.y };
        sincronizarControlesElementoSeleccionado();
        dibujarCroquis();
        return;
      }
      elementoSeleccionadoIdx = -1;
      arrastrandoIdx = -1;
      sincronizarControlesElementoSeleccionado();
      dibujarCroquis();
      return;
    }

    if (herramientaActual === 'cota' || herramientaActual === 'linea') {
      if (!puntoInicioTrazo) {
        puntoInicioTrazo = { x: pt.x, y: pt.y };
        dibujarCroquis(pt);
        return;
      }
      const etiqueta = document.getElementById('croquisEtiqueta').value.trim() || (herramientaActual === 'cota' ? '3,20 m' : '');
      elementosCroquis.push({
        tipo: herramientaActual,
        x: puntoInicioTrazo.x,
        y: puntoInicioTrazo.y,
        x2: pt.x,
        y2: pt.y,
        texto: etiqueta,
        rotacion: 0,
        escala: 1,
        fijado: false
      });
      puntoInicioTrazo = null;
      elementoSeleccionadoIdx = elementosCroquis.length - 1;
      sincronizarControlesElementoSeleccionado();
      dibujarCroquis();
      if (typeof recalcularFojasTotales === 'function') recalcularFojasTotales();
      return;
    }

    const etiqueta = document.getElementById('croquisEtiqueta').value.trim() || 'ITEM';
    const rotacion = parseInt(document.getElementById('croquisRotacion').value || '0', 10);
    const escalaPct = parseInt(document.getElementById('croquisEscala').value || '100', 10);
    elementosCroquis.push({
      tipo: herramientaActual,
      x: pt.x,
      y: pt.y,
      texto: etiqueta,
      rotacion: Number.isNaN(rotacion) ? 0 : rotacion,
      escala: Math.max(0.5, Math.min(2.5, (Number.isNaN(escalaPct) ? 100 : escalaPct) / 100)),
      fijado: false
    });
    elementoSeleccionadoIdx = elementosCroquis.length - 1;

    if (herramientaActual === 'vehiculo') {
      const nextNum = elementosCroquis.filter(item => item.tipo === 'vehiculo').length + 1;
      document.getElementById('croquisEtiqueta').value = `V${nextNum}`;
    }

    sincronizarControlesElementoSeleccionado();
    dibujarCroquis();
    if (typeof recalcularFojasTotales === 'function') recalcularFojasTotales();
  }

  function onMove(e) {
    const pt = getCanvasCoords(e);
    if (puntoInicioTrazo && (herramientaActual === 'cota' || herramientaActual === 'linea')) {
      e.preventDefault();
      dibujarCroquis(pt);
      return;
    }
    if (arrastrandoIdx < 0) return;
    const el = elementosCroquis[arrastrandoIdx];
    if (!el || el.fijado) {
      arrastrandoIdx = -1;
      return;
    }
    e.preventDefault();
    const nuevoX = pt.x - offsetArrastre.x;
    const nuevoY = pt.y - offsetArrastre.y;
    if (typeof el.x2 === 'number') {
      const dx = nuevoX - el.x;
      const dy = nuevoY - el.y;
      el.x2 += dx;
      el.y2 += dy;
    }
    el.x = nuevoX;
    el.y = nuevoY;
    dibujarCroquis();
  }

  function onUp() {
    arrastrandoIdx = -1;
  }

  canvas.addEventListener('mousedown', onDown);
  canvas.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
  canvas.addEventListener('touchstart', onDown, { passive: false });
  canvas.addEventListener('touchmove', onMove, { passive: false });
  window.addEventListener('touchend', onUp);

  canvas.addEventListener('dblclick', (e) => {
    e.preventDefault();
    const pt = getCanvasCoords(e);
    const idx = obtenerIndiceElementoEnPunto(pt);
    if (idx >= 0) {
      elementoSeleccionadoIdx = idx;
      editarTextoRapidoElemento(idx);
    }
  });
})();

function dibujarCroquis(cursorPreview = null) {
  const canvas = document.getElementById('canvasCroquis');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if (fondoPlanoImg) {
    ctx.drawImage(fondoPlanoImg, 0, 0, canvas.width, canvas.height);
  } else {
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    for (let x = 0; x < canvas.width; x += 40) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke();
    }
    for (let y = 0; y < canvas.height; y += 40) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke();
    }
  }

  ctx.save();
  ctx.translate(canvas.width - 42, 60);
  ctx.fillStyle = '#0f172a';
  ctx.beginPath(); ctx.moveTo(0, -18); ctx.lineTo(9, 10); ctx.lineTo(0, 4); ctx.lineTo(-9, 10); ctx.closePath(); ctx.fill();
  ctx.font = 'bold 12px Arial'; ctx.textAlign = 'center'; ctx.fillText('N', 0, -22);
  ctx.restore();

  elementosCroquis.forEach((el, idx) => {
    ctx.save();

    if ((el.tipo === 'cota' || el.tipo === 'linea') && typeof el.x2 === 'number') {
      const ang = Math.atan2(el.y2 - el.y, el.x2 - el.x);
      const mx = (el.x + el.x2) / 2;
      const my = (el.y + el.y2) / 2;

      if (el.tipo === 'cota') {
        ctx.strokeStyle = '#7c3aed';
        ctx.fillStyle = '#7c3aed';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(el.x, el.y); ctx.lineTo(el.x2, el.y2); ctx.stroke();

        const perp = ang + Math.PI / 2;
        const tick = 7;
        ctx.beginPath();
        ctx.moveTo(el.x + Math.cos(perp) * tick, el.y + Math.sin(perp) * tick);
        ctx.lineTo(el.x - Math.cos(perp) * tick, el.y - Math.sin(perp) * tick);
        ctx.moveTo(el.x2 + Math.cos(perp) * tick, el.y2 + Math.sin(perp) * tick);
        ctx.lineTo(el.x2 - Math.cos(perp) * tick, el.y2 - Math.sin(perp) * tick);
        ctx.stroke();

        if (el.texto) {
          ctx.font = 'bold 11px Arial';
          const wTxt = ctx.measureText(el.texto).width + 12;
          ctx.fillStyle = '#f5f3ff';
          ctx.fillRect(mx - wTxt / 2, my - 19, wTxt, 16);
          ctx.strokeStyle = '#7c3aed';
          ctx.strokeRect(mx - wTxt / 2, my - 19, wTxt, 16);
          ctx.fillStyle = '#4c1d95';
          ctx.textAlign = 'center';
          ctx.fillText(el.texto, mx, my - 8);
        }
      } else {
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(el.x, el.y); ctx.lineTo(el.x2, el.y2); ctx.stroke();
        if (el.texto) {
          ctx.fillStyle = '#0f172a';
          ctx.font = 'bold 11px Arial';
          ctx.textAlign = 'center';
          ctx.fillText(el.texto, mx, my - 8);
        }
      }

      if (el.fijado) {
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 10px Arial';
        ctx.fillText('🔒', mx, my + 14);
      }
      if (idx === elementoSeleccionadoIdx) {
        ctx.strokeStyle = el.fijado ? '#64748b' : '#ef4444';
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(Math.min(el.x, el.x2) - 8, Math.min(el.y, el.y2) - 8, Math.abs(el.x2 - el.x) + 16, Math.abs(el.y2 - el.y) + 16);
        ctx.setLineDash([]);
      }
      ctx.restore();
      return;
    }

    const sc = el.escala || 1;
    ctx.translate(el.x, el.y);
    ctx.rotate(((el.rotacion || 0) * Math.PI) / 180);
    ctx.scale(sc, sc);

    if (el.tipo === 'vehiculo') {
      ctx.fillStyle = '#2563eb';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.fillRect(-26, -14, 52, 28);
      ctx.strokeRect(-26, -14, 52, 28);
      ctx.fillStyle = '#93c5fd';
      ctx.fillRect(15, -12, 9, 24);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 12px Arial';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(el.texto, -3, 0);
    } else if (el.tipo === 'flecha') {
      ctx.strokeStyle = '#059669';
      ctx.fillStyle = '#059669';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-32, 0); ctx.lineTo(24, 0); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(34, 0); ctx.lineTo(20, -8); ctx.lineTo(20, 8); ctx.closePath(); ctx.fill();
      ctx.font = 'bold 11px Arial'; ctx.textAlign = 'center';
      ctx.fillText(el.texto, 0, -12);
    } else if (el.tipo === 'vestigio') {
      ctx.fillStyle = '#dc2626';
      ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#7f1d1d'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.font = 'bold 11px Arial'; ctx.fillStyle = '#991b1b'; ctx.textAlign = 'center';
      ctx.fillText(el.texto, 0, -14);
    } else if (el.tipo === 'cartel') {
      if (el.texto === 'SENDA PEATONAL') {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 1;
        for (let sx = -24; sx <= 16; sx += 10) {
          ctx.fillRect(sx, -16, 6, 32);
          ctx.strokeRect(sx, -16, 6, 32);
        }
      } else if (el.texto === 'SEMÁFORO') {
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(-10, -22, 20, 44);
        ['#ef4444', '#f59e0b', '#10b981'].forEach((col, i) => {
          ctx.fillStyle = col;
          ctx.beginPath(); ctx.arc(0, -13 + i * 13, 4.5, 0, Math.PI * 2); ctx.fill();
        });
      } else {
        ctx.fillStyle = el.texto === 'PARE' ? '#dc2626' : '#f59e0b';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2;
        ctx.fillRect(-40, -12, 80, 24);
        ctx.strokeRect(-40, -12, 80, 24);
        ctx.fillStyle = el.texto === 'PARE' ? '#ffffff' : '#0f172a';
        ctx.font = 'bold 10px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(el.texto, 0, 0);
      }
    } else {
      ctx.font = 'bold 11px Arial';
      const wBox = Math.max(68, ctx.measureText(el.texto).width + 14);
      ctx.fillStyle = '#fef9c3';
      ctx.strokeStyle = '#ca8a04';
      ctx.lineWidth = 1.5;
      ctx.fillRect(-wBox / 2, -11, wBox, 22);
      ctx.strokeRect(-wBox / 2, -11, wBox, 22);
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(el.texto, 0, 0);
    }

    if (el.fijado) {
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 10px Arial';
      ctx.textAlign = 'right';
      ctx.fillText('🔒 FIJADO', 42, -16);
    }

    if (idx === elementoSeleccionadoIdx) {
      ctx.strokeStyle = el.fijado ? '#64748b' : '#ef4444';
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-44, -24, 88, 48);
      ctx.setLineDash([]);
    }

    ctx.restore();
  });

  if (puntoInicioTrazo && cursorPreview) {
    ctx.save();
    ctx.strokeStyle = herramientaActual === 'cota' ? '#7c3aed' : '#0f172a';
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(puntoInicioTrazo.x, puntoInicioTrazo.y);
    ctx.lineTo(cursorPreview.x, cursorPreview.y);
    ctx.stroke();
    ctx.restore();
  }
}
