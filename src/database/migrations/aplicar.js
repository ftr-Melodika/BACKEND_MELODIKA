// Archivo: src/database/migrations/aplicar.js
// Aplica un archivo .sql de esta carpeta en una transacción.
//   npm run migrar -- 001_practica_ritmo.sql
import { readFileSync } from 'node:fs';
import { conectar, enTransaccionScript, esNombreMigracionValido, leerFlags } from '../clienteScript.js';

const [archivo] = leerFlags().args;
if (!esNombreMigracionValido(archivo)) {
  console.error('Indicá un archivo de esta carpeta: npm run migrar -- 001_practica_ritmo.sql');
  process.exit(1);
}

const sql = readFileSync(new URL(`./${archivo}`, import.meta.url), 'utf8');
let client;

try {
  client = await conectar();
  await enTransaccionScript(client, () => client.query(sql));
  console.log(`Aplicada: ${archivo}`);
} catch (error) {
  console.error(`No se aplicó ${archivo}:`, error.message);
  process.exitCode = 1;
} finally {
  await client?.end();
}
