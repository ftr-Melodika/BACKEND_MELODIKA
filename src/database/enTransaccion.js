import { pool } from './db.js';

// Ejecuta varias consultas como una sola: o se guardan todas o ninguna.
// `operacion` recibe el cliente con el que tiene que consultar.
export async function enTransaccion(operacion) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const resultado = await operacion(client);
        await client.query('COMMIT');
        return resultado;
    } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
    } finally {
        client.release();
    }
}
