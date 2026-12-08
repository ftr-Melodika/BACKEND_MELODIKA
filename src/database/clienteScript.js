// Archivo: src/database/clienteScript.js
// Lo que comparten los scripts de base (seeds y migraciones): conexión, transacción y flags.
// El servidor usa de acá solo la configuración SSL (el pool vive en db.js).
import pg from 'pg';
import dotenv from 'dotenv';

// El certificado del pooler de Supabase no lo firma una autoridad pública: la excepción
// se limita a las conexiones a la base en vez de a todo el proceso
export const SSL_SUPABASE = Object.freeze({ rejectUnauthorized: false });

// Número de tres cifras, guion bajo y nombre: sin barras ni "..", así no se sale de la carpeta
const NOMBRE_MIGRACION = /^\d{3}_[\w-]+\.sql$/;
export const esNombreMigracionValido = (archivo) => typeof archivo === 'string' && NOMBRE_MIGRACION.test(archivo);

// Cliente único ya conectado; quien lo pide tiene que cerrarlo con client.end()
export async function conectar() {
  dotenv.config(); // acá y no al importar: db.js usa este archivo y carga el .env por su cuenta
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { ...SSL_SUPABASE } });
  await client.connect();
  return client;
}

// Ejecuta `operacion(client)` en una transacción: si algo falla no queda nada guardado.
// Con `simular` hace todo y al final lo deshace.
export async function enTransaccionScript(client, operacion, { simular = false } = {}) {
  await client.query('BEGIN');
  try {
    const resultado = await operacion(client);
    await client.query(simular ? 'ROLLBACK' : 'COMMIT');
    return resultado;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  }
}

// Flags de la línea de comandos: tiene('simular') -> --simular; valor('restaurar') -> lo que sigue a --restaurar
export function leerFlags(args = process.argv.slice(2)) {
  const posicion = (nombre) => args.indexOf(`--${nombre}`);
  return {
    args,
    tiene: (nombre) => posicion(nombre) !== -1,
    valor: (nombre) => (posicion(nombre) === -1 ? null : args[posicion(nombre) + 1] ?? null),
  };
}
