pericias-viales-caba/
├── index.html                  # Estructura HTML limpia, solapas y enlaces a CSS/JS
├── css/
│   ├── estilos-generales.css   # Variables, layout, grillas, hojas oficiales A4 y formularios
│   └── croquis-mapa.css        # Estilos aislados del contenedor Leaflet y del lienzo Canvas
├── js/
│   ├── app-core.js             # Estado global compartido, plantillas oficiales, API Key y navegación
│   ├── formulario-escrito.js   # Vehículos dinámicos, fechas, GPS, dictado por voz e integración IA
│   ├── croquis-mapa.js         # Mapa callejero USIG/Leaflet, captura de tiles y herramientas Canvas
│   ├── anexos-exportacion.js   # Anexo I fotos, conteo de fojas, Nota de Elevación y exportación .doc/PDF
│   └── basedatos-sync.js       # Persistencia local en IndexedDB, sincronización remota y backups JSON
└── assets/
    ├── iconos/
    │   └── escudo-vial.svg     # Ícono institucional de la pestaña del navegador (favicon)
    └── imagenes/
        └── rosa-norte.svg      # Recurso vectorial de orientación Norte para uso gráfico
