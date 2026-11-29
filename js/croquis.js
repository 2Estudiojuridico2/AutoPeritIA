// ==========================================
// 2. ANEXO II: CROQUIS CALLEJERO Y LIENZO
// ==========================================
let mapaLeaflet = null;
let marcadorMapa = null;
let herramientaActual = 'mover';
let elementosCroquis = [];
let elementoSeleccionadoIdx = -1;
let arrastrandoIdx = -1;
let offsetArrastre = { x: 0, y: 0 };
let fondoPlanoImg = null;

function setEstadoMapa(msg, color = 'var(--muted)') {
  const el = document.getElementById('estadoBusquedaMapa');
  if (!el) return;
  el.textContent = msg;
  el.style.color = color;
}

function colocarMarcadorEnMapa(lat, lng, zoom = 17, etiqueta = '') {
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
}

function inicializarMapaCallejero() {
  if (mapaLeaflet) {
    setTimeout(() => mapaLeaflet.invalidateSize(), 150);
    return;
  }
  mapaLeaflet = L.map('mapaBaseCABA').setView([-34.6037, -58.3816], 15);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap'
  }).addTo(mapaLeaflet);

  mapaLeaflet.on('click', (e) => {
    colocarMarcadorEnMapa(e.latlng.lat, e.latlng.lng, mapaLeaflet.getZoom(), 'Punto marcado en mapa');
    setEstadoMapa(`Punto seleccionado en mapa (${e.latlng.lat.toFixed(5)}, ${e.latlng.lng.toFixed(5)}).`, 'var(--success)');
  });
}

function centrarMapaGPS() {
  if (!navigator.geolocation) return alert('GPS no disponible.');
  setEstadoMapa('Obteniendo ubicación GPS...', 'var(--warning)');
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      colocarMarcadorEnMapa(pos.coords.latitude, pos.coords.longitude, 17, 'Ubicación GPS');
      setEstadoMapa(`Centrado por GPS (${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}).`, 'var(--success)');
    },
    () => {
      setEstadoMapa('Permiso de GPS denegado.', 'var(--danger)');
      alert('Permiso de GPS denegado.');
    }
  );
}

function construirVariantesBusquedaCABA(consulta) {
  const limpia = consulta
    .replace(/\(.*?\)/g, ' ')
    .replace(/\b(esq\.?|esquina|cruce|bajada|altura|sentido\s+(norte|sur|este|oeste))\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const sinCABA = limpia.replace(/,?\s*(caba|ciudad aut[oó]noma de buenos aires|capital federal|argentina)\s*$/i, '').trim();
  const variantes = new Set();

  if (sinCABA) {
    variantes.add(`${sinCABA}, Ciudad Autónoma de Buenos Aires, Argentina`);
    const partes = sinCABA.split(/\s+(?:y|e|&|\/)\s+/i).map(p => p.trim()).filter(Boolean);
    if (partes.length >= 2) {
      variantes.add(`${partes[0]} and ${partes[1]}, Buenos Aires, Argentina`);
      variantes.add(`${partes[0]}, Buenos Aires, Argentina`);
    }
  }
  return Array.from(variantes);
}

async function consultarNominatimCABA(textoConsulta) {
  const bboxCABA = '-58.5315,-34.7052,-58.3351,-34.5265';
  const url = `https://nominatim.openstreetmap.org/search?format=json&countrycodes=ar&viewbox=${encodeURIComponent(bboxCABA)}&bounded=1&q=${encodeURIComponent(textoConsulta)}&limit=1`;
  const resp = await fetch(url, { headers: { 'Accept-Language': 'es-AR,es;q=0.9' } });
  if (!resp.ok) return null;
  const res = await resp.json();
  return Array.isArray(res) && res[0] ? res[0] : null;
}

async function buscarEnMapaCallejero() {
  const input = document.getElementById('buscarCalleMapa');
  const q = input.value.trim();
  if (!q) return;
  inicializarMapaCallejero();
  setEstadoMapa('Buscando intersección en CABA...', 'var(--warning)');

  try {
    const variantes = construirVariantesBusquedaCABA(q);
    for (const variante of variantes) {
      const hallado = await consultarNominatimCABA(variante);
      if (hallado) {
        const lat = parseFloat(hallado.lat);
        const lon = parseFloat(hallado.lon);
        colocarMarcadorEnMapa(lat, lon, 17, q);
        setEstadoMapa(`Ubicación centrada: ${hallado.display_name.split(',').slice(0, 3).join(', ')}`, 'var(--success)');
        return;
      }
    }

    setEstadoMapa('Intersección no indexada en el callejero: podés hacer clic en el mapa para ubicar el punto y tomar el recorte.', 'var(--warning)');
    alert('No se encontró la ubicación en el plano callejero. Probá simplificar el nombre de las calles o hacé clic directo sobre el mapa para marcar el punto.');
  } catch (e) {
    setEstadoMapa('Error temporal al consultar el callejero. Podés ubicar manualmente en el mapa.', 'var(--danger)');
    alert('No se pudo consultar el mapa en este momento.');
  }
}

function importarPlanoCallejeroAlLienzo() {
  if (!mapaLeaflet) return alert('Abrí o buscá primero en el mapa callejero.');
  const centro = mapaLeaflet.getCenter();
  const zoom = mapaLeaflet.getZoom();
  const canvas = document.getElementById('canvasCroquis');
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1;
  for (let x = 0; x < canvas.width; x += 40) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke();
  }
  for (let y = 0; y < canvas.height; y += 40) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke();
  }

  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 190, canvas.width, 140);
  ctx.fillRect(340, 0, 140, canvas.height);
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 190, canvas.width, 140);
  ctx.strokeRect(340, 0, 140, canvas.height);

  ctx.setLineDash([10, 8]);
  ctx.strokeStyle = '#64748b';
  ctx.beginPath(); ctx.moveTo(0, 260); ctx.lineTo(canvas.width, 260); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(410, 0); ctx.lineTo(410, canvas.height); ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#334155';
  ctx.font = 'bold 12px Arial';
  const lugarTexto = document.getElementById('lugarHecho').value || document.getElementById('buscarCalleMapa').value || `Coord. ${centro.lat.toFixed(5)}, ${centro.lng.toFixed(5)} (Z${zoom})`;
  ctx.fillText(`PLANO CALLEJERO BASE (NO SATELITAL) — ${lugarTexto}`, 16, 22);

  const dataUrl = canvas.toDataURL('image/png');
  const img = new Image();
  img.onload = () => {
    fondoPlanoImg = img;
    dibujarCroquis();
  };
  img.src = dataUrl;
}

function limpiarFondoCroquis() {
  fondoPlanoImg = null;
  dibujarCroquis();
}

function seleccionarHerramienta(tool, btnEl) {
  herramientaActual = tool;
  document.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');
  if (tool === 'vehiculo') {
    const nextNum = elementosCroquis.filter(e => e.tipo === 'vehiculo').length + 1;
    document.getElementById('croquisEtiqueta').value = `V${nextNum}`;
  } else if (tool === 'cota') {
    document.getElementById('croquisEtiqueta').value = '3,20 m';
  } else if (tool === 'cartel') {
    document.getElementById('croquisEtiqueta').value = document.getElementById('croquisCartelTipo').value;
  }
}

function rotarElementoSeleccionado() {
  if (elementoSeleccionadoIdx >= 0 && elementosCroquis[elementoSeleccionadoIdx]) {
    elementosCroquis[elementoSeleccionadoIdx].rotacion = parseInt(document.getElementById('croquisRotacion').value || '0', 10);
    dibujarCroquis();
  }
}

function borrarUltimoElementoCroquis() {
  elementosCroquis.pop();
  elementoSeleccionadoIdx = elementosCroquis.length - 1;
  dibujarCroquis();
}

function limpiarElementosCroquis() {
  elementosCroquis = [];
  elementoSeleccionadoIdx = -1;
  dibujarCroquis();
}

function getCanvasCoords(e) {
  const canvas = document.getElementById('canvasCroquis');
  const rect = canvas.getBoundingClientRect();
  const clientX = e.touches ? e.touches[0].clientX : e.clientX;
  const clientY = e.touches ? e.touches[0].clientY : e.clientY;
  return {
    x: ((clientX - rect.left) / rect.width) * canvas.width,
    y: ((clientY - rect.top) / rect.height) * canvas.height
  };
}

(function attachCanvasEvents() {
  const canvas = document.getElementById('canvasCroquis');

  function onDown(e) {
    e.preventDefault();
    const pt = getCanvasCoords(e);

    if (herramientaActual === 'mover') {
      for (let i = elementosCroquis.length - 1; i >= 0; i--) {
        const el = elementosCroquis[i];
        if (Math.hypot(pt.x - el.x, pt.y - el.y) <= 34) {
          arrastrandoIdx = i;
          elementoSeleccionadoIdx = i;
          document.getElementById('croquisRotacion').value = el.rotacion || 0;
          offsetArrastre = { x: pt.x - el.x, y: pt.y - el.y };
          dibujarCroquis();
          return;
        }
      }
      elementoSeleccionadoIdx = -1;
      dibujarCroquis();
      return;
    }

    const etiqueta = document.getElementById('croquisEtiqueta').value.trim() || 'ITEM';
    const rotacion = parseInt(document.getElementById('croquisRotacion').value || '0', 10);
    elementosCroquis.push({
      tipo: herramientaActual,
      x: pt.x,
      y: pt.y,
      texto: etiqueta,
      rotacion
    });
    elementoSeleccionadoIdx = elementosCroquis.length - 1;
    if (herramientaActual === 'vehiculo') {
      const nextNum = elementosCroquis.filter(item => item.tipo === 'vehiculo').length + 1;
      document.getElementById('croquisEtiqueta').value = `V${nextNum}`;
    }
    dibujarCroquis();
  }

  function onMove(e) {
    if (arrastrandoIdx < 0) return;
    e.preventDefault();
    const pt = getCanvasCoords(e);
    elementosCroquis[arrastrandoIdx].x = pt.x - offsetArrastre.x;
    elementosCroquis[arrastrandoIdx].y = pt.y - offsetArrastre.y;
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
})();

function dibujarCroquis() {
  const canvas = document.getElementById('canvasCroquis');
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
  ctx.translate(canvas.width - 42, 42);
  ctx.fillStyle = '#0f172a';
  ctx.beginPath(); ctx.moveTo(0, -18); ctx.lineTo(9, 10); ctx.lineTo(0, 4); ctx.lineTo(-9, 10); ctx.closePath(); ctx.fill();
  ctx.font = 'bold 12px Arial'; ctx.textAlign = 'center'; ctx.fillText('N', 0, -22);
  ctx.restore();

  elementosCroquis.forEach((el, idx) => {
    ctx.save();
    ctx.translate(el.x, el.y);
    ctx.rotate(((el.rotacion || 0) * Math.PI) / 180);

    if (el.tipo === 'vehiculo') {
      ctx.fillStyle = '#2563eb';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.fillRect(-24, -13, 48, 26);
      ctx.strokeRect(-24, -13, 48, 26);
      ctx.fillStyle = '#93c5fd';
      ctx.fillRect(14, -11, 8, 22);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 12px Arial';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(el.texto, -2, 0);
    } else if (el.tipo === 'flecha') {
      ctx.strokeStyle = '#059669';
      ctx.fillStyle = '#059669';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-28, 0); ctx.lineTo(22, 0); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(30, 0); ctx.lineTo(18, -8); ctx.lineTo(18, 8); ctx.closePath(); ctx.fill();
      ctx.font = 'bold 11px Arial'; ctx.textAlign = 'center';
      ctx.fillText(el.texto, 0, -12);
    } else if (el.tipo === 'vestigio') {
      ctx.fillStyle = '#dc2626';
      ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#7f1d1d'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.font = 'bold 11px Arial'; ctx.fillStyle = '#991b1b'; ctx.textAlign = 'center';
      ctx.fillText(el.texto, 0, -14);
    } else if (el.tipo === 'cota') {
      ctx.strokeStyle = '#7c3aed';
      ctx.fillStyle = '#7c3aed';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-34, 0); ctx.lineTo(34, 0); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-34, -7); ctx.lineTo(-34, 7); ctx.moveTo(34, -7); ctx.lineTo(34, 7); ctx.stroke();
      ctx.fillStyle = '#f5f3ff';
      ctx.fillRect(-26, -21, 52, 16);
      ctx.strokeRect(-26, -21, 52, 16);
      ctx.fillStyle = '#4c1d95';
      ctx.font = 'bold 11px Arial'; ctx.textAlign = 'center';
      ctx.fillText(el.texto, 0, -10);
    } else if (el.tipo === 'cartel') {
      ctx.fillStyle = '#f59e0b';
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 2;
      ctx.fillRect(-38, -12, 76, 24);
      ctx.strokeRect(-38, -12, 76, 24);
      ctx.fillStyle = '#1e293b';
      ctx.font = 'bold 10px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(el.texto, 0, 0);
    } else {
      ctx.fillStyle = '#fef9c3';
      ctx.strokeStyle = '#ca8a04';
      ctx.lineWidth = 1.5;
      ctx.fillRect(-36, -11, 72, 22);
      ctx.strokeRect(-36, -11, 72, 22);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 11px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(el.texto, 0, 0);
    }

    if (idx === elementoSeleccionadoIdx) {
      ctx.strokeStyle = '#ef4444';
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-42, -24, 84, 48);
      ctx.setLineDash([]);
    }
    ctx.restore();
  });

  ctx.fillStyle = '#fef3c7';
  ctx.fillRect(0, canvas.height - 26, canvas.width, 26);
  ctx.strokeStyle = '#f59e0b';
  ctx.strokeRect(0, canvas.height - 26, canvas.width, 26);
  ctx.fillStyle = '#78350f';
  ctx.font = 'bold 11px Arial';
  ctx.textAlign = 'center';
  ctx.fillText('CROQUIS ILUSTRATIVO DE EMPLAZAMIENTO, VESTIGIOS, COTAS Y CARTELERÍA VIAL — SIN ESCALA', canvas.width / 2, canvas.height - 9);
}

function guardarCroquisEnAnexo() {
  dibujarCroquis();
  croquisFijadoDataUrl = document.getElementById('canvasCroquis').toDataURL('image/png');
  recalcularFojasTotales();
  guardarEnBD(true);
  alert('Croquis del Anexo II fijado al informe y guardado.');
}
