export const RUTA_DOCUMENTACION = '/api-docs';

const ENTORNO_PRODUCCION = 'production';

// La documentación de la API solo se muestra fuera de producción: publicada, le daría a cualquiera
// el mapa de todas las rutas. Render marca el entorno con NODE_ENV (render.yaml).
export const documentacionHabilitada = (entorno = process.env.NODE_ENV) => entorno !== ENTORNO_PRODUCCION;
