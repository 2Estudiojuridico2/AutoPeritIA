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

function recalcularFojasTotales() {
  const texto = document.getElementById('resultadoInforme')?.innerText || '';
  const lineasEstimadas = texto.split('\n').reduce((acc, linea) => acc + Math.max(1, Math.ceil(linea.length / 72)), 0);

  // Cada página impresa representa una cara (anverso o reverso).
  // La foja corresponde a la hoja física: sus dos caras no se cuentan por separado.
  const paginasInforme = texto.startsWith('Completá los datos')
    ? 1
    : Math.max(1, Math.ceil((lineasEstimadas + 8) / 25));
  const { totalPagsAnexo } = calcularPaginacionFotos();
  const paginasCroquis = (croquisFijadoDataUrl || elementosCroquis.length > 0) ? 1 : 0;
  const totalCarasImpresas = paginasInforme + totalPagsAnexo + paginasCroquis;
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

  const nota = `Sección Investigación Científica Vial
Informe Técnico Nº ${num}/2026

Ciudad Autónoma de Buenos Aires, ${dia} de ${mes} de ${anio}.

A la Fiscalía Flagrancia ${fisc}
S................/................D.

Tengo el agrado de dirigirme a Ud., en relación al Sumario N° ${sum}/2026, instruidas por la CV ${cv}, caratulado ${carat}, con el fin de remitir el trabajo realizado por el Oficial Mayor, Legajo Nº 11500, Lionel Nicolás ZURITA, numerario de esta Sección Investigación Científica Vial,

${resumenLineas}

En tal sentido se adjunta un Informe Técnico, el cual consta de ${numeroALetrasFojas(fojas)} fojas útiles. Sin otro particular, saludo a Ud. muy atte.-`;

  document.getElementById('vistaNotaElevacion').innerText = nota;
}

function cargarFotos(event) {
  const files = Array.from(event.target.files);
  files.forEach(file => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxW = 720;
        const scale = img.width > maxW ? maxW / img.width : 1;
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressedUrl = canvas.toDataURL('image/jpeg', 0.82);

        fotosAnexo.push({
          id: Date.now() + Math.random(),
          dataUrl: compressedUrl,
          epigrafe: `Vista ilustrativa del relevamiento pericial.`
        });
        recalcularFojasTotales();
        renderizarGaleria();
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

function renderizarGaleria() {
  document.getElementById('fotoCount').textContent = fotosAnexo.length;
  const galeria = document.getElementById('galeriaFotos');
  galeria.innerHTML = '';
  fotosAnexo.forEach((foto, idx) => {
    const div = document.createElement('div');
    div.className = 'photo-item';
    div.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <strong style="font-size:0.85rem; color:var(--accent);">PLACA N° ${idx + 1}</strong>
        <button type="button" class="btn-danger" onclick="eliminarFoto(${idx})">✕</button>
      </div>
      <img src="${foto.dataUrl}">
      <input type="text" value="${escapeAttr(foto.epigrafe)}" onchange="actualizarEpigrafe(${idx}, this.value)">
    `;
    galeria.appendChild(div);
  });
}

function actualizarEpigrafe(idx, val) { fotosAnexo[idx].epigrafe = val; }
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

function construirHTMLCuerpoInforme() {
  const texto = document.getElementById('resultadoInforme').innerText;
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
    const esTitulo = l === 'OBJETOS DE LA INSPECCIÓN' || l === 'ELEMENTOS OFRECIDOS PARA ESTUDIO' || l === 'DILIGENCIAS PRACTICADAS' || l === 'CONCLUSIÓN';
    const esSubtitulo = l.startsWith('Relevamiento del Escenario');
    const esItemVehiculo = l.startsWith('•') || l.startsWith('VEHÍCULO') || l.startsWith('LUGAR DEL RELEVAMIENTO');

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
        htmlAnexo += '<p class="anexo-foto-epigrafe" style="font-family:\'Times New Roman\',serif;font-size:9pt;line-height:1.1;margin:2pt 0 0;text-align:center;page-break-inside:avoid;break-inside:avoid;"><b>PLACA N° ' + (idxGlobal + 1) + ':</b> ' + escapeHTML(foto.epigrafe) + '</p>';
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
  const texto = document.getElementById('resultadoInforme').innerText;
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
  const texto = document.getElementById('resultadoInforme').innerText;
  if (!texto || texto.startsWith('Completá los datos')) return alert('Primero redactá el informe.');
  const cuerpoHTML = construirHTMLCuerpoInforme();
  const anexoFotosHTML = fotosAnexo.length > 0 ? construirHTMLAnexoFotos(false) : '';
  const anexoCroquisHTML = (croquisFijadoDataUrl || elementosCroquis.length > 0) ? construirHTMLCroquisAnexo(false) : '';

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
