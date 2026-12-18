# Arquitectura multiusuario, almacenamiento y rendimiento de AutoPeritIA

## Objetivo

AutoPeritIA funciona como una plataforma administrada por una cuenta principal. Cada profesional tiene una cuenta, un espacio de trabajo privado y una configuración institucional propia. El administrador controla el alta, aprobación, suspensión, revocación y vencimiento del acceso.

El diseño debe seguir siendo offline-first: una caída de Internet no puede borrar ni impedir el guardado local de una pericia ya iniciada.

## 1. Identidad, autorización y licencias gratuitas

- Firebase Authentication identifica al usuario y verifica su correo.
- La colección `users/{uid}` conserva el estado administrativo: pendiente, aprobado, suspendido o rechazado.
- La colección `roles/{uid}` identifica al administrador. El rol no puede ser creado ni modificado por un cliente.
- `accountPlans/{uid}` conserva el plan gratuito, fecha de inicio, fecha de vencimiento, duración y administrador que lo autorizó.
- El panel administrativo permite otorgar 7, 15, 30, 90, 180 o 365 días y revocar el acceso.
- `accountPlanAudit/{uid}/events/{eventId}` registra las concesiones y revocaciones.
- Las reglas de Firestore verifican el estado aprobado y que el vencimiento sea posterior a `request.time`. No alcanza con ocultar botones en el navegador.
- La interfaz escucha cambios de estado y vencimiento. Si el administrador suspende o revoca una cuenta, se cierra el espacio de trabajo cuando llega la actualización.
- Para trabajo offline se conserva la última autorización verificada en el dispositivo, con su vencimiento local. La revocación remota se hace efectiva al reconectar; ningún sistema puede recibir una revocación instantánea mientras el equipo permanece desconectado.

## 2. Aislamiento local por usuario

- La cuenta administradora conserva la base IndexedDB histórica `PericiasVialesCABA_DB`; no se migra ni se sobrescribe su contenido.
- Cada cliente utiliza una base distinta: `PericiasVialesCABA_DB_usuario_{uid}`.
- Las preferencias de plantillas, IA, sincronización y dispositivo se guardan con prefijo por UID.
- La apertura de IndexedDB espera a que identidad y autorización estén verificadas. La interfaz no habilita el editor antes de que la base individual esté lista.
- Cerrar sesión cierra la conexión IndexedDB activa. Una cuenta distinta no reutiliza la base local de la anterior.
- La separación por UID evita cruces accidentales entre cuentas en el mismo navegador. No equivale a cifrado de disco: para equipos compartidos debe cerrarse sesión y protegerse el perfil del sistema operativo. El cifrado local de expedientes queda como una etapa posterior.

## 3. Distribución recomendada de servicios

| Componente | Responsabilidad | Uso recomendado |
|---|---|---|
| Firebase Authentication | Inicio de sesión, correo verificado | Identidad |
| Cloud Firestore | Perfil, permisos, licencias, cuotas y metadatos mínimos | Sin fotografías ni documentos binarios |
| IndexedDB del navegador | Trabajo offline y expedientes en curso | Una base por UID |
| Cloudflare R2 (etapa siguiente) | Originales fotográficos, croquis y archivos grandes | Bucket privado y rutas por UID |
| Cloudflare Worker (etapa siguiente) | Emitir URLs firmadas y validar UID/permisos | No transportar los archivos por el Worker |
| Google Drive | Respaldo adicional elegido por cada profesional | No debe ser requisito para trabajar |

### Por qué separar archivos grandes

Firestore tiene cuota gratuita inicial, pero no es un depósito de fotografías. En el plan Spark, la documentación informa 1 GiB de almacenamiento, 50.000 lecturas y 20.000 escrituras diarias, además de límites de transferencia. Al exceder una cuota gratuita, el producto puede quedar interrumpido hasta el siguiente ciclo. Por eso se reserva Firestore para metadatos, permisos y estados pequeños.

Cloudflare R2 ofrece una cuota mensual Standard de 10 GB-mes, un millón de operaciones Clase A y diez millones Clase B; la transferencia de salida no tiene cargo. El almacenamiento que supere la cuota se factura por consumo. No es almacenamiento ilimitado gratuito.

La opción técnica propuesta es un bucket privado R2. El navegador solicita al Worker una URL prefirmada, y luego sube o descarga directamente contra R2. El Worker no debe recibir el cuerpo de la fotografía. La clave de objeto se construye en el servidor a partir del UID autenticado y del identificador de la pericia; nunca se acepta un UID arbitrario enviado por el cliente.

El Worker gratuito tiene un límite publicado de 100.000 solicitudes por día y 10 ms de CPU por invocación. Es suficiente para firmar solicitudes pequeñas en una instalación inicial, pero hay que medir el volumen real.

## 4. Reducción de memoria y transferencias

### Cambios incorporados en esta rama

- La apertura normal de una pericia recupera la vista fotográfica optimizada, pero no convierte cada original a DataURL.
- La referencia del original permanece en IndexedDB y se conserva durante el autoguardado; no se elimina al guardar una edición.
- Los originales se recuperan bajo demanda para exportación individual o respaldo integral. En la sincronización automática se recuperan como Blob individual, sin DataURL.
- La hidratación masiva lee y libera adjuntos por pericia, no todos los Blob de la base a la vez.
- El caché en memoria se limita a vistas optimizadas pequeñas; no retiene originales fotográficos.
- La sincronización Drive parte de registros locales compactos. Las vistas optimizadas se hidratan por pericia; los originales permanecen como Blob en IndexedDB y se leen, verifican y suben de a una fotografía. No se convierten todos los originales a DataURL.
- Los documentos Drive nuevos usan una huella documental v2 que incorpora el SHA-256 de cada original y verifica por separado el manifiesto. Los respaldos históricos con huella v1 siguen siendo compatibles.
- Las cargas nuevas y actualizaciones de Drive usan sesiones reanudables en bloques de 5 MB; ante cortes se consulta el rango confirmado y se continúa desde el siguiente byte, con renovación del token OAuth si vence.
- El respaldo integral JSON manual estima antes el peso de adjuntos y datos fotográficos históricos; si supera 48 MB, se detiene preventivamente para evitar un OOM. La sincronización automática por pericia y la exportación individual siguen disponibles.
- Los cambios de preferencias locales quedan aislados por usuario.
- El editor espera la apertura de la base de datos individual antes de habilitarse.

### Próximas optimizaciones

1. Persistir la cola de cargas reanudables entre sesiones, con reintentos por archivo y estado individual.
2. Evitar volver a calcular huellas de documentos ya confirmados cuando no cambió su metadata local.
3. Mantener miniaturas locales y descargar originales solo al exportar o inspeccionar.
4. Usar Web Worker para hash y preparación de imágenes cuando la compatibilidad del navegador lo permita.
5. Mostrar mediciones de bytes, duración, errores y heap cuando el navegador exponga `performance.memory`; la aplicación no depende de esa API para funcionar.
6. Incorporar límites administrativos de almacenamiento por cuenta y alertas de consumo.
7. Añadir cifrado local de expedientes y política de cierre de sesión para dispositivos compartidos.

## 5. Reglas de seguridad y preservación

- Ningún usuario cliente puede leer o escribir el tenant de otro UID.
- Ningún usuario puede extender su licencia, cambiar su estado o concederse el rol administrador.
- La suspensión administrativa bloquea las operaciones protegidas en Firestore aunque el usuario conserve una sesión abierta.
- La expiración se valida en reglas del servidor y en la interfaz.
- No se borran carpetas, fotografías ni respaldos históricos de Google Drive durante la migración.
- Los originales se conservan con SHA-256; una sincronización fallida no debe publicar una referencia como confirmada.
- La base administradora histórica se mantiene intacta y separada de las bases cliente.

## 6. Límites de la implementación actual

- La configuración WEB de Firebase sigue pendiente de completar en `js/firebase-config.js`; sin esos valores no se puede realizar una prueba real de registro, aprobación, vencimiento o revocación.
- La etapa R2 requiere crear el bucket privado y configurar secretos del Worker fuera del repositorio. No se deben subir secretos al código público.
- Las pruebas automáticas de reglas y contratos no sustituyen una prueba real en Android y PC con dos cuentas, dos dispositivos y desconexión de red.
- La cuota gratuita de proveedores puede cambiar; debe revisarse antes de habilitar el servicio a más usuarios.

## Referencias oficiales

- Firebase Spark y cuotas: https://firebase.google.com/docs/projects/billing/firebase-pricing-plans
- Cuotas y precios de Firestore: https://firebase.google.com/docs/firestore/pricing
- Persistencia offline de Firestore Web: https://firebase.google.com/docs/firestore/manage-data/enable-offline
- Precios de Cloudflare R2: https://developers.cloudflare.com/r2/pricing/
- Límites de Cloudflare Workers: https://developers.cloudflare.com/workers/platform/limits/
- Cargas reanudables de Google Drive: https://developers.google.com/workspace/drive/api/guides/manage-uploads
