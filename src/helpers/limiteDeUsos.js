import { CacheTemporal } from './cacheTemporal.js';

// Tope de usos por clave dentro de una ventana de tiempo. Vive en memoria: se reinicia con el servidor.
export class LimiteDeUsos {
    constructor({ maximo, ventanaMs, maximoClaves = 5000 }) {
        this.maximo = maximo;
        this.ventanaMs = ventanaMs;
        this.usos = new CacheTemporal({ duracionMs: ventanaMs, maximo: maximoClaves });
    }

    // Anota el uso antes de hacer la operación, para que dos pedidos a la vez no pasen el tope.
    // Devuelve una función que lo devuelve (si la operación falla), o null si no queda cupo.
    reservar(clave) {
        const ahora = Date.now();
        const vigentes = (this.usos.obtener(clave) ?? []).filter((uso) => ahora - uso.momento < this.ventanaMs);
        if (vigentes.length >= this.maximo) return null;

        const nuevo = { momento: ahora };
        this.usos.guardar(clave, [...vigentes, nuevo]);
        return () => this.usos.guardar(clave, (this.usos.obtener(clave) ?? []).filter((uso) => uso !== nuevo));
    }
}
