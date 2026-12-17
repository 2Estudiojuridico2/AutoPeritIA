# Arquitectura de adjuntos binarios locales (Blob)

## Estado

Estado al 17/12/2026, rama `evolucion-integral-multiusuario`.

**La escritura Blob local ya está activa para los nuevos guardados y las pericias que se vuelven a guardar; la migración masiva de históricos y la integración completa de sincronización siguen pendientes.** IndexedDB v3 dispone del almacén `adjuntos`. `guardarEnBD` convierte imágenes y croquis a Blob, calcula SHA-256 y escribe informe más adjuntos en una transacción; la validación de COP duplicado ocurre dentro de esa misma transacción. Un caché acotado reutiliza Blob/huellas en autoguardados cuando la imagen no cambió; la conversión procesa una fotografía por vez para reducir picos de memoria en móviles. La hidratación está conectada a apertura, exportación individual, respaldo móvil, respaldo integral Drive y envío WebRTC. La eliminación y la sustitución durante importación limpian adjuntos en la transacción correspondiente. Los registros históricos permanecen en Data URL hasta que se guarden nuevamente. No se ha medido todavía el ahorro real en dispositivos.

**Principio rector:** el almacenamiento local (IndexedDB) es primario y predeterminado. Google Drive es opcional y comienza en modo manual; ninguna pericia debe depender de Drive para crearse, editarse, consultarse o exportarse. La migración Blob se hará sin destruir ni sustituir los datos locales existentes.

## Hallazgos de la implementación activa

La página principal `index.html` carga, en este orden, `js/core.js`, `js/croquis.js`, `js/export.js`, `js/adjuntos-local.js`, `js/db.js`, `js/dispositivos.js` y `js/nube-drive.js`. La capa Blob se carga antes de inicializar la base y participa en escritura local, lectura, exportación, transferencia y eliminación. La fusión de sincronización Drive ya hidrata los registros Blob y prepara los cambios antes de una transacción conjunta de informes, eliminaciones y adjuntos. La transacción verifica que la instantánea local no haya cambiado durante la preparación; ante una diferencia aborta sin sobrescribir. Los registros sin cambios conservan sus Blob. Esta integración está en la rama de desarrollo y todavía requiere validación de ejecución con IndexedDB real y Google Drive real. La sincronización por endpoint sigue bloqueada ante registros Blob.

Los archivos `js/app-core.js`, `js/basedatos-sync.js`, `js/croquis-mapa.js` y `js/anexos-exportacion` no son cargados por la página principal actual. No deben confundirse con los módulos activos ni modificarse como parte de esta migración sin una comprobación adicional de referencias.

### Datos binarios actuales

- Las fotografías se incorporan en `js/export.js` como `dataUrl` (vista optimizada) y `dataUrlOriginal` (original).
- Las capturas de cámara se procesan en cola para conservar el orden de toma; actualmente ambos resultados se convierten a Data URL.
- `js/db.js` guarda el arreglo completo de fotografías y `croquisFijadoDataUrl` dentro de cada registro de `informes`.
- `js/db.js` valida fotografías exigiendo Data URL de imagen.
- La firma de identidad `obtenerFirmaPericia` incluye huellas parciales derivadas de los Data URL.
- La apertura de pericias reconstruye el editor desde los campos Data URL y luego llama a `renderizarGaleria`.
- El croquis fijado se genera en `js/croquis.js` con `canvas.toDataURL('image/png')`.
- IndexedDB se abre en versión 3 y contiene `informes`, `eliminaciones` y el nuevo almacén `adjuntos` (con índices `periciaId` y `rol`). La actualización de esquema crea el almacén vacío: no migra, elimina ni reescribe pericias heredadas.

### Rutas que deben seguir funcionando

1. Guardado y autoguardado local.
2. Apertura de una pericia guardada y representación de fotos/croquis.
3. Actualización de una foto (epígrafe, sector, vehículo asociado) y eliminación de fotos.
4. Eliminación de una pericia y sus adjuntos, conservando la marca de eliminación.
5. Exportación individual JSON y estructura local de carpetas.
6. Respaldo móvil JSON e importación/restauración, con sellos de integridad y tombstones.
7. Sincronización por endpoint, incluida la fusión concurrente y los conflictos de identidad.
8. Respaldo integral y sincronización con Google Drive, incluidos manifiestos, originales, vistas, croquis y reconstrucción verificada.
9. Transferencia PC-móvil mediante WebRTC.
10. Exportación Word/MHTML e impresión PDF, que actualmente consumen Data URL desde la memoria de la interfaz.

## Implementación existente y diseño objetivo

### Separación entre persistencia y presentación

- IndexedDB es y seguirá siendo la fuente principal local.
- El object store `adjuntos` contendrá los binarios Blob cuando se habilite la migración.
- Los registros de `informes` conservarán metadatos y referencias estables, no cadenas Base64 de imágenes.
- La interfaz podrá seguir recibiendo Data URL hidratados en memoria mientras los módulos de impresión y exportación dependan de ellos. La hidratación será una capa de compatibilidad, no el formato persistido.
- Google Drive seguirá siendo opcional. No será requisito para crear, editar, guardar o abrir una pericia.

### Esquema de adjunto

Cada adjunto deberá registrar, como mínimo:

- clave estable y única;
- identificador de pericia;
- identificador de foto cuando corresponda;
- rol: `foto-preview`, `foto-original`, `croquis-fijado` o `fondo-plano`;
- Blob;
- tipo MIME y tamaño;
- SHA-256;
- fecha de actualización.

Las claves deberán evitar colisiones entre pericias, fotos y roles. Los registros conservarán los metadatos de las fotos y referencias explícitas a cada rol binario.

### Transacciones e integridad

- La conversión Data URL → Blob debe completarse antes de abrir una transacción IndexedDB, para no dejar transacciones inactivas durante operaciones asíncronas.
- La escritura del registro y de sus adjuntos debe confirmarse en una única transacción `readwrite` que abarque `informes` y `adjuntos`.
- La sustitución de una pericia debe actualizar referencias y adjuntos de forma atómica.
- La eliminación de una pericia debe borrar sus adjuntos en la misma transacción que registra el tombstone y elimina el informe.
- Las referencias ausentes, Blob truncados, MIME inesperados, tamaños incoherentes o hashes inválidos deben detener la operación. Nunca se aceptará silenciosamente un registro como completo.
- La limpieza de adjuntos huérfanos será una tarea separada, conservadora y verificable; nunca borrará archivos si no se ha probado que ninguna pericia los referencia.

## Migración reversible y fases pendientes

1. **Completado:** incrementar IndexedDB a versión 3 y crear el almacén e índices sin alterar los registros existentes durante `onupgradeneeded`.
2. **Completado como infraestructura:** implementar conversión Data URL → Blob, referencias, cálculo SHA-256, escritura atómica, hidratación validada y borrado de adjuntos.
3. **Completada parcialmente la compatibilidad:** apertura local, exportación individual, respaldo móvil, respaldo integral Drive y envío WebRTC hidratan los registros Blob antes de consumirlos; el borrado local elimina adjuntos junto con informe y tombstone en la misma transacción; importaciones/restauraciones eliminan adjuntos antiguos cuando sustituyen una pericia por su versión Data URL o cuando aplican un tombstone. Los registros entrantes aún se importan en formato Data URL.
4. **Completado:** integrar el guardado local con comprobación de COP y reemplazo de adjuntos en una única transacción; mantener Data URL solo en memoria para los consumidores existentes.
5. **Completado parcialmente:** el borrado local y la limpieza de adjuntos al reemplazar/eliminar durante importación comparten transacción. Los respaldos y transferencias hidratan antes de exportar. **Pendiente:** convertir importaciones entrantes a Blob y completar pruebas Word/MHTML e impresión PDF. La fusión Drive se adaptó en desarrollo para preservar claves y adjuntos mediante preparación previa y transacción conjunta; falta validación real en navegador/Drive. La suite simula el commit atómico, rechazo por duplicado y rollback ante fallo de escritura; todavía falta una prueba con IndexedDB real y dispositivos.
6. **Pendiente:** migrar registros heredados de forma incremental e idempotente, una pericia por transacción, verificando tamaño y SHA-256 antes de retirar Data URL.
7. **Pendiente:** adaptar o retirar con seguridad el endpoint de sincronización heredado; hoy está protegido con bloqueo explícito para registros Blob. La sincronización Drive ordinaria ya no utiliza ese bloqueo.
8. **Pendiente:** probar recuperación ante interrupciones, errores de cuota y rollback sin pérdida en IndexedDB real y dispositivos físicos.

## Integraciones que requieren hidratación o persistencia coordinada

- `js/db.js`: `guardarEnBD`, `cargarDesdeBD`, `eliminarDeBD`, `exportarPericiaIndividual`, `compartirBackupMovil`, `importarBackupJSON`, sincronización por endpoint y exportación de carpetas.
- `js/nube-drive.js`: instantánea local, archivado de adjuntos, creación de registros compactos, hidratación remota y escritura final de fusiones.
- `js/dispositivos.js`: lectura de registros antes de sellar y enviar transferencia.
- `js/export.js`: captura de originales/vistas y consumidores de Data URL para galería, Word/MHTML e impresión.
- `js/croquis.js`: captura del croquis fijado y su persistencia.

Las operaciones de sincronización/importación que generan copias de conflicto deben reubicar también las claves de adjuntos al nuevo identificador de pericia. No se pueden copiar referencias de la pericia de origen sin comprobar su propiedad.

## Pruebas obligatorias antes de activar la migración

- Migración de registros heredados con varias fotos, original, vista y croquis.
- Reanudación después de una interrupción y repetición idempotente.
- Fallo de hash/tamaño/referencia: rollback completo y conservación del registro previo.
- Guardado y reapertura local después de recargar.
- Edición de metadatos de foto sin perder el original.
- Eliminación de foto y pericia sin adjuntos huérfanos.
- Exportación individual, respaldo móvil, restauración y compatibilidad con respaldos históricos.
- Round-trip Drive de originales, vistas y croquis, con verificación SHA-256.
- Transferencia PC ↔ móvil y conflictos de identidad/COP.
- Sincronización concurrente y protección de tombstones.
- Exportación Word/MHTML e impresión PDF desde registros hidratados.
- Cuota local y errores `QuotaExceededError`: el registro anterior debe permanecer íntegro.

## Límites operativos

- No se modificará `main`, la rama de respaldo ni GitHub Pages de producción.
- No se reorganizará ni eliminará contenido de Google Drive real.
- No se desplegarán reglas ni se modificarán proyectos Firebase reales.
- La aprobación de pruebas contractuales no equivale a una prueba física en teléfono, PC, Drive o Firebase.
