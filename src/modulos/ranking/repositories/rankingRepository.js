import { pool } from '../../../database/db.js';
import { enTransaccion } from '../../../database/enTransaccion.js';
import { bloquearRanking, retirarDeRanking } from '../transacciones/retiroRanking.js';
import { SQL_RACHA_VIGENTE } from '../../perfil/repositories/perfilRepository.js';
import { bloquearGrupo, insertarMensaje } from '../../grupo/transacciones/chatGrupo.js';
import { joinMiembroActivo } from '../../../compartido/miembrosActivos.js';
import { manejarErrorDB } from '../../../compartido/errores/manejarErrorDB.js';
import { MENSAJES_ERROR_DB } from '../../../compartido/errores/mensajesErrorDB.js';

const TIPO_MENSAJE_INVITACION = 'invitacion_ranking';
const CONTENIDO_INVITACION = 'Invitó al grupo a un ranking';

// Compiten quienes aceptaron, siguen en el grupo y tienen el perfil activo.
// Desempate: más racha y, si siguen iguales, el perfil más antiguo (igual que el ranking global de antes).
const POSICIONES = `
    SELECT rp.chat_id, p.id, p.username, p.avatar_url,
           COALESCE(p.xp, 0) AS xp, ${SQL_RACHA_VIGENTE} AS racha,
           ROW_NUMBER() OVER (
               PARTITION BY rp.chat_id
               ORDER BY COALESCE(p.xp, 0) DESC, ${SQL_RACHA_VIGENTE} DESC, p.created_at ASC, p.id ASC
           )::int AS posicion,
           COUNT(*) OVER (PARTITION BY rp.chat_id)::int AS total
    FROM ranking_participantes rp
    ${joinMiembroActivo('rp')}
`;

const SQL_AGREGAR_PARTICIPANTE = `
    INSERT INTO ranking_participantes (chat_id, perfil_id)
    VALUES ($1, $2)
    ON CONFLICT (chat_id, perfil_id) DO NOTHING
`;

// Solicitudes de quienes siguen en el grupo y tienen el perfil activo
const SOLICITUDES_VIGENTES = `
    SELECT rs.perfil_id, rs.created_at, p.username, p.avatar_url
    FROM ranking_solicitudes rs
    ${joinMiembroActivo('rs')}
    WHERE rs.chat_id = $1
`;

// Al volverse público, las solicitudes pendientes entran solas, en el orden en que pidieron.
// clock_timestamp() les da horas distintas, que después deciden quién es "más antiguo".
async function admitirPendientes(client, grupoId) {
    await client.query(
        `INSERT INTO ranking_participantes (chat_id, perfil_id, created_at)
         SELECT $1, s.perfil_id, clock_timestamp()
         FROM (${SOLICITUDES_VIGENTES}) s
         ORDER BY s.created_at ASC, s.perfil_id ASC
         ON CONFLICT (chat_id, perfil_id) DO NOTHING`,
        [grupoId]
    );
    await client.query('DELETE FROM ranking_solicitudes WHERE chat_id = $1', [grupoId]);
}

class RankingRepository {

    async listarDePerfil(perfilId) {
        try {
            const resultado = await pool.query(
                // El filtro va adentro: así solo se numeran los rankings donde participa, no todos
                `WITH posiciones AS (${POSICIONES}
                     WHERE rp.chat_id IN (SELECT chat_id FROM ranking_participantes WHERE perfil_id = $1)
                 )
                 SELECT c.id AS grupo_id, c.nombre AS grupo_nombre,
                        COALESCE(gr.nombre, c.nombre) AS ranking_nombre,
                        pos.total AS total_participantes, pos.posicion AS mi_posicion
                 FROM posiciones pos
                 JOIN chats c ON c.id = pos.chat_id
                 JOIN grupo_rankings gr ON gr.chat_id = pos.chat_id
                 WHERE pos.id = $1
                 ORDER BY c.nombre ASC, c.id ASC`,
                [perfilId]
            );
            return resultado.rows;
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_RANKING_GRUPO);
        }
    }

    // El ranking del grupo visto por perfilId, o null si el grupo no tiene.
    // nombre ya viene resuelto: el propio o, si no tiene, el del grupo.
    async obtener(grupoId, perfilId) {
        try {
            const resultado = await pool.query(
                `SELECT COALESCE(gr.nombre, c.nombre) AS nombre, gr.es_privado, gr.creador_id,
                        EXISTS (
                            SELECT 1 FROM ranking_solicitudes rs
                            WHERE rs.chat_id = gr.chat_id AND rs.perfil_id = $2
                        ) AS solicitud_pendiente
                 FROM grupo_rankings gr
                 JOIN chats c ON c.id = gr.chat_id
                 WHERE gr.chat_id = $1`,
                [grupoId, perfilId]
            );
            return resultado.rows[0] ?? null;
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_RANKING_GRUPO);
        }
    }

    async listarParticipantes(grupoId) {
        try {
            const resultado = await pool.query(
                `WITH posiciones AS (${POSICIONES})
                 SELECT id, username, avatar_url, xp, racha, posicion
                 FROM posiciones
                 WHERE chat_id = $1
                 ORDER BY posicion ASC`,
                [grupoId]
            );
            return resultado.rows;
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_RANKING_GRUPO);
        }
    }

    // Crea el ranking, suma a quien invita y deja la invitación en el chat, todo o nada.
    // Devuelve false si el grupo ya tenía ranking.
    async crearConInvitacion(grupoId, perfilId) {
        try {
            return await enTransaccion(async (client) => {
                // La invitación es un mensaje del chat: se bloquea el grupo antes de tocar el ranking
                await bloquearGrupo(client, grupoId);
                const creado = await client.query(
                    `INSERT INTO grupo_rankings (chat_id, creador_id)
                     VALUES ($1, $2)
                     ON CONFLICT (chat_id) DO NOTHING
                     RETURNING chat_id`,
                    [grupoId, perfilId]
                );
                // El INSERT no escribió nada (ya había ranking): no hay nada que revertir
                if (creado.rows.length === 0) return false;

                await client.query(
                    'INSERT INTO ranking_participantes (chat_id, perfil_id) VALUES ($1, $2)',
                    [grupoId, perfilId]
                );
                await insertarMensaje(client, {
                    grupoId,
                    remitenteId: perfilId,
                    contenido: CONTENIDO_INVITACION,
                    tipo: TIPO_MENSAJE_INVITACION,
                });
                return true;
            });
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_RANKING_GRUPO);
        }
    }

    // Público: entra directo. Privado: queda una solicitud pendiente. Repetirlo no cambia nada.
    // Devuelve false si el grupo no tiene ranking.
    async entrarOSolicitar(grupoId, perfilId) {
        try {
            return await enTransaccion(async (client) => {
                const ranking = await bloquearRanking(client, grupoId);
                if (!ranking) return false;

                if (ranking.es_privado) {
                    await client.query(
                        `INSERT INTO ranking_solicitudes (chat_id, perfil_id)
                         SELECT $1, $2
                         WHERE NOT EXISTS (
                             SELECT 1 FROM ranking_participantes WHERE chat_id = $1 AND perfil_id = $2
                         )
                         ON CONFLICT (chat_id, perfil_id) DO NOTHING`,
                        [grupoId, perfilId]
                    );
                } else {
                    await client.query(SQL_AGREGAR_PARTICIPANTE, [grupoId, perfilId]);
                }
                return true;
            });
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_RANKING_GRUPO);
        }
    }

    async listarSolicitudes(grupoId) {
        try {
            const resultado = await pool.query(
                `SELECT s.perfil_id AS id, s.username, s.avatar_url
                 FROM (${SOLICITUDES_VIGENTES}) s
                 ORDER BY s.created_at ASC, s.perfil_id ASC`,
                [grupoId]
            );
            return resultado.rows;
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_RANKING_GRUPO);
        }
    }

    // Solo cambia lo que viene definido. nombre: null vuelve al nombre del grupo.
    async actualizar(grupoId, { nombre, esPrivado }) {
        try {
            await enTransaccion(async (client) => {
                await client.query(
                    `UPDATE grupo_rankings
                     SET nombre = CASE WHEN $2::boolean THEN $3::text ELSE nombre END,
                         es_privado = COALESCE($4::boolean, es_privado)
                     WHERE chat_id = $1`,
                    [grupoId, nombre !== undefined, nombre ?? null, esPrivado ?? null]
                );
                // Solo al pasar a público puede haber solicitudes que admitir
                if (esPrivado === false) {
                    await admitirPendientes(client, grupoId);
                }
            });
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_RANKING_GRUPO);
        }
    }

    // Devuelve false si no había una solicitud vigente de ese perfil
    async aceptarSolicitud(grupoId, solicitanteId) {
        try {
            return await enTransaccion(async (client) => {
                if (!await bloquearRanking(client, grupoId)) return false;

                const borrada = await client.query(
                    `DELETE FROM ranking_solicitudes
                     WHERE chat_id = $1 AND perfil_id = $2
                       AND perfil_id IN (SELECT s.perfil_id FROM (${SOLICITUDES_VIGENTES}) s)`,
                    [grupoId, solicitanteId]
                );
                if (borrada.rowCount === 0) return false;

                await client.query(SQL_AGREGAR_PARTICIPANTE, [grupoId, solicitanteId]);
                return true;
            });
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_RANKING_GRUPO);
        }
    }

    // Devuelve false si no había solicitud de ese perfil
    async rechazarSolicitud(grupoId, solicitanteId) {
        try {
            const resultado = await pool.query(
                'DELETE FROM ranking_solicitudes WHERE chat_id = $1 AND perfil_id = $2',
                [grupoId, solicitanteId]
            );
            return resultado.rowCount > 0;
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_RANKING_GRUPO);
        }
    }

    // Para sacar a otra persona (sin traspaso). Devuelve false si no participaba.
    async quitarParticipante(grupoId, perfilId) {
        try {
            const resultado = await pool.query(
                'DELETE FROM ranking_participantes WHERE chat_id = $1 AND perfil_id = $2',
                [grupoId, perfilId]
            );
            return resultado.rowCount > 0;
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_RANKING_GRUPO);
        }
    }

    // Salir por decisión propia: si hace falta, traspasa el ranking o lo borra
    async salir(grupoId, perfilId) {
        try {
            await enTransaccion((client) => retirarDeRanking(client, grupoId, perfilId));
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_RANKING_GRUPO);
        }
    }

    // Participantes y solicitudes se borran en cascada
    async borrar(grupoId) {
        try {
            await pool.query('DELETE FROM grupo_rankings WHERE chat_id = $1', [grupoId]);
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_RANKING_GRUPO);
        }
    }
}

export default RankingRepository;
