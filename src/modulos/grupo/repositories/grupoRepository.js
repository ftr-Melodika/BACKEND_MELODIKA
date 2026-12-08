import { pool } from '../../../database/db.js';
import { enTransaccion } from '../../../database/enTransaccion.js';
import { retirarDeRanking } from '../../ranking/transacciones/retiroRanking.js';
import { bloquearGrupo, insertarMensaje, consultarExpulsados } from '../transacciones/chatGrupo.js';
import { MIEMBROS_ACTIVOS } from '../../../compartido/miembrosActivos.js';
import { ROL_ADMIN, ROL_MIEMBRO } from '../helpers/rolesGrupo.js';
import { SQL_BLOQUEO_A } from '../../moderacion/helpers/sqlBloqueo.js';
import { manejarErrorDB } from '../../../compartido/errores/manejarErrorDB.js';
import { MENSAJES_ERROR_DB } from '../../../compartido/errores/mensajesErrorDB.js';

const TOTAL_MIEMBROS = `(
    SELECT COUNT(*)::int
    FROM ${MIEMBROS_ACTIVOS}
    WHERE cp.chat_id = c.id
)`;

// Escapa los comodines de ILIKE para que el texto buscado se tome literal
const aPatronBusqueda = (texto) => `%${texto.replace(/[\\%_]/g, '\\$&')}%`;

// $2 null = sin filtro. Si no, coincide el nombre del grupo o el nombre o usuario de otro integrante
// (no se cuenta a quien busca: si no, su propio nombre traería todos sus grupos)
const COINCIDE_BUSQUEDA = `(
    $2::text IS NULL
    OR c.nombre ILIKE $2 ESCAPE '\\'
    OR EXISTS (
        SELECT 1
        FROM ${MIEMBROS_ACTIVOS}
        WHERE cp.chat_id = c.id AND cp.perfil_id <> $1
          AND (p.nombre ILIKE $2 ESCAPE '\\' OR p.username ILIKE $2 ESCAPE '\\')
    )
)`;

// Si no queda ningún admin (activo), "solo admins envían" deja de aplicar: si no, nadie podría
// escribir nunca más
const SOLO_ADMINS_ENVIAN = `(
    c.solo_admins_envian AND EXISTS (
        SELECT 1
        FROM ${MIEMBROS_ACTIVOS}
        WHERE cp.chat_id = c.id AND cp.rol = '${ROL_ADMIN}'
    )
)`;

// true si $2 es el único admin activo del grupo $1 y quedan otros integrantes a quienes nombrar
const ES_UNICO_ADMIN = `
    SELECT yo.rol = '${ROL_ADMIN}'
        AND NOT EXISTS (
            SELECT 1 FROM ${MIEMBROS_ACTIVOS}
            WHERE cp.chat_id = $1 AND cp.perfil_id <> $2 AND cp.rol = '${ROL_ADMIN}'
        )
        AND EXISTS (
            SELECT 1 FROM ${MIEMBROS_ACTIVOS}
            WHERE cp.chat_id = $1 AND cp.perfil_id <> $2
        ) AS es_unico_admin
    FROM chat_participantes yo
    WHERE yo.chat_id = $1 AND yo.perfil_id = $2
`;

const CAMPOS_MENSAJE = `
    m.id, m.tipo, m.contenido, m.created_at, m.remitente_id,
    p.nombre AS remitente_nombre, p.username AS remitente_username
`;

class GrupoRepository {

    // Solo los grupos donde está el perfil; `texto` los filtra.
    // El último mensaje saltea los de gente que bloqueó.
    async listarDePerfil(perfilId, texto = null) {
        try {
            const resultado = await pool.query(
                `SELECT c.id, c.nombre, c.descripcion, c.creador_id, c.foto_url, ${TOTAL_MIEMBROS} AS total_miembros,
                        ultimo.contenido AS ultimo_contenido,
                        ultimo.created_at AS ultimo_created_at,
                        ultimo.remitente_nombre AS ultimo_remitente_nombre
                 FROM chat_participantes yo
                 JOIN chats c ON c.id = yo.chat_id AND c.es_grupo = true
                 LEFT JOIN LATERAL (
                     SELECT m.contenido, m.created_at, p.nombre AS remitente_nombre
                     FROM mensajes m
                     LEFT JOIN perfiles p ON p.id = m.remitente_id
                     WHERE m.chat_id = c.id AND NOT ${SQL_BLOQUEO_A('$1', 'm.remitente_id')}
                     ORDER BY m.created_at DESC, m.id DESC
                     LIMIT 1
                 ) ultimo ON true
                 WHERE yo.perfil_id = $1 AND ${COINCIDE_BUSQUEDA}
                 ORDER BY COALESCE(ultimo.created_at, c.created_at) DESC, c.id DESC`,
                [perfilId, texto ? aPatronBusqueda(texto) : null]
            );
            return resultado.rows;
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_GRUPOS);
        }
    }

    // Crea el grupo con su creador como admin y los integrantes indicados como miembros, todo junto.
    // Devuelve el id del grupo.
    async crear(perfilId, nombre, descripcion, miembroIds = []) {
        try {
            return await enTransaccion(async (client) => {
                const creado = await client.query(
                    `INSERT INTO chats (es_grupo, nombre, descripcion, creador_id)
                     VALUES (true, $1, $2, $3)
                     RETURNING id`,
                    [nombre, descripcion, perfilId]
                );
                const grupoId = creado.rows[0].id;
                await client.query(
                    `INSERT INTO chat_participantes (chat_id, perfil_id, rol) VALUES ($1, $2, '${ROL_ADMIN}')`,
                    [grupoId, perfilId]
                );
                if (miembroIds.length > 0) {
                    await client.query(
                        `INSERT INTO chat_participantes (chat_id, perfil_id, rol)
                         SELECT $1, miembro_id, '${ROL_MIEMBRO}' FROM unnest($2::uuid[]) AS miembro_id`,
                        [grupoId, miembroIds]
                    );
                }
                return grupoId;
            });
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_GRUPOS);
        }
    }

    async obtenerPorId(grupoId, perfilId) {
        try {
            const resultado = await pool.query(
                `SELECT c.id, c.nombre, c.descripcion, c.creador_id,
                        c.foto_url, ${SOLO_ADMINS_ENVIAN} AS solo_admins_envian, c.todos_editan, c.todos_agregan,
                        (SELECT rol FROM chat_participantes WHERE chat_id = c.id AND perfil_id = $2) AS mi_rol,
                        ${TOTAL_MIEMBROS} AS total_miembros,
                        EXISTS (
                            SELECT 1 FROM chat_participantes yo
                            WHERE yo.chat_id = c.id AND yo.perfil_id = $2
                        ) AS unido
                 FROM chats c
                 WHERE c.id = $1 AND c.es_grupo = true`,
                [grupoId, perfilId]
            );
            return resultado.rows[0] ?? null;
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_GRUPOS);
        }
    }

    // bloqueado: si quien mira (lectorId) bloqueó a esa persona
    async listarMiembros(grupoId, lectorId) {
        try {
            const resultado = await pool.query(
                `SELECT p.id, p.nombre, p.username, cp.rol, ${SQL_BLOQUEO_A('$2', 'p.id')} AS bloqueado
                 FROM ${MIEMBROS_ACTIVOS}
                 WHERE cp.chat_id = $1
                 ORDER BY p.nombre ASC, p.id ASC`,
                [grupoId, lectorId]
            );
            return resultado.rows;
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_GRUPOS);
        }
    }

    // Cuáles de estos perfiles fueron sacados del grupo
    async filtrarExpulsados(grupoId, perfilIds) {
        try {
            return await consultarExpulsados(pool, grupoId, perfilIds);
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_GRUPOS);
        }
    }

    // Salir del grupo también saca del ranking del grupo (con traspaso o borrado si hace falta).
    // El único admin no puede irse si quedan integrantes: devuelve { unicoAdmin: true } sin tocar nada.
    // Se bloquea el grupo: si dos admins salen a la vez, el segundo ya ve que quedó solo.
    async quitarMiembro(grupoId, perfilId) {
        try {
            return await enTransaccion(async (client) => {
                await bloquearGrupo(client, grupoId);
                const revision = await client.query(ES_UNICO_ADMIN, [grupoId, perfilId]);
                if (revision.rows[0]?.es_unico_admin) return { unicoAdmin: true };

                await client.query(
                    'DELETE FROM chat_participantes WHERE chat_id = $1 AND perfil_id = $2',
                    [grupoId, perfilId]
                );
                await retirarDeRanking(client, grupoId, perfilId);
                return { unicoAdmin: false };
            });
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_GRUPOS);
        }
    }

    // Filtra por chat para que un cursor de otro chat no sirva para leer este
    async existeMensaje(grupoId, mensajeId) {
        try {
            const resultado = await pool.query(
                'SELECT 1 FROM mensajes WHERE id = $1 AND chat_id = $2',
                [mensajeId, grupoId]
            );
            return resultado.rows.length > 0;
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_GRUPOS);
        }
    }

    // Más recientes primero, opcionalmente anteriores a un mensaje. Sin los de gente que bloqueó lectorId.
    // El mensaje que sirve de cursor no se filtra: puede ser de alguien bloqueado después de leerlo.
    async listarMensajesRecientes(grupoId, lectorId, limite, antesDeId = null) {
        try {
            const resultado = await pool.query(
                `SELECT ${CAMPOS_MENSAJE}
                 FROM mensajes m
                 LEFT JOIN perfiles p ON p.id = m.remitente_id
                 WHERE m.chat_id = $1
                   AND NOT ${SQL_BLOQUEO_A('$4', 'm.remitente_id')}
                   AND ($3::uuid IS NULL OR (m.created_at, m.id) < (
                       SELECT cursor.created_at, cursor.id FROM mensajes cursor WHERE cursor.id = $3
                   ))
                 ORDER BY m.created_at DESC, m.id DESC
                 LIMIT $2`,
                [grupoId, limite, antesDeId, lectorId]
            );
            return resultado.rows;
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_GRUPOS);
        }
    }

    // Posteriores a un mensaje (más antiguos primero) y si hay anteriores a él, en una sola consulta:
    // la app la repite cada pocos segundos. Los dos datos filtran los bloqueados igual que
    // listarMensajesRecientes. Devuelve null si el mensaje de referencia no es de este chat.
    async listarMensajesPosteriores(grupoId, lectorId, limite, despuesDeId) {
        try {
            const resultado = await pool.query(
                `WITH referencia AS (
                     SELECT created_at, id FROM mensajes WHERE id = $3 AND chat_id = $1
                 )
                 SELECT nuevos.*,
                        EXISTS (
                            SELECT 1 FROM mensajes a
                            WHERE a.chat_id = $1 AND (a.created_at, a.id) < (r.created_at, r.id)
                              AND NOT ${SQL_BLOQUEO_A('$4', 'a.remitente_id')}
                        ) AS hay_anteriores
                 FROM referencia r
                 LEFT JOIN LATERAL (
                     SELECT ${CAMPOS_MENSAJE}
                     FROM mensajes m
                     LEFT JOIN perfiles p ON p.id = m.remitente_id
                     WHERE m.chat_id = $1 AND (m.created_at, m.id) > (r.created_at, r.id)
                       AND NOT ${SQL_BLOQUEO_A('$4', 'm.remitente_id')}
                     ORDER BY m.created_at ASC, m.id ASC
                     LIMIT $2
                 ) nuevos ON true
                 ORDER BY nuevos.created_at ASC, nuevos.id ASC`,
                [grupoId, limite, despuesDeId, lectorId]
            );
            if (resultado.rows.length === 0) return null;
            // Sin mensajes nuevos queda una fila con las columnas del mensaje en null
            return {
                filas: resultado.rows.filter(fila => fila.id !== null),
                hayAnteriores: resultado.rows[0].hay_anteriores,
            };
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_GRUPOS);
        }
    }

    async crearMensaje(grupoId, remitenteId, contenido) {
        try {
            return await insertarMensaje(pool, { grupoId, remitenteId, contenido });
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_GRUPOS);
        }
    }
}

export default GrupoRepository;
