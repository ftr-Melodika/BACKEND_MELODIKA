// Lista del filtro de textos (filtroOfensivo.js). Se edita a mano: en minúsculas, sin tildes y en singular.
// Solo lo grave: lo cotidiano ("boludo", "mierda", "carajo") se deja pasar a propósito.
//
// No sumar palabras que también son otra cosa: "concha" y "kike" son nombres, "verga" es un apellido,
// "fag" son los acordes F A G, "negro" y "retrasado" se usan sin insultar. Para esas, poner la frase entera.
export const OFENSIVAS = [
    // Insultos fuertes
    'puta', 'putita', 'puton', 'reputa', 'hdp', 'hijoputa', 'hijueputa', 'malparido', 'malparida',
    'conchudo', 'conchuda', 'conchatumadre',
    'hijo de puta', 'hija de puta', 'tu puta madre', 'concha de tu madre', 'concha tu madre', 'concha de tu hermana',
    'sos una perra', 'sos una zorra', 'eres una perra', 'eres una zorra',
    'motherfucker', 'cunt', 'whore', 'slut',

    // Odio
    'puto', 'putito', 'maricon', 'trolo', 'sidoso', 'sudaca', 'mogolico', 'mogolica', 'retrasado mental', 'retrasada mental',
    'negro de mierda', 'negra de mierda', 'judio de mierda', 'judia de mierda', 'gordo de mierda', 'gorda de mierda',
    'villero de mierda', 'villera de mierda', 'indio de mierda', 'india de mierda',
    'bolita de mierda', 'paragua de mierda', 'boliviano de mierda', 'paraguayo de mierda', 'peruano de mierda',
    'heil hitler', 'viva hitler', 'nigger', 'nigga', 'faggot', 'tranny',

    // Sexual explícito
    'pija', 'poronga', 'porno', 'pornografia', 'chupapija', 'chupaverga', 'comepija', 'garcharte', 'nudes',
    'chupame la verga', 'chupa la verga', 'comeme la verga', 'chupame la concha', 'te voy a coger', 'quiero cogerte',

    // Amenazas y empujar a alguien a hacerse daño
    'matate', 'suicidate', 'ahorcate', 'morite', 'pegate un tiro', 'cortate las venas', 'ojala te mueras',
    'te voy a matar', 'te voy a violar', 'te voy a cagar a tiros', 'kill yourself', 'kys',
];

// Expresiones de enojo o de risa que no van contra nadie, aunque tengan adentro una palabra de la lista
export const PERMITIDAS = [
    'la puta madre', 'la reputa madre', 'de puta madre', 'que puta madre', 'putas ganas', 'matate de risa',
];
