import { OFENSIVAS, PERMITIDAS } from './palabrasOfensivas.js';

// Letras disfrazadas: "m4t4te", "put@"
const DISFRACES = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's' };

// Cada letra puede venir repetida ("puuuta"), pero "perra" sigue pidiendo dos erres: "pera" no coincide
const aPatron = (palabra) => [...palabra].map(letra => `${letra}+`).join('');
const PLURAL = '(?:e*s+)?';

const unirPatrones = (textos, separador) => textos
    .map(texto => texto.split(' ').map(aPatron).join(separador) + PLURAL)
    .join('|');

const PERMITIDA = new RegExp(` (?:${unirPatrones(PERMITIDAS, ' ')})(?= )`, 'g');
const FRASES = OFENSIVAS.filter(texto => texto.includes(' '));
const PALABRAS = OFENSIVAS.filter(texto => !texto.includes(' '));
const FRASE = new RegExp(` (?:${unirPatrones(FRASES, ' ')})(?= )`);
const PALABRA = new RegExp(` (?:${unirPatrones(PALABRAS, ' ')})(?= )`);
// Las frases también se buscan pegadas y con algo alrededor, como en un username: "elhijodeputa99".
// Las palabras sueltas no, porque están dentro de otras: "computadora", "disputa".
const FRASE_PEGADA = new RegExp(unirPatrones(FRASES, ''));

// Saca tildes, mayúsculas y caracteres invisibles. Deja hasta dos letras iguales seguidas
// para que un texto larguísimo de una sola letra no haga trabajar de más a la búsqueda.
const normalizar = (texto) => texto
    .normalize('NFKD')
    .replace(/[\p{M}\p{Cf}]/gu, '')
    .toLowerCase()
    .replace(/(.)\1{2,}/gu, '$1$1');

// Junta las letras sueltas: "p u t a" y "p.u.t.a" quedan como una sola palabra
const juntarLetrasSueltas = (palabras) => {
    const juntas = [];
    let anteriorSuelta = false;
    for (const palabra of palabras) {
        const suelta = palabra.length === 1;
        if (suelta && anteriorSuelta) juntas[juntas.length - 1] += palabra;
        else juntas.push(palabra);
        anteriorSuelta = suelta;
    }
    return juntas;
};

const contieneOfensa = (palabras) => {
    const texto = ` ${juntarLetrasSueltas(palabras).join(' ')} `;
    // Las expresiones permitidas perdonan palabras sueltas, no frases: "hijo de puta madre" no pasa
    return FRASE.test(texto) || FRASE_PEGADA.test(texto) || PALABRA.test(texto.replace(PERMITIDA, ' '));
};

// `campo` es cómo empieza la oración: "El nombre", "Tu mensaje"
export const mensajeOfensivo = (campo) => `${campo} tiene palabras que no están permitidas.`;

// true si el texto tiene insultos graves, odio, contenido sexual explícito o amenazas
export const esOfensivo = (texto) => {
    if (typeof texto !== 'string') return false;
    const palabras = normalizar(texto).match(/[a-z0-9@$]*[a-z][a-z0-9@$]*/g) ?? [];

    const sinDisfraz = palabras.map(palabra => palabra.replace(/[013457@$]/g, signo => DISFRACES[signo]));
    const soloLetras = palabras.map(palabra => palabra.replace(/[^a-z]/g, '')); // "puta123", "@puta"
    return contieneOfensa(sinDisfraz) || contieneOfensa(soloLetras);
};
