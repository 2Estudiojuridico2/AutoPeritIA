# Contrato de intercambio AutoPeritIA Campo → PC (versión 1)

## Objetivo

Definir un contenedor compatible con el importador existente de AutoPeritIA PC. El contenedor no sustituye el formato interno de los expedientes PC ni modifica el esquema histórico.

## Contenedor

```json
{
  "aplicacion": "AutoPeritIA-Campo",
  "tipo": "transferencia-campo",
  "version": 1,
  "transferenciaId": "identificador-unico",
  "generadoEn": "2026-12-15T00:00:00.000Z",
  "catalogo": {
    "id": "autoperitia-catalogo",
    "version": "1.0.0"
  },
  "cantidad": 1,
  "informes": [
    {
      "id": "identificador-del-expediente",
      "actualizadoEn": 0,
      "vehiculosList": [],
      "fotos": [],
      "relevamientoCampo": {
        "version": 1,
        "vehiculos": [],
        "infraestructura": [],
        "elementosRelevados": []
      }
    }
  ]
}
```

Los valores de ejemplo son ilustrativos. Campo debe enviar el identificador estable y la descripción legible de cada valor de catálogo. Por ejemplo:

```json
{
  "id": "marca_renault",
  "nombre": "Renault",
  "catalogo": "marcas-vehiculos"
}
```

## Reglas de compatibilidad

1. `informes` contiene registros con la estructura base que PC ya reconoce: identificador `id`, `vehiculosList`, `fotos` y demás propiedades históricas.
2. Los datos nuevos de Campo se agregan en propiedades extensibles, inicialmente bajo `relevamientoCampo`. No se deben sobrescribir ni renombrar campos históricos de PC.
3. Cada entidad de catálogo conserva `id` y `nombre`; los campos descriptivos adicionales pueden agregarse sin invalidar el registro.
4. PC conserva las propiedades desconocidas del registro durante la importación. No debe descartarlas al guardar, actualizar o crear copias de conflicto.
5. `catalogo`, `transferenciaId` y `generadoEn` son metadatos del contenedor; no sustituyen la identidad ni la fecha de actualización del expediente.
6. `cantidad`, si se incluye, debe coincidir con la longitud de `informes`.
7. La versión 1 no transporta eliminaciones remotas. Por eso no aplica tombstones ni elimina expedientes existentes.
8. Si un registro trae `_integridad`, PC mantiene la verificación SHA-256 existente. Campo no debe modificar el registro después de calcular el sello.
9. El importador conserva la compatibilidad con arreglos JSON históricos y con transferencias PC existentes.

## Límite de esta primera adaptación

Esta versión de PC reconoce el contenedor Campo y conserva sus propiedades adicionales. La correspondencia definitiva de cada campo de relevamiento, las fotografías originales como adjuntos y la sincronización directa se validarán contra el exportador real de Campo antes de activar el envío productivo.
