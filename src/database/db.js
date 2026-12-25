import pg from 'pg';
import dotenv from 'dotenv';
import { SSL_SUPABASE } from './clienteScript.js';

dotenv.config();

const { Pool } = pg;

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // El modo sesión del pooler (puerto 5432) admite pocas conexiones y la base es compartida
  max: 5,
  // Sin tope, un pedido queda colgado esperando una conexión libre
  connectionTimeoutMillis: 10_000,
  // Misma excepción de certificado que las migraciones y los seeds (ver clienteScript.js)
  ssl: { ...SSL_SUPABASE },
});

// Sin este manejador, un corte en una conexión inactiva tumba todo el proceso
pool.on('error', (err) => {
  console.error('Error en una conexión inactiva de la base:', err.message);
});

pool.connect((err, client, release) => {
  if (err) {
    return console.error('Error adquiriendo el cliente', err.stack);
  }

  console.log('Conexión exitosa a Supabase PostgreSQL');
  release();
});

export { pool };