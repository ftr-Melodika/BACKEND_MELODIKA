import { createHash } from 'node:crypto';

// Huella del email (SHA-256 en minúsculas y sin espacios): sirve para reconocer el correo sin guardarlo
export const hashEmail = (email) =>
    createHash('sha256').update(String(email ?? '').trim().toLowerCase()).digest('hex');
