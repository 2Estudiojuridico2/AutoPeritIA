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
- El acceso admitirá nombre de usuario o correo electrónico, junto con la misma contraseña. Así, olvidar uno de los identificadores no deja a la persona sin una segunda vía de acceso.
- DNI, LP o Nick serán datos adicionales opcionales y no reemplazarán al nombre de usuario.
- La contraseña olvidada se recuperará exclusivamente mediante el flujo seguro asociado al correo verificado; el administrador no podrá verla ni recuperarla en texto claro.
- La colección de reservas de nombres de usuario será privada: no permitirá lecturas, listados ni consultas desde clientes. El alta reservará el nombre y creará el perfil en una operación atómica.
- No se devolverá el correo asociado a un nombre de usuario a la aplicación cliente como mecanismo de resolución. La resolución del nombre se realizará en un servicio de confianza, con respuestas genéricas, limitación de intentos, protección contra automatización y sin registrar contraseñas ni tokens.
- Firebase Authentication admite directamente correo y contraseña, no nombre de usuario y contraseña. Por ello, el acceso por nombre requiere un componente de servidor que resuelva la identidad y complete la autenticación sin exponer el correo.
- Antes de seleccionar ese componente se compararán alternativas y costos vigentes. Cloud Functions/servicios administrados que requieran Blaze no se habilitarán sin autorización expresa y sin definir cómo se financian con los planes de clientes.
- No se publicará el registro ni se prometerá acceso por nombre de usuario hasta que el flujo completo esté implementado y probado contra enumeración de cuentas, abuso de intentos y recuperación de credenciales.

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
