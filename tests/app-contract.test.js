import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';

const html = fs.readFileSync('index.html', 'utf8');
const scriptTags = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
const inlineScripts = scriptTags
  .filter(match => !/\bsrc\s*=/.test(match[1]))
  .map(match => match[2])
  .filter(source => source.trim());
const localModules = [...html.matchAll(/<script[^>]+src=["']([^"']+)["']/gi)]
  .map(match => match[1].split('?')[0])
  .filter(src => src.startsWith('./js/'))
  .map(src => src.slice(2));
const activeSources = [
  ...inlineScripts,
  ...localModules.map(file => fs.readFileSync(file, 'utf8'))
];
const activeCode = activeSources.join('\n');
const declaredFunctions = new Set([
  ...[...activeCode.matchAll(/(?:async\s+)?function\s+([\w$]+)\s*\(/g)].map(match => match[1]),
  ...[...activeCode.matchAll(/\b(?:const|let|var)\s+([\w$]+)\s*=\s*(?:async\s*)?(?:function\b|\([^)]*\)\s*=>|[\w$]+\s*=>)/g)].map(match => match[1])
]);

test('todos los módulos locales cargados por index.html existen', () => {
  assert.ok(localModules.length > 0, 'No se encontraron módulos locales activos.');
  assert.ok(html.includes('./js/dispositivos.js?v=20261216-limite-transferencia-v1'));
  assert.ok(html.includes('./js/nube-drive.js?v=20261218-respaldo-seguro-oom-v14'));
  assert.ok(html.includes('./js/adjuntos-local.js?v=20261218-estimacion-adjuntos-v7'));
  assert.ok(html.includes('./js/db.js?v=20261218-firma-original-sha-v6'));
  assert.ok(html.includes('./js/core.js?v=20261218-aislamiento-local-v6'));
  assert.ok(html.includes('./js/identidad-usuario.js?v=20261218-sesion-segura-v11'));
  for (const file of localModules) {
    assert.ok(fs.existsSync(file), 'Falta el módulo activo: ' + file);
  }
});


test('el acceso multiusuario configura y conserva la identidad profesional por pericia', () => {
  const identity = fs.readFileSync('js/identidad-usuario.js', 'utf8');
  const core = fs.readFileSync('js/core.js', 'utf8');
  const database = fs.readFileSync('js/db.js', 'utf8');
  const firebaseConfig = fs.readFileSync('js/firebase-config.js', 'utf8');
  const clientPortal = fs.readFileSync('clientes.html', 'utf8');
  assert.match(html, /id="identityGate"/);
  assert.match(html, /id="professionalProfileForm"/);
  assert.match(html, /id="editIdentityProfile"/);
  assert.match(identity, /tenants', activeUid, 'settings', 'professionalProfile'/);
  assert.match(identity, /status !== 'approved'/);
  assert.match(identity, /from '\.\/firebase-config\.js\?v=/);
  assert.match(clientPortal, /from '\.\/js\/firebase-config\.js\?v=/);
  assert.match(firebaseConfig, /COMPLETAR_API_KEY/);
  assert.match(core, /snapshotPericia\?\.firma/);
  assert.match(core, /snapshotPericia\?\.encabezado/);
  assert.match(database, /perfilActuante: snapshotProfesional\?\.perfil/);
  assert.match(database, /firmaInforme: snapshotProfesional\?\.firma/);
  assert.match(database, /establecerSnapshotProfesionalPericia\(/);
});

test('cada usuario obtiene su propia base local y preferencias aisladas', () => {
  const identity = fs.readFileSync('js/identidad-usuario.js', 'utf8');
  const database = fs.readFileSync('js/db.js', 'utf8');
  const storage = fs.readFileSync('js/usuario-storage.js', 'utf8');
  const rules = fs.readFileSync('firebase/firestore.rules', 'utf8');
  const portal = fs.readFileSync('clientes.html', 'utf8');
  assert.match(database, /const sufijo = identidad\.role === 'admin'[\s\S]*?'_usuario_/);
  assert.match(database, /autoperitia:identity-ready/);
  assert.match(storage, /autoperitia:usuario:/);
  for (const source of [
    fs.readFileSync('js/core.js', 'utf8'),
    fs.readFileSync('js/db.js', 'utf8'),
    fs.readFileSync('js/nube-drive.js', 'utf8'),
    fs.readFileSync('js/ai-providers.js', 'utf8')
  ]) assert.doesNotMatch(source, /localStorage\.(?:getItem|setItem|removeItem)\(/);
  assert.match(fs.readFileSync('js/firebase-config.js', 'utf8'), /googleDriveClientId/);
  assert.match(fs.readFileSync('js/nube-drive.js', 'utf8'), /autoperitia:identity-logout/);
  assert.match(identity, /accountPlans/);
  assert.match(identity, /onSnapshot/);
  assert.match(fs.readFileSync('js/core.js', 'utf8'), /autoperitia:identity-ready/);
  assert.match(identity, /if \(activeUid && activeUid !== user\.uid\)/);
  assert.match(identity, /if \(huboSesionEnPagina && !activeUid\)/);
  assert.match(rules, /expiresAt > request\.time/);
  assert.match(portal, /Conceder acceso gratis/);
  assert.match(portal, /Revocar acceso/);
});

test('la hidratación normal no convierte originales a DataURL y Drive procesa cada pericia por separado', () => {
  const attachments = fs.readFileSync('js/adjuntos-local.js', 'utf8');
  const database = fs.readFileSync('js/db.js', 'utf8');
  const drive = fs.readFileSync('js/nube-drive.js', 'utf8');
  assert.match(attachments, /opciones\.incluirOriginales === true/);
  assert.match(attachments, /if \(refs\['foto-original'\]\)/);
  assert.match(attachments, /foto\.sha256Original = String\(adjuntoOriginal\.sha256 \|\| ''\)/);
  assert.match(attachments, /for \(let inicio = 0; inicio < registros\.length; inicio \+= 1\)/);
  assert.match(database, /hidratarRegistroDesdeAdjuntos\(db, registroLeido, \{ incluirOriginales: true \}\)/);
  assert.match(drive, /hidratarRegistroDesdeAdjuntos\(\s*db, registro\s*\)/);
  assert.match(drive, /await asegurarHuellasOriginalesRegistro\(datos\)/);
  assert.match(drive, /obtenerAdjuntoPorClave/);
  assert.match(drive, /const registrosLocales = registrosLocalesAlmacenados/);
  assert.match(drive, /estimarTamanoAdjuntos\(db\)/);
  assert.match(drive, /limiteRespaldoIntegral = 48 \* 1024 \* 1024/);
  assert.match(drive, /Respaldo integral cancelado preventivamente/);
  assert.match(attachments, /async function estimarTamanoAdjuntos\(db\)/);
});

test('el centro de trabajo presenta accesos funcionales y comunica el modo local primero', () => {
  const styles = fs.readFileSync('css/styles.css', 'utf8');
  assert.match(html, /class="workspace-dashboard"/);
  assert.match(html, /Centro de trabajo pericial/);
  assert.match(html, /onclick="cambiarTab\('editor', document\.querySelectorAll\('\.tab-btn'\)\[0\]\)"/);
  assert.match(html, /onclick="nuevoInforme\(\)"/);
  assert.match(html, /onclick="cambiarTab\('anexo', document\.querySelectorAll\('\.tab-btn'\)\[1\]\)"/);
  assert.match(html, /onclick="cambiarTab\('croquis', document\.querySelectorAll\('\.tab-btn'\)\[2\]\)"/);
  assert.match(html, /onclick="cambiarTab\('basedatos', document\.querySelectorAll\('\.tab-btn'\)\[5\]\)"/);
  assert.match(html, /Modo local primero/);
  assert.match(html, /jerarquía, nombre, LP y dependencia del personal interviniente/);
  assert.match(styles, /\.workspace-dashboard/);
  assert.match(styles, /\.workspace-shortcuts/);
  assert.match(styles, /@media \(max-width: 900px\)/);
});

test('la configuración del asistente IA permanece accesible y plegada fuera del flujo principal', () => {
  assert.match(html, /<details class="ai-settings">/);
  assert.match(html, /Laboratorio de IA · Multimodelo|Configuración opcional del asistente IA|Asistente de IA · Configuración/);
  assert.match(html, /id="apiKeyInput"/);
  assert.match(html, /id="modeloSelect"/);
  assert.match(html, /onclick="guardarApiKey\(\)"/);
  assert.match(html, /onclick="probarConexionIA\(\)"/);
  assert.match(fs.readFileSync('css/styles.css', 'utf8'), /\.ai-settings-content \.api-bar/);
});

test('el portal de usuarios está enlazado desde el centro de trabajo y permite volver', () => {
  const portal = fs.readFileSync('clientes.html', 'utf8');
  assert.match(html, /window\.location\.href='\.\/clientes\.html'/);
  assert.match(portal, /class="brand-home" href="\.\/index\.html"/);
  assert.match(portal, /Crear una cuenta/);
  assert.match(portal, /Correo electrónico<\/label><input id="loginEmail" type="email"/);
  assert.match(portal, /Administración de cuentas/);
  assert.match(fs.readFileSync('js/firebase-config.js', 'utf8'), /COMPLETAR_API_KEY/);
  assert.match(portal, /\.brand-home/);
});

test('los identificadores HTML no están duplicados', () => {
  const ids = [...html.matchAll(/\bid=["']([^"']+)["']/g)].map(match => match[1]);
  const seen = new Set();
  const duplicates = new Set();
  for (const id of ids) {
    if (seen.has(id)) duplicates.add(id);
    seen.add(id);
  }
  assert.deepEqual([...duplicates], [], 'Hay identificadores HTML duplicados.');
});

test('los manejadores inline apuntan a funciones disponibles', () => {
  const handlers = [...html.matchAll(/\bon(?:click|change|input|submit|load|error)\s*=\s*["']([^"']+)["']/gi)]
    .map(match => match[1]);
  const called = new Set();
  for (const handler of handlers) {
    for (const match of handler.matchAll(/(?:^|[;{}\s])([A-Za-z_$][\w$]*)\s*\(/g)) {
      called.add(match[1]);
    }
  }
  const builtins = new Set([
    'if', 'for', 'while', 'switch', 'alert', 'confirm', 'console', 'Math',
    'String', 'Number', 'Date', 'Array', 'setTimeout', 'clearTimeout',
    'parseInt', 'parseFloat', 'URL', 'JSON'
  ]);
  const missing = [...called].filter(name => !declaredFunctions.has(name) && !builtins.has(name));
  assert.deepEqual(missing, [], 'Hay funciones de interfaz sin implementación activa.');
});

test('el guardado protege la identidad y evita expedientes vacíos o duplicados', () => {
  const db = fs.readFileSync('js/db.js', 'utf8');
  assert.match(db, /if \(!tieneContenidoReal\)/);
  assert.match(db, /guardarRegistroAtomico\(/);
  assert.match(db, /buscarDuplicadoCOP\(registro, existentes\)/);
  const capa = fs.readFileSync('js/adjuntos-local.js', 'utf8');
  assert.match(capa, /validarExistentes\(existentes\.result \|\| \[\]\)/);
  assert.match(capa, /storeInformes\.put\(preparado\.registro\)/);
  assert.match(capa, /preparado\.adjuntos\.forEach\(adjunto => storeAdjuntos\.put\(adjunto\)\)/);
  assert.match(capa, /tx\.oncomplete = \(\) => resolve\(\{ guardado: true/);
  assert.match(db, /await guardarEnBD\(true\)/);
  const html = fs.readFileSync('index.html', 'utf8');
  const inicioHayDatos = html.indexOf('function hayDatos()');
  const finHayDatos = html.indexOf('async function guardarPendiente()', inicioHayDatos);
  assert.ok(inicioHayDatos >= 0 && finHayDatos > inicioHayDatos);
  const guardiaUI = html.slice(inicioHayDatos, finHayDatos);
  assert.match(guardiaUI, /const camposConContenido = \[/);
  assert.doesNotMatch(guardiaUI, /['\"](?:numInforme|sumario|comisaria|horaArribo|croquisActuante)['\"]/);
  assert.match(guardiaUI, /textoEditadoManualmente && texto/);
  const inicioGuardiaDB = db.indexOf('const camposConContenido = [');
  const finGuardiaDB = db.indexOf('if (!tieneContenidoReal)', inicioGuardiaDB);
  assert.ok(inicioGuardiaDB >= 0 && finGuardiaDB > inicioGuardiaDB);
  const guardiaDB = db.slice(inicioGuardiaDB, finGuardiaDB);
  assert.doesNotMatch(guardiaDB, /registro\.numInforme|registro\.sumario|registro\.comisaria|registro\.horaArribo|registro\.croquisActuante/);
  assert.match(guardiaDB, /textoEditadoManualmente && textoFinalReal/);
});

test('el procesamiento fotográfico conserva el original en el dispositivo y persiste solo la copia optimizada', () => {
  const source = fs.readFileSync('js/export.js', 'utf8');
  const inicio = source.indexOf('function cargarFotos(event, sectorTomaForzado = null)');
  const fin = source.indexOf('// Cámara desplegable', inicio);
  assert.ok(inicio >= 0 && fin > inicio);
  const carga = source.slice(inicio, fin);
  assert.match(carga, /fotosPendientesProcesamiento\s*\+=\s*files\.length/);
  assert.match(carga, /createImageBitmap\(file\)/);
  assert.match(carga, /canvas\.toBlob/);
  assert.match(carga, /dataUrl: dataUrlOptimizada/);
  assert.doesNotMatch(carga, /dataUrlOriginal|readAsDataURL\(file\)/);
  assert.match(carga, /El archivo original no se modifica/);
  assert.match(source, /bloqueadoPorColaFotos/);
});

test('la restauración desde Drive valida el respaldo y aplica sus eliminaciones', () => {
  const source = fs.readFileSync('js/nube-drive.js', 'utf8');
  assert.match(source, /Number\(datos\.versionRespaldo\) !== 1/);
  assert.match(source, /Number\(datos\.cantidad\) !== registros\.length/);
  assert.match(source, /incorporarEliminacionesRemotasParaRestauracion\(\)/);
  assert.match(source, /hasOwnProperty\.call\(datos, 'eliminadas'\)/);
  assert.match(source, /normalizarEliminaciones\(datos\.eliminadas\)/);
  assert.match(source, /autoperitiaIncorporarEliminacionesRemotas\(eliminadasRespaldo\)/);
  assert.match(source, /importarBackupJSON\(/);

  const inicioRespaldo = source.indexOf('async function ejecutarRespaldoDrive(');
  const finRespaldo = source.indexOf('async function listarRespaldos(', inicioRespaldo);
  assert.ok(inicioRespaldo >= 0 && finRespaldo > inicioRespaldo,
    'No se pudo localizar la creación del respaldo integral.');
  const respaldo = source.slice(inicioRespaldo, finRespaldo);
  assert.match(respaldo, /obtenerInstantaneaLocalDrive/);
  assert.match(respaldo, /instantaneaLocal\.eliminadas/);
  assert.match(source, /db\.transaction\(\['informes', 'eliminaciones'\], 'readonly'\)/,
    'Las pericias y sus tombstones deben leerse en una única instantánea transaccional.');
  assert.match(respaldo, /eliminadas/);
});


test('los estados Drive rechazan cantidades incompletas y preservan compatibilidad v1', () => {
  const source = fs.readFileSync('js/nube-drive.js', 'utf8');
  const inicio = source.indexOf('function validarCantidadEstadoDispositivo(');
  const fin = source.indexOf('async function descargarEstadoDispositivo(', inicio);
  assert.ok(inicio >= 0 && fin > inicio, 'No se pudo localizar el validador de cantidad.');
  const sandbox = { Number, String, Error };
  vm.runInNewContext(source.slice(inicio, fin) +
    '\nglobalThis.__validarCantidad = validarCantidadEstadoDispositivo;', sandbox);
  const validar = sandbox.__validarCantidad;
  assert.equal(validar({ version: 2, cantidad: 2, informes: [{}, {}] }, { name: 'estado-v2' }), undefined);
  assert.throws(() => validar({ version: 2, cantidad: 3, informes: [{}, {}] }, { name: 'estado-v2' }),
    /cantidad de pericias/);
  assert.throws(() => validar({ version: 2, informes: [] }, { name: 'estado-v2' }),
    /cantidad de pericias/);
  assert.equal(validar({ version: 1, informes: [{}] }, { name: 'estado-v1' }), undefined,
    'Los estados v1 históricos sin cantidad declarada deben seguir siendo compatibles.');
  assert.throws(() => validar({ version: 1, cantidad: 2, informes: [{}] }, { name: 'estado-v1' }),
    /cantidad de pericias/);
  assert.match(source, /validarCantidadEstadoDispositivo\(datos, archivo\);/,
    'La sincronización y la restauración de eliminaciones deben validar el mismo estado remoto.');
});

test('la sincronización prepara documentos una sola vez antes de publicar referencias compactas', () => {
  const source = fs.readFileSync('js/nube-drive.js', 'utf8');
  const inicioSync = source.indexOf('async function ejecutarSincronizacionDrive(');
  const finSync = source.indexOf('async function sincronizarConDrive(', inicioSync);
  assert.ok(inicioSync >= 0 && finSync > inicioSync, 'No se pudo localizar el flujo de sincronización.');
  const sincronizacion = source.slice(inicioSync, finSync);
  assert.doesNotMatch(sincronizacion, /hidratarRegistrosDesdeAdjuntos/, 'La fusión no debe hidratar todos los adjuntos de todas las pericias a la vez.');
  assert.match(sincronizacion, /const registrosLocales = registrosLocalesAlmacenados/);
  assert.match(sincronizacion, /db\.transaction\(\['informes', 'eliminaciones', 'adjuntos'\], 'readwrite'\)/,
    'La persistencia de informes, eliminaciones y adjuntos debe ser atómica.');
  assert.doesNotMatch(sincronizacion, /La fusión de sincronización todavía no admite registros con adjuntos Blob/);
  assert.equal(sincronizacion.includes('await archivarPericiasEnDrive('), false,
    'La sincronización no debe archivar por separado antes de publicar.');

  const inicioCompactos = source.indexOf('async function crearRegistrosCompactosDrive(');
  const finCompactos = source.indexOf('async function publicarEstadoDispositivo(', inicioCompactos);
  assert.ok(inicioCompactos >= 0 && finCompactos > inicioCompactos,
    'No se pudo localizar la preparación de estados compactos.');
  const compactos = source.slice(inicioCompactos, finCompactos);
  assert.ok(compactos.includes('await archivarPericiasEnDrive([datos], carpetaId, new Map([[String(datos.id), huellaCompleta]]))'),
    'Los documentos faltantes deben archivarse individualmente antes de crear referencias compactas.');
  assert.match(compactos, /hidratarRegistroDesdeAdjuntos\(\s*db, registro\s*\)/);
  assert.match(compactos, /await asegurarHuellasOriginalesRegistro\(datos\)/);

  const finPublicacion = source.indexOf('function programarSincronizacionAutomatica(', finCompactos);
  const publicacion = source.slice(finCompactos, finPublicacion);
  assert.ok(publicacion.includes('await crearRegistrosCompactosDrive(registros, carpetaId)'),
    'La publicación debe preparar y verificar los documentos antes de subir el estado.');
});


test('Drive solo declara confirmada la huella después de completar la carga del archivo', () => {
  const source = fs.readFileSync('js/nube-drive.js', 'utf8');
  const inicioHuella = source.indexOf('async function guardarHuellaArchivoDrive(');
  const finHuella = source.indexOf('async function guardarArchivoDrive(', inicioHuella);
  const huella = source.slice(inicioHuella, finHuella);
  const inicioArchivo = finHuella;
  const finArchivo = source.indexOf('async function ', inicioArchivo + 20);
  const archivo = source.slice(inicioArchivo, finArchivo);
  assert.ok(inicioHuella >= 0 && finHuella > inicioHuella && finArchivo > finHuella,
    'No se pudieron aislar las rutinas de carga y confirmación de huella.');

  assert.match(huella, /sha256Confirmada:\s*'true'/,
    'La huella debe distinguirse como confirmada después de la carga.');
  assert.match(archivo, /sha256Confirmada === 'true'/,
    'Un metadato heredado o incompleto no debe habilitar la omisión de carga.');
  assert.match(archivo, /Number\(archivoExistente\.size\) === Number\(blob\.size\)/,
    'La reutilización también debe comprobar el tamaño del contenido.');

  const inicioCargaNueva = archivo.indexOf('const propiedadesNuevas = { ...propiedades };');
  const envio = archivo.indexOf('const carga = await subirBlobDriveReanudable(urlCarga, blob, tipoContenido, nombre)', inicioCargaNueva);
  const confirmacion = archivo.indexOf('await guardarHuellaArchivoDrive(archivoSubido, huella)', envio);
  assert.ok(inicioCargaNueva >= 0 && envio > inicioCargaNueva && confirmacion > envio,
    'La huella se debe registrar después de completar el PUT resumable.');
  assert.equal(archivo.slice(inicioCargaNueva, envio).includes('sha256: huella'), false,
    'La metadata inicial nunca debe declarar como íntegra una carga todavía pendiente.');
  assert.match(archivo.slice(envio), /if \(huella\)[\s\S]*?carga\.clone\(\)\.json\(\)/,
    'La respuesta exitosa debe aportar el identificador del archivo antes de confirmar su huella.');
});

test('Drive reanuda cargas por bloques y consulta el avance tras una interrupción', () => {
  const source = fs.readFileSync('js/nube-drive.js', 'utf8');
  const inicio = source.indexOf('async function subirBlobDriveReanudable(');
  const fin = source.indexOf('async function listarArchivosDrive(', inicio);
  const upload = source.slice(inicio, fin);
  assert.ok(inicio >= 0 && fin > inicio);
  assert.match(upload, /5 \* 1024 \* 1024/);
  assert.match(upload, /Content-Range/);
  assert.match(upload, /bytes \*\//);
  assert.match(upload, /estado\.status === 308/);
  assert.match(upload, /consultarEstado\(\)/);
  assert.match(upload, /coincidencia \? Number\(coincidencia\[1\]\) \+ 1 : 0/);
  assert.match(upload, /respuesta\.status === 401/);
  assert.match(source, /obtenerMemoriaDiagnostico/);
  assert.match(source, /usedJSHeapSize/);
  assert.match(source, /uploadType=resumable&fields=id,appProperties/);
});

test('la caché de estados Drive se invalida cuando cambia la huella SHA-256', () => {
  const source = fs.readFileSync('js/nube-drive.js', 'utf8');
  assert.match(source, /const versionRemota = String\(archivoEstado\.modifiedTime \|\| ''\) \+ '\\|' \+ String\(archivoEstado\.size \|\| ''\) \+ '\\|' \+ String\(archivoEstado\.appProperties\?\.sha256 \|\| ''\);/);
});

test('la eliminación local y su marca de sincronización se confirman atómicamente', () => {
  const source = fs.readFileSync('js/db.js', 'utf8');
  const inicio = source.indexOf('function eliminarDeBD(');
  const fin = source.indexOf('async function nuevoInforme(', inicio);
  assert.ok(inicio >= 0 && fin > inicio, 'No se pudo localizar la rutina de eliminación.');
  const eliminacion = source.slice(inicio, fin);
  assert.ok(eliminacion.includes("String(id) === String(informeActualId)"),
    'No debe eliminarse la pericia que permanece abierta en el editor.');
  assert.ok(eliminacion.includes('db.transaction(["informes", "eliminaciones", "adjuntos"], "readwrite")'),
    'El borrado y su marca deben compartir una transacción.');
  assert.ok(eliminacion.includes('storeEliminaciones.put(') && eliminacion.includes('eliminarAdjuntosEnTransaccion(tx, id)') && eliminacion.includes('store.delete(id)'),
    'La marca de eliminación y el borrado deben ejecutarse en la misma transacción.');
  assert.ok(eliminacion.includes("notificarCambioBaseLocal('eliminacion'"),
    'Los demás componentes deben recibir la notificación del borrado confirmado.');

  const inicioCarga = source.indexOf('async function cargarDesdeBD(');
  const finCarga = source.indexOf('function eliminarDeBD(', inicioCarga);
  const carga = source.slice(inicioCarga, finCarga);
  assert.ok(carga.indexOf('await guardarEnBD(true)') < carga.indexOf('db.transaction'),
    'Antes de cambiar de expediente debe confirmarse el guardado del editor actual.');
});


test('el respaldo móvil conserva en una instantánea las pericias y sus eliminaciones', () => {
  const source = fs.readFileSync('js/db.js', 'utf8');
  const inicio = source.indexOf('async function compartirBackupMovil() {');
  const fin = source.indexOf('function importarBackupJSON(event) {', inicio);
  assert.ok(inicio >= 0 && fin > inicio, 'No se pudo localizar el generador del respaldo móvil.');
  const respaldo = source.slice(inicio, fin);
  assert.match(respaldo, /db\.transaction\(\["informes", "eliminaciones"\], "readonly"\)/,
    'El respaldo debe leer pericias y tombstones en una sola transacción.');
  assert.match(respaldo, /objectStore\("informes"\)\.getAll\(\)/);
  assert.match(respaldo, /objectStore\("eliminaciones"\)\.getAll\(\)/);
  assert.match(respaldo, /tipo:\s*"transferencia-dispositivos"/,
    'El archivo exportado debe poder ser reconocido por el importador con su protocolo de eliminaciones.');
  assert.match(respaldo, /const informesCompletos = await window\.AutoPeritIAAdjuntosLocales\.hidratarRegistrosDesdeAdjuntos/);
  assert.match(respaldo, /informes:\s*informesCompletos/);
  assert.match(respaldo, /eliminadas:\s*window\.autoperitiaNormalizarEliminaciones\(datosLocales\.eliminaciones\)/);
  assert.match(respaldo, /cantidad:\s*informesCompletos\.length/);
  assert.match(source, /datos\.tipo === 'transferencia-dispositivos'[\s\S]*?Array\.isArray\(datos\.eliminadas\)/,
    'El importador debe reconocer el sobre y aplicar sus marcas de eliminación.');
});

test('la transferencia directa limita memoria y valida cada fragmento recibido', () => {
  const source = fs.readFileSync('js/dispositivos.js', 'utf8');
  assert.ok(source.includes('const MAX_FRAGMENTOS_TRANSFERENCIA = 8192'));
  assert.ok(source.includes('const MAX_BYTES_TRANSFERENCIA = TAMANO_FRAGMENTO_TRANSFERENCIA * MAX_FRAGMENTOS_TRANSFERENCIA'));
  assert.ok(source.includes('contenido.byteLength > MAX_BYTES_TRANSFERENCIA'),
    'El emisor debe rechazar conjuntos superiores al límite antes de transmitir.');
  assert.ok(source.includes('total < 1 || total > MAX_FRAGMENTOS_TRANSFERENCIA'),
    'El receptor debe rechazar conteos de fragmentos inválidos o excesivos.');
  assert.ok(source.includes('evento.data.byteLength > 8 + TAMANO_FRAGMENTO_TRANSFERENCIA'),
    'El receptor debe validar el tamaño real de cada paquete binario.');
  assert.ok(source.includes('Usá Google Drive para enviar este conjunto'),
    'Debe ofrecerse una vía segura para conjuntos mayores sin truncar datos.');
});


test('la transferencia WebRTC no queda bloqueada si el búfer se vacía antes del evento', async () => {
  const source = fs.readFileSync('js/dispositivos.js', 'utf8');
  const inicio = source.indexOf('  async function esperarBufferDisponible(conexion) {');
  const fin = source.indexOf('  async function enviarPericias()', inicio);
  assert.ok(inicio >= 0 && fin > inicio, 'No se pudo localizar la espera del búfer WebRTC.');
  const sandbox = { Promise, queueMicrotask, setTimeout, clearTimeout };
  vm.runInNewContext(source.slice(inicio, fin) +
    '\nglobalThis.__esperarBuffer = esperarBufferDisponible;', sandbox);

  let buffer = 600 * 1024;
  const carrera = {
    onbufferedamountlow: null,
    get bufferedAmount() { return buffer; },
    set bufferedAmountLowThreshold(valor) {
      this.umbral = valor;
      // Simula que el transporte vacía el búfer justo al registrar el umbral,
      // antes de que pueda emitirse el evento esperado.
      buffer = 200 * 1024;
    }
  };
  await Promise.race([
    sandbox.__esperarBuffer(carrera),
    new Promise((_, reject) => setTimeout(() => reject(new Error('La espera quedó bloqueada.')), 100))
  ]);
  assert.equal(carrera.umbral, 256 * 1024);
  assert.equal(buffer, 200 * 1024);

  let bufferNormal = 600 * 1024;
  const normal = {
    onbufferedamountlow: null,
    get bufferedAmount() { return bufferNormal; },
    set bufferedAmountLowThreshold(valor) {
      this.umbral = valor;
      queueMicrotask(() => {
        bufferNormal = 100 * 1024;
        this.onbufferedamountlow?.();
      });
    }
  };
  await sandbox.__esperarBuffer(normal);
  assert.equal(bufferNormal, 100 * 1024);

  const listeners = new Map();
  const cerrando = {
    readyState: 'open',
    onbufferedamountlow: null,
    bufferedAmount: 600 * 1024,
    addEventListener(tipo, callback) { listeners.set(tipo, callback); },
    removeEventListener(tipo) { listeners.delete(tipo); },
    set bufferedAmountLowThreshold(valor) { this.umbral = valor; }
  };
  const esperaInterrumpida = sandbox.__esperarBuffer(cerrando);
  assert.ok(listeners.has('close'), 'Debe escuchar el cierre del canal mientras espera el drenaje.');
  cerrando.readyState = 'closed';
  listeners.get('close')();
  await assert.rejects(esperaInterrumpida, /interrumpió durante la transferencia/i);
  assert.equal(listeners.size, 0, 'Los listeners temporales deben retirarse al interrumpirse.');
});

test('la sincronización por endpoint falla de forma segura ante errores de lectura o escritura remota', () => {
  const source = fs.readFileSync('js/db.js', 'utf8');
  const inicio = source.indexOf('async function sincronizarAhora(');
  const fin = source.indexOf('function notificarCambioBaseLocal(', inicio);
  assert.ok(inicio >= 0 && fin > inicio, 'No se pudo localizar la sincronización opcional por endpoint.');
  const sync = source.slice(inicio, fin);
  assert.ok(sync.includes('reqInformes.onerror = () => abortar(reqInformes.error)') && sync.includes('reqEliminaciones.onerror = () => abortar(reqEliminaciones.error)'),
    'Un error al leer IndexedDB no debe convertirse en una base vacía.');
  assert.ok(sync.includes('db.transaction(["informes", "eliminaciones"], "readonly")'),
    'La sincronización opcional debe consultar también las marcas de eliminación.');
  assert.ok(sync.includes('if (estadoLocal.eliminaciones.length)'),
    'El endpoint legado debe detenerse cuando no puede propagar eliminaciones.');
  assert.match(sync, /locales\.some\(registro => Number\(registro\?\.versionAlmacenamientoAdjuntos\) === 1\)/, 'El endpoint debe bloquearse mientras no soporte registros Blob.');
  assert.ok(sync.includes('if (!getResp.ok)'),
    'Un fallo HTTP de lectura remota debe detener la sincronización antes de fusionar.');
  assert.ok(sync.includes('else throw new Error(\'El servicio remoto devolvió un formato desconocido.'),
    'Una respuesta remota sin una lista de registros válida debe rechazarse.');
  assert.ok(sync.includes('if (!postResp.ok)'),
    'Un rechazo HTTP de escritura remota no debe anunciar sincronización exitosa.');
  assert.ok(sync.includes('const claveNatural = obtenerClaveIdentidadPericia(rem)') &&
    sync.includes('const mismaClaveNatural = claveNatural && Array.from(mapaFusion.values()).find'),
    'La sincronización heredada también debe detectar COP/sumario/año/período duplicados con identidades técnicas distintas.');
  assert.ok(sync.includes('buscarDuplicadoCOP(rem, Array.from(mapaFusion.values()))'),
    'La sincronización debe detectar un COP repetido aunque el sumario sea distinto.');
  assert.ok(sync.indexOf('await new Promise((resolve, reject) => {\n      txW.oncomplete') <
    sync.indexOf('const postResp = await fetch'),
    'La fusión local debe confirmarse antes de enviar el estado al servidor.');
});


test('el cálculo SHA-256 admite Blob sin arrayBuffer mediante FileReader', () => {
  const source = fs.readFileSync('js/nube-drive.js', 'utf8');
  assert.ok(source.includes('contenido instanceof Blob'));
  assert.ok(source.includes("typeof contenido.arrayBuffer === 'function'"),
    'No debe invocarse arrayBuffer sin comprobar que existe.');
  assert.ok(source.includes('lector.readAsArrayBuffer(contenido)'),
    'Debe existir una alternativa compatible con FileReader.');
});


test('la sincronización por endpoint revalida ediciones y eliminaciones tras la espera de red', () => {
  const source = fs.readFileSync('js/db.js', 'utf8');
  const inicio = source.indexOf('async function sincronizarAhora(');
  const fin = source.indexOf('function notificarCambioBaseLocal(', inicio);
  assert.ok(inicio >= 0 && fin > inicio, 'No se pudo localizar la sincronización por endpoint.');
  const sync = source.slice(inicio, fin);
  const inicioFusion = sync.indexOf('const fusionados = Array.from(mapaFusion.values());');
  const finFusion = sync.indexOf('const postResp = await fetch', inicioFusion);
  assert.ok(inicioFusion >= 0 && finFusion > inicioFusion, 'No se pudo aislar la escritura final de la fusión.');
  const escritura = sync.slice(inicioFusion, finFusion);
  assert.ok(escritura.includes('db.transaction(["informes", "eliminaciones"], "readwrite")'),
    'La revalidación debe leer y escribir registros y eliminaciones en una única transacción.');
  assert.ok(escritura.includes('storeW.getAll()') && escritura.includes('txW.objectStore("eliminaciones").getAll()'),
    'La fusión debe releer los registros y tombstones después de la espera de red.');
  assert.ok(escritura.includes('identidadesEliminadas.has(identidad)'),
    'Una eliminación confirmada durante la espera de red debe impedir la resurrección.');
  assert.ok(escritura.includes('fechaActual >= fechaFusion'),
    'Una edición local más reciente o de igual marca temporal debe prevalecer sobre la instantánea remota.');
  assert.ok(escritura.includes('mismaIdentidadPericia(item, itemFusion)'),
    'La revalidación debe reconocer también el registro actual por identidad, aunque su ID haya cambiado.');
  assert.ok(escritura.includes('reqActuales.onerror') && escritura.includes('reqEliminacionesActuales.onerror'),
    'Un fallo al releer el estado local debe abortar la fusión en lugar de continuar con datos incompletos.');
});


test('toda importacion consulta y respeta tombstones dentro de la transaccion IndexedDB', () => {
  const source = fs.readFileSync('js/db.js', 'utf8');
  const inicio = source.indexOf('function importarBackupJSON(event)');
  assert.ok(inicio >= 0, 'No se pudo localizar el importador.');
  const importar = source.slice(inicio);
  assert.ok(importar.includes('db.transaction(["informes", "eliminaciones", "adjuntos"], "readwrite")'),
    'Toda importación debe consultar ambas tablas dentro de una única transacción.');
  assert.ok(importar.includes('eliminarAdjuntosEnTransaccion(tx, registro.id)') && importar.includes('eliminarAdjuntosEnTransaccion(tx, mismoRegistro.id)'),
    'La restauración debe retirar adjuntos antiguos al eliminar o reemplazar una pericia.');
  assert.ok(importar.includes('const reqEliminaciones = tx.objectStore("eliminaciones").getAll()'),
    'La lectura de eliminaciones no debe depender de que sea una transferencia entre dispositivos.');
  assert.ok(importar.includes('eliminacionesLocales === null'),
    'La importación debe esperar a completar la lectura de tombstones.');
  assert.ok(importar.includes('datosAImportar = datos.filter(registro =>'),
    'Los respaldos manuales también deben filtrarse contra identidades eliminadas.');
  assert.ok(importar.includes('identidadesEliminadas.has(identidadDe(registro))'),
    'Una identidad eliminada no debe reincorporarse desde un respaldo histórico.');
  assert.ok(importar.includes('const claveNatural = obtenerClaveIdentidadPericia(item)'),
    'La importación debe detectar colisiones COP/sumario/año/período aun con identidad técnica distinta.');
  assert.ok(importar.includes('const mismaClaveNatural = claveNatural && existentes.find'),
    'Debe detectar una clave natural repetida con identidad técnica distinta.');
  assert.ok(importar.includes('buscarDuplicadoCOP(item, existentes)'),
    'La importación debe preservar como conflicto un COP repetido con otro sumario.');
  assert.ok(importar.includes('const copia = item.idConflictoOrigen != null && item.firmaConflictoOrigen'),
    'Una copia de conflicto ya identificada debe conservar su identidad original al restaurarse.');
  assert.ok(importar.includes('const copia = crearCopiaConflictoPericia(item, item.id)'),
    'Una colisión nueva debe conservarse como copia de conflicto y no como alta normal.');
});

test('la sincronizacion Drive preserva como conflicto una identidad natural duplicada', () => {
  const source = fs.readFileSync('js/nube-drive.js', 'utf8');
  assert.ok(source.includes('const claveNatural = obtenerClaveIdentidadPericia(remoto)'),
    'Drive debe comparar la clave COP/sumario/año/período.');
  assert.ok(source.includes('const mismaClaveNatural = claveNatural && Array.from(mapa.values()).find'),
    'Drive debe detectar una colisión aunque los UUID sean distintos.');
  assert.ok(source.includes('buscarDuplicadoCOP(remoto, Array.from(mapa.values()))'),
    'Drive debe detectar un COP repetido aunque el sumario sea distinto.');
  const inicioFallback = source.indexOf('if (!estados.length)');
  const finFallback = source.indexOf('if (typeof validarEstructuraRegistroPericia', inicioFallback);
  assert.ok(inicioFallback >= 0 && finFallback > inicioFallback,
    'No se pudo localizar la sincronización inicial desde respaldo.');
  const fallback = source.slice(inicioFallback, finFallback);
  assert.ok(fallback.includes('normalizarEliminaciones(contenido.eliminadas)'),
    'La sincronización inicial debe incorporar los tombstones del respaldo integral.');
  assert.ok(source.includes('const copia = remoto.idConflictoOrigen != null && remoto.firmaConflictoOrigen'),
    'Drive debe preservar la identidad de una copia de conflicto que ya existía.');
  assert.ok(source.includes('const copia = crearCopiaConflictoPericia(remoto, remoto.id)'),
    'Drive debe conservar una nueva colisión como conflicto separado.');
});


test('las carpetas de exportacion y Drive usan el año de numeracion COP', () => {
  const db = fs.readFileSync('js/db.js', 'utf8');
  const drive = fs.readFileSync('js/nube-drive.js', 'utf8');
  assert.ok(db.includes('const anio = typeof obtenerAnioNumeracionCOP === \'function\''),
    'La exportación individual debe priorizar el año de numeración guardado.');
  assert.ok(drive.includes('const anio = typeof obtenerAnioNumeracionCOP === \'function\''),
    'Las carpetas Drive deben usar el mismo año de numeración que la exportación individual.');
});


test('una transferencia interrumpida o truncada nunca inicia la importación', () => {
  const source = fs.readFileSync('js/dispositivos.js', 'utf8');
  const inicio = source.indexOf('function recibirMensaje(evento)');
  const fin = source.indexOf('function copiarCodigo', inicio);
  assert.ok(inicio >= 0 && fin > inicio, 'No se pudo localizar el receptor de transferencias.');
  const receptor = source.slice(inicio, fin);
  assert.ok(receptor.includes("if (transferencia.recibidos !== transferencia.total)"),
    'La transferencia incompleta debe detectarse antes de reconstruir el archivo.');
  assert.ok(receptor.includes('La transferencia llegó incompleta. No se importó ningún dato.'),
    'La interrupción debe terminar sin importar datos parciales.');
  assert.ok(receptor.indexOf("if (tipo === 'END'") < receptor.indexOf('importarBackupJSON('),
    'La importación solo puede comenzar después del mensaje END.');
  assert.ok(receptor.includes('JSON.parse(json)'),
    'El contenido reconstruido debe ser JSON válido antes de crear el archivo de importación.');
});

test('un respaldo truncado o con cantidad declarada incorrecta se rechaza antes de escribir', () => {
  const source = fs.readFileSync('js/db.js', 'utf8');
  const inicio = source.indexOf('function importarBackupJSON(event)');
  const fin = source.indexOf('let registrosVerificados', inicio);
  assert.ok(inicio >= 0 && fin > inicio, 'No se pudo localizar la validación previa a la importación.');
  const validacion = source.slice(inicio, fin);
  assert.ok(validacion.includes('JSON.parse(e.target.result)'),
    'El archivo debe parsearse completamente antes de iniciar una transacción.');
  assert.ok(validacion.includes('Number(datos.cantidad) !== datos.informes.length'),
    'La cantidad declarada debe coincidir con los registros reales.');
  assert.ok(validacion.includes('datos.every(validarEstructuraRegistroPericia)'),
    'Cada registro debe superar la validación estructural.');
  assert.ok(validacion.includes('if (!estructuraValida)'),
    'Un archivo incompleto debe detenerse antes de escribir en IndexedDB.');
});

test('reimportar una copia de conflicto conserva su identidad y evita crear otra copia', () => {
  const source = fs.readFileSync('js/db.js', 'utf8');
  const inicio = source.indexOf('function importarBackupJSON(event)');
  const importar = source.slice(inicio);
  assert.ok(importar.includes("String(registro.idConflictoOrigen ?? '') === String(item.id)"),
    'Debe reconocerse la copia de conflicto ya importada.');
  assert.ok(importar.includes('registro.firmaConflictoOrigen === firma'),
    'La firma del contenido debe formar parte de la deduplicación.');
  assert.ok(importar.includes('if (copiaConflicto) return'),
    'Una copia idéntica ya existente no debe volver a insertarse.');
});

test('identificadores heredados coincidentes se comparan antes de insertar una pericia nueva', () => {
  const source = fs.readFileSync('js/db.js', 'utf8');
  const inicio = source.indexOf('function importarBackupJSON(event)');
  const fin = source.indexOf('function ', inicio + 30);
  const importar = source.slice(inicio, fin > inicio ? fin : undefined);
  assert.ok(importar.includes('obtenerIdentidadLegadaPericia(registro)'),
    'Debe obtenerse una identidad de respaldo para registros históricos.');
  assert.ok(importar.includes('mismaIdentidadPericia(registro, item)'),
    'La identidad heredada debe compararse con los registros locales.');
  assert.ok(importar.includes('obtenerClaveIdentidadPericia(item)'),
    'La clave natural debe detectar expedientes equivalentes con UUID distintos.');
  assert.ok(importar.includes('crearCopiaConflictoPericia(item, item.id)'),
    'El contenido diferente debe preservarse como conflicto y no sobrescribirse.');
});


test('las funciones reales de identidad y conflicto preservan registros heredados', () => {
  const db = fs.readFileSync('js/db.js', 'utf8');
  const inicio = db.indexOf('function generarIdentificadorPericia()');
  const fin = db.indexOf('function obtenerPreferenciasCasoActual()', inicio);
  assert.ok(inicio >= 0 && fin > inicio, 'No se pudo aislar el conjunto de funciones de identidad.');

  let secuencia = 0;
  const sandbox = {
    window: { crypto: { randomUUID: () => 'fixture-' + (++secuencia) } },
    localStorage: { getItem: () => '1' },
    Date, Math, JSON, String, Array, Set, encodeURIComponent
  };
  const api = [
    'normalizarIdentificadorPericia',
    'obtenerClaveNaturalPericia',
    'obtenerClaveIdentidadPericia',
    'obtenerClaveUnicidadCOP',
    'buscarDuplicadoCOP',
    'obtenerIdentidadLegadaPericia',
    'obtenerFirmaPericia',
    'mismaIdentidadPericia',
    'crearCopiaConflictoPericia'
  ];
  vm.runInNewContext(
    db.slice(inicio, fin) + '\nglobalThis.__autoperitiaTest = {' +
      api.map(nombre => nombre + ': ' + nombre).join(',') + '};',
    sandbox
  );
  const identidad = sandbox.__autoperitiaTest;

  const base = {
    id: 101,
    numInforme: ' cop- 12 ',
    sumario: ' sum-44 ',
    fechaInformeInput: '2026-04-18',
    periodoNumeracionCOP: '2',
    textoFinal: 'Informe de prueba sintético'
  };
  assert.equal(identidad.obtenerClaveIdentidadPericia(base), 'COP- 12|SUM-44|2026|2');
  assert.equal(identidad.obtenerClaveNaturalPericia(base), 'COP- 12|SUM-44|2026');
  assert.equal(identidad.obtenerClaveUnicidadCOP(base), 'COP- 12|2026|2');

  const mismoCOPOtroSumario = { ...base, id: 202, sumario: 'SUM-99' };
  assert.equal(identidad.obtenerClaveUnicidadCOP(mismoCOPOtroSumario),
    identidad.obtenerClaveUnicidadCOP(base),
    'El sumario no habilita reutilizar un COP dentro del mismo año y período.');
  assert.equal(identidad.buscarDuplicadoCOP(base, [mismoCOPOtroSumario]), mismoCOPOtroSumario,
    'Un COP ya asignado debe bloquearse aunque el sumario sea diferente.');

  const otroPeriodoCOP = { ...base, id: 203, periodoNumeracionCOP: '3' };
  assert.equal(identidad.buscarDuplicadoCOP(base, [otroPeriodoCOP]), null,
    'Un período de numeración distinto debe conservar su independencia.');
  const copiaConflicto = {
    ...mismoCOPOtroSumario,
    id: 'copia-conflicto',
    idConflictoOrigen: String(base.id)
  };
  assert.equal(identidad.buscarDuplicadoCOP(base, [copiaConflicto]), null,
    'Una copia histórica de conflicto no debe impedir editar su registro de origen.');
  assert.equal(identidad.buscarDuplicadoCOP(copiaConflicto, [base]), null,
    'La revisión de una copia de conflicto no debe sobrescribir ni bloquear su origen.');

  const legadoA = { ...base, id: 201 };
  const legadoB = { ...base, id: 202 };
  legadoA.identidadRegistro = identidad.obtenerIdentidadLegadaPericia(legadoA);
  legadoB.identidadRegistro = identidad.obtenerIdentidadLegadaPericia(legadoB);
  assert.ok(legadoA.identidadRegistro.startsWith('legado:'));
  assert.equal(identidad.mismaIdentidadPericia(legadoA, legadoB), true,
    'Dos identificadores heredados con la misma clave natural deben reconocerse.');

  const explicitaA = { ...base, identidadRegistro: 'registro-a' };
  const explicitaB = { ...base, identidadRegistro: 'registro-b' };
  assert.equal(identidad.mismaIdentidadPericia(explicitaA, explicitaB), false,
    'Dos identidades explícitas distintas no deben fusionarse por compartir COP.');

  const otroPeriodo = { ...base, periodoNumeracionCOP: '3' };
  assert.equal(identidad.mismaIdentidadPericia(base, otroPeriodo), false,
    'Dos períodos de numeración distintos deben permanecer separados.');

  const firmaOriginal = identidad.obtenerFirmaPericia(base);
  assert.equal(identidad.obtenerFirmaPericia({ ...base }), firmaOriginal);
  assert.notEqual(identidad.obtenerFirmaPericia({ ...base, textoFinal: 'Contenido distinto' }), firmaOriginal);

  const copia = identidad.crearCopiaConflictoPericia(base, base.id);
  assert.notEqual(copia.id, base.id);
  assert.equal(copia.identidadRegistro, copia.id);
  assert.equal(copia.idConflictoOrigen, String(base.id));
  assert.equal(copia.firmaConflictoOrigen, firmaOriginal);
  assert.equal(copia.textoFinal, base.textoFinal);
});


test('la recepción WebRTC real rechaza fragmentos incompletos y solo importa JSON completo', () => {
  const source = fs.readFileSync('js/dispositivos.js', 'utf8');
  const inicio = source.indexOf('  function recibirMensaje(evento) {');
  const fin = source.indexOf('  function copiarCodigo()', inicio);
  assert.ok(inicio >= 0 && fin > inicio, 'No se pudo aislar el receptor WebRTC.');

  const estados = [];
  const importaciones = [];
  class MockFile {
    constructor(partes, nombre, opciones) {
      this.partes = partes;
      this.name = nombre;
      this.type = opciones.type;
    }
  }
  const sandbox = {
    transferenciaEntrante: null,
    TAMANO_FRAGMENTO_TRANSFERENCIA: 12 * 1024,
    MAX_FRAGMENTOS_TRANSFERENCIA: 8192,
    estado: (mensaje, error) => estados.push({ mensaje, error: Boolean(error) }),
    importarBackupJSON: evento => importaciones.push(evento),
    File: MockFile, ArrayBuffer, Uint8Array, DataView, TextDecoder, JSON, String, Number
  };
  vm.runInNewContext(
    source.slice(inicio, fin) +
      '\nglobalThis.__recibir = recibirMensaje; globalThis.__transferencia = () => transferenciaEntrante;',
    sandbox
  );

  const paquete = (id, indice, contenido) => {
    const datos = new TextEncoder().encode(contenido);
    const bloque = new Uint8Array(8 + datos.length);
    const vista = new DataView(bloque.buffer);
    vista.setUint32(0, id);
    vista.setUint32(4, indice);
    bloque.set(datos, 8);
    return bloque.buffer;
  };

  sandbox.__recibir({ data: 'BEGIN|7|2' });
  sandbox.__recibir({ data: paquete(7, 0, '[1,') });
  sandbox.__recibir({ data: 'END|7' });
  assert.equal(importaciones.length, 0, 'Una transferencia incompleta nunca debe importarse.');
  assert.match(estados.at(-1).mensaje, /incompleta/i);

  sandbox.__recibir({ data: 'BEGIN|8|2' });
  sandbox.__recibir({ data: paquete(8, 0, '{"ok":') });
  sandbox.__recibir({ data: paquete(8, 1, 'true}') });
  sandbox.__recibir({ data: 'END|8' });
  assert.equal(importaciones.length, 1, 'El JSON completo debe iniciar una sola importación.');
  assert.equal(importaciones[0].target.files[0].name, 'Transferencia_AutoPeritIA.json');

  sandbox.__recibir({ data: 'BEGIN|9|2' });
  sandbox.__recibir({ data: paquete(9, 0, '[]') });
  sandbox.__recibir({ data: paquete(9, 0, '[]') });
  sandbox.__recibir({ data: 'END|9' });
  assert.equal(importaciones.length, 1, 'Un fragmento duplicado no debe completar la transferencia.');
  assert.match(estados.at(-1).mensaje, /incompleta/i);

  sandbox.__recibir({ data: 'BEGIN|10|1' });
  sandbox.__recibir({ data: paquete(10, 0, 'esto no es JSON') });
  sandbox.__recibir({ data: 'END|10' });
  assert.equal(importaciones.length, 1, 'Un contenido no parseable nunca debe importarse.');
  assert.match(estados.at(-1).mensaje, /no se pudo procesar/i);
});


test('la restauración valida sellos SHA-256 y mantiene compatibilidad heredada', async () => {
  const db = fs.readFileSync('js/db.js', 'utf8');
  const inicio = db.indexOf('function generarIdentificadorPericia()');
  const fin = db.indexOf('function aplicarPreferenciasCaso(', inicio);
  assert.ok(inicio >= 0 && fin > inicio, 'No se pudo aislar el validador de integridad.');

  const sandbox = {
    window: { crypto: webcrypto },
    localStorage: { getItem: () => '1' },
    Date, Math, JSON, String, Array, Set, encodeURIComponent,
    TextEncoder, Uint8Array
  };
  const api = [
    'obtenerClaveNaturalPericia',
    'calcularHuellaSHA256',
    'validarEstructuraRegistroPericia',
    'verificarSelloIntegridadPericia'
  ];
  vm.runInNewContext(
    db.slice(inicio, fin) +
      '\nglobalThis.__integridadTest = {' +
      api.map(nombre => nombre + ': ' + nombre).join(',') + '};',
    sandbox
  );
  const integridad = sandbox.__integridadTest;

  const registro = {
    id: 'fixture-restauracion-1',
    identidadRegistro: 'peritia-fixture-1',
    numInforme: 'COP 14',
    sumario: 'SUM 22',
    fechaInformeInput: '2026-05-19',
    textoFinal: 'Informe sintético para prueba de integridad',
    fotos: [{ dataUrl: 'data:image/jpeg;base64,QUJD' }],
    vehiculosList: [],
    croquisElementos: []
  };
  assert.equal(integridad.validarEstructuraRegistroPericia(registro), true);
  assert.equal(integridad.validarEstructuraRegistroPericia({
    ...registro, fotos: [{ dataUrl: 'contenido-no-valido' }]
  }), false);

  const huella = await integridad.calcularHuellaSHA256(JSON.stringify(registro));
  const sello = {
    version: 1,
    algoritmo: 'SHA-256',
    huella,
    registroId: registro.id,
    identidadRegistro: registro.identidadRegistro,
    claveExpediente: integridad.obtenerClaveNaturalPericia(registro)
  };
  const verificado = await integridad.verificarSelloIntegridadPericia({
    ...registro, _integridad: sello
  });
  assert.equal(verificado.verificado, true);
  assert.equal(verificado.registro.textoFinal, registro.textoFinal);

  await assert.rejects(
    () => integridad.verificarSelloIntegridadPericia({
      ...registro, textoFinal: 'Contenido alterado', _integridad: sello
    }),
    /huella SHA-256/
  );
  await assert.rejects(
    () => integridad.verificarSelloIntegridadPericia({
      ...registro, _integridad: { ...sello, registroId: 'otro-id' }
    }),
    /identificador/
  );

  const heredado = await integridad.verificarSelloIntegridadPericia(registro);
  assert.equal(heredado.verificado, false,
    'Los respaldos anteriores al sello deben seguir siendo reconocidos como heredados.');
});


test('la hidratación documental verifica originales Blob y conserva compatibilidad con respaldos históricos', () => {
  const source = fs.readFileSync('js/nube-drive.js', 'utf8');
  const inicio = source.indexOf('async function hidratarRegistroCompactoDrive(');
  const fin = source.indexOf('function escaparConsultaDrive(', inicio);
  const hidratacion = source.slice(inicio, fin);
  const inicioArchivo = source.indexOf('async function archivarPericiasEnDrive(');
  const finArchivo = source.indexOf('async function listarDocumentosDatosPorPericias(', inicioArchivo);
  const archivo = source.slice(inicioArchivo, finArchivo);
  assert.ok(inicio >= 0 && fin > inicio && inicioArchivo >= 0 && finArchivo > inicioArchivo);
  assert.ok(hidratacion.includes('calcularHuellaSHA256(textoManifiesto)'),
    'Debe verificarse la huella del manifiesto antes de leer sus anexos.');
  assert.ok(hidratacion.includes('referencia.version !== 1') &&
    hidratacion.includes("typeof referencia.archivoDatosId !== 'string'") &&
    hidratacion.includes("referencia.huellaCompleta || ''") &&
    !hidratacion.includes('return registroCompacto;'),
    'Una referencia documental ausente o incompleta debe detener la hidratación, nunca aceptar el registro compacto.');
  assert.ok(hidratacion.includes('calcularHuellaSHA256(blob)') &&
    hidratacion.includes('blob.size !== Number(adjunto.tamano)'),
    'Cada anexo debe validarse por SHA-256 y tamaño antes de reconstruirse.');
  assert.ok(hidratacion.includes("foto.blobOriginal = blob") &&
    hidratacion.includes("foto.sha256Original = huellaAdjunto") &&
    hidratacion.includes("versionHuella >= 2"),
    'Los respaldos nuevos deben conservar originales como Blob y su SHA, sin convertirlos a DataURL.');
  assert.ok(hidratacion.includes("foto.dataUrlOriginal = await aDataUrl(blob)"),
    'Los respaldos históricos deben seguir recuperándose con el formato anterior.');
  assert.ok(hidratacion.includes("registro.croquisFijadoDataUrl = await aDataUrl(blob)") &&
    hidratacion.includes("registro.fondoPlanoDataUrl = await aDataUrl(blob)"),
    'El croquis fijado y el fondo del plano deben recuperarse desde sus anexos.');
  assert.ok(hidratacion.includes('delete registro.referenciaAdjuntos') &&
    hidratacion.includes('huella.toLowerCase() !== referencia.huellaCompleta.toLowerCase()'),
    'El registro reconstruido debe recuperar su estructura original y superar la huella completa.');
  assert.ok(archivo.includes("guardarAdjunto(contenidoOriginal, 'foto-original'") &&
    archivo.includes("obtenerAdjuntoPorClave") &&
    archivo.includes("guardarAdjunto(registro.croquisFijadoDataUrl, 'croquis-fijado'"),
    'El archivado debe recuperar y publicar un original Blob por vez, además del croquis.');
});


test('la importación real crea un conflicto una sola vez y no duplica la copia al reimportar', async () => {
  const dbSource = fs.readFileSync('js/db.js', 'utf8');
  const helperStart = dbSource.indexOf('function generarIdentificadorPericia()');
  const helperEnd = dbSource.indexOf('function aplicarPreferenciasCaso(', helperStart);
  const importStart = dbSource.indexOf('function importarBackupJSON(event)');
  assert.ok(helperStart >= 0 && helperEnd > helperStart && importStart > helperEnd,
    'No se pudieron aislar los helpers y el importador reales.');

  let secuencia = 0;
  let registros = [{
    id: 70,
    identidadRegistro: 'identidad-local',
    numInforme: 'COP 31',
    sumario: 'SUM 8',
    fechaInformeInput: '2026-06-11',
    periodoNumeracionCOP: '1',
    actualizadoEn: 20,
    textoFinal: 'Versión local'
  }];
  const eliminaciones = [];
  const alertas = [];
  let fallarSiguienteBorrado = false;
  let transaccionesIniciadas = 0;

  let txActual = null;
  let solicitudesPendientes = 0;
  const solicitud = resultado => {
    const req = { result: resultado };
    Object.defineProperty(req, 'onsuccess', {
      set(callback) {
        solicitudesPendientes++;
        queueMicrotask(() => {
          callback({ target: { result: resultado } });
          solicitudesPendientes--;
          if (solicitudesPendientes === 0 && txActual && !txActual.abortada) {
            queueMicrotask(() => txActual.oncomplete && txActual.oncomplete());
          }
        });
      }
    });
    return req;
  };
  const storeInformes = {
    getAll: () => solicitud(registros.map(item => ({ ...item }))),
    put(item) {
      const indice = registros.findIndex(actual => String(actual.id) === String(item.id));
      if (indice >= 0) registros[indice] = item;
      else registros.push(item);
    },
    delete(id) {
      registros = registros.filter(item => String(item.id) !== String(id));
      if (fallarSiguienteBorrado) {
        fallarSiguienteBorrado = false;
        throw new Error('fallo simulado durante el borrado');
      }
    }
  };
  const storeEliminaciones = {
    getAll: () => solicitud(eliminaciones.map(item => ({ ...item }))),
    put(item) { eliminaciones.push(item); }
  };
  const baseDatos = {
    transaction() {
      transaccionesIniciadas++;
      solicitudesPendientes = 0;
      const snapshotRegistros = registros.map(item => ({ ...item }));
      const snapshotEliminaciones = eliminaciones.map(item => ({ ...item }));
      const tx = {
        abortada: false,
        objectStore(nombre) {
          return nombre === 'informes' ? storeInformes : storeEliminaciones;
        },
        abort() {
          tx.abortada = true;
          registros = snapshotRegistros;
          eliminaciones.splice(0, eliminaciones.length, ...snapshotEliminaciones);
          queueMicrotask(() => tx.onabort && tx.onabort());
        }
      };
      txActual = tx;
      return tx;
    }
  };
  class FakeFileReader {
    readAsText(archivo) {
      this.onload({ target: { result: archivo.contenido } });
    }
  }

  const sandbox = {
    window: {
      crypto: { randomUUID: () => 'fixture-conflicto-' + (++secuencia) },
      AutoPeritIAAdjuntosLocales: { eliminarAdjuntosEnTransaccion() { return null; } }
    },
    localStorage: { getItem: () => '1' },
    db: baseDatos,
    informeActualId: null,
    identidadPericiaActual: null,
    fotosPendientesProcesamiento: 0,
    FileReader: FakeFileReader,
    actualizarContadorBD() {},
    renderizarBD() {},
    notificarCambioBaseLocal() {},
    alert: mensaje => alertas.push(String(mensaje)),
    console: { error() {}, warn() {}, log() {} },
    Date, Math, JSON, String, Number, Array, Set, Object, encodeURIComponent,
    queueMicrotask
  };
  const codigo = dbSource.slice(helperStart, helperEnd) +
    dbSource.slice(importStart) +
    '\nglobalThis.__importar = importarBackupJSON;';
  vm.runInNewContext(codigo, sandbox);

  const recibido = {
    id: 71,
    identidadRegistro: 'identidad-remota',
    numInforme: 'COP 31',
    sumario: 'SUM 8',
    fechaInformeInput: '2026-06-11',
    periodoNumeracionCOP: '1',
    actualizadoEn: 30,
    textoFinal: 'Versión recibida'
  };
  const ejecutarContenido = async contenido => {
    sandbox.__importar({
      target: { files: [{ contenido }], value: 'respaldo.json' }
    });
    await new Promise(resolve => setTimeout(resolve, 0));
  };
  const ejecutarImportacion = () => ejecutarContenido(JSON.stringify([recibido]));

  await ejecutarImportacion();
  assert.equal(registros.length, 2,
    'La versión recibida debe preservarse como una copia separada de conflicto.');
  const copia = registros.find(item => item.idConflictoOrigen === String(recibido.id));
  assert.ok(copia, 'Debe conservarse el identificador de origen del conflicto.');
  assert.equal(copia.firmaConflictoOrigen, sandbox.obtenerFirmaPericia(recibido));
  assert.match(alertas.at(-1), /1 conflictos conservados/);

  await ejecutarImportacion();
  assert.equal(registros.length, 2,
    'Reimportar el mismo contenido no debe crear una segunda copia de conflicto.');
  assert.match(alertas.at(-1), /0 conflictos conservados/);

  const mismoCopOtroSumario = {
    ...recibido,
    id: 73,
    identidadRegistro: 'identidad-otro-sumario',
    sumario: 'SUM 99',
    actualizadoEn: 40,
    textoFinal: 'Versión recibida con sumario diferente'
  };
  await ejecutarContenido(JSON.stringify([mismoCopOtroSumario]));
  assert.equal(registros.length, 3,
    'Un COP repetido con otro sumario debe preservarse como conflicto separado.');
  assert.ok(registros.some(item => item.idConflictoOrigen === String(mismoCopOtroSumario.id)),
    'La colisión de numeración debe conservar su relación con el registro recibido.');
  await ejecutarContenido(JSON.stringify([mismoCopOtroSumario]));
  assert.equal(registros.length, 3,
    'Reimportar una colisión de COP no debe crear copias de conflicto duplicadas.');

  const transaccionesAntesDeErrores = transaccionesIniciadas;
  await ejecutarContenido('{JSON truncado');
  assert.equal(transaccionesIniciadas, transaccionesAntesDeErrores,
    'Un JSON truncado debe rechazarse antes de abrir una transacción.');
  assert.match(alertas.at(-1), /Archivo de respaldo inválido/i);

  await ejecutarContenido(JSON.stringify({
    aplicacion: 'AutoPeritIA', tipo: 'transferencia-dispositivos', version: 1,
    cantidad: 2, informes: [recibido], eliminadas: []
  }));
  assert.equal(transaccionesIniciadas, transaccionesAntesDeErrores,
    'Una cantidad declarada inconsistente debe rechazarse antes de escribir.');
  assert.match(alertas.at(-1), /cantidad declarada/i);

  await ejecutarContenido(JSON.stringify([{
    ...recibido, fotos: [{ dataUrl: 'imagen incompleta' }]
  }]));
  assert.equal(transaccionesIniciadas, transaccionesAntesDeErrores,
    'Un registro con estructura inválida debe rechazarse antes de escribir.');
  assert.match(alertas.at(-1), /estructura válida/i);

  eliminaciones.push({
    id: '71', identidadRegistro: 'identidad-remota', eliminadoEn: 100
  });
  sandbox.window.autoperitiaNormalizarEliminaciones = marcas => marcas;
  await ejecutarImportacion();
  assert.equal(registros.length, 3,
    'Un respaldo manual no debe resucitar la identidad eliminada ni borrar el conflicto independiente de otro sumario.');
  assert.match(alertas.at(-1), /Omitidos por eliminación: 1/);

  await ejecutarContenido(JSON.stringify({
    aplicacion: 'AutoPeritIA',
    tipo: 'transferencia-dispositivos',
    version: 1,
    cantidad: 0,
    informes: [],
    eliminadas: [{
      id: '70', identidadRegistro: 'identidad-local', eliminadoEn: 200
    }]
  }));
  assert.equal(registros.some(item => String(item.id) === '70'), false,
    'Una marca remota debe eliminar la copia local correspondiente.');
  assert.ok(eliminaciones.some(item => item.identidadRegistro === 'identidad-local'));
  assert.match(alertas.at(-1), /Eliminados por sincronización: 1/);

  registros.push({
    id: 72, identidadRegistro: 'identidad-rollback',
    numInforme: 'COP 32', sumario: 'SUM 9', fechaInformeInput: '2026-06-12',
    periodoNumeracionCOP: '1', textoFinal: 'Registro que debe sobrevivir al fallo'
  });
  const registrosAntesDelFallo = registros.map(item => ({ ...item }));
  const eliminacionesAntesDelFallo = eliminaciones.map(item => ({ ...item }));
  fallarSiguienteBorrado = true;
  await ejecutarContenido(JSON.stringify({
    aplicacion: 'AutoPeritIA',
    tipo: 'transferencia-dispositivos',
    version: 1,
    cantidad: 0,
    informes: [],
    eliminadas: [{ id: '72', identidadRegistro: 'identidad-rollback', eliminadoEn: 300 }]
  }));
  assert.deepEqual(registros, registrosAntesDelFallo,
    'Si falla una operación intermedia, IndexedDB debe revertir todos los cambios simulados.');
  assert.deepEqual(eliminaciones, eliminacionesAntesDelFallo,
    'La marca de eliminación también debe revertirse si la transacción se aborta.');
  assert.match(alertas.at(-1), /No se confirmó la importación/i);
});


test('sincronización y respaldos comparten un bloqueo exclusivo entre pestañas', async () => {
  const source = fs.readFileSync('js/nube-drive.js', 'utf8');
  const inicio = source.indexOf('  async function ejecutarOperacionDriveExclusiva(operacion) {');
  const fin = source.indexOf('  async function sincronizarConDrive(', inicio);
  assert.ok(inicio >= 0 && fin > inicio, 'No se pudo aislar el bloqueo compartido de Drive.');

  const colas = new Map();
  const solicitudes = [];
  const sandbox = {
    navigator: {
      locks: {
        request(nombre, opciones, operacion) {
          solicitudes.push({ nombre, modo: opciones.mode });
          const anterior = colas.get(nombre) || Promise.resolve();
          const actual = anterior.then(operacion);
          colas.set(nombre, actual.catch(() => {}));
          return actual;
        }
      }
    },
    obtenerIdDispositivo: () => 'dispositivo-fixture',
    Promise
  };
  vm.runInNewContext(
    source.slice(inicio, fin) +
      '\nglobalThis.__bloquear = ejecutarOperacionDriveExclusiva;',
    sandbox
  );

  let liberarPrimera;
  const puerta = new Promise(resolve => { liberarPrimera = resolve; });
  const eventos = [];
  const primera = sandbox.__bloquear(async () => {
    eventos.push('inicio-primera');
    await puerta;
    eventos.push('fin-primera');
  });
  const segunda = sandbox.__bloquear(async () => {
    eventos.push('inicio-segunda');
    eventos.push('fin-segunda');
  });

  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(eventos, ['inicio-primera'],
    'La segunda operación no debe entrar mientras la primera conserva el bloqueo.');
  liberarPrimera();
  await Promise.all([primera, segunda]);

  assert.deepEqual(eventos, [
    'inicio-primera', 'fin-primera', 'inicio-segunda', 'fin-segunda'
  ]);
  assert.equal(solicitudes.length, 2);
  assert.ok(solicitudes.every(item =>
    item.nombre === 'autoperitia-drive-operacion-dispositivo-fixture' &&
    item.modo === 'exclusive'
  ));

  const syncWrapper = source.slice(
    source.indexOf('  async function sincronizarConDrive('),
    source.indexOf('  async function conectarDrive(')
  );
  const backupWrapper = source.slice(
    source.indexOf('  async function subirRespaldo('),
    source.indexOf('  async function listarRespaldos(')
  );
  assert.ok(syncWrapper.includes('ejecutarOperacionDriveExclusiva(() => ejecutarSincronizacionDrive'));
  assert.ok(backupWrapper.includes('ejecutarOperacionDriveExclusiva(() => ejecutarRespaldoDrive'));
});


test('la base local solicita persistencia del navegador e informa uso y cuota sin bloquear IndexedDB', () => {
  const source = fs.readFileSync('js/db.js', 'utf8');
  const inicio = source.indexOf('async function actualizarEstadoAlmacenamientoLocal()');
  const fin = source.indexOf('function guardarConfigSync()', inicio);
  assert.ok(inicio >= 0 && fin > inicio,
    'No se encontró la rutina de protección del almacenamiento local.');
  const rutina = source.slice(inicio, fin);
  assert.match(rutina, /storage\.persisted\(\)/,
    'Debe consultar si el origen ya tiene almacenamiento persistente.');
  assert.match(rutina, /storage\.persist\(\)/,
    'Debe solicitar persistencia cuando el navegador todavía no la concedió.');
  assert.match(rutina, /storage\.estimate\(\)/,
    'Debe consultar uso y cuota cuando el navegador lo permita.');
  assert.match(rutina, /indicador\.dataset\.persistente/,
    'Debe exponer el estado de persistencia para la interfaz.');
  assert.match(source, /actualizarEstadoAlmacenamientoLocal\(\);/,
    'La comprobación debe ejecutarse al abrir IndexedDB.');
  assert.match(source, /QuotaExceededError/,
    'El guardado debe seguir informando cuando se agota la cuota local.');
});


test('Google Drive ofrece sincronización manual por defecto y modos automáticos explícitos', () => {
  const drive = fs.readFileSync('js/nube-drive.js', 'utf8');
  const html = fs.readFileSync('index.html', 'utf8');

  assert.match(drive, /const MODOS_SINCRONIZACION = \['manual', 'wifi', 'automatic'\]/);
  assert.match(drive, /return MODOS_SINCRONIZACION\.includes\(modo\) \? modo : 'manual'/,
    'Una instalación sin preferencia debe permanecer en modo manual.');
  assert.match(drive, /modo === 'automatic'\) return true/);
  assert.match(drive, /navigator\.connection\?\.type[^\n]*=== 'wifi'/,
    'El modo Wi-Fi no debe inferirse de la velocidad de red.');
  assert.match(drive, /if \(!puedeSincronizarAutomaticamente\(\) \|\| !token/,
    'Los cambios locales no deben programar sincronización si el modo no la permite.');
  assert.match(drive, /if \(obtenerModoSincronizacion\(\) === 'manual'\) return/,
    'El temporizador periódico debe quedar desactivado en modo manual.');
  assert.match(drive, /if \(modo === 'manual'\)[\s\S]*?clearInterval\(temporizadorSync\)/,
    'Cambiar a manual debe detener el temporizador.');
  assert.match(drive, /id="modoSincronizacionDrivePeritIA"/);
  assert.match(drive, /value="manual"/);
  assert.match(drive, /value="wifi"/);
  assert.match(drive, /value="automatic"/);
  assert.match(drive, /addEventListener\('click', sincronizarConDrive\)/,
    'La sincronización manual debe seguir disponible independientemente de la preferencia.');
  assert.match(html, /nube-drive\.js\?v=20261218-respaldo-seguro-oom-v14/);
});


test('el indicador local advierte al aproximarse a la cuota de almacenamiento', () => {
  const source = fs.readFileSync('js/db.js', 'utf8');
  const inicio = source.indexOf('async function actualizarEstadoAlmacenamientoLocal()');
  const fin = source.indexOf('function guardarConfigSync()', inicio);
  assert.ok(inicio >= 0 && fin > inicio);
  const rutina = source.slice(inicio, fin);
  assert.match(rutina, /porcentajeUso >= 90/,
    'Debe advertir cuando la ocupación estimada es crítica.');
  assert.match(rutina, /porcentajeUso >= 75/,
    'Debe advertir antes de alcanzar una ocupación crítica.');
  assert.match(rutina, /indicador\.dataset\.nivel = nivelAlmacenamiento/,
    'Debe exponer el nivel de ocupación para diagnóstico accesible.');
  assert.match(rutina, /Uso aproximado:/,
    'Debe mostrar el uso estimado cuando el navegador lo informa.');
});


test('la sincronización automática respeta conectividad y cambios de red', () => {
  const drive = fs.readFileSync('js/nube-drive.js', 'utf8');
  assert.match(drive, /if \(navigator\.onLine === false\) return false/,
    'No debe intentar sincronizar cuando el navegador informa que está sin conexión.');
  assert.match(drive, /window\.addEventListener\('online'/,
    'Debe reintentar cuando se restablece la conexión.');
  assert.match(drive, /navigator\.connection\.addEventListener\('change'/,
    'Debe reevaluar el modo Wi-Fi cuando cambia el tipo de red.');
});


test('IndexedDB v3 prepara un almacén binario separado sin migrar ni borrar datos heredados', () => {
  const db = fs.readFileSync('js/db.js', 'utf8');
  const html = fs.readFileSync('index.html', 'utf8');
  const capa = fs.readFileSync('js/adjuntos-local.js', 'utf8');

  assert.match(db, /indexedDB\.open\(nombreBase, 3\)/);
  assert.match(db, /const nombreBase = 'PericiasVialesCABA_DB' \+ sufijo/);
  assert.match(db, /PericiasVialesCABA_DB/);
  assert.match(db, /createObjectStore\('adjuntos', \{ keyPath: 'clave' \}\)/);
  assert.match(db, /createIndex\('periciaId', 'periciaId'/);
  assert.match(db, /La cuenta administradora conserva la base histórica sin migración destructiva/);
  assert.ok(html.indexOf('adjuntos-local.js') < html.indexOf('js/db.js'),
    'La capa binaria debe cargarse antes de inicializar IndexedDB.');
  assert.match(capa, /async function prepararRegistroParaPersistencia/);
  assert.match(capa, /async function guardarRegistroAtomico/);
  assert.match(capa, /async function hidratarRegistroDesdeAdjuntos/);
  assert.match(capa, /function eliminarAdjuntosEnTransaccion/);
  assert.match(capa, /calcularHuellaBlob/);
  assert.match(capa, /no se abrió parcialmente/i);
  assert.match(capa, /storeAdjuntos\.index\('periciaId'\)/, 'La consulta de adjuntos debe usar el índice por pericia.');
});

test('la capa binaria rechaza formatos no admitidos y exige referencias e integridad SHA-256', () => {
  const capa = fs.readFileSync('js/adjuntos-local.js', 'utf8');
  assert.ok(capa.includes('const MIME_PERMITIDOS = /^image\\/(?:jpeg|png|webp)$/i;'));
  assert.match(capa, /No se puede verificar el anexo/);
  assert.match(capa, /adjunto\.blob\.size !== Number\(adjunto\.tamano\)/);
  assert.match(capa, /huella\.toLowerCase\(\) !== String\(adjunto\.sha256/);
  assert.match(capa, /Falta un anexo o su metadata no coincide/);
});


test('el acceso gratuito utiliza correo verificado y conserva el nombre de usuario único', () => {
  const portal = fs.readFileSync('clientes.html', 'utf8');
  const rules = fs.readFileSync('firebase/firestore.rules', 'utf8');
  assert.match(portal, /id="loginEmail" type="email"/);
  assert.match(portal, /signInWithEmailAndPassword\(auth,email,password\)/);
  assert.match(portal, /username/);
  assert.doesNotMatch(portal, /signInWithCustomToken|usernameLoginCall|firebase-functions\.js/);
  assert.match(rules, /match \/usernames\//);
  assert.match(portal, /Para recuperar la contraseña ingresá el correo electrónico registrado/);
});


test('la hidratación por lotes recupera adjuntos antes de abrir, exportar o transferir', () => {
  const capa = fs.readFileSync('js/adjuntos-local.js', 'utf8');
  const db = fs.readFileSync('js/db.js', 'utf8');
  const dispositivos = fs.readFileSync('js/dispositivos.js', 'utf8');
  const drive = fs.readFileSync('js/nube-drive.js', 'utf8');

  assert.match(capa, /async function leerAdjuntosPorPericia\(db, registros\)/);
  assert.match(capa, /const ids = \[\.\.\.new Set/);
  assert.match(capa, /db\.transaction\(\[STORE\], 'readonly'\)/);
  assert.match(capa, /async function hidratarRegistrosDesdeAdjuntos\(db, registros, opciones = \{\}\)/);
  assert.match(capa, /inicio \+= 1/);
  assert.match(capa, /if \(refs\['foto-original'\]\)/);
  assert.match(capa, /foto\.sha256Original = String\(adjuntoOriginal\.sha256 \|\| ''\)/);
  assert.match(capa, /hidratarRegistrosDesdeAdjuntos,/);
  assert.match(db, /req\.onsuccess = async \(\) => \{\s*let r;\s*try \{\s*r = await window\.AutoPeritIAAdjuntosLocales\.hidratarRegistroDesdeAdjuntos/);
  assert.match(db, /registro = await window\.AutoPeritIAAdjuntosLocales\.hidratarRegistroDesdeAdjuntos\(db, registroLeido, \{ incluirOriginales: true \}\)/);
  assert.match(db, /const informesCompletos = await window\.AutoPeritIAAdjuntosLocales\.hidratarRegistrosDesdeAdjuntos/);
  assert.match(db, /informes: informesCompletos/);
  assert.match(dispositivos, /const registros = await window\.AutoPeritIAAdjuntosLocales\.hidratarRegistrosDesdeAdjuntos/);
  const inicioDrive = drive.indexOf('async function obtenerInstantaneaLocalDrive()');
  const finDrive = drive.indexOf('function obtenerIdDispositivo()', inicioDrive);
  assert.ok(inicioDrive >= 0 && finDrive > inicioDrive);
  assert.match(drive.slice(inicioDrive, finDrive), /await window\.AutoPeritIAAdjuntosLocales\.hidratarRegistrosDesdeAdjuntos/);
});


test('la preparación Blob convierte imágenes, conserva huellas y no persiste Data URL', async () => {
  const source = fs.readFileSync('js/adjuntos-local.js', 'utf8');
  class FakeFileReader {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then(value => { this.result = value; this.onload?.(); }, error => {
        this.error = error; this.onerror?.();
      });
    }
    readAsDataURL(blob) {
      blob.arrayBuffer().then(value => {
        this.result = 'data:' + blob.type + ';base64,' + Buffer.from(value).toString('base64');
        this.onload?.();
      }, error => { this.error = error; this.onerror?.(); });
    }
  }
  const windowStub = { crypto: webcrypto };
  const sandbox = {
    window: windowStub, Blob, FileReader: FakeFileReader, Buffer, atob,
    Uint8Array, Promise, Date, Error, String, Number, Array, Object, Map, Set,
    Math, encodeURIComponent, structuredClone
  };
  vm.runInNewContext(source, sandbox);
  const api = windowStub.AutoPeritIAAdjuntosLocales;
  const imagen = 'data:image/png;base64,' + Buffer.from([137,80,78,71,13,10,26,10]).toString('base64');
  const registroOriginal = {
    id: 'pericia-blob-1',
    fotos: [{ id: 'foto-1', dataUrl: imagen, dataUrlOriginal: imagen }],
    croquisFijadoDataUrl: imagen
  };
  const preparado = await api.prepararRegistroParaPersistencia(registroOriginal);
  const preparadoRepetido = await api.prepararRegistroParaPersistencia(registroOriginal);
  assert.strictEqual(preparadoRepetido.adjuntos[0].blob, preparado.adjuntos[0].blob,
    'El autoguardado debe reutilizar el Blob y su huella cuando la imagen no cambió.');
  assert.equal(preparado.registro.versionAlmacenamientoAdjuntos, 1);
  assert.equal(preparado.registro.fotos[0].dataUrl, undefined);
  assert.equal(preparado.registro.fotos[0].dataUrlOriginal, undefined);
  assert.match(preparado.registro.fotos[0].sha256Original, /^[a-f0-9]{64}$/);
  assert.equal(preparado.registro.croquisFijadoDataUrl, undefined);
  assert.equal(preparado.adjuntos.length, 3);
  assert.ok(preparado.adjuntos.every(item => item.blob instanceof Blob));
  const originalBlob = new Blob([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])], { type: 'image/png' });
  const originalSha = await api.calcularHuellaBlob(originalBlob);
  const preparadoBlob = await api.prepararRegistroParaPersistencia({
    id: 'pericia-blob-original',
    fotos: [{ id: 'foto-original-1', dataUrl: imagen, blobOriginal: originalBlob, sha256Original: originalSha }]
  });
  assert.equal(preparadoBlob.registro.fotos[0].blobOriginal, undefined);
  assert.equal(preparadoBlob.registro.fotos[0].sha256Original, originalSha);
  assert.ok(preparadoBlob.adjuntos.some(item => item.rol === 'foto-original' && item.sha256 === originalSha));
  assert.ok(preparado.adjuntos.every(item => /^[a-f0-9]{64}$/.test(item.sha256)));
  assert.equal(preparado.registro.fotos[0].referenciasAdjuntos['foto-preview'],
    preparado.adjuntos.find(item => item.rol === 'foto-preview').clave);
  const reubicado = api.reubicarRegistroPreparado(preparado, 'pericia-blob-2');
  assert.equal(reubicado.registro.id, 'pericia-blob-2');
  assert.ok(reubicado.adjuntos.every(item => item.periciaId === 'pericia-blob-2'));
  assert.equal(reubicado.registro.fotos[0].referenciasAdjuntos['foto-preview'],
    reubicado.adjuntos.find(item => item.rol === 'foto-preview').clave);
  assert.notEqual(reubicado.adjuntos[0].clave, preparado.adjuntos[0].clave);
  await assert.rejects(api.prepararRegistroParaPersistencia({
    id: 'pericia-invalida', fotos: [{ dataUrl: 'data:image/svg+xml;base64,PHN2Zy8+' }]
  }), /Data URL inválido|formato no admitido/);
});


test('guardarRegistroAtomico confirma o revierte informe y adjuntos como una sola unidad', async () => {
  const source = fs.readFileSync('js/adjuntos-local.js', 'utf8');
  class FakeFileReader {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then(value => { this.result = value; this.onload?.(); }, error => {
        this.error = error; this.onerror?.();
      });
    }
    readAsDataURL(blob) {
      blob.arrayBuffer().then(value => {
        this.result = 'data:' + blob.type + ';base64,' + Buffer.from(value).toString('base64');
        this.onload?.();
      }, error => { this.error = error; this.onerror?.(); });
    }
  }
  const windowStub = { crypto: webcrypto };
  const sandbox = {
    window: windowStub, Blob, FileReader: FakeFileReader, Buffer, atob,
    Uint8Array, Promise, Date, Error, String, Number, Array, Object, Map, Set,
    Math, encodeURIComponent, structuredClone,
    IDBKeyRange: { only: value => ({ value }) }, queueMicrotask
  };
  vm.runInNewContext(source, sandbox);
  const api = windowStub.AutoPeritIAAdjuntosLocales;
  const imagen = 'data:image/png;base64,' + Buffer.from([137,80,78,71,13,10,26,10]).toString('base64');
  const registro = { id: 'atomico-1', fotos: [{ id: 'foto-1', dataUrl: imagen }] };
  const state = {
    informes: [{ id: 'otra-pericia', textoFinal: 'No tocar' }],
    adjuntos: [{ clave: 'adjunto-anterior', periciaId: 'atomico-1', rol: 'foto-preview' }]
  };
  let fallaEscritura = false;

  const db = {
    objectStoreNames: { contains: name => name === 'adjuntos' },
    transaction() {
      const snapshot = {
        informes: state.informes.map(item => ({ ...item })),
        adjuntos: state.adjuntos.slice()
      };
      let pendientes = 0;
      const tx = {
        abortada: false,
        objectStore(nombre) {
          if (nombre === 'informes') return {
            getAll: () => crearSolicitud(state.informes.map(item => ({ ...item }))),
            put(item) {
              const indice = state.informes.findIndex(actual => String(actual.id) === String(item.id));
              if (indice >= 0) state.informes[indice] = item;
              else state.informes.push(item);
            }
          };
          return {
            index: () => ({
              getAll: rango => crearSolicitud(state.adjuntos.filter(item => item.periciaId === rango.value))
            }),
            delete(clave) { state.adjuntos = state.adjuntos.filter(item => item.clave !== clave); },
            put(item) {
              if (fallaEscritura) throw new Error('fallo simulado de almacenamiento');
              const indice = state.adjuntos.findIndex(actual => actual.clave === item.clave);
              if (indice >= 0) state.adjuntos[indice] = item;
              else state.adjuntos.push(item);
            }
          };
        },
        abort() {
          if (tx.abortada) return;
          tx.abortada = true;
          state.informes = snapshot.informes;
          state.adjuntos = snapshot.adjuntos;
          queueMicrotask(() => tx.onabort?.());
        }
      };
      function crearSolicitud(resultado) {
        const req = { result: resultado, error: null };
        pendientes++;
        Object.defineProperty(req, 'onsuccess', {
          set(callback) {
            queueMicrotask(() => {
              callback({ target: req });
              pendientes--;
              if (pendientes === 0 && !tx.abortada) queueMicrotask(() => tx.oncomplete?.());
            });
          }
        });
        return req;
      }
      return tx;
    }
  };

  const guardado = await api.guardarRegistroAtomico(db, registro, () => true);
  assert.equal(guardado.guardado, true);
  assert.equal(state.informes.length, 2);
  const almacenado = state.informes.find(item => item.id === 'atomico-1');
  assert.equal(almacenado.versionAlmacenamientoAdjuntos, 1);
  assert.equal(almacenado.fotos[0].dataUrl, undefined);
  assert.equal(state.adjuntos.some(item => item.clave === 'adjunto-anterior'), false);
  assert.ok(state.adjuntos.some(item => item.periciaId === 'atomico-1' && item.blob instanceof Blob));

  const antesDelRechazo = {
    informes: state.informes.slice(),
    adjuntos: state.adjuntos.slice()
  };
  const rechazado = await api.guardarRegistroAtomico(db, registro, () => false);
  assert.equal(rechazado.guardado, false);
  assert.deepEqual(state.informes, antesDelRechazo.informes);
  assert.deepEqual(state.adjuntos, antesDelRechazo.adjuntos);

  fallaEscritura = true;
  await assert.rejects(api.guardarRegistroAtomico(db, registro, () => true), /fallo simulado/);
  assert.deepEqual(state.informes, antesDelRechazo.informes);
  assert.deepEqual(state.adjuntos, antesDelRechazo.adjuntos);
});

test('la sincronización Drive fusiona registros Blob con hidratación y persistencia atómica', () => {
  const drive = fs.readFileSync('js/nube-drive.js', 'utf8');
  const inicio = drive.indexOf('async function ejecutarSincronizacionDrive(');
  const fin = drive.indexOf('function ejecutarOperacionDriveExclusiva', inicio);
  assert.ok(inicio >= 0 && fin > inicio, 'No se encontró el flujo principal de sincronización Drive.');
  const rutina = drive.slice(inicio, fin);

  assert.match(rutina, /const registrosLocalesAlmacenados = await obtenerRegistrosLocales\(\)/);
  assert.match(rutina, /const registrosLocales = registrosLocalesAlmacenados/);
  assert.doesNotMatch(rutina, /hidratarRegistrosDesdeAdjuntos/);
  assert.doesNotMatch(rutina, /La fusión de sincronización todavía no admite registros con adjuntos Blob/);
  assert.match(rutina, /prepararRegistroParaPersistencia\(registro\)/);
  assert.match(rutina, /db\.transaction\(\['informes', 'eliminaciones', 'adjuntos'\], 'readwrite'\)/);
  assert.match(rutina, /snapshotCoincide/);
  assert.match(rutina, /JSON\.stringify\(actualesPorId\.get\(id\)\) === JSON\.stringify\(item\)/);
  assert.match(rutina, /storeAdjuntos\.index\('periciaId'\)\.getAllKeys/);
  assert.match(rutina, /paquete\.adjuntos\.forEach\(adjunto => storeAdjuntos\.put\(adjunto\)\)/);
  assert.match(rutina, /adjuntos existentes permanecen intactos/);
  assert.match(rutina, /publicarEstadoDispositivo\(fusionadosActivos, carpetaId, eliminacionesActivas\)/);
});

test('el laboratorio IA ofrece OpenAI, Claude y Gemini con claves y modelos independientes', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const adapter = fs.readFileSync('js/ai-providers.js', 'utf8');
  const core = fs.readFileSync('js/core.js', 'utf8');
  assert.match(html, /aiProviderSelect/);
  assert.match(html, /value="openai">OpenAI · ChatGPT/);
  assert.match(html, /value="anthropic">Anthropic · Claude/);
  assert.match(html, /value="google">Google · Gemini/);
  assert.match(html, /probarConexionIA\(\)/);
  assert.match(adapter, /api\.openai\.com\/v1\/chat\/completions/);
  assert.match(adapter, /gpt-6\.1-terra/);
  assert.match(adapter, /api\.anthropic\.com\/v1\/messages/);
  assert.match(adapter, /generativelanguage\.googleapis\.com/);
  assert.match(adapter, /autoperitia_ai_key_/);
  assert.match(core, /AutoPeritIAAI\.generate/);
  assert.match(html, /No se envían datos del informe al probar conexión/);
});


test('la captura fotográfica prioriza cámara nativa y solo incorpora copias optimizadas sin duplicar originales', () => {
  const exportador = fs.readFileSync('js/export.js', 'utf8');
  const html = fs.readFileSync('index.html', 'utf8');
  assert.ok(exportador.includes("document.getElementById('btnAbrirCamara').addEventListener('click', () => {"));
  assert.ok(exportador.includes("document.getElementById('inputCamaraNativa')?.click()"));
  assert.match(exportador, /capture="environment"/);
  const inicio = exportador.indexOf('function cargarFotos(event, sectorTomaForzado = null)');
  const fin = exportador.indexOf('// Cámara desplegable', inicio);
  assert.ok(inicio >= 0 && fin > inicio);
  const carga = exportador.slice(inicio, fin);
  assert.match(carga, /createImageBitmap\(file\)/);
  assert.match(carga, /const maxW = 1600/);
  assert.match(carga, /canvas\.toBlob/);
  assert.doesNotMatch(carga, /dataUrlOriginal|readAsDataURL\(file\)/);
  assert.match(carga, /origenCaptura: 'archivo-dispositivo'/);
  const colaInicio = exportador.indexOf('function encolarProcesamientoFoto(');
  const colaFin = exportador.indexOf('function inicializarCamaraFotografica()', colaInicio);
  const cola = exportador.slice(colaInicio, colaFin);
  assert.doesNotMatch(cola, /dataUrlOriginal|blobOriginalPendiente/);
  assert.match(cola, /origenCaptura: 'camara-integrada'/);
  assert.match(html, /export\.js\?v=20261218-camara-nativa-copia-optimizada-v1/);
});
