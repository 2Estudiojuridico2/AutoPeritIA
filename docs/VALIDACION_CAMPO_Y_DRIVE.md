# Validación de campo, dispositivos y Google Drive

## Alcance

Este documento registra las verificaciones que no pueden certificarse únicamente con Node.js, pruebas simuladas o el emulador de Firestore. Deben ejecutarse sobre una copia de prueba de la rama `evolucion-integral-multiusuario`, sin publicar a `main` ni modificar la instalación de producción.

**Regla de seguridad:** usar pericias ficticias, fotografías de prueba y perfiles de navegador separados. No utilizar expedientes reales para provocar fallos. No borrar, renombrar ni reorganizar respaldos históricos de Drive.

## Estado de las pruebas automatizadas

- Contratos y pruebas dinámicas de aplicación: **40/40 aprobadas** en el workflow del commit `040d9d2` (incluye guardado Blob atómico con simulación de rollback, caché de autoguardado, hidratación, exportación, transferencia y controles de sincronización).
- Reglas Firestore con emulador: **24/24 aprobadas** en el workflow del commit `7b8f01b`.
- Auditoría de dependencias: **0 vulnerabilidades** detectadas en el mismo workflow.
- Cobertura automatizada: integridad SHA-256, validación de cantidad de registros de estados Drive, caché por huella, hidratación de fotografías originales y croquis, conflictos, rollback, tombstones y recepción WebRTC.
- La transferencia WebRTC incluye una prueba de carrera de drenaje del búfer; la restauración documental verifica manifiesto, tamaño y huella de cada anexo.
- La capa Blob ya guarda localmente nuevas pericias y las que se vuelven a guardar; los registros históricos se migran de forma progresiva al volver a guardarse. La apertura, exportación, respaldo y transferencia hidratan adjuntos, y la eliminación limpia informe, adjuntos y tombstone. La fusión de sincronización Drive y el endpoint heredado siguen bloqueados para registros Blob hasta completar su integración; el respaldo integral Drive sí está adaptado.
- El portal de usuarios incluye aprobación/suspensión administrativa y acceso por correo o nombre de usuario. La Cloud Function de nombre de usuario está preparada pero no desplegada; Firebase sigue sin configuración real y el portal no está integrado a la app principal.
- Estas pruebas no equivalen a una ejecución real en Chrome móvil, IndexedDB de producción, dos dispositivos físicos ni Google Drive.

## Nueva etapa: Local First, Cloud Optional

La base de datos IndexedDB del dispositivo es la fuente primaria de trabajo. Google Drive es complementario y su sincronización puede quedar en modo manual, automática solo con Wi-Fi cuando el navegador informa ese tipo de conexión, o automática con cualquier conexión. La protección de almacenamiento persistente depende de la decisión del navegador y no debe confundirse con un respaldo externo.

### Pruebas manuales adicionales

- [ ] Abrir la aplicación en un perfil limpio y comprobar que la modalidad de Drive queda en «Manual» por defecto.
- [ ] Crear y guardar una pericia ficticia sin conectar Google Drive; comprobar que se conserva al cerrar y reabrir la aplicación.
- [ ] Verificar el indicador de almacenamiento local: estado de persistencia y estimación de uso/cuota cuando el navegador los expone.
- [ ] Conectar Drive manteniendo el modo manual; confirmar que la conexión no inicia por sí sola una sincronización de pericias.
- [ ] Ejecutar «Sincronizar con la nube» manualmente y comprobar que funciona aunque la modalidad permanezca en manual.
- [ ] Crear un respaldo integral manual y verificar que no se eliminan ni alteran los datos locales.
- [ ] Elegir «Automática solo con Wi-Fi» en un navegador que informe el tipo de conexión. Confirmar que no sincroniza por red celular y que espera cuando el tipo de red no está disponible.
- [ ] Elegir «Automática con cualquier conexión» y comprobar sincronización con conectividad disponible.
- [ ] Desconectar la red y comprobar que no se programan sincronizaciones automáticas; reconectarla y verificar que el proceso se reanuda según la modalidad elegida.
- [ ] Cambiar la modalidad, recargar la aplicación y comprobar que la preferencia se conserva.

## Pruebas manuales obligatorias antes de considerar estable la sincronización

### 1. Dos dispositivos y sincronización cruzada

- [ ] Abrir la misma versión de prueba en PC y teléfono, con perfiles independientes.
- [ ] Crear en PC una pericia ficticia con COP, sumario y año de prueba; sincronizar.
- [ ] Confirmar que aparece en el teléfono con los mismos datos.
- [ ] Modificar un campo en el teléfono, sincronizar y confirmar el cambio en PC.
- [ ] Modificar la misma pericia en ambos dispositivos antes de sincronizar. Confirmar que la versión no elegida no desaparece y queda preservada como conflicto.
- [ ] Repetir con una pericia abierta y con cambios pendientes en el editor. Confirmar que la sincronización no pisa lo que se está editando.
- [ ] Mantener un dispositivo desconectado, modificar la pericia en el otro y volver a conectar el primero. Confirmar que se fusiona sin perder la versión más reciente ni duplicar el expediente.

### 2. Eliminación y prevención de resurrección

- [ ] Crear una pericia ficticia y sincronizarla en ambos dispositivos.
- [ ] Eliminarla en uno de ellos y sincronizar.
- [ ] Mantener el segundo dispositivo desconectado; intentar que vuelva a sincronizar su copia antigua.
- [ ] Confirmar que la marca de eliminación prevalece y la pericia no reaparece.
- [ ] Verificar que la eliminación queda propagada al otro dispositivo.
- [ ] Confirmar que una pericia nueva con identidad propia no queda bloqueada por la marca de la pericia eliminada.

### 3. Google Drive: integridad documental

- [ ] Conectar una cuenta de prueba y confirmar que la aplicación identifica una única raíz `autoperitia`.
- [ ] Crear una pericia ficticia con varias fotografías, incluyendo originales, y un croquis fijado.
- [ ] Sincronizar y comprobar que el estado compacto solo referencia documentos ya subidos.
- [ ] Verificar que cada pericia tiene su carpeta propia, con anexos y JSON/documentos correspondientes.
- [ ] Descargar/restaurar la pericia de prueba y comprobar que las fotografías originales, vistas, croquis y metadatos se reconstruyen.
- [ ] Comparar la cantidad de fotos y abrir los originales recuperados; no basta con comprobar que existen miniaturas.
- [ ] Repetir una sincronización sin cambios y comprobar que no vuelve a subir los mismos binarios.
- [ ] Modificar una fotografía de prueba y confirmar que se conserva la versión anterior y se publica la nueva sin mezclar identidades.
- [ ] Simular falta de conexión durante una carga. Confirmar que el error se informa y que no se publica una referencia a un documento incompleto.

### 4. Recuperación y restauración

- [ ] Exportar un respaldo integral de prueba.
- [ ] Importarlo en un perfil de navegador limpio y verificar cantidad, identidad y contenido.
- [ ] Interrumpir una transferencia directa entre dispositivos antes del mensaje de finalización. Confirmar que el receptor no importa datos parciales.
- [ ] Repetir con transferencia completa y comprobar que se importa una sola vez.
- [ ] Reimportar el mismo respaldo y confirmar que no duplica registros ni copias de conflicto.
- [ ] Probar un JSON truncado o alterado y confirmar que se rechaza sin modificar la base existente.

### 5. Uso móvil y trabajo de campo

- [ ] Usar el teléfono con conectividad intermitente y luego sin conexión.
- [ ] Crear una pericia, completar campos y tomar varias fotografías consecutivas.
- [ ] Desplazarse por el formulario mientras se procesan fotos; comprobar que no se recarga la página ni se pierden datos.
- [ ] Bloquear y reabrir el teléfono o cerrar y reabrir el navegador; comprobar la recuperación del borrador.
- [ ] Volver a tener Wi-Fi y confirmar que las fotos originales se suben a Drive y que el estado se sincroniza.
- [ ] Repetir con una cantidad de fotos representativa del uso real, observando memoria, tiempos y consumo de datos.

## Criterios para aprobar

La etapa se considera aprobada solo si:

1. No se pierde ni se sobrescribe silenciosamente ninguna versión.
2. Los conflictos quedan preservados y no se multiplican en sincronizaciones repetidas.
3. Una eliminación no puede resucitar por un dispositivo atrasado.
4. Ningún estado compartido referencia documentos o anexos incompletos.
5. La restauración recupera originales, croquis y metadatos, no solo las miniaturas.
6. Una interrupción no deja una importación parcial ni informa éxito falso.
7. Una sincronización sin cambios evita transferir nuevamente los mismos archivos.
8. Los resultados se verifican en ambos sentidos: PC a teléfono y teléfono a PC.

## Registro de ejecución

Completar por cada ronda:

- Fecha y hora:
- Versión/commit probado:
- Navegadores y versiones:
- Dispositivos:
- Cuenta de Drive de prueba:
- Casos ejecutados:
- Resultado por caso:
- Errores y diagnóstico:
- Evidencia (capturas o logs sin datos personales):
- Aprobado / Requiere corrección:

**Limitación actual:** hasta completar estas pruebas con dispositivos físicos y una cuenta de Drive de prueba, la sincronización real entre dispositivos y la recuperación documental en nube deben considerarse pendientes de validación práctica, aunque las pruebas automatizadas estén aprobadas.
