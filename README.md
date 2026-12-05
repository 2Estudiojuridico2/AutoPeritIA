# AutoPeritIA

Aplicación web para el relevamiento, elaboración, documentación y resguardo de pericias viales.

## Estructura activa

La aplicación utiliza una arquitectura estática modular. Los archivos cargados por `index.html` son:

- `index.html`: estructura de la interfaz, formularios, pestañas, vista previa y carga de módulos.
- `css/styles.css`: presentación general, diseño adaptable y estilos de la documentación.
- `js/core.js`: navegación, datos del relevamiento, plantillas y generación del informe con Gemini.
- `js/croquis.js`: mapa, lienzo y herramientas de representación pericial.
- `js/export.js`: fotografías, anexos, nota de elevación, impresión y exportaciones.
- `js/db.js`: IndexedDB, base local, importación/exportación, respaldo y preferencias por pericia.
- `js/dispositivos.js`: vinculación directa entre dispositivos mediante WebRTC.
- `js/nube-drive.js`: conexión OAuth y respaldo/restauración/sincronización con Google Drive.

Los archivos con nombres de la arquitectura anterior que no aparecen en las etiquetas `script` de `index.html` no forman parte del flujo de ejecución actual.

## Formato documental preservado

El informe técnico mantiene como formato de referencia:

- Hoja A4 vertical.
- Fuente Times New Roman, 12 puntos.
- Interlineado 1,5.
- Márgenes: superior 4 cm, derecho 1 cm, inferior 2 cm e izquierdo 3 cm.
- Epígrafe y estructura institucional vigentes.

Los anexos pueden disponer de sus propios parámetros de página según la función documental correspondiente.

## Almacenamiento y conectividad

- La base principal se conserva localmente en IndexedDB del navegador.
- La exportación e importación de respaldos permite conservar y trasladar registros.
- La vinculación WebRTC requiere que ambos dispositivos intercambien manualmente los códigos de señalización y mantengan abierta la sesión.
- Google Drive utiliza OAuth y la API oficial de Drive. La autorización se solicita al usuario.
- La disponibilidad de cámara, GPS, brújula y acceso al sistema de archivos depende del navegador, del dispositivo y de los permisos concedidos.

## Publicación y pruebas

La aplicación se publica mediante GitHub Pages. Los cambios confirmados en el repositorio deben llegar a la versión publicada antes de realizar la prueba funcional en navegador.

La validación estática del código no sustituye las pruebas reales de cámara, impresión, persistencia local, transferencia entre dispositivos ni sincronización en Google Drive.
