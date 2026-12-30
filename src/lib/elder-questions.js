// Questions to ask a parent or grandparent. Written by an AI assistant and NOT YET REVIEWED by the owner.
// They are open and general: none may assume a religion, a job, a family shape, a place or a custom.
// After reading them all in the three languages, set ELDER_QUESTIONS_REVIEWED to true. Until then /ask
// works, but search engines are asked not to list it.
// Each question is chosen alone, so it must make sense without the others.
// Printed sheets and shared links use the ids: change the words freely, but never reuse an id.
export const ELDER_QUESTIONS_REVIEWED = false;

export const ELDER_THEMES = [
  { id: 'childhood', en: 'Childhood', fr: 'Enfance', sw: 'Utoto', questions: [
    { id: 'childhood-1', en: 'Where did you live when you were a child, and what do you remember about that place?', fr: 'Où viviez-vous quand vous étiez enfant, et que vous rappelez-vous de cet endroit ?', sw: 'Uliishi wapi ulipokuwa mtoto, na unakumbuka nini kuhusu mahali hapo?' },
    { id: 'childhood-2', en: 'What did an ordinary day look like for you then?', fr: 'À quoi ressemblait une journée ordinaire pour vous à cette époque ?', sw: 'Siku ya kawaida ilikuwaje kwako wakati huo?' },
    { id: 'childhood-3', en: 'What did you like to do when you had free time?', fr: 'Qu’aimiez-vous faire quand vous aviez du temps libre ?', sw: 'Ulipenda kufanya nini ulipokuwa na muda wa mapumziko?' },
    { id: 'childhood-4', en: 'Who was important to you, and what were they like?', fr: 'Qui comptait pour vous, et comment était cette personne ?', sw: 'Nani alikuwa muhimu kwako, na alikuwa mtu wa namna gani?' },
    { id: 'childhood-5', en: 'What did you hope your life would be like?', fr: 'Comment imaginiez-vous votre vie future ?', sw: 'Ulitumaini maisha yako yangekuwaje?' },
    { id: 'childhood-6', en: 'What would surprise a child of today about that time?', fr: 'Qu’est-ce qui surprendrait un enfant d’aujourd’hui dans cette époque ?', sw: 'Ni nini kingemshangaza mtoto wa leo kuhusu wakati huo?' },
  ] },
  { id: 'food', en: 'Food', fr: 'Nourriture', sw: 'Chakula', questions: [
    { id: 'food-1', en: 'Which food or drink takes you back to another time?', fr: 'Quel plat ou quelle boisson vous ramène à une autre époque ?', sw: 'Ni chakula au kinywaji gani kinachokurudisha katika wakati mwingine?' },
    { id: 'food-2', en: 'Who prepared the food you liked most, and how?', fr: 'Qui préparait le plat que vous aimiez le plus, et comment ?', sw: 'Nani aliandaa chakula ulichokipenda zaidi, na aliandaaje?' },
    { id: 'food-3', en: 'What did you hear, smell and see while food was being prepared?', fr: 'Qu’entendiez-vous, que sentiez-vous et que voyiez-vous pendant la préparation d’un repas ?', sw: 'Ulisikia nini, ulinusa nini na uliona nini wakati chakula kikiandaliwa?' },
    { id: 'food-4', en: 'Whom did you eat with, and what did you talk about?', fr: 'Avec qui mangiez-vous, et de quoi parliez-vous ?', sw: 'Ulikula na nani, na mlizungumza kuhusu nini?' },
    { id: 'food-5', en: 'What have you learned to prepare, and who showed you?', fr: 'Qu’avez-vous appris à préparer, et qui vous l’a montré ?', sw: 'Umejifunza kuandaa nini, na nani alikuonyesha?' },
    { id: 'food-6', en: 'What has changed in the way you eat?', fr: 'Qu’est-ce qui a changé dans votre façon de manger ?', sw: 'Ni nini kimebadilika katika namna unavyokula?' },
  ] },
  { id: 'journey', en: 'A journey', fr: 'Un voyage', sw: 'Safari', questions: [
    { id: 'journey-1', en: 'Tell me about a journey, long or short, that you still think about. Where were you going?', fr: 'Parlez-moi d’un trajet, long ou court, auquel vous pensez encore. Où alliez-vous ?', sw: 'Nieleze kuhusu safari, ndefu au fupi, ambayo bado unaifikiria. Ulikuwa unaenda wapi?' },
    { id: 'journey-2', en: 'Think of a journey you remember. How did you travel, and who was with you?', fr: 'Pensez à un trajet dont vous vous souvenez. Comment avez-vous voyagé, et avec qui ?', sw: 'Fikiria safari unayoikumbuka. Ulisafiri vipi, na nani alikuwa pamoja nawe?' },
    { id: 'journey-3', en: 'When you left a place, what did you take with you, and what did you leave behind?', fr: 'Quand vous avez quitté un endroit, qu’avez-vous emporté, et qu’avez-vous laissé ?', sw: 'Ulipoondoka mahali fulani, ulichukua nini, na uliacha nini?' },
    { id: 'journey-4', en: 'Think of arriving somewhere new. What did you notice first?', fr: 'Pensez à une arrivée dans un endroit nouveau. Qu’avez-vous remarqué en premier ?', sw: 'Fikiria ulipofika mahali papya. Uligundua nini kwanza?' },
    { id: 'journey-5', en: 'Did somebody help you on a journey? What did they do?', fr: 'Quelqu’un vous a-t-il aidé pendant un voyage ? Qu’a fait cette personne ?', sw: 'Je, kuna mtu aliyekusaidia safarini? Alifanya nini?' },
    { id: 'journey-6', en: 'What did a journey teach you that you only understood later?', fr: 'Qu’est-ce qu’un voyage vous a appris, que vous n’avez compris que plus tard ?', sw: 'Safari ilikufundisha nini ambacho ulikielewa baadaye tu?' },
  ] },
  { id: 'celebration', en: 'A celebration', fr: 'Une fête', sw: 'Sherehe', questions: [
    { id: 'celebration-1', en: 'Which happy day would you like to tell me about?', fr: 'De quel jour heureux aimeriez-vous me parler ?', sw: 'Ni siku gani ya furaha ungependa kunieleza?' },
    { id: 'celebration-2', en: 'How did people get ready for a celebration?', fr: 'Comment les gens se préparaient-ils pour une fête ?', sw: 'Watu walijiandaa vipi kwa sherehe?' },
    { id: 'celebration-3', en: 'Think of a celebration. What could you hear that day?', fr: 'Pensez à une fête. Qu’entendait-on ce jour-là ?', sw: 'Fikiria sherehe moja. Ni sauti gani zilisikika siku hiyo?' },
    { id: 'celebration-4', en: 'What was your part when people celebrated?', fr: 'Quel était votre rôle quand on faisait la fête ?', sw: 'Ulikuwa na nafasi gani watu waliposherehekea?' },
    { id: 'celebration-5', en: 'Did something unexpected ever happen during a celebration?', fr: 'S’est-il déjà passé quelque chose d’inattendu pendant une fête ?', sw: 'Je, kuna jambo lisilotarajiwa lililowahi kutokea wakati wa sherehe?' },
    { id: 'celebration-6', en: 'Which celebration should others know about or remember, and why?', fr: 'Quelle fête les autres devraient-ils connaître ou retenir, et pourquoi ?', sw: 'Ni sherehe gani ambayo wengine wanapaswa kuijua au kuikumbuka, na kwa nini?' },
  ] },
  { id: 'words', en: 'A proverb or saying', fr: 'Un proverbe ou une expression', sw: 'Methali au msemo', questions: [
    { id: 'words-1', en: 'Is there a saying, a proverb or a phrase that you often think of? Say it the way you heard it.', fr: 'Y a-t-il une expression, un proverbe ou une phrase à laquelle vous pensez souvent ? Dites-la comme vous l’avez entendue.', sw: 'Je, kuna msemo, methali au maneno unayoyafikiria mara nyingi? Yaseme kama ulivyoyasikia.' },
    { id: 'words-2', en: 'Think of a saying you like. Who used to say it, and when?', fr: 'Pensez à une expression que vous aimez. Qui la disait, et à quel moment ?', sw: 'Fikiria msemo unaoupenda. Nani alikuwa akiusema, na wakati gani?' },
    { id: 'words-3', en: 'Choose a saying. How would you explain it to somebody who has never heard it?', fr: 'Choisissez une expression. Comment l’expliqueriez-vous à une personne qui ne l’a jamais entendue ?', sw: 'Chagua msemo mmoja. Ungemweleza vipi mtu ambaye hajawahi kuusikia?' },
    { id: 'words-4', en: 'Is there a saying that helped you, or one you disagree with?', fr: 'Y a-t-il une expression qui vous a aidé, ou une avec laquelle vous n’êtes pas d’accord ?', sw: 'Je, kuna msemo uliokusaidia, au ambao hukubaliani nao?' },
    { id: 'words-5', en: 'Is there a word that is hard to say in another language? What does it mean to you?', fr: 'Y a-t-il un mot difficile à dire dans une autre langue ? Que veut-il dire pour vous ?', sw: 'Je, kuna neno ambalo ni vigumu kulisema kwa lugha nyingine? Lina maana gani kwako?' },
    { id: 'words-6', en: 'What words would you like to leave to those who come after you?', fr: 'Quels mots aimeriez-vous laisser à ceux qui viendront après vous ?', sw: 'Ni maneno gani ungependa kuwaachia watakaokuja baada yako?' },
  ] },
];

const ALL = new Map(ELDER_THEMES.flatMap(theme => theme.questions).map(question => [question.id, question]));
// Interface languages without their own questions get English, like the rest of the interface.
export const elderText = (item, language) => item[elderLanguage(language)];
export const elderLanguage = language => ['fr', 'sw'].includes(language) ? language : 'en';
// Known ids only, once each, in the order of the page. Takes a list, or the "a,b" of a link.
export function cleanElderIds(value) {
  const wanted = new Set(Array.isArray(value) ? value : String(value || '').split(','));
  return [...ALL.keys()].filter(id => wanted.has(id));
}
export const elderQuestions = ids => cleanElderIds(ids).map(id => ALL.get(id));
