# Portal de identidad para clientes

Estado: interfaz y flujos de cuenta implementados en la rama de desarrollo; todavía no conectado a Firebase ni habilitado para producción.

Archivo: `clientes.html`
Rama: `evolucion-integral-multiusuario`

## Alcance implementado

- Alta de cuenta mediante Firebase Authentication (correo y contraseña).
- Envío de verificación de correo.
- Completar perfil después de verificar el correo.
- Reserva atómica del nombre de usuario junto con el perfil `pending`.
- Registro privado de nombres de usuario: el cliente no puede leer ni enumerar `/usernames`.
- Recuperación de contraseña mediante el flujo oficial de Firebase Auth.
- Estado de cuenta visible para el titular.
- Panel administrativo protegido por `/roles/{uid}` con `role: admin` y `active: true`.
- Acciones administrativas para aprobar, suspender, rechazar y devolver una cuenta a pendiente.
- Listado administrativo paginado: 100 cuentas por bloque, con carga sucesiva mediante cursor Firestore; filtros locales por nombre, usuario, correo, identificador, UID y estado.
- Bitácora administrativa paginada: 50 eventos por bloque, con filtros por UID de cuenta/administrador y estado final. Los eventos de cambio de estado se escriben junto con el perfil y el resumen de auditoría en un mismo batch; las entradas individuales son inmutables.
- Actividad de acceso por cuenta: últimos eventos de ingreso/cierre, clase general de dispositivo y familia de navegador; la consulta se realiza al abrir la ficha.
- Exportación CSV de cuentas y bitácora, con formato UTF-8/BOM y separador compatible con planillas regionales. La exportación respeta los filtros y comprende los registros cargados en memoria: para exportar más resultados hay que usar primero «Cargar más». Las celdas que podrían interpretarse como fórmulas (prefijos `=`, `+`, `-`, `@` o caracteres de control) se neutralizan antes de generar el archivo.
- No expone contraseñas ni hashes.
- El panel no sube fotografías, croquis ni documentos periciales.
- La paginación evita descargar todas las cuentas/eventos de una vez; los filtros operan sobre las páginas ya cargadas. La lista no se considera exhaustiva hasta recorrer todas las páginas.

## Cómo habilitar a una persona para una prueba controlada

1. La persona se registra en `clientes.html` con nombre, nombre de usuario, correo y contraseña.
2. Confirma el correo desde el enlace que envía Firebase Authentication.
3. Completa el perfil. La cuenta queda en estado `pending` y todavía no puede acceder a los datos de trabajo.
4. El administrador abre el panel **Administración de cuentas**, localiza a la persona por nombre, usuario o correo y pulsa **Aprobar**.
5. La decisión queda asentada en la bitácora administrativa. Si fuera necesario, el administrador puede suspenderla, rechazarla o devolverla a pendiente.

El panel ya incluye estas acciones, filtros por estado, ficha de usuario, actividad de acceso y bitácora. Para que aparezca, la cuenta del administrador debe tener previamente el documento `/roles/{UID}` con `role: admin` y `active: true`. Ningún usuario puede concederse ese rol desde el navegador.

## Configuración pendiente

1. En Firebase Console, abrir el proyecto **AutoPeritIA-Clientes** y registrar una aplicación web si todavía no existe.
2. Copiar la configuración WEB pública de esa aplicación (apiKey, authDomain, projectId y appId) en el objeto `firebaseConfig` de `clientes.html`. No incorporar claves privadas, credenciales de servicio ni contraseñas.
3. En Authentication, mantener habilitado el proveedor Correo electrónico/Contraseña y agregar el dominio GitHub Pages a los dominios autorizados.
4. Verificar que Firestore conserva las reglas revisadas en `firebase/firestore.rules`. No publicar reglas hasta completar la revisión integral y autorizar expresamente el paso a pruebas conectadas.
5. Para el primer administrador, registrar y verificar la cuenta; obtener el UID directamente desde Authentication > Users; recién entonces crear manualmente `/roles/{UID}` con `{ role: 'admin', active: true }`. Nunca inferir ni adivinar ese UID.

## Limitaciones deliberadas

- El ingreso actual funciona por correo electrónico y contraseña. El nombre de usuario ya se registra, se valida y se reserva de forma privada, pero todavía no se acepta como credencial de inicio de sesión. Para habilitarlo sin exponer el correo asociado se necesita un backend de autenticación confiable; no debe resolverse consultando `/usernames` desde el navegador.
- El archivo `clientes.html` aún contiene valores `COMPLETAR_` en `firebaseConfig`. Hasta incorporar la configuración WEB correcta y autorizar el entorno Firebase, no se pueden registrar ni aprobar cuentas reales.
- No existe todavía una cuenta administradora efectiva en Firebase por el solo hecho de ser titular del proyecto o repositorio. El rol debe aprovisionarse por un procedimiento administrativo fuera del cliente.
- El portal no activa Blaze ni utiliza Cloud Functions, Cloud Run, Cloud Storage o servicios con facturación.
- La UI administrativa no sustituye controles de servidor. Las reglas de Firestore siguen siendo la autoridad de permisos.
- La interfaz aún no está integrada a la aplicación pericial principal y no altera el entorno privado del administrador. La aprobación de una cuenta habilita su espacio de datos aislado; no comparte automáticamente las pericias locales del administrador ni habilita acceso a ellas.
- La cuenta creada permanece sin acceso a datos de trabajo hasta ser aprobada por el administrador.

## Pruebas requeridas antes de habilitarlo

- Registro con correo nuevo; verificación; creación atómica de perfil y reserva.
- Rechazo de nombre duplicado sin revelar a quién pertenece.
- Recuperación de contraseña.
- Usuario pendiente: no puede leer ni escribir registros de trabajo.
- Usuario aprobado: solo accede a su propio espacio.
- Usuario suspendido o rechazado: no accede a datos de trabajo.
- Cliente no puede consultar perfiles ajenos, listar nombres de usuario ni asignarse rol.
- Administrador activo puede listar y cambiar estados; cuenta no administradora no puede abrir el panel ni ejecutar esas operaciones.
- Verificar las operaciones contra el proyecto de clientes en un entorno de prueba autorizado antes de publicar.

## Seguridad y privacidad

- No guardar contraseñas ni tokens en Firestore, localStorage o logs.
- No devolver el correo asociado a un nombre de usuario.
- Mantener los archivos periciales fuera de este módulo y fuera de Firestore.
- No conectar ni migrar las pericias privadas del administrador al espacio de clientes.
