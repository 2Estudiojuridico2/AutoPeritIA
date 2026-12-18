# Arquitectura de identidad, separación de datos y modelo comercial

Estado: decisión de arquitectura aprobada para implementación por etapas.
Rama de trabajo: `evolucion-integral-multiusuario`.
Base: `f94fd5c23d817beecddd7d97fff996a31a6d479e`.

## 1. Principios no negociables

1. La cuenta del titular/administrador y sus pericias no deben generar cargos de infraestructura por el consumo de clientes.
2. Los datos profesionales y los datos comerciales deben permanecer separados.
3. Ningún usuario cliente puede leer, modificar, exportar ni enumerar datos de otro cliente.
4. El rol de administrador nunca se asigna desde el navegador ni mediante un formulario público.
5. Las contraseñas no se almacenan en Firestore ni son visibles para el administrador.
6. Los archivos originales, fotografías, croquis y documentos no se migran ni eliminan por incorporar multiusuario.
7. No se activa facturación ni se cambia de plan automáticamente.
8. Toda sincronización debe tolerar desconexiones, cuotas agotadas y reintentos sin pérdida de datos.

## 2. Separación de infraestructura

### Entorno privado del administrador

- Mantener la instancia actual de AutoPeritIA y su base local IndexedDB.
- Mantener Google Drive actual como respaldo del administrador.
- No mover ni duplicar masivamente las pericias existentes.
- No asociar el entorno privado a una cuenta de facturación para habilitar servicios de clientes.
- La identidad del administrador se configurará mediante un procedimiento de bootstrap controlado.

### Entorno de clientes

- Proyecto y configuración de autenticación/datos independientes del entorno privado.
- Cada cuenta tendrá un identificador interno inmutable (UID), no el DNI, LP ni nickname.
- El perfil de identificación (nombre y apellido; DNI/LP/Nick cuando corresponda) se limitará a los datos necesarios para la administración.
- Firestore almacenará perfiles mínimos, roles, permisos, planes, cuotas y metadatos; no fotografías ni documentos pesados.
- Cada cliente conectará su propia cuenta de almacenamiento/Drive o utilizará un almacenamiento contratado que tenga aislamiento verificable.
- No se utilizará Firebase Cloud Storage bajo Spark, porque requiere Blaze.
- Las reglas de Firestore serán la autoridad de acceso a los datos; ocultar botones en JavaScript no se considera seguridad.

## 3. Identidad y autorización

- Firebase Authentication con correo y contraseña para clientes, sujeto a las cuotas vigentes del plan gratuito.
- Verificación de correo y recuperación de contraseña mediante el flujo administrado por Firebase Auth.
- El administrador nunca podrá consultar contraseñas ni hashes.
- Los registros nuevos quedarán en estado `pending`; no podrán acceder a recursos de trabajo hasta la aprobación.
- Los roles se guardarán en documentos protegidos, por ejemplo `/roles/{uid}`.
- El primer documento de administrador se creará manualmente desde la consola del proyecto de clientes, después de verificar el UID real del titular. Las reglas impedirán que un usuario cree o modifique su propio rol.
- No se dependerá de Cloud Functions ni de Firebase Admin SDK en el navegador.
- Los cambios de rol, suspensión y permisos tendrán trazabilidad.


### 3.1 Nombre de usuario y doble vía de identificación

- Cada cuenta tendrá un nombre de usuario obligatorio, elegido por la persona y único en toda la plataforma.
- El correo electrónico también será obligatorio, verificado y quedará asociado a la cuenta.
- El inicio de sesión inicial se realiza con correo electrónico verificado y contraseña. El nombre de usuario sigue siendo obligatorio, único y visible como identificador habitual dentro de la plataforma.
- DNI, LP o Nick serán datos adicionales opcionales y no reemplazarán al nombre de usuario.
- La contraseña olvidada se recuperará exclusivamente mediante el flujo seguro asociado al correo verificado; el administrador no podrá verla ni recuperarla en texto claro.
- La colección de reservas de nombres de usuario será privada: no permitirá lecturas, listados ni consultas desde clientes. El alta reservará el nombre y creará el perfil en una operación atómica.
- No se devolverá el correo asociado a un nombre de usuario a la aplicación cliente como mecanismo de resolución. La resolución del nombre se realizará en un servicio de confianza, con respuestas genéricas, limitación de intentos, protección contra automatización y sin registrar contraseñas ni tokens.
- Firebase Authentication admite directamente correo y contraseña, no nombre de usuario y contraseña. El ingreso por nombre queda diferido: exige un servicio confiable que valide la contraseña y emita un custom token. No se habilitará un servicio de ese tipo si obliga a pasar a Blaze o expone una clave de cuenta de servicio sin un diseño de seguridad revisado.
- La etapa gratuita evita Cloud Functions y facturación: el usuario ingresa con su correo verificado. Si en el futuro se requiere inicio por nombre, se evaluará un gateway seguro separado, con gestión de claves de firma de mínimo privilegio y costos comprobados.
- No se prometerá ingreso por nombre de usuario hasta que el flujo completo esté implementado y probado contra enumeración de cuentas, abuso de intentos y recuperación de credenciales.

## 4. Aislamiento de archivos

- La cuenta Drive del administrador conserva su carpeta y estructura actuales.
- Los clientes no reciben tokens OAuth del administrador.
- La opción preferida para una primera etapa sin almacenamiento central pago es que cada cliente conecte su propia cuenta Drive y que AutoPeritIA trabaje únicamente con el espacio que ese usuario autorice.
- Los metadatos de propiedad deberán incluir UID y validarse antes de cada operación.
- No se copiarán archivos entre espacios por coincidencia de nombre, tamaño o fecha.
- Una ampliación comercial podrá ofrecer almacenamiento administrado, pero será un producto separado, con presupuesto, cuotas, límites y facturación explícitos.

## 5. Planes y monetización

- Plan administrador privado: sin cargo de infraestructura atribuible a clientes; conserva su almacenamiento actual.
- Plan cliente inicial: límites explícitos de cuentas, espacio, transferencia y funciones, sujetos a cuotas reales del proveedor.
- Plan cliente ampliado: se habilitará únicamente cuando exista un proveedor y un esquema de costos comprobados.
- Los límites se medirán y advertirán antes de bloquear operaciones; nunca se borrarán datos por exceder una cuota.
- No activar billing automáticamente ni permitir que un cliente pueda trasladar consumos a la cuenta del administrador.

## 6. Línea comercial y ética profesional

- Módulo comercial separado de la interfaz y de los datos periciales.
- Posibles ingresos: suscripciones, alianzas, referidos y programas de afiliados oficiales.
- Cada enlace patrocinado o que genere comisión deberá identificarse claramente.
- No se incorporarán anuncios dentro de informes, conclusiones, croquis ni documentos técnicos.
- La recomendación de proveedores no podrá alterar ni condicionar conclusiones periciales.
- Las comisiones y conversiones se registrarán en un área comercial independiente.

## 7. Orden de implementación

1. Confirmar configuración y respaldo de la rama de trabajo.
2. Preparar el proyecto de identidad/datos de clientes, reglas de seguridad y documentación de bootstrap.
3. Implementar registro, verificación de correo, aprobación administrativa, recuperación y cierre de sesión.
4. Implementar panel administrativo de cuentas, permisos, estados y actividad.
5. Implementar el aislamiento de metadatos y el vínculo con Drive individual del cliente.
6. Incorporar planes, límites y métricas de consumo.
7. Incorporar suscripciones/pagos y alianzas comerciales solo después de verificar proveedores, costos, condiciones y obligaciones legales.
8. Ejecutar una prueba integral con cuentas de prueba distintas antes de habilitar usuarios reales.

## 8. Condiciones para pasar a producción

- Reglas de seguridad probadas con usuarios distintos y sin sesión.
- Verificación de que un cliente no puede leer ni alterar datos ajenos manipulando solicitudes.
- Bootstrap del administrador probado y bloqueado para usuarios comunes.
- Recuperación de cuenta probada.
- Exportación e importación individual probadas sin alterar la base original.
- Pruebas de desconexión, cuotas y reintentos.
- Copia de recuperación verificada.
- Ningún cambio de producción ni despliegue hasta completar la configuración externa y las pruebas.

## 9. Pendientes externos

Para activar autenticación real se necesitarán los identificadores públicos de configuración web del proyecto Firebase de clientes (no contraseñas ni claves privadas), configurar dominios autorizados y crear manualmente el primer rol administrador. Antes de elegir proveedor de almacenamiento pago o pasarela, se revisarán sus condiciones y costos vigentes para Argentina.

Este documento no declara implementada la autenticación ni el aislamiento: fija el diseño que debe cumplirse antes de habilitar multiusuario.


## 10. Modelo de permisos administrativos por etapas

### Estado implementado y comprobado

- El único privilegio global implementado es `admin`, representado por `/roles/{uid}` con `role: "admin"` y `active: true`.
- Un administrador activo puede gestionar perfiles, bitácora, planes y metadatos de tenants según las reglas vigentes.
- Un administrador inactivo no conserva privilegios por el solo hecho de que exista su documento de rol.
- Los clientes no pueden crear ni modificar documentos de roles propios o ajenos.
- La administración de estados de cuenta exige una actualización atómica del perfil, el resumen de auditoría y el evento inmutable.
- El acceso de cada cliente a su tenant requiere simultáneamente UID coincidente, correo verificado y perfil aprobado.

### Decisión de diseño antes de delegar funciones

No se crearán roles genéricos como `moderator`, `support` o `operator` hasta definir una matriz explícita de capacidades y alcance. La futura autorización deberá distinguir, como mínimo:

1. **Identidad:** alta, verificación, recuperación y consulta mínima de perfil.
2. **Estado de cuenta:** aprobar, rechazar, suspender y reactivar, siempre con auditoría.
3. **Soporte:** consultar metadatos técnicos estrictamente necesarios, sin acceder al contenido profesional.
4. **Planes y cuotas:** asignar un plan y consultar métricas; no alterar registros de consumo sin trazabilidad.
5. **Datos profesionales:** acceso excepcional, justificado, limitado por tenant y registrado; no debe derivarse automáticamente de un permiso de soporte.
6. **Configuración comercial:** administrar catálogo y condiciones comerciales, sin acceso a expedientes ni fotografías.

Toda futura delegación deberá cumplir estas condiciones:

- Permisos denegados por defecto y concedidos por capacidad concreta, no por el nombre visible del rol.
- Alcance explícito: global o limitado a uno o varios UID de tenant.
- Ningún permiso de cliente puede otorgarse a sí mismo; solo el administrador raíz puede delegarlo.
- Separación entre administrar una cuenta y leer su contenido profesional.
- Caducidad opcional/obligatoria según el tipo de delegación, revocación inmediata y registro inmutable de concesión, modificación y revocación.
- Pruebas negativas para cada combinación de rol, capacidad, tenant y estado.
- No implementar permisos solo ocultando botones en el portal: las reglas o un servicio confiable deben hacer cumplir cada operación.

Hasta completar ese diseño, se mantiene el modelo actual de un único administrador raíz. No se amplían privilegios ni se crean roles ficticios.

## 11. Cuotas: medición, advertencia y enforcement

### Lo que puede hacerse bajo el entorno actual

- Mantener los planes como metadatos administrados exclusivamente por el administrador.
- Mostrar al titular la descripción de su plan y las cuotas publicadas.
- Medir localmente el tamaño de archivos antes de una operación y presentar advertencias preventivas.
- Consultar, cuando el proveedor lo permita, el uso real de Drive del propio titular.
- Registrar métricas informativas identificadas por UID, fecha, proveedor y tipo de recurso, sin incluir contenido de pericias ni credenciales.
- Mantener la operación recuperable ante desconexiones y falta de espacio; nunca borrar ni sobrescribir automáticamente archivos originales.

### Lo que no debe presentarse como seguridad

- Un contador calculado únicamente en JavaScript no impide que un cliente manipule solicitudes.
- Un documento de cuota que el cliente pueda modificar no es una fuente confiable.
- Las reglas actuales de Firestore autorizan el aislamiento de documentos, pero no implementan un sistema confiable de contabilización de bytes, transferencia o almacenamiento externo.
- Las cuotas propias de Google Drive y las cuotas de Firebase son límites distintos; no deben sumarse ni confundirse.

### Requisito para aplicar límites duros

El enforcement requiere un componente confiable que valide cada operación, reserve/actualice consumo de forma atómica y auditable, controle concurrencia, reintentos y eliminación, y no confíe en cifras enviadas por el navegador. Para archivos, también debe verificar el proveedor y la propiedad del objeto.

Mientras no exista ese componente y un presupuesto aprobado:

- No se fijan cifras comerciales ni se anuncia almacenamiento administrado.
- No se bloquea ni elimina información por un supuesto exceso calculado en cliente.
- No se habilita Firebase Storage, Cloud Functions, Cloud Run ni facturación Blaze.
- El primer modelo viable sigue siendo almacenamiento del propio cliente, sujeto a las condiciones y cuotas de su proveedor.
- La medición del portal será informativa hasta que el enforcement confiable esté implementado y probado.

## 12. Puerta de salida para el siguiente bloque

Antes de implementar roles delegados o cuotas efectivas deberán existir:

- Matriz aprobada de capacidades, alcance y separación de funciones.
- Esquema de documentos y reglas que impidan autoasignación y escalamiento horizontal/vertical.
- Servicio de confianza compatible con el presupuesto y el modelo de facturación aprobado.
- Esquema de métricas con fuente verificable, periodo, unidad, tolerancia y política de retención.
- Pruebas de concurrencia, reintentos, manipulación de cliente, acceso cruzado y recuperación.
- Procedimiento de advertencia y apelación sin pérdida de datos.

Hasta entonces, la implementación segura es mantener el aislamiento por UID y el rol raíz único, sin simular controles que todavía no existen.

## 13. Inicio de sesión y configuración profesional individual

### Implementación en la rama de evolución

- La aplicación principal presenta una pantalla de acceso antes de mostrar el espacio de trabajo.
- La autenticación utiliza el mismo proyecto Firebase y la misma sesión persistente del portal de cuentas.
- El perfil de cuenta debe existir, el correo debe estar verificado y la cuenta cliente debe estar aprobada.
- El primer ingreso presenta un asistente de configuración profesional individual.
- La configuración se guarda en `/tenants/{uid}/settings/professionalProfile`, protegida por las reglas de Firestore.
- Los campos configurables incluyen nombre, jerarquía/cargo, legajo o matrícula, título, especialidad, sección/área, división, organismo superior, institución, destinatario habitual, membrete y bloque de firma.
- El informe conserva la estructura, tipografía, márgenes, jerarquía de títulos y composición de AutoPeritIA. Solo se sustituyen los datos profesionales configurados para la cuenta.
- El encabezado administrativo, el destinatario, la identificación del actuante y el bloque de firma consultan el perfil activo.
- Cada pericia nueva conserva una instantánea de identidad, membrete y firma al momento del primer guardado. La exportación posterior utiliza esa instantánea, aunque el usuario actualice su perfil para futuras actuaciones.\n- Los registros históricos anteriores a esta función no contienen una instantánea de firma; al abrirlos se utiliza el perfil vigente como compatibilidad, sin afirmar que pueda reconstruirse una firma histórica que nunca fue almacenada.

### Aislamiento local incorporado en la rama

- La cuenta administradora conserva la base histórica `PericiasVialesCABA_DB`, sin migración ni sobrescritura.
- Cada cliente abre `PericiasVialesCABA_DB_usuario_{uid}`.
- Las preferencias de IA, plantillas y sincronización usan claves locales con prefijo por UID.
- La apertura de la base espera a que la identidad y la autorización estén verificadas; la interfaz permanece bloqueada hasta recibir el evento de base lista.
- El cierre de sesión cierra la conexión IndexedDB activa.

La implementación ya no depende de una base común para todos los usuarios. Sin embargo, no se habilita producción ni se declara completada la prueba de aislamiento hasta configurar Firebase y verificar dos cuentas reales en Android y PC, incluyendo guardado, exportación, restauración, sincronización y desconexión.
