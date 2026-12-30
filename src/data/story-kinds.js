// The kind and the section of a story: the value that is saved, and the words shown for it (see say.js).
export const KINDS = [['story', 'Story'], ['object', 'Object'], ['language', 'Language'], ['music', 'Music'], ['tradition', 'Tradition'], ['place', 'Place']];
export const SECTIONS = [['stories', 'Stories'], ['objects-art', 'Objects and art'], ['languages-proverbs', 'Languages and proverbs'], ['music-dance', 'Music and dance'], ['traditions-daily-life', 'Traditions and daily life'], ['places-history', 'Places and history']];
export const labelOf = (pairs, value) => pairs.find(([saved]) => saved === value)?.[1] || value;
