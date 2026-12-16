// Pasa a Supabase Storage (bucket "fotos", migración 023) las fotos de perfiles y grupos que todavía están
// guardadas en la base como texto base64, y deja en su lugar la URL pública.
// Uso: npm run fotos:storage            (pasa las fotos)
//      npm run fotos:storage -- --simular (solo cuenta cuántas hay, no cambia nada)
// Se puede correr más de una vez: solo toma las que siguen en base64. Necesita SUPABASE_SERVICE_KEY.
import { pathToFileURL } from 'node:url';
import { conectar, leerFlags } from '../clienteScript.js';
import { subirFoto, borrarFoto, CARPETA_PERFILES, CARPETA_GRUPOS } from '../../compartido/fotosStorage.js';

// Dónde buscar: tabla, columna y carpeta del bucket. Valores fijos (no vienen de afuera).
const ORIGENES = [
    { tabla: 'perfiles', columna: 'avatar_url', carpeta: CARPETA_PERFILES },
    { tabla: 'chats', columna: 'foto_url', carpeta: CARPETA_GRUPOS },
];

// Sube una foto y cambia la fila, solo si sigue teniendo la misma foto (si alguien la cambió mientras
// tanto, se borra lo subido y se deja la suya). Devuelve 'pasada', 'cambiada' o 'fallida'.
async function pasarUna(client, { tabla, columna, carpeta }, fila, { subir, borrar }) {
    let url;
    try {
        url = await subir(carpeta, fila.foto);
    } catch {
        console.warn(`  No se pudo subir la foto de ${tabla} ${fila.id}: queda como estaba`);
        return 'fallida';
    }
    const cambio = await client.query(
        `UPDATE ${tabla} SET ${columna} = $1 WHERE id = $2 AND ${columna} = $3`,
        [url, fila.id, fila.foto]
    );
    if (cambio.rowCount === 0) {
        await borrar(url);
        return 'cambiada';
    }
    return 'pasada';
}

// Recorre todas las fotos en base64. Devuelve el resumen por tabla.
export async function pasarFotos(client, { simular = false, subir = subirFoto, borrar = borrarFoto } = {}) {
    const resumen = {};
    for (const origen of ORIGENES) {
        const { rows } = await client.query(
            `SELECT id, ${origen.columna} AS foto FROM ${origen.tabla} WHERE ${origen.columna} LIKE 'data:%' ORDER BY id`
        );
        const cuenta = { encontradas: rows.length, pasada: 0, cambiada: 0, fallida: 0 };
        if (!simular) {
            for (const fila of rows) {
                cuenta[await pasarUna(client, origen, fila, { subir, borrar })]++;
            }
        }
        resumen[origen.tabla] = cuenta;
    }
    return resumen;
}

async function main() {
    const { tiene } = leerFlags();
    const simular = tiene('simular');
    const client = await conectar();
    try {
        const resumen = await pasarFotos(client, { simular });
        for (const [tabla, c] of Object.entries(resumen)) {
            console.log(simular
                ? `${tabla}: ${c.encontradas} fotos en base64 (simulación: no se cambió nada)`
                : `${tabla}: ${c.encontradas} encontradas, ${c.pasada} pasadas, ${c.cambiada} cambiadas mientras tanto, ${c.fallida} con error`);
        }
    } finally {
        await client.end();
    }
}

// Solo corre si se ejecuta como script (los tests importan pasarFotos sin correrlo)
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
    main().catch((error) => {
        console.error('No se pudieron pasar las fotos:', error.message);
        process.exitCode = 1;
    });
}
