# Portal de identidad para clientes

Estado: portal de cuentas e interfaz de inicio integrados en la rama de evolución; Firebase todavía no está configurado ni habilitado para pruebas conectadas o producción.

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
2. Copiar la configuración WEB pública de esa aplicación (apiKey, authDomain, projectId y appId) en `js/firebase-config.js`. Esa es la única fuente de configuración compartida por `clientes.html` y la aplicación principal. No incorporar claves privadas, credenciales de servicio ni contraseñas.
3. En Authentication, mantener habilitado el proveedor Correo electrónico/Contraseña y agregar el dominio GitHub Pages a los dominios autorizados.
4. Para el acceso por nombre de usuario, registrar la aplicación web en Firebase App Check con reCAPTCHA v3 e incorporar la site key pública en `recaptchaSiteKey` de `js/firebase-config.js`.
5. Configurar el parámetro `FIREBASE_WEB_API_KEY` al desplegar la función `loginWithUsername`. Es la API key WEB pública del proyecto, no una clave privada. El backend no la devuelve al navegador ni devuelve el correo asociado al nombre de usuario.
6. El despliegue de Cloud Functions requiere un proyecto con plan Blaze. No habilitar facturación ni desplegar la función sin autorización expresa del titular.
7. Verificar que Firestore conserva las reglas revisadas en `firebase/firestore.rules`. No publicar reglas hasta completar la revisión integral y autorizar expresamente el paso a pruebas conectadas.
8. Para el primer administrador, registrar y verificar la cuenta y completar su perfil; obtener el UID directamente desde Authentication > Users; recién entonces crear manualmente `/roles/{UID}` con `{ role: 'admin', active: true }`. Si el perfil sigue en `pending`, cambiar `/users/{UID}.status` a `approved` desde la consola como parte del aprovisionamiento inicial. Nunca inferir ni adivinar ese UID.

## Limitaciones deliberadas

- El formulario ya acepta correo electrónico o nombre de usuario. El acceso por correo utiliza Firebase Authentication; el acceso por nombre de usuario llama a `functions/loginWithUsername`, protegida por Firebase App Check. El backend resuelve el nombre de forma privada, valida contraseña y correo verificado contra Firebase Authentication, comprueba estado `approved` y devuelve únicamente un custom token, nunca el correo asociado. Este flujo requiere desplegar la Cloud Function y configurar App Check.
- El archivo `js/firebase-config.js` aún contiene valores `COMPLETAR_`. Hasta incorporar la configuración WEB correcta y autorizar el entorno Firebase, no se pueden registrar ni aprobar cuentas reales.
- No existe todavía una cuenta administradora efectiva en Firebase por el solo hecho de ser titular del proyecto o repositorio. El rol debe aprovisionarse por un procedimiento administrativo fuera del cliente.
- **La Cloud Function de acceso por usuario está preparada en `functions/index.js`, pero no fue desplegada.** Su despliegue requiere habilitar el plan Blaze/facturación de Firebase y configurar App Check. No se activó facturación ni se desplegó ningún servicio. El ingreso por correo sigue siendo la alternativa disponible cuando Firebase esté configurado.
- La UI administrativa no sustituye controles de servidor. Las reglas de Firestore siguen siendo la autoridad de permisos.
- La interfaz de inicio ya está integrada a `index.html`: verifica la sesión, el correo, el estado de aprobación y la configuración profesional. Cada cuenta puede configurar membrete, destinatario, identificación y firma. La cuenta cliente permanece bloqueada antes del espacio de trabajo hasta implementar el aislamiento local por UID, porque la base IndexedDB actual conserva un nombre fijo y no debe compartirse entre usuarios.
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
