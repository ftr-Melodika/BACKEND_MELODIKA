---
name: dividir-en-subagentes
description: Cómo dividir una tarea larga del backend de Melodika entre subagentes (herramienta Agent): cuándo conviene, cómo repartir, qué darle a cada uno y cómo cerrar. Usar cuando una tarea toca muchos archivos, es un módulo o endpoint completo, se repite en varios módulos, exige revisar mucho código o pide escribir varios cursos o canciones.
---

# Dividir una tarea en subagentes

Si una tarea es larga o pesada (toca muchos archivos, tiene partes independientes o exige revisar mucho código), dividirla y delegar las partes en subagentes con la herramienta Agent (o Task). Si es corta o se resuelve en pocos archivos, hacerla directamente: un subagente arranca de cero y tarda más.

## Cuándo usarlos
- Un módulo o endpoint nuevo completo: migración, repository, service, controller, validador, mapper de errores y Swagger.
- Cambios que se repiten en varios módulos (por ejemplo, el mismo ajuste en todos los controllers o mappers), un subagente por módulo.
- Revisiones o búsquedas grandes: un subagente por módulo (`src/modulos/`) o por capa.
- Escribir mucho contenido nuevo (varios cursos o canciones): cada subagente redacta un curso siguiendo `MDs/temario-definitivo.md` y lo devuelve como texto, y el agente principal es el único que lo pega en `cursosGuitarra.js` (es un solo archivo).

## Cómo dividir
- Antes de lanzar nada, armar un plan corto con las partes y quién hace cada una, y contarlo en lenguaje simple (CLAUDE.md §1).
- Lanzar en paralelo las partes que no dependen entre sí (en el mismo mensaje). Las que dependen de otra van después.
- Nunca dos subagentes editando el mismo archivo a la vez: repartir por archivo o por carpeta.
- Para buscar o entender código sin editar, usar el subagente `Explore`. Para diseñar un cambio grande antes de tocar código, `Plan`.

## Qué darle a cada subagente
El subagente no ve la conversación. Su pedido tiene que traer todo: qué hacer, qué archivos tocar y cuáles no, las reglas del CLAUDE.md que aplican (copiadas, no solo nombradas) y qué tiene que devolver (un resumen de los cambios y cómo probarlos). Si la parte es un endpoint, decirle que siga la skill `endpoint-nuevo`.

## Al terminar
El agente principal es el responsable del resultado: revisa lo que hizo cada subagente, verifica que las partes encajen, corre `npm test` y responde con el formato del CLAUDE.md §1, contando cómo se dividió el trabajo. El aviso al chat del frontend y la entrada en `MDs/ACTUALIZACIONES.md` los hace el principal, una sola vez por tarea.
