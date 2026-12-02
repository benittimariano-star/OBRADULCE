# Acta de inicio — Catálogo web Obra Dulce

## Objetivo
Catálogo público de productos de Obra Dulce (panadería y repostería artesanal) donde el cliente arma un pedido y lo envía como consulta por WhatsApp.

**Criterio de éxito:** agregar, cambiar o quitar un producto se hace editando solo `productos.xlsx` (y subiendo su foto), sin tocar código.

## Alcance
| Entra (v1) | No entra (futuro) |
|---|---|
| Catálogo leído desde `productos.xlsx` | Pago online |
| Filtro por categoría | Stock en tiempo real |
| Galería de varias fotos por producto | Panel de administración |
| Carrito persistente en el navegador | Envío de pedidos por mail |
| Consulta por WhatsApp con detalle, nombre, fecha, retiro/envío, dirección y comentarios | |

## Restricciones
- Hosting: GitHub Pages (estático, sin servidor ni build).
- Sin acople físico: no aplica diagrama de contexto ni ICD.
- Moneda: pesos argentinos (ARS), precios enteros.

## Stack (ADR-001)
- HTML5 + CSS3 + JavaScript ES2020 puro, sin frameworks ni compilación.
- SheetJS 0.20.3 (CDN oficial `cdn.sheetjs.com`) para leer el .xlsx en el navegador.
- Tipografías: Young Serif (títulos) e Instrument Sans (texto), de Google Fonts.
- Código, nombres y comentarios en español.
- Motivo: es lo único que corre directo en GitHub Pages y no requiere instalar nada al dueño.

## Arquitectura
```
index.html ── carga ──> config.js (datos del negocio)
     │                  app.js ──fetch──> productos.xlsx (hoja "Productos")
     │                     │
     │                     └──> imagenes/<código>.<jpeg|jpg|png|webp>
     └── carrito (localStorage) ──> https://wa.me/<número>?text=<mensaje>
```

## Contrato de interfaz: `productos.xlsx`, hoja `Productos`
Fila 1 = encabezados (no importa mayúsculas ni acentos). Una fila por producto.

| columna | tipo | obligatorio | formato / regla | ejemplo |
|---|---|---|---|---|
| codigo | texto | sí | único; se muestra en el mensaje de WhatsApp | `1` |
| nombre | texto | sí | | `Tarta de Coco` |
| categoria | texto | no | agrupa en el filtro; vacío = "Otros" | `Tartas` |
| medida | texto | no | se dibuja como cota bajo la foto | `18 cm` |
| descripcion | texto | no | | `Masa sablée…` |
| precio | número | no | entero en ARS; vacío = "Precio a consultar" | `9000` |
| imagenes | texto | no | códigos de foto separados por coma; la 1.ª es la portada | `1.1, 1.2, 1.3` |
| activo | SI / NO | no | `NO` oculta el producto sin borrarlo; vacío = SI | `SI` |

- Filas sin `codigo` o sin `nombre` se ignoran.
- Foto: `imagenes/<código de foto>.jpeg` (también acepta .jpg, .png, .webp). Si el código ya trae extensión, se usa tal cual. Sin foto = se muestra el logo.
- El orden de las filas es el orden en la página.

## Requisitos
| ID | Requisito | Verificación |
|---|---|---|
| REQ-001 | La página muestra cada fila activa del Excel como producto | Demostración |
| REQ-002 | Un producto con `activo = NO` no se muestra | Test manual |
| REQ-003 | Cada código de `imagenes` muestra la foto homónima; varias fotos abren galería | Demostración |
| REQ-004 | Un cambio subido al Excel se ve al recargar (sin caché del archivo) | Demostración |
| REQ-005 | El cliente agrega, cambia cantidad y quita productos; el total se recalcula | Test manual |
| REQ-006 | El carrito se conserva al recargar la página | Test manual |
| REQ-007 | "Enviar consulta" abre WhatsApp al número de `config.js` con productos, cantidades, total, nombre, fecha, retiro/envío, dirección y comentarios | Demostración |
| REQ-008 | Nombre obligatorio; dirección obligatoria si elige envío | Test manual |
| REQ-009 | Usable en celulares desde 360 px de ancho | Inspección |

## Riesgos
| Riesgo | Mitigación |
|---|---|
| GitHub Pages tarda ~1 min en publicar cambios | Avisado en README |
| Excel convierte `1.10` en `1.1` | Columnas `codigo` e `imagenes` con formato Texto |
| Nombre de foto distinto al código (mayúsculas, extensión) | Prueba de varias extensiones + README |
| CDN de SheetJS caído | Bajo; se puede copiar la librería al repo |
