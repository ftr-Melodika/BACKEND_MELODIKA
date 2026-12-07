// El script de Gmail (docs/borrar-mails-denuncias.gs) con una casilla falsa
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const leer = (ruta) => fs.readFileSync(new URL(`../../../${ruta}`, import.meta.url), 'utf8');
const script = leer('docs/borrar-mails-denuncias.gs');
const UN_DIA_MS = 24 * 60 * 60 * 1000;

const crearMail = (asunto, dias, enPapelera = false) => {
    const mail = {
        movido: false,
        getSubject: () => asunto,
        getDate: () => new Date(Date.now() - dias * UN_DIA_MS),
        isInTrash: () => enPapelera,
        moveToTrash: () => { mail.movido = true; },
    };
    return mail;
};

const cargar = (mails = []) => {
    const relojes = [];
    const reloj = { timeBased: () => reloj, everyDays: () => reloj, atHour: () => reloj, create: () => relojes.push('nuevo') };
    const entorno = vm.createContext({
        console: { log() {} },
        GmailApp: { search: () => [{ getMessages: () => mails }] },
        ScriptApp: {
            getProjectTriggers: () => [...relojes],
            deleteTrigger: () => relojes.pop(),
            newTrigger: (nombre) => { assert.equal(typeof entorno[nombre], 'function'); return reloj; },
        },
    });
    vm.runInContext(script, entorno);
    return { entorno, relojes };
};

test('manda a la papelera solo las denuncias viejas, aunque estén en la misma conversación', () => {
    const mails = [
        crearMail('[Melodika] Denuncia de mensaje (acoso)', 60),
        crearMail('Re: [Melodika] Denuncia de mensaje (acoso)', 60),
        crearMail('[Melodika] Denuncia de mensaje (acoso)', 10),
        crearMail('[Melodika] Feedback - denuncia', 200),
        crearMail('[Melodika] Denuncia de perfil (spam)', 70, true),
    ];
    cargar(mails).entorno.borrarMailsDeDenuncias();
    assert.deepEqual(mails.map(m => m.movido), [true, true, false, false, false]);
});

test('activar dos veces deja un solo reloj', () => {
    const { entorno, relojes } = cargar();
    entorno.activar();
    entorno.activar();
    assert.equal(relojes.length, 1);
});

test('busca el mismo asunto que manda el backend', () => {
    const asunto = /ASUNTO_DENUNCIA = '([^']+)'/.exec(leer('src/modulos/moderacion/services/denunciaService.js'))[1];
    assert.ok(script.includes(`var ASUNTO = '${asunto}'`));
});
