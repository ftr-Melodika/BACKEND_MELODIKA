import { pool } from '../../../database/db.js';
import { enTransaccion } from '../../../database/enTransaccion.js';
import { manejarErrorDB } from '../../../compartido/errores/manejarErrorDB.js';
import { MENSAJES_ERROR_DB } from '../../../compartido/errores/mensajesErrorDB.js';
import { joinPerfilActivo } from '../../../compartido/miembrosActivos.js';
import { ESTADO_PENDIENTE, ESTADO_ACEPTADA, ESTADO_RECHAZADA } from '../helpers/relacionAmistad.js';

const UNIQUE_VIOLATION = '23505';

// El par se busca en cualquier dirección, con las mismas expresiones del índice amistades_par_unico
const BUSCAR_PAR = `
    SELECT id, perfil_1_id, perfil_2_id, estado
    FROM amistades
    WHERE LEAST(perfil_1_id, perfil_2_id) = LEAST($1::uuid, $2::uuid)
      AND GREATEST(perfil_1_id, perfil_2_id) = GREATEST($1::uuid, $2::uuid)
    LIMIT 1
`;

// Las amistades de $1 junto con el perfil (activo) de la otra persona
const AMISTADES_CON_OTRO_PERFIL = `
    FROM amistades a
    ${joinPerfilActivo('CASE WHEN a.perfil_2_id = $1 THEN a.perfil_1_id ELSE a.perfil_2_id END')}
    WHERE (a.perfil_1_id = $1 OR a.perfil_2_id = $1)
`;

class AmistadRepository {

    async obtenerPorId(amistadId) {
        try {
            const resultado = await pool.query(
                'SELECT id, perfil_1_id, perfil_2_id, estado FROM amistades WHERE id = $1',
                [amistadId]
            );
            return resultado.rows[0] ?? null;
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_AMISTADES);
        }
    }

    async obtenerEntre(perfilId, otroId) {
        try {
            const resultado = await pool.query(BUSCAR_PAR, [perfilId, otroId]);
            return resultado.rows[0] ?? null;
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_AMISTADES);
        }
    }

    // Devuelve { amistad } si quedó pendiente, o { existente } si el par ya está ocupado.
    // { existente: null } significa que otra solicitud ganó la carrera contra el índice único.
    async enviarSolicitud(emisorId, destinoId) {
        try {
            return await enTransaccion(async (client) => {
                const previa = await client.query(`${BUSCAR_PAR} FOR UPDATE`, [emisorId, destinoId]);
                const existente = previa.rows[0];

                // Solo hubo una lectura: no hay nada que revertir
                if (existente && existente.estado !== ESTADO_RECHAZADA) {
                    return { existente };
                }

                // Una solicitud rechazada se reenvía sobre la misma fila, con el nuevo emisor
                const resultado = existente
                    ? await client.query(
                        `UPDATE amistades
                         SET perfil_1_id = $1, perfil_2_id = $2, estado = '${ESTADO_PENDIENTE}', created_at = NOW()
                         WHERE id = $3
                         RETURNING id, estado`,
                        [emisorId, destinoId, existente.id]
                    )
                    : await client.query(
                        `INSERT INTO amistades (perfil_1_id, perfil_2_id, estado)
                         VALUES ($1, $2, '${ESTADO_PENDIENTE}')
                         RETURNING id, estado`,
                        [emisorId, destinoId]
                    );

                return { amistad: resultado.rows[0] };
            });
        } catch (error) {
            if (error.code === UNIQUE_VIOLATION) {
                return { existente: null };
            }
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_AMISTADES);
        }
    }

    // Solo el destinatario puede responder y solo mientras siga pendiente
    async responderSolicitud(amistadId, destinatarioId, nuevoEstado) {
        try {
            const resultado = await pool.query(
                `UPDATE amistades
                 SET estado = $3
                 WHERE id = $1 AND perfil_2_id = $2 AND estado = '${ESTADO_PENDIENTE}'
                 RETURNING id, estado`,
                [amistadId, destinatarioId, nuevoEstado]
            );
            return resultado.rows[0] ?? null;
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_AMISTADES);
        }
    }

    // Borra una amistad de la que participa, o una solicitud pendiente que envió
    async eliminar(amistadId, perfilId) {
        try {
            const resultado = await pool.query(
                `DELETE FROM amistades
                 WHERE id = $1
                   AND (
                        (estado = '${ESTADO_ACEPTADA}' AND (perfil_1_id = $2 OR perfil_2_id = $2))
                        OR (estado = '${ESTADO_PENDIENTE}' AND perfil_1_id = $2)
                   )
                 RETURNING id`,
                [amistadId, perfilId]
            );
            return resultado.rowCount > 0;
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_AMISTADES);
        }
    }

    async listarSolicitudesPendientes(perfilId) {
        try {
            const resultado = await pool.query(
                `SELECT a.id AS amistad_id, a.created_at, a.perfil_2_id = $1 AS recibida,
                        p.id, p.nombre, p.username, p.avatar_url
                 ${AMISTADES_CON_OTRO_PERFIL}
                   AND a.estado = '${ESTADO_PENDIENTE}'
                 ORDER BY a.created_at DESC`,
                [perfilId]
            );
            return resultado.rows;
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_AMISTADES);
        }
    }

    async contarSolicitudesRecibidas(perfilId) {
        try {
            const resultado = await pool.query(
                `SELECT COUNT(*)::int AS total
                 ${AMISTADES_CON_OTRO_PERFIL}
                   AND a.perfil_2_id = $1
                   AND a.estado = '${ESTADO_PENDIENTE}'`,
                [perfilId]
            );
            return resultado.rows[0].total;
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_AMISTADES);
        }
    }

    async listarAmigos(perfilId) {
        try {
            const resultado = await pool.query(
                `SELECT a.id AS amistad_id, p.id, p.nombre, p.username, p.avatar_url
                 ${AMISTADES_CON_OTRO_PERFIL}
                   AND a.estado = '${ESTADO_ACEPTADA}'
                 ORDER BY p.nombre ASC`,
                [perfilId]
            );
            return resultado.rows;
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_AMISTADES);
        }
    }

    // De la lista de perfiles recibida, devuelve los ids que son amigos aceptados y activos
    async filtrarAmigos(perfilId, candidatosIds) {
        try {
            const resultado = await pool.query(
                `SELECT p.id
                 ${AMISTADES_CON_OTRO_PERFIL}
                   AND a.estado = '${ESTADO_ACEPTADA}'
                   AND p.id = ANY($2::uuid[])`,
                [perfilId, candidatosIds]
            );
            return resultado.rows.map(fila => fila.id);
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_AMISTADES);
        }
    }

    async contarAmigos(perfilId) {
        try {
            const resultado = await pool.query(
                `SELECT COUNT(*)::int AS total
                 ${AMISTADES_CON_OTRO_PERFIL}
                   AND a.estado = '${ESTADO_ACEPTADA}'`,
                [perfilId]
            );
            return resultado.rows[0].total;
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_AMISTADES);
        }
    }
}

export default AmistadRepository;
