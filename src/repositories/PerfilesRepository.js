import { pool } from '../database/db.js';
import { enTransaccion } from '../database/enTransaccion.js';
import { retirarDeRanking } from './transacciones/retiroRanking.js';
import Perfil from '../entities/Perfiles.js';
import { manejarErrorDB } from '../helpers/manejoErrores/manejarErrorDB.js';
import { MENSAJES_ERROR_DB } from '../helpers/manejoErrores/mensajesErrorDB.js';

// Zona horaria usada para decidir qué es "hoy" en la racha
const ZONA_HORARIA = 'America/Argentina/Buenos_Aires';

// Días de calendario que se pueden dejar pasar sin practicar sin perder la racha.
// 1 = practicó ayer: sigue. 2 o más días desde la última práctica: la racha vuelve a 0.
export const DIAS_MAXIMOS_SIN_PRACTICAR = 1;

// Días desde el último día que sumó racha (hora argentina). Sin ninguna práctica registrada, 999.
// Se usa en la tabla perfiles con el alias `p`.
const SQL_DIAS_SIN_PRACTICAR = `
    COALESCE(
        (NOW() AT TIME ZONE '${ZONA_HORARIA}')::date
        - (
            SELECT MAX(e.created_at AT TIME ZONE '${ZONA_HORARIA}')::date
            FROM eventos e
            WHERE e.perfil_id = p.id AND e.nombre = 'racha_diaria'
          ),
        999
    )`;

// Racha que se muestra: la guardada, o 0 si ya pasaron más días de los permitidos sin practicar.
// Se calcula al leer (la tabla no se modifica). Usar con la tabla perfiles con alias `p`.
export const SQL_RACHA_VIGENTE = `
    (CASE WHEN ${SQL_DIAS_SIN_PRACTICAR} > ${DIAS_MAXIMOS_SIN_PRACTICAR}
          THEN 0 ELSE COALESCE(p.racha, 0) END)`;

// Fila de la tabla perfiles -> entidad (si la consulta trae racha_vigente, esa es la racha real)
const aPerfil = (row) => new Perfil(
    row.id, row.cuenta_id, row.nombre, row.username, row.avatar_url, row.pais, row.fecha_nacimiento,
    row.genero, row.xp, row.racha_vigente ?? row.racha, row.instrumento_actual_id, row.activo,
    row.es_publico === true, row.es_zurdo === true
);

const SQL_INSERTAR_PERFIL = `
    INSERT INTO perfiles (cuenta_id, nombre, username, avatar_url, pais, fecha_nacimiento, genero, es_zurdo)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    RETURNING *;
`;

const valoresNuevoPerfil = (cuentaId, datosPerfil) => [
    cuentaId,
    datosPerfil.nombre,
    datosPerfil.username,
    datosPerfil.avatarUrl || null,
    datosPerfil.pais,
    datosPerfil.fecha_nacimiento || null,
    datosPerfil.genero || null,
    datosPerfil.esZurdo === true
];

class PerfilRepository {

    // Trae todos los perfiles activos de una cuenta específica
    async obtenerPorCuentaId(cuentaId) {
        try {
            const query = `SELECT p.*, ${SQL_RACHA_VIGENTE} AS racha_vigente
                           FROM perfiles p WHERE p.cuenta_id = $1 AND p.activo = true`;
            const resultado = await pool.query(query, [cuentaId]);
            
            // Transformamos cada fila de la BD en un objeto de nuestra Entidad
            return resultado.rows.map(row => aPerfil(row));
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.BUSCAR_PERFILES);
        }
    }
    
    // Inserta un nuevo perfil en la base de datos
    async crearPerfil(cuentaId, datosPerfil) {
        try {
            const resultado = await pool.query(SQL_INSERTAR_PERFIL, valoresNuevoPerfil(cuentaId, datosPerfil));
            return aPerfil(resultado.rows[0]);
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.CREAR_PERFIL);
        }
    }

    // Crea el perfil solo si hay lugar y el nombre no se repite, todo en una transacción.
    // Se bloquea la fila de la cuenta: dos pedidos simultáneos de la misma cuenta hacen fila
    // y el segundo ya ve al perfil recién creado por el primero.
    // Devuelve { perfil }, { limiteAlcanzado: true } o { nombreDuplicado: true }.
    async crearSiHayLugar(cuentaId, datosPerfil, maximo) {
        try {
            return await enTransaccion(async (client) => {
                await client.query('SELECT id FROM cuentas WHERE id = $1 FOR UPDATE', [cuentaId]);

                const existentes = await client.query(
                    'SELECT nombre FROM perfiles WHERE cuenta_id = $1 AND activo = true',
                    [cuentaId]
                );
                if (existentes.rows.length >= maximo) return { limiteAlcanzado: true };

                const nombreNuevo = datosPerfil.nombre.toLowerCase();
                if (existentes.rows.some(fila => fila.nombre.toLowerCase() === nombreNuevo)) {
                    return { nombreDuplicado: true };
                }

                const insertado = await client.query(SQL_INSERTAR_PERFIL, valoresNuevoPerfil(cuentaId, datosPerfil));
                return { perfil: aPerfil(insertado.rows[0]) };
            });
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.CREAR_PERFIL);
        }
    }

    // La racha NO puede usar perfiles.updated_at: un trigger lo pisa en cada UPDATE
    // (por ejemplo al sumar XP), y entonces siempre parecería que "ya entró hoy".
    // Guardamos cada día de práctica como un evento 'racha_diaria' en la tabla eventos.
    async actualizarRachaDiaria(perfilId) {
        try {
            return await enTransaccion(async (client) => {
                // Días de calendario (hora argentina) desde el último día que sumó racha.
                // Si nunca sumó, usamos 999 para que arranque una racha nueva.
                const info = await client.query(`
                    SELECT p.racha, ${SQL_DIAS_SIN_PRACTICAR} AS dias_pasados
                    FROM perfiles p
                    WHERE p.id = $1
                    FOR UPDATE
                `, [perfilId]);

                // Solo hubo una lectura: no hay nada que revertir
                if (info.rows.length === 0) return undefined;

                const { racha, dias_pasados } = info.rows[0];
                if (dias_pasados === 0) {
                    // Ya sumó racha hoy: no suma ni pierde
                    return { racha: racha ?? 0, dias_pasados };
                }

                const nuevaRacha = dias_pasados <= DIAS_MAXIMOS_SIN_PRACTICAR ? (racha ?? 0) + 1 : 1;
                await client.query('UPDATE perfiles SET racha = $1 WHERE id = $2', [nuevaRacha, perfilId]);
                await client.query(
                    `INSERT INTO eventos (perfil_id, nombre, datos) VALUES ($1, 'racha_diaria', $2)`,
                    [perfilId, JSON.stringify({ racha: nuevaRacha })]
                );

                return { racha: nuevaRacha, dias_pasados };
            });
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.ACTUALIZAR_RACHA);
        }
    }

    // Realiza un borrado lógico del perfil. Los rankings que creó pasan a otra persona.
    async eliminarPerfil(perfilId, cuentaId) {
        try {
            const query = `
                UPDATE perfiles
                SET activo = false
                WHERE id = $1 AND cuenta_id = $2 AND activo = true
                RETURNING id;
            `;

            return await enTransaccion(async (client) => {
                const resultado = await client.query(query, [perfilId, cuentaId]);

                // Si rowCount es 0, el perfil no existía, ya estaba borrado o es de otra cuenta.
                if (resultado.rowCount === 0) return false;

                const creados = await client.query(
                    'SELECT chat_id FROM grupo_rankings WHERE creador_id = $1 ORDER BY chat_id',
                    [perfilId]
                );
                for (const { chat_id: grupoId } of creados.rows) {
                    await retirarDeRanking(client, grupoId, perfilId);
                }
                return true;
            });
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.ELIMINAR_PERFIL);
        }
    }

    async actualizarPerfil(perfilId, cuentaId, datosPerfil) {
        try {
            // es_publico solo entra si lo mandaron: `false` es un valor válido y COALESCE con `|| null` lo perdería
            const cambiaPrivacidad = datosPerfil.esPublico !== undefined;
            // es_zurdo, igual: solo entra si lo mandaron ($8 o $9 según haya o no privacidad)
            const cambiaZurdo = datosPerfil.esZurdo !== undefined;
            const posZurdo = cambiaPrivacidad ? 9 : 8;
            const query = `
                UPDATE perfiles
                SET
                    nombre = COALESCE($1, nombre),
                    avatar_url = COALESCE($2, avatar_url),
                    pais = COALESCE($3, pais),
                    fecha_nacimiento = COALESCE($4, fecha_nacimiento),
                    genero = COALESCE($5, genero),
                    ${cambiaPrivacidad ? 'es_publico = $8,' : ''}
                    ${cambiaZurdo ? `es_zurdo = $${posZurdo},` : ''}
                    updated_at = NOW()
                WHERE id = $6 AND cuenta_id = $7 AND activo = true
                RETURNING *;
            `;

            const values = [
                datosPerfil.nombre || null,
                datosPerfil.avatarUrl || null,
                datosPerfil.pais || null,
                datosPerfil.fecha_nacimiento || null,
                datosPerfil.genero || null,
                perfilId,
                cuentaId
            ];
            if (cambiaPrivacidad) values.push(datosPerfil.esPublico);
            if (cambiaZurdo) values.push(datosPerfil.esZurdo);

            const resultado = await pool.query(query, values);
            
            if (resultado.rows.length === 0) {
                return null; // No encontró el perfil o no es de esa cuenta
            }

            const perfil = resultado.rows[0];
            return aPerfil(perfil);
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.ACTUALIZAR_PERFIL);
        }
    }

    // Busca un perfil específico por su ID sin importar su estado
    async obtenerPorId(perfilId) {
        try {
            const query = `SELECT p.*, ${SQL_RACHA_VIGENTE} AS racha_vigente
                           FROM perfiles p WHERE p.id = $1`;
            const resultado = await pool.query(query, [perfilId]);
            
            if (resultado.rows.length === 0) {
                return null;
            }
            
            const row = resultado.rows[0];
            // Mapeamos a tu entidad Perfil
            return aPerfil(row);
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.OBTENER_PERFIL_POR_ID);
        }
    }

    // Búsqueda exacta sin distinguir mayúsculas; solo perfiles activos.
    // Devuelve únicamente datos públicos (no es la entidad completa).
    async obtenerActivoPorUsername(username) {
        try {
            const resultado = await pool.query(
                `SELECT id, nombre, username, avatar_url
                 FROM perfiles
                 WHERE lower(username) = lower($1) AND activo = true`,
                [username]
            );
            return resultado.rows[0] ?? null;
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.BUSCAR_PERFILES);
        }
    }

}

export default PerfilRepository;