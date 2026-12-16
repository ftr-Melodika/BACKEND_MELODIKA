import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_KEY || process.env.SUPABASE_SERVICE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('Missing SUPABASE_URL or SUPABASE key in environment variables');
}

// Cliente compartido: solo para verificar tokens (nunca inicia sesión)
export const supabase = createClient(supabaseUrl, supabaseKey);

// Cliente con la clave secreta: solo para guardar y borrar fotos en Storage (no pasa por RLS).
// null si falta SUPABASE_SERVICE_KEY: entonces no se pueden subir fotos.
const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY;
if (!supabaseServiceKey) {
  console.warn('Falta SUPABASE_SERVICE_KEY: no se van a poder guardar fotos');
}
export const supabaseServicio = supabaseServiceKey
  ? createClient(supabaseUrl, supabaseServiceKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
    })
  : null;

// Cliente aparte para todo lo que abre sesiones (login, registro, refresh...): no guarda sesión ni
// auto-refresca en el servidor, así la sesión de un usuario no queda pegada al cliente compartido.
export const crearClienteAuth = () => createClient(supabaseUrl, supabaseKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
});
