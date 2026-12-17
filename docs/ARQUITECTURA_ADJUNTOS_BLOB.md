# Arquitectura de adjuntos binarios locales (Blob)

## Estado

Auditoría de diseño completada sobre la rama `evolucion-integral-multiusuario`, commit base `4c176e6a9c8fbb450d3b2602fcf01428a7fc51df`.

**La migración todavía no está implementada.** Esta especificación no modifica registros, fotografías ni croquis existentes. Su propósito es evitar una migración parcial que deje adjuntos inaccesibles.

## Hallazgos de la implementación activa

La página principal `index.html` carga, en este orden, `js/core.js`, `js/croquis.js`, `js/export.js`, `js/db.js`, `js/dispositivos.js` y `js/nube-drive.js`.

Los archivos `js/app-core.js`, `js/basedatos-sync.js`, `js/croquis-mapa.js` y `js/anexos-exportacion` no son cargados por la página principal actual. No deben confundirse con los módulos activos ni modificarse como parte de esta migración sin una comprobación adicional de referencias.

### Datos binarios actuales

- Las fotografías se incorporan en `js/export.js` como `dataUrl` (vista optimizada) y `dataUrlOriginal` (original).
- Las capturas de cámara se procesan en cola para conservar el orden de toma; actualmente ambos resultados se convierten a Data URL.
- `js/db.js` guarda el arreglo completo de fotografías y `croquisFijadoDataUrl` dentro de cada registro de `informes`.
- `js/db.js` valida fotografías exigiendo Data URL de imagen.
- La firma de identidad `obtenerFirmaPericia` incluye huellas parciales derivadas de los Data URL.
- La apertura de pericias reconstruye el editor desde los campos Data URL y luego llama a `renderizarGaleria`.
- El croquis fijado se genera en `js/croquis.js` con `canvas.toDataURL('image/png')`.
- El almacenamiento IndexedDB activo se abre actualmente en versión 2 y contiene `informes` y `eliminaciones`.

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

## Diseño objetivo

### Separación entre persistencia y presentación

- IndexedDB será la fuente principal local.
- Un object store `adjuntos` contendrá los binarios Blob.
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

## Migración reversible

1. Incrementar la versión de IndexedDB y crear el object store e índices sin alterar los registros existentes durante `onupgradeneeded`.
2. Implementar funciones centrales de serialización, hidratación, validación, escritura y borrado.
3. Migrar registros heredados de forma incremental, una pericia por transacción: crear Blobs, verificar tamaño y SHA-256, escribir referencias y recién entonces retirar Data URL del registro.
4. Hacer la migración idempotente: si se interrumpe, debe poder reanudarse sin duplicar ni perder adjuntos.
5. Mantener lectura compatible con registros heredados mientras existan registros pendientes de migración.
6. Habilitar el nuevo formato de escritura solo cuando todas las rutas locales, importaciones, sincronizaciones y transferencias utilicen la capa central.
7. Mantener los originales intactos hasta que una exportación/restauración de prueba demuestre el round-trip completo.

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
