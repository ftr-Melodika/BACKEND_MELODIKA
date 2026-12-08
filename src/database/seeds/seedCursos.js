// Archivo: src/database/seeds/seedCursos.js
// Pone en la base los cursos de guitarra de cursosGuitarra.js. Antes hay que aplicar la migración 018.
//
//   npm run seed:cursos -- --probar        Valida todo contra la BD, sin escribir nada
//   npm run seed:cursos -- --simular [--migracion 001_x.sql]
//                                          Hace todo (con la migración, si se indica) y lo deshace:
//                                          muestra qué cambiaría sin guardar nada
//   npm run seed:cursos                    Guarda un backup en backups/ y actualiza los cursos
//   npm run seed:cursos -- --desde-cero    Como el normal, pero primero borra TODOS los cursos de guitarra con su
//                                          progreso: los alumnos arrancan de cero (sirve también con --simular)
//   npm run seed:cursos -- --restaurar backups/cursos-XXXX.json   Vuelve al backup
//   Con --forzar se permite borrar progreso de alumnos (lecciones que salen, --desde-cero o avances
//   posteriores al backup al restaurar). Sin él, el seed se niega y no cambia nada.
//
// Cada lección se identifica por su `clave` (ver sincronizarCursos.js): se puede renombrar, mover o
// renumerar sin perder progreso. Los cursos de guitarra que no están en el archivo se borran.
// Todo corre en una transacción: si algo falla, la base queda como estaba.
import { readFileSync } from 'node:fs';
import { conectar, enTransaccionScript, esNombreMigracionValido, leerFlags } from '../clienteScript.js';
import { CURSOS } from './cursosGuitarra.js';
import { validarCursos } from './validarCursos.js';
import { sincronizarCursos } from './sincronizarCursos.js';
import { leerDatosDeCursos, restaurarCursos } from './respaldoCursos.js';
import { guardarBackup } from './respaldo.js';

const flags = leerFlags();
const probar = flags.tiene('probar');
const simular = flags.tiene('simular');
const forzar = flags.tiene('forzar');
const desdeCero = flags.tiene('desde-cero');
const migracion = flags.valor('migracion');
const restaurar = flags.valor('restaurar');

function leerMigracion(archivo) {
  if (!esNombreMigracionValido(archivo)) throw new Error(`Nombre de migración inválido: ${archivo}`);
  return readFileSync(new URL(`../migrations/${archivo}`, import.meta.url), 'utf8');
}

async function backup(client) {
  const datos = await leerDatosDeCursos(client);
  const archivo = guardarBackup('cursos', datos);
  console.log(`Backup: ${archivo} (${datos.cursos.length} cursos, ${datos.ejercicios.length} ejercicios, ${datos.progreso_ejercicios.length} progresos de ejercicio, ${datos.progreso_cursos.length} de curso)`);
}

async function cargar(client) {
  if (simular && migracion) await client.query(leerMigracion(migracion));

  const { errores, total } = await validarCursos(client, CURSOS);
  if (errores.length) throw new Error(`Hay errores, no se cargó nada:\n- ${errores.join('\n- ')}`);
  console.log(`Validación OK: ${CURSOS.length} cursos, ${total} lecciones.`);
  if (probar) return;

  if (!simular) await backup(client);
  await sincronizarCursos(client, CURSOS, { desdeCero, forzar });
}

async function volverAlBackup(client) {
  const datos = JSON.parse(readFileSync(restaurar, 'utf8'));
  await restaurarCursos(client, datos, { forzar });
  console.log(`Backup del ${datos.fecha}: ${datos.cursos.length} cursos, ${datos.ejercicios.length} ejercicios.`);
}

async function main() {
  if (flags.tiene('restaurar') && !restaurar) throw new Error('Indicá el archivo: --restaurar backups/cursos-XXXX.json');
  const sinGuardar = simular || probar;
  const client = await conectar();
  try {
    await enTransaccionScript(client, restaurar ? volverAlBackup : cargar, { simular: sinGuardar });
    if (sinGuardar) console.log('No se guardó nada.');
    else console.log(restaurar ? 'Backup restaurado.' : 'Cursos actualizados.');
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error('Error, la base quedó como estaba:', error.message);
  process.exitCode = 1;
});
