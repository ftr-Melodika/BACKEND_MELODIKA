// Pasos de escritura de las lecciones pendientes: reciben el `client` de la transacción de cursoRepository.
import { MOTIVO_PENDIENTE } from '../helpers/pendientes.js';

export async function insertarOmision(client, perfilId, ejercicioId, motivo = MOTIVO_PENDIENTE.SALTEADA) {
    await client.query(`
        INSERT INTO progreso_ejercicios (perfil_id, ejercicio_id, completado, omitida, motivo, omitida_en)
        VALUES ($1, $2, true, true, $3, now())
        ON CONFLICT (perfil_id, ejercicio_id) DO NOTHING
    `, [perfilId, ejercicioId, motivo]);
}

// Se volvió a saltear una pendiente: el contador arranca de nuevo y el motivo cambia solo si viene uno
export async function reiniciarPendiente(client, perfilId, ejercicioId, motivo = null) {
    await client.query(`
        UPDATE progreso_ejercicios
        SET clases_desde_aviso = 0, motivo = COALESCE($3, motivo)
        WHERE perfil_id = $1 AND ejercicio_id = $2 AND omitida = true
    `, [perfilId, ejercicioId, motivo]);
}

// Se completó una lección de verdad: acerca el próximo aviso de todas las pendientes del perfil
export async function contarLeccionParaPendientes(client, perfilId) {
    await client.query(`
        UPDATE progreso_ejercicios
        SET clases_desde_aviso = clases_desde_aviso + 1
        WHERE perfil_id = $1 AND omitida = true
    `, [perfilId]);
}
