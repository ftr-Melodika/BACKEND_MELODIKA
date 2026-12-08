// Archivo: src/database/seeds/seedCanciones.js
// Pone en la base las canciones de canciones.js (tabla canciones_practica, la crea la migración 002_canciones.sql; género, portada y dificultad, la 009).
//
//   npm run seed:canciones -- --probar     Solo valida el archivo, sin conectarse a la base
//   npm run seed:canciones -- --simular    Hace todo y lo deshace: muestra qué cambiaría
//   npm run seed:canciones                 Guarda un backup en backups/ y actualiza las canciones
//   npm run seed:canciones -- --forzar     Permite borrar canciones que tienen favoritas o estrellas
//
// Cada canción se identifica por su id: si existe se actualiza, si es nueva se crea y si ya no
// está en el archivo se borra (nunca si la usa una lección). Todo corre en una transacción: si algo
// falla, la base queda igual.
import { conectar, enTransaccionScript, leerFlags } from '../clienteScript.js';
import { CANCIONES } from './canciones.js';
import { CURSOS } from './cursosGuitarra.js';
import { validarCanciones } from './validarCanciones.js';
import { leerDatosDeCanciones, sincronizarCanciones } from './sincronizarCanciones.js';
import { guardarBackup } from './respaldo.js';

const flags = leerFlags();
const probar = flags.tiene('probar');
const simular = flags.tiene('simular');
const forzar = flags.tiene('forzar');

async function cargar(client) {
  if (!simular) console.log(`Backup: ${guardarBackup('canciones', await leerDatosDeCanciones(client))}`);
  await sincronizarCanciones(client, CANCIONES, CURSOS, { forzar });
}

async function main() {
  const errores = validarCanciones(CANCIONES, CURSOS);
  if (errores.length) throw new Error(`El archivo de canciones tiene errores:\n- ${errores.join('\n- ')}`);
  console.log(`${CANCIONES.length} canciones válidas.`);
  if (probar) return;

  const client = await conectar();
  try {
    await enTransaccionScript(client, cargar, { simular });
    console.log(simular ? 'Simulación: no se guardó nada.' : 'Canciones actualizadas.');
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error('No se actualizaron las canciones:', error.message);
  process.exitCode = 1;
});
