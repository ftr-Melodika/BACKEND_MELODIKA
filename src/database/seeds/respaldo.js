// Archivo: src/database/seeds/respaldo.js
// Backups en JSON de los seeds (carpeta backups/, que git ignora) y su carga de vuelta.
import { mkdirSync, writeFileSync } from 'node:fs';

const CARPETA = 'backups';
const NOMBRE_COLUMNA = /^[a-z_][a-z0-9_]*$/;

// Guarda `datos` (con su `fecha` en formato ISO) y devuelve la ruta del archivo
export function guardarBackup(prefijo, datos) {
  mkdirSync(CARPETA, { recursive: true });
  const archivo = `${CARPETA}/${prefijo}-${datos.fecha.replace(/[:.]/g, '-')}.json`;
  writeFileSync(archivo, JSON.stringify(datos, null, 2));
  return archivo;
}

// Inserta filas tal cual estaban (todas sus columnas), en una sola consulta.
// `tabla` tiene que ser un nombre fijo del código; las columnas salen del archivo, por eso se revisan.
export async function insertarFilas(client, tabla, filas) {
  if (!filas?.length) return;
  const columnas = Object.keys(filas[0]);
  if (!columnas.every((c) => NOMBRE_COLUMNA.test(c))) throw new Error(`El backup tiene columnas inválidas en ${tabla}`);
  const lista = columnas.join(', ');
  await client.query(
    `INSERT INTO ${tabla} (${lista}) SELECT ${lista} FROM jsonb_populate_recordset(NULL::public.${tabla}, $1::jsonb)`,
    [JSON.stringify(filas)],
  );
}
