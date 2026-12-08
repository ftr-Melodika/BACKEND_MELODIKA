// Espera una promesa solo hasta `ms`: pasado ese tiempo lanza lo que devuelva `crearError`.
// La operación original no se puede cortar y sigue en segundo plano; si después falla,
// Promise.race ya la tiene atendida (no queda como promesa rechazada sin manejar).
export async function conLimiteDeTiempo(promesa, ms, crearError) {
    let temporizador;
    const limite = new Promise((_, rechazar) => {
        temporizador = setTimeout(() => rechazar(crearError()), ms);
    });
    try {
        return await Promise.race([promesa, limite]);
    } finally {
        clearTimeout(temporizador);
    }
}
