/**
 * Emoji por especie. El catálogo tblEspecies es editable por el usuario,
 * así que el match es por palabra clave (sin acentos, case-insensitive)
 * y cualquier especie no reconocida cae al emoji default 🐾.
 */

const EMOJI_DEFAULT = '🐾';

const EMOJI_POR_PALABRA: [RegExp, string][] = [
  [/perr|canin|dog/, '🐶'],
  [/gat|felin|cat/, '🐱'],
  [/ave|pajar|loro|peric|canari|cotorr|aguil/, '🦜'],
  [/conej/, '🐰'],
  [/roedor|hamster|cuy|rata|raton|jerbo|ardilla/, '🐹'],
  [/reptil|iguan|lagart|gecko|camaleon/, '🦎'],
  [/tortug/, '🐢'],
  [/serpient|vibor/, '🐍'],
  [/pez|pece|goldfish|betta/, '🐠'],
  [/caball|equin|yegua|poni|pony/, '🐴'],
  [/cerd|puerc|mini ?pig/, '🐷'],
  [/cabra|chiv|borreg|ovej/, '🐑'],
  [/vaca|bovin|res|toro/, '🐮'],
  [/huron/, '🦡'],
  [/erizo/, '🦔'],
];

/** Devuelve el emoji de una especie (🐾 si no se reconoce o viene vacía). */
export function emojiEspecie(especie?: string | null): string {
  if (!especie) return EMOJI_DEFAULT;

  const normalizada = especie
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

  for (const [regex, emoji] of EMOJI_POR_PALABRA) {
    if (regex.test(normalizada)) return emoji;
  }
  return EMOJI_DEFAULT;
}

/** "🐶 Perro" — nombre de especie con su emoji adelante. */
export function especieConEmoji(especie?: string | null): string {
  if (!especie) return '';
  return `${emojiEspecie(especie)} ${especie}`;
}
