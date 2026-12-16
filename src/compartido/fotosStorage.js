// Fotos de perfiles y grupos en Supabase Storage (bucket "fotos", migración 023).
// La app manda la foto en base64 (data URI); acá se sube como archivo y se guarda solo su URL pública.
import { randomUUID } from 'node:crypto';
import status from 'http-status-codes';
import { supabaseServicio } from '../database/supabase.js';
import { errorConEstado } from './errorConEstado.js';
import { MENSAJE_FOTO_NO_GUARDADA } from './errores/erroresComunes.js';

const BUCKET_FOTOS = 'fotos';
// Cada subida tiene un nombre nuevo, así que la foto de una URL no cambia nunca: se puede guardar un año
const SEGUNDOS_CACHE_FOTO = String(365 * 24 * 60 * 60);
const EXTENSIONES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const FORMATO_DATA_URI = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/;
// Parte fija de las URLs públicas del bucket: lo que sigue es la ruta del archivo
const MARCA_URL_PUBLICA = `/storage/v1/object/public/${BUCKET_FOTOS}/`;

export const CARPETA_PERFILES = 'perfiles';
export const CARPETA_GRUPOS = 'grupos';

const errorFotoNoGuardada = () => errorConEstado(MENSAJE_FOTO_NO_GUARDADA, status.SERVICE_UNAVAILABLE);

// true si el valor es una foto nueva en base64 (no una URL ya guardada)
export const esFotoEnBase64 = (valor) => typeof valor === 'string' && valor.startsWith('data:');

// Sube la foto y devuelve su URL pública. Lanza "No se pudo guardar la foto" (503) si no se pudo.
export async function subirFoto(carpeta, dataUri) {
    const partes = FORMATO_DATA_URI.exec(dataUri);
    if (!partes || !supabaseServicio) {
        console.warn(partes ? 'Foto no subida: falta SUPABASE_SERVICE_KEY' : 'Foto no subida: formato inesperado');
        throw errorFotoNoGuardada();
    }
    const [, tipo, base64] = partes;
    const ruta = `${carpeta}/${randomUUID()}.${EXTENSIONES[tipo]}`;
    const bucket = supabaseServicio.storage.from(BUCKET_FOTOS);

    const { error } = await bucket.upload(ruta, Buffer.from(base64, 'base64'), {
        contentType: tipo,
        cacheControl: SEGUNDOS_CACHE_FOTO,
        upsert: false,
    });
    if (error) {
        console.warn(`Foto no subida: ${error.statusCode ?? error.status ?? ''} ${error.name ?? ''}`);
        throw errorFotoNoGuardada();
    }
    return bucket.getPublicUrl(ruta).data.publicUrl;
}

// Corre el guardado de la URL; si falla, borra la foto recién subida para que no quede suelta
export async function deshacerFotoSiFalla(fotoSubida, guardar) {
    try {
        return await guardar();
    } catch (error) {
        await borrarFoto(fotoSubida);
        throw error;
    }
}

// Ruta del archivo si la URL es de nuestro bucket; null si es base64, una URL externa o vacía
const rutaDeUrl = (url) => {
    if (typeof url !== 'string') return null;
    const inicio = url.indexOf(MARCA_URL_PUBLICA);
    return inicio === -1 ? null : decodeURIComponent(url.slice(inicio + MARCA_URL_PUBLICA.length));
};

// Borra el archivo de una foto guardada. Nunca lanza: si falla, queda anotado y la operación sigue.
export async function borrarFoto(url) {
    const ruta = rutaDeUrl(url);
    if (!ruta || !supabaseServicio) return;
    try {
        const { error } = await supabaseServicio.storage.from(BUCKET_FOTOS).remove([ruta]);
        if (error) console.warn(`Foto no borrada (${ruta}): ${error.statusCode ?? error.status ?? ''} ${error.name ?? ''}`);
    } catch (error) {
        console.warn(`Foto no borrada (${ruta}): ${error.name}`);
    }
}
