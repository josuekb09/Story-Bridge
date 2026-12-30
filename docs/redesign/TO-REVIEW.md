# Texts to read before they count as checked

Nobody who speaks these languages has read the texts below. Compared with `main` when this branch was made.
A language stays "(beta)" in the language menu until a speaker has read it; then `uiStatus` becomes `'reviewed'` in `src/lib/languages.js`.

## French and Swahili: for Josue

| What | Where | Size |
|---|---|---|
| Long texts: pages, explanations, errors, legal pages | `src/locales/words/fr.json` and `src/locales/words/sw.json` | 857 sentences each |
| Buttons, menus, short messages | `src/locales/fr.json` and `src/locales/sw.json` | 625 keys each |
| Questions for an elder, in Swahili | `src/lib/elder-questions.js`, the `sw` texts | 30 questions, 5 themes |

In the `words` files the English sentence is on the left and the translation on the right. Change only the right side.
Keep `{names in braces}`, `**bold**` and `[links](/address)` as they are: `npm test` says if one is lost.

Read these first, because people rely on them:

1. The privacy notice, the terms and the community guidelines. Both translations open with: "This is a translation. If it differs from the English text, the English text applies."
2. What a person agrees to: the consent line in Write, the words read to an elder before recording (`ask.say.*`), the notice before a name is shown (`reactions.notice*`).
3. Errors about deleting, withdrawing and losing changes.

Choices to confirm:

- French says "vous" everywhere, the home page included (a test checks it).
- Each other language keeps one form: Amharic the polite one; Hausa, Oromo, Wolof and Shona the singular; Portuguese "você"; Spanish "tú".
- Swahili: "akaunti" for account, "msimamizi" for moderator and administrator, "chapisho" for post, "rasimu" for draft, "Mwanajamii" for "Community member".

## The 17 other beta languages

New or changed keys on this branch, with the machine draft. The other texts of these languages were already machine drafts before.
Everything that is not in a language file is shown in English.

| Language | New or changed | Shown in English |
|---|---|---|
| Português (pt) | 51 | 438 short texts, and the long texts |
| العربية (ar) | 52 | 438 short texts, and the long texts |
| Español (es) | 51 | 438 short texts, and the long texts |
| Hausa (ha) | 54 | 438 short texts, and the long texts |
| Yorùbá (yo) | 51 | 438 short texts, and the long texts |
| Asụsụ Igbo (ig) | 51 | 438 short texts, and the long texts |
| አማርኛ (am) | 65 | 438 short texts, and the long texts |
| Afaan Oromoo (om) | 62 | 438 short texts, and the long texts |
| Soomaali (so) | 51 | 438 short texts, and the long texts |
| isiZulu (zu) | 51 | 438 short texts, and the long texts |
| isiXhosa (xh) | 51 | 438 short texts, and the long texts |
| Afrikaans (af) | 51 | 438 short texts, and the long texts |
| chiShona (sn) | 52 | 438 short texts, and the long texts |
| Lingála (ln) | 51 | 438 short texts, and the long texts |
| Ikinyarwanda (rw) | 51 | 438 short texts, and the long texts |
| Malagasy (mg) | 51 | 438 short texts, and the long texts |
| Wolof (wo) | 52 | 438 short texts, and the long texts |

### Portuguese (pt)

| Key | English | Draft |
|---|---|---|
| `ui.home` | Home | Início |
| `ui.write` | Write | Escrever |
| `ui.saved` | Saved | Guardados |
| `ui.save` | Save | Guardar |
| `ui.back` | Back | Voltar |
| `ui.skip` | Skip to content | Ir para o conteúdo |
| `ui.react` | React | Reagir |
| `ui.comment` | Comment | Comentar |
| `ui.more` | More | Mais |
| `ui.join` | Join | Participar |
| `ui.showMore` | Show more stories | Mostrar mais histórias |
| `ui.loading` | Loading… | A carregar… |
| `ui.retry` | Try again | Tentar de novo |
| `ui.loadFailed` | This could not be loaded. | Não foi possível carregar. |
| `ui.savedEmpty` | Nothing saved yet | Ainda não guardou nada |
| `ui.savedEmptyHelp` | Press the bookmark on a story to find it again here. | Toque no marcador de uma história para a encontrar aqui. |
| `ui.savedDevice` | Saved on this device. Nobody else can see them. | As histórias guardadas ficam só neste dispositivo. Mais ninguém as vê. |
| `ui.related` | More stories to read | Mais histórias para ler |
| `ui.proof` | Proof of authorship | Prova de autoria |
| `ui.proofHelp` | A fingerprint of each version, made when it was saved. It lets anyone check that the text has not changed since. | Uma impressão digital de cada versão, feita ao guardar. Permite verificar que o texto não mudou desde então. |
| `ui.copied` | Link copied | Ligação copiada |
| `ui.noMatch` | Nothing matches these filters. | Nada corresponde a estes filtros. |
| `ui.clear` | Clear filters | Limpar filtros |
| `ui.end` | You have seen every story. | Já viu todas as histórias. |
| `ui.offline` | You are offline. | Está sem ligação. |
| `ui.photoMissing` | Photo unavailable | Foto indisponível |
| `ui.photos` | {count} photos | {count} fotos |
| `ui.translationHelp` | The free translation service is refusing requests at the moment. Try again later, or open the story in Google Translate. | O serviço de tradução gratuito está a recusar pedidos neste momento. Tente mais tarde ou abra a história no Google Tradutor. |
| `ui.report` | Report | Denunciar |
| `ui.reported` | Thanks. A moderator will review this. | Obrigado. Um moderador vai analisar. |
| `ui.notChecked` | not checked by a speaker | não verificado por um falante |
| `ui.byTeller` | Written by the storyteller | Escrito por quem conta a história |
| `ui.aiDraft` | AI draft approved by the storyteller | Rascunho de IA aprovado por quem conta a história |
| `signin.to.react` | Sign in to react. You will then come back to the story. | Inicie sessão para reagir. Depois volta à história. |
| `signin.to.comment` | Sign in to comment. You will then come back to the comments. | Inicie sessão para comentar. Depois volta aos comentários. |
| `signin.to.answer` | Sign in to answer with your own story. You will then come back to this one. | Inicie sessão para responder com a sua história. Depois volta a esta. |
| `reactions.like` | Like | Gosto |
| `reactions.thanks` | Thank you | Obrigado |
| `reactions.learned` | I learned something | Aprendi algo |
| `reactions.my_culture` | This is my culture too | Esta também é a minha cultura |
| `reactions.label` | Reactions | Reações |
| `messages.title` | Comments | Comentários |
| `messages.none` | No comments yet. | Ainda não há comentários. |
| `messages.write` | Write a comment | Escrever um comentário |
| `messages.send` | Send | Enviar |
| `messages.signIn` | Sign in to comment | Inicie sessão para comentar |
| `messages.reply` | Reply | Responder |
| `messages.author` | Author | Autor |
| `notify.open` | Notifications | Notificações |
| `dm.title` | Messages | Mensagens |
| `ui.readIn` | Read in | Ler em |

### Arabic (ar)

| Key | English | Draft |
|---|---|---|
| `nav.profile` | Profile | ملفي |
| `ui.home` | Home | الرئيسية |
| `ui.write` | Write | اكتب |
| `ui.saved` | Saved | المحفوظات |
| `ui.save` | Save | حفظ |
| `ui.back` | Back | رجوع |
| `ui.skip` | Skip to content | انتقل إلى المحتوى |
| `ui.react` | React | تفاعل |
| `ui.comment` | Comment | علّق |
| `ui.more` | More | المزيد |
| `ui.join` | Join | انضم |
| `ui.showMore` | Show more stories | عرض المزيد من القصص |
| `ui.loading` | Loading… | جارٍ التحميل… |
| `ui.retry` | Try again | حاول مرة أخرى |
| `ui.loadFailed` | This could not be loaded. | تعذّر التحميل. |
| `ui.savedEmpty` | Nothing saved yet | لم تحفظ شيئًا بعد |
| `ui.savedEmptyHelp` | Press the bookmark on a story to find it again here. | اضغط على علامة الحفظ في أي قصة لتجدها هنا. |
| `ui.savedDevice` | Saved on this device. Nobody else can see them. | القصص المحفوظة تبقى على هذا الجهاز فقط ولا يراها أحد غيرك. |
| `ui.related` | More stories to read | قصص أخرى للقراءة |
| `ui.proof` | Proof of authorship | إثبات التأليف |
| `ui.proofHelp` | A fingerprint of each version, made when it was saved. It lets anyone check that the text has not changed since. | بصمة لكل نسخة، أُنشئت عند حفظها. تتيح لأي شخص التحقق من أن النص لم يتغير منذ ذلك الحين. |
| `ui.copied` | Link copied | تم نسخ الرابط |
| `ui.noMatch` | Nothing matches these filters. | لا شيء يطابق عوامل التصفية هذه. |
| `ui.clear` | Clear filters | مسح عوامل التصفية |
| `ui.end` | You have seen every story. | لقد رأيت كل القصص. |
| `ui.offline` | You are offline. | أنت غير متصل بالإنترنت. |
| `ui.photoMissing` | Photo unavailable | الصورة غير متاحة |
| `ui.photos` | {count} photos | {count} صور |
| `ui.translationHelp` | The free translation service is refusing requests at the moment. Try again later, or open the story in Google Translate. | خدمة الترجمة المجانية ترفض الطلبات حاليًا. حاول لاحقًا أو افتح القصة في ترجمة Google. |
| `ui.report` | Report | إبلاغ |
| `ui.reported` | Thanks. A moderator will review this. | شكرًا. سيراجع أحد المشرفين هذا. |
| `ui.notChecked` | not checked by a speaker | لم يراجعه متحدث باللغة |
| `ui.byTeller` | Written by the storyteller | كتبها راوي القصة |
| `ui.aiDraft` | AI draft approved by the storyteller | مسودة ذكاء اصطناعي وافق عليها راوي القصة |
| `signin.to.react` | Sign in to react. You will then come back to the story. | سجّل الدخول للتفاعل، ثم ستعود إلى القصة. |
| `signin.to.comment` | Sign in to comment. You will then come back to the comments. | سجّل الدخول للتعليق، ثم ستعود إلى التعليقات. |
| `signin.to.answer` | Sign in to answer with your own story. You will then come back to this one. | سجّل الدخول للرد بقصتك، ثم ستعود إلى هذه القصة. |
| `reactions.like` | Like | أعجبني |
| `reactions.thanks` | Thank you | شكرًا |
| `reactions.learned` | I learned something | تعلّمت شيئًا |
| `reactions.my_culture` | This is my culture too | هذه ثقافتي أيضًا |
| `reactions.label` | Reactions | التفاعلات |
| `messages.title` | Comments | التعليقات |
| `messages.none` | No comments yet. | لا توجد تعليقات بعد. |
| `messages.write` | Write a comment | اكتب تعليقًا |
| `messages.send` | Send | إرسال |
| `messages.signIn` | Sign in to comment | سجّل الدخول للتعليق |
| `messages.reply` | Reply | رد |
| `messages.author` | Author | المؤلف |
| `notify.open` | Notifications | الإشعارات |
| `dm.title` | Messages | الرسائل |
| `ui.readIn` | Read in | اقرأ بـ |

### Spanish (es)

| Key | English | Draft |
|---|---|---|
| `ui.home` | Home | Inicio |
| `ui.write` | Write | Escribir |
| `ui.saved` | Saved | Guardados |
| `ui.save` | Save | Guardar |
| `ui.back` | Back | Volver |
| `ui.skip` | Skip to content | Ir al contenido |
| `ui.react` | React | Reaccionar |
| `ui.comment` | Comment | Comentar |
| `ui.more` | More | Más |
| `ui.join` | Join | Unirse |
| `ui.showMore` | Show more stories | Ver más historias |
| `ui.loading` | Loading… | Cargando… |
| `ui.retry` | Try again | Intentar de nuevo |
| `ui.loadFailed` | This could not be loaded. | No se pudo cargar. |
| `ui.savedEmpty` | Nothing saved yet | Aún no has guardado nada |
| `ui.savedEmptyHelp` | Press the bookmark on a story to find it again here. | Pulsa el marcador de una historia para encontrarla aquí. |
| `ui.savedDevice` | Saved on this device. Nobody else can see them. | Las historias guardadas se quedan solo en este dispositivo. Nadie más las ve. |
| `ui.related` | More stories to read | Más historias para leer |
| `ui.proof` | Proof of authorship | Prueba de autoría |
| `ui.proofHelp` | A fingerprint of each version, made when it was saved. It lets anyone check that the text has not changed since. | Una huella de cada versión, creada al guardarla. Permite comprobar que el texto no ha cambiado desde entonces. |
| `ui.copied` | Link copied | Enlace copiado |
| `ui.noMatch` | Nothing matches these filters. | Nada coincide con estos filtros. |
| `ui.clear` | Clear filters | Quitar filtros |
| `ui.end` | You have seen every story. | Has visto todas las historias. |
| `ui.offline` | You are offline. | Estás sin conexión. |
| `ui.photoMissing` | Photo unavailable | Foto no disponible |
| `ui.photos` | {count} photos | {count} fotos |
| `ui.translationHelp` | The free translation service is refusing requests at the moment. Try again later, or open the story in Google Translate. | El servicio de traducción gratuito rechaza las solicitudes en este momento. Inténtalo más tarde o abre la historia en el Traductor de Google. |
| `ui.report` | Report | Denunciar |
| `ui.reported` | Thanks. A moderator will review this. | Gracias. Un moderador lo revisará. |
| `ui.notChecked` | not checked by a speaker | no revisado por un hablante |
| `ui.byTeller` | Written by the storyteller | Escrito por quien cuenta la historia |
| `ui.aiDraft` | AI draft approved by the storyteller | Borrador de IA aprobado por quien cuenta la historia |
| `signin.to.react` | Sign in to react. You will then come back to the story. | Inicia sesión para reaccionar. Después volverás a la historia. |
| `signin.to.comment` | Sign in to comment. You will then come back to the comments. | Inicia sesión para comentar. Después volverás a los comentarios. |
| `signin.to.answer` | Sign in to answer with your own story. You will then come back to this one. | Inicia sesión para responder con tu historia. Después volverás a esta. |
| `reactions.like` | Like | Me gusta |
| `reactions.thanks` | Thank you | Gracias |
| `reactions.learned` | I learned something | Aprendí algo |
| `reactions.my_culture` | This is my culture too | Esta también es mi cultura |
| `reactions.label` | Reactions | Reacciones |
| `messages.title` | Comments | Comentarios |
| `messages.none` | No comments yet. | Aún no hay comentarios. |
| `messages.write` | Write a comment | Escribe un comentario |
| `messages.send` | Send | Enviar |
| `messages.signIn` | Sign in to comment | Inicia sesión para comentar |
| `messages.reply` | Reply | Responder |
| `messages.author` | Author | Autor |
| `notify.open` | Notifications | Notificaciones |
| `dm.title` | Messages | Mensajes |
| `ui.readIn` | Read in | Leer en |

### Hausa (ha)

| Key | English | Draft |
|---|---|---|
| `feed.listen` | Listen | Saurara |
| `feed.composerPlaceholder` | Share something from your culture… | Raba wani abu daga al'adarka… |
| `audience.aiUnavailable` | AI drafts are temporarily unavailable. Write the translation yourself; readers can still use Read in my language. | AI daftarin aiki ba su da samuwa na ɗan lokaci. Rubuta fassarar da kanka; masu karatu har yanzu suna iya amfani da Karatu a cikin yarena. |
| `ui.home` | Home | Gida |
| `ui.write` | Write | Rubuta |
| `ui.saved` | Saved | An adana |
| `ui.save` | Save | Adana |
| `ui.back` | Back | Koma |
| `ui.skip` | Skip to content | Tsallaka zuwa abun ciki |
| `ui.react` | React | Nuna ra'ayi |
| `ui.comment` | Comment | Yi sharhi |
| `ui.more` | More | Ƙari |
| `ui.join` | Join | Shiga |
| `ui.showMore` | Show more stories | Nuna ƙarin labarai |
| `ui.loading` | Loading… | Ana lodawa… |
| `ui.retry` | Try again | Sake gwadawa |
| `ui.loadFailed` | This could not be loaded. | Ba a iya lodawa ba. |
| `ui.savedEmpty` | Nothing saved yet | Ba ka adana komai ba tukuna |
| `ui.savedEmptyHelp` | Press the bookmark on a story to find it again here. | Danna alamar adanawa a kan labari don sake samunsa a nan. |
| `ui.savedDevice` | Saved on this device. Nobody else can see them. | Labaran da aka adana suna kan wannan na'ura kawai. Babu wanda yake ganinsu. |
| `ui.related` | More stories to read | Ƙarin labarai na karantawa |
| `ui.proof` | Proof of authorship | Shaidar marubuci |
| `ui.proofHelp` | A fingerprint of each version, made when it was saved. It lets anyone check that the text has not changed since. | Tambarin kowane juzu'i, da aka yi lokacin adanawa. Yana ba kowa damar tabbatar da cewa rubutun bai canza ba. |
| `ui.copied` | Link copied | An kwafi hanyar haɗi |
| `ui.noMatch` | Nothing matches these filters. | Babu abin da ya dace da waɗannan matatun. |
| `ui.clear` | Clear filters | Share matatun |
| `ui.end` | You have seen every story. | Ka ga dukkan labaran. |
| `ui.offline` | You are offline. | Ba ka kan layi. |
| `ui.photoMissing` | Photo unavailable | Ba a samun hoton |
| `ui.photos` | {count} photos | Hotuna {count} |
| `ui.translationHelp` | The free translation service is refusing requests at the moment. Try again later, or open the story in Google Translate. | Sabis ɗin fassara na kyauta yana ƙin buƙatu a yanzu. Sake gwadawa daga baya, ko buɗe labarin a Google Translate. |
| `ui.report` | Report | Kai rahoto |
| `ui.reported` | Thanks. A moderator will review this. | Na gode. Mai kula zai duba wannan. |
| `ui.notChecked` | not checked by a speaker | mai magana bai duba ba |
| `ui.byTeller` | Written by the storyteller | Mai ba da labari ya rubuta |
| `ui.aiDraft` | AI draft approved by the storyteller | Daftarin AI da mai ba da labari ya amince da shi |
| `signin.to.react` | Sign in to react. You will then come back to the story. | Shiga don nuna ra'ayi. Sannan za ka koma labarin. |
| `signin.to.comment` | Sign in to comment. You will then come back to the comments. | Shiga don yin sharhi. Sannan za ka koma wajen sharhi. |
| `signin.to.answer` | Sign in to answer with your own story. You will then come back to this one. | Shiga don amsawa da labarinka. Sannan za ka koma wannan. |
| `reactions.like` | Like | Na so |
| `reactions.thanks` | Thank you | Na gode |
| `reactions.learned` | I learned something | Na koyi wani abu |
| `reactions.my_culture` | This is my culture too | Wannan ma al'adata ce |
| `reactions.label` | Reactions | Ra'ayoyi |
| `messages.title` | Comments | Sharhi |
| `messages.none` | No comments yet. | Babu sharhi tukuna. |
| `messages.write` | Write a comment | Rubuta sharhi |
| `messages.send` | Send | Aika |
| `messages.signIn` | Sign in to comment | Shiga don yin sharhi |
| `messages.reply` | Reply | Amsa |
| `messages.author` | Author | Marubuci |
| `notify.open` | Notifications | Sanarwa |
| `dm.title` | Messages | Saƙonni |
| `ui.readIn` | Read in | Karanta da |

### Yoruba (yo)

| Key | English | Draft |
|---|---|---|
| `ui.home` | Home | Ilé |
| `ui.write` | Write | Kọ |
| `ui.saved` | Saved | Tí a fipamọ́ |
| `ui.save` | Save | Fipamọ́ |
| `ui.back` | Back | Padà |
| `ui.skip` | Skip to content | Fò lọ sí àkóónú |
| `ui.react` | React | Fèsì |
| `ui.comment` | Comment | Sọ̀rọ̀ |
| `ui.more` | More | Síwájú sí i |
| `ui.join` | Join | Darapọ̀ |
| `ui.showMore` | Show more stories | Fi ìtàn púpọ̀ hàn |
| `ui.loading` | Loading… | Ó ń gbé jáde… |
| `ui.retry` | Try again | Gbìyànjú lẹ́ẹ̀kan sí i |
| `ui.loadFailed` | This could not be loaded. | Kò ṣeé gbé jáde. |
| `ui.savedEmpty` | Nothing saved yet | O kò tíì fi nǹkan pamọ́ |
| `ui.savedEmptyHelp` | Press the bookmark on a story to find it again here. | Tẹ àmì ìfipamọ́ lórí ìtàn kan láti tún rí i níbí. |
| `ui.savedDevice` | Saved on this device. Nobody else can see them. | Àwọn ìtàn tí o fipamọ́ wà lórí ẹ̀rọ yìí nìkan. Ẹlòmíràn kò rí wọn. |
| `ui.related` | More stories to read | Àwọn ìtàn mìíràn láti kà |
| `ui.proof` | Proof of authorship | Ẹ̀rí òǹkọ̀wé |
| `ui.proofHelp` | A fingerprint of each version, made when it was saved. It lets anyone check that the text has not changed since. | Àmì ìdánimọ̀ ẹ̀dà kọ̀ọ̀kan, tí a ṣe nígbà tí a fi í pamọ́. Ó jẹ́ kí ẹnikẹ́ni ṣàyẹ̀wò pé ọ̀rọ̀ náà kò tíì yí padà. |
| `ui.copied` | Link copied | A ti da ìjápọ̀ kọ |
| `ui.noMatch` | Nothing matches these filters. | Kò sí ohun tó bá àwọn àṣàyàn wọ̀nyí mu. |
| `ui.clear` | Clear filters | Pa àwọn àṣàyàn rẹ́ |
| `ui.end` | You have seen every story. | O ti rí gbogbo ìtàn. |
| `ui.offline` | You are offline. | O kò sí lórí ayélujára. |
| `ui.photoMissing` | Photo unavailable | Fọ́tò kò sí |
| `ui.photos` | {count} photos | Fọ́tò {count} |
| `ui.translationHelp` | The free translation service is refusing requests at the moment. Try again later, or open the story in Google Translate. | Iṣẹ́ ìtúmọ̀ ọ̀fẹ́ ń kọ àwọn ìbéèrè lọ́wọ́ báyìí. Gbìyànjú nígbà mìíràn, tàbí ṣí ìtàn náà nínú Google Translate. |
| `ui.report` | Report | Fi sùn |
| `ui.reported` | Thanks. A moderator will review this. | O ṣeun. Alábòójútó yóò ṣàyẹ̀wò rẹ̀. |
| `ui.notChecked` | not checked by a speaker | asọ̀rọ̀ èdè náà kò tíì yẹ̀ ẹ́ wò |
| `ui.byTeller` | Written by the storyteller | Asọ̀tàn ló kọ ọ́ |
| `ui.aiDraft` | AI draft approved by the storyteller | Àkọsílẹ̀ AI tí asọ̀tàn fọwọ́ sí |
| `signin.to.react` | Sign in to react. You will then come back to the story. | Wọlé láti fèsì. Lẹ́yìn náà ìwọ yóò padà sí ìtàn náà. |
| `signin.to.comment` | Sign in to comment. You will then come back to the comments. | Wọlé láti sọ̀rọ̀. Lẹ́yìn náà ìwọ yóò padà sí àwọn ọ̀rọ̀ náà. |
| `signin.to.answer` | Sign in to answer with your own story. You will then come back to this one. | Wọlé láti fi ìtàn tìrẹ dáhùn. Lẹ́yìn náà ìwọ yóò padà sí èyí. |
| `reactions.like` | Like | Mo fẹ́ràn |
| `reactions.thanks` | Thank you | O ṣeun |
| `reactions.learned` | I learned something | Mo kọ́ nǹkan |
| `reactions.my_culture` | This is my culture too | Àṣà tèmi náà nìyí |
| `reactions.label` | Reactions | Ìfèsì |
| `messages.title` | Comments | Àwọn ọ̀rọ̀ |
| `messages.none` | No comments yet. | Kò tíì sí ọ̀rọ̀ kankan. |
| `messages.write` | Write a comment | Kọ ọ̀rọ̀ kan |
| `messages.send` | Send | Fi ránṣẹ́ |
| `messages.signIn` | Sign in to comment | Wọlé láti sọ̀rọ̀ |
| `messages.reply` | Reply | Dáhùn |
| `messages.author` | Author | Òǹkọ̀wé |
| `notify.open` | Notifications | Ìfitónilétí |
| `dm.title` | Messages | Àwọn ìfiránṣẹ́ |
| `ui.readIn` | Read in | Kà ní |

### Igbo (ig)

| Key | English | Draft |
|---|---|---|
| `ui.home` | Home | Ụlọ |
| `ui.write` | Write | Dee |
| `ui.saved` | Saved | Echekwara |
| `ui.save` | Save | Chekwaa |
| `ui.back` | Back | Laghachi |
| `ui.skip` | Skip to content | Gaa na ọdịnaya |
| `ui.react` | React | Meghachi |
| `ui.comment` | Comment | Kwuo uche |
| `ui.more` | More | Ndị ọzọ |
| `ui.join` | Join | Sonye |
| `ui.showMore` | Show more stories | Gosi akụkọ ndị ọzọ |
| `ui.loading` | Loading… | Na-ebu… |
| `ui.retry` | Try again | Nwaa ọzọ |
| `ui.loadFailed` | This could not be loaded. | Enweghị ike ibu ya. |
| `ui.savedEmpty` | Nothing saved yet | I chekwabeghị ihe ọ bụla |
| `ui.savedEmptyHelp` | Press the bookmark on a story to find it again here. | Pịa akara nchekwa n'akụkọ ka ị hụ ya ebe a ọzọ. |
| `ui.savedDevice` | Saved on this device. Nobody else can see them. | Akụkọ ndị echekwara na-anọ naanị na ngwaọrụ a. Onye ọzọ anaghị ahụ ha. |
| `ui.related` | More stories to read | Akụkọ ndị ọzọ ị ga-agụ |
| `ui.proof` | Proof of authorship | Ihe akaebe nke onye dere |
| `ui.proofHelp` | A fingerprint of each version, made when it was saved. It lets anyone check that the text has not changed since. | Akara njirimara nke ụdị ọ bụla, e mere mgbe echekwara ya. Ọ na-enyere onye ọ bụla aka ịlele na ederede agbanwebeghị. |
| `ui.copied` | Link copied | E detuola njikọ |
| `ui.noMatch` | Nothing matches these filters. | Ọ dịghị ihe dabara na nzacha ndị a. |
| `ui.clear` | Clear filters | Hichapụ nzacha |
| `ui.end` | You have seen every story. | Ị hụla akụkọ niile. |
| `ui.offline` | You are offline. | Ị nọghị n'ịntanetị. |
| `ui.photoMissing` | Photo unavailable | Foto adịghị |
| `ui.photos` | {count} photos | Foto {count} |
| `ui.translationHelp` | The free translation service is refusing requests at the moment. Try again later, or open the story in Google Translate. | Ọrụ ntụgharị n'efu na-ajụ arịrịọ ugbu a. Nwaa ọzọ ma emechaa, ma ọ bụ mepee akụkọ ahụ na Google Translate. |
| `ui.report` | Report | Kọọrọ |
| `ui.reported` | Thanks. A moderator will review this. | Daalụ. Onye nlekọta ga-elele nke a. |
| `ui.notChecked` | not checked by a speaker | onye na-asụ ya elelebeghị ya |
| `ui.byTeller` | Written by the storyteller | Onye na-akọ akụkọ dere ya |
| `ui.aiDraft` | AI draft approved by the storyteller | Ihe AI dere nke onye na-akọ akụkọ kwadoro |
| `signin.to.react` | Sign in to react. You will then come back to the story. | Banye ka i meghachi. Mgbe ahụ ị ga-alaghachi n'akụkọ ahụ. |
| `signin.to.comment` | Sign in to comment. You will then come back to the comments. | Banye ka i kwuo uche gị. Mgbe ahụ ị ga-alaghachi n'okwu ndị ahụ. |
| `signin.to.answer` | Sign in to answer with your own story. You will then come back to this one. | Banye ka i jiri akụkọ gị zaa. Mgbe ahụ ị ga-alaghachi na nke a. |
| `reactions.like` | Like | Masịrị m |
| `reactions.thanks` | Thank you | Daalụ |
| `reactions.learned` | I learned something | Amụtara m ihe |
| `reactions.my_culture` | This is my culture too | Nke a bụkwa omenala m |
| `reactions.label` | Reactions | Mmeghachi |
| `messages.title` | Comments | Okwu |
| `messages.none` | No comments yet. | Enwebeghị okwu. |
| `messages.write` | Write a comment | Dee okwu |
| `messages.send` | Send | Zipu |
| `messages.signIn` | Sign in to comment | Banye ka i kwuo uche |
| `messages.reply` | Reply | Zaa |
| `messages.author` | Author | Onye dere |
| `notify.open` | Notifications | Ọkwa |
| `dm.title` | Messages | Ozi |
| `ui.readIn` | Read in | Gụọ na |

### Amharic (am)

| Key | English | Draft |
|---|---|---|
| `nav.discover` | Discover | ያግኙ |
| `nav.share` | Share | ያጋሩ |
| `nav.signOut` | Sign out | ዘግተው ይውጡ |
| `nav.openProfileMenu` | Open profile menu | የመገለጫ ሜኑ ይክፈቱ |
| `nav.openAccountMenu` | Open account menu | የመለያ ምናሌን ይክፈቱ |
| `nav.close` | Close | ይዝጉ |
| `showOriginal` | Hide translation | ዋናውን ያሳዩ |
| `openInGoogleTranslate` | Open in Google Translate ({language}) | በጉግል ትርጉም ({language}) ይክፈቱ |
| `feed.composerPlaceholder` | Share something from your culture… | ከባህልዎ የሆነ ነገር ያጋሩ… |
| `feed.read` | Read | ያንብቡ |
| `feed.share` | Share | ያጋሩ |
| `feed.shareStory` | Share story | ታሪክን ያጋሩ |
| `feed.exploreCultures` | Explore cultures | ባህሎችን ያስሱ |
| `signin.dismiss` | Dismiss | ይዝጉ |
| `ui.home` | Home | መነሻ |
| `ui.write` | Write | ይጻፉ |
| `ui.saved` | Saved | የተቀመጡ |
| `ui.save` | Save | ያስቀምጡ |
| `ui.back` | Back | ይመለሱ |
| `ui.skip` | Skip to content | ወደ ይዘቱ ይዝለሉ |
| `ui.react` | React | ምላሽ ይስጡ |
| `ui.comment` | Comment | አስተያየት |
| `ui.more` | More | ተጨማሪ |
| `ui.join` | Join | ይቀላቀሉ |
| `ui.showMore` | Show more stories | ተጨማሪ ታሪኮችን ያሳዩ |
| `ui.loading` | Loading… | በመጫን ላይ… |
| `ui.retry` | Try again | እንደገና ይሞክሩ |
| `ui.loadFailed` | This could not be loaded. | መጫን አልተቻለም። |
| `ui.savedEmpty` | Nothing saved yet | እስካሁን ምንም አላስቀመጡም |
| `ui.savedEmptyHelp` | Press the bookmark on a story to find it again here. | ታሪኩን እዚህ እንደገና ለማግኘት የማስቀመጫ ምልክቱን ይጫኑ። |
| `ui.savedDevice` | Saved on this device. Nobody else can see them. | የተቀመጡ ታሪኮች በዚህ መሣሪያ ላይ ብቻ ይቆያሉ። ሌላ ሰው አያያቸውም። |
| `ui.related` | More stories to read | ሌሎች የሚነበቡ ታሪኮች |
| `ui.proof` | Proof of authorship | የደራሲነት ማረጋገጫ |
| `ui.proofHelp` | A fingerprint of each version, made when it was saved. It lets anyone check that the text has not changed since. | የእያንዳንዱ ቅጂ አሻራ፣ ሲቀመጥ የተሠራ። ጽሑፉ ከዚያ ወዲህ እንዳልተቀየረ ማንም ሰው እንዲያረጋግጥ ያስችላል። |
| `ui.copied` | Link copied | አገናኙ ተቀድቷል |
| `ui.noMatch` | Nothing matches these filters. | ከእነዚህ ማጣሪያዎች ጋር የሚዛመድ ነገር የለም። |
| `ui.clear` | Clear filters | ማጣሪያዎችን ያጽዱ |
| `ui.end` | You have seen every story. | ሁሉንም ታሪኮች አይተዋል። |
| `ui.offline` | You are offline. | ከመስመር ውጭ ነዎት። |
| `ui.photoMissing` | Photo unavailable | ፎቶው አይገኝም |
| `ui.photos` | {count} photos | {count} ፎቶዎች |
| `ui.translationHelp` | The free translation service is refusing requests at the moment. Try again later, or open the story in Google Translate. | ነፃው የትርጉም አገልግሎት አሁን ጥያቄዎችን እየተቀበለ አይደለም። ቆይተው ይሞክሩ፣ ወይም ታሪኩን በGoogle ትርጉም ይክፈቱ። |
| `ui.report` | Report | ሪፖርት ያድርጉ |
| `ui.reported` | Thanks. A moderator will review this. | እናመሰግናለን። አወያይ ይመለከተዋል። |
| `ui.notChecked` | not checked by a speaker | በተናጋሪ አልተረጋገጠም |
| `ui.byTeller` | Written by the storyteller | በተራኪው የተጻፈ |
| `ui.aiDraft` | AI draft approved by the storyteller | በተራኪው የጸደቀ የAI ረቂቅ |
| `signin.to.react` | Sign in to react. You will then come back to the story. | ምላሽ ለመስጠት ይግቡ። ከዚያ ወደ ታሪኩ ይመለሳሉ። |
| `signin.to.comment` | Sign in to comment. You will then come back to the comments. | አስተያየት ለመስጠት ይግቡ። ከዚያ ወደ አስተያየቶቹ ይመለሳሉ። |
| `signin.to.answer` | Sign in to answer with your own story. You will then come back to this one. | በራስዎ ታሪክ ለመመለስ ይግቡ። ከዚያ ወደዚህ ይመለሳሉ። |
| `reactions.like` | Like | ወደድኩት |
| `reactions.thanks` | Thank you | አመሰግናለሁ |
| `reactions.learned` | I learned something | አዲስ ነገር ተማርኩ |
| `reactions.my_culture` | This is my culture too | ይህ የእኔም ባህል ነው |
| `reactions.label` | Reactions | ምላሾች |
| `messages.title` | Comments | አስተያየቶች |
| `messages.none` | No comments yet. | እስካሁን አስተያየት የለም። |
| `messages.write` | Write a comment | አስተያየት ይጻፉ |
| `messages.send` | Send | ይላኩ |
| `messages.signIn` | Sign in to comment | አስተያየት ለመስጠት ይግቡ |
| `messages.reply` | Reply | መልስ |
| `messages.author` | Author | ደራሲ |
| `notify.open` | Notifications | ማሳወቂያዎች |
| `dm.title` | Messages | መልእክቶች |
| `ui.readIn` | Read in | ያንብቡ በ |

### Oromo (om)

| Key | English | Draft |
|---|---|---|
| `nav.share` | Share | Qoodi |
| `nav.openProfileMenu` | Open profile menu | Meenuu piroofaayilii bani |
| `nav.openAccountMenu` | Open account menu | Meenuu herregaa bani |
| `openInGoogleTranslate` | Open in Google Translate ({language}) | Hiikkaa Google keessatti bani ({language}) . |
| `feed.listen` | Listen | Dhaggeeffadhu |
| `feed.composerPlaceholder` | Share something from your culture… | Aadaa kee keessaa waan tokko qoodi... |
| `feed.share` | Share | Qoodi |
| `feed.shareStory` | Share story | Seenaa qoodi |
| `feed.joinStoryBridge` | Join Story Bridge | Riqicha Seenaatti makami |
| `signin.welcome` | Welcome to Story Bridge | Baga Story Bridge dhufte |
| `signin.notConfigured` | Sign-in is not configured. Contact the Story Bridge administrator. | Seenni hin qindaa’in. Bulchaa Story Bridge quunnami. |
| `ui.home` | Home | Mana |
| `ui.write` | Write | Barreessi |
| `ui.saved` | Saved | Kan ol kaa'aman |
| `ui.save` | Save | Ol kaa'i |
| `ui.back` | Back | Duubatti |
| `ui.skip` | Skip to content | Gara qabiyyeetti darbi |
| `ui.react` | React | Deebii kenni |
| `ui.comment` | Comment | Yaada kenni |
| `ui.more` | More | Dabalata |
| `ui.join` | Join | Makami |
| `ui.showMore` | Show more stories | Seenaa dabalataa agarsiisi |
| `ui.loading` | Loading… | Fe'aa jira… |
| `ui.retry` | Try again | Irra deebi'ii yaali |
| `ui.loadFailed` | This could not be loaded. | Fe'uun hin danda'amne. |
| `ui.savedEmpty` | Nothing saved yet | Hanga ammaatti wanti ol kaa'ame hin jiru |
| `ui.savedEmptyHelp` | Press the bookmark on a story to find it again here. | As irratti deebitee argachuuf mallattoo ol kaa'uu seenaa irratti tuqi. |
| `ui.savedDevice` | Saved on this device. Nobody else can see them. | Seenaawwan ol kaa'aman meeshaa kana irra qofa turu. Namni biraa hin argu. |
| `ui.related` | More stories to read | Seenaawwan biroo dubbisuuf |
| `ui.proof` | Proof of authorship | Ragaa barreessummaa |
| `ui.proofHelp` | A fingerprint of each version, made when it was saved. It lets anyone check that the text has not changed since. | Mallattoo eenyummaa kan tokkoon tokkoo isaa, yeroo ol kaa'ame kan hojjetame. Barreeffamichi akka hin jijjiiramne mirkaneessuuf gargaara. |
| `ui.copied` | Link copied | Geessituun garagalfameera |
| `ui.noMatch` | Nothing matches these filters. | Wanti calaltuuwwan kanaan walsimu hin jiru. |
| `ui.clear` | Clear filters | Calaltuuwwan haqi |
| `ui.end` | You have seen every story. | Seenaawwan hunda argiteetta. |
| `ui.offline` | You are offline. | Interneetiin ala jirta. |
| `ui.photoMissing` | Photo unavailable | Suuraan hin argamu |
| `ui.photos` | {count} photos | Suuraawwan {count} |
| `ui.translationHelp` | The free translation service is refusing requests at the moment. Try again later, or open the story in Google Translate. | Tajaajilli hiikkaa bilisaa ammatti gaaffii diddaa jira. Booda yaali, yookaan seenaa kana Google Translate keessatti bani. |
| `ui.report` | Report | Gabaasi |
| `ui.reported` | Thanks. A moderator will review this. | Galatoomi. To'ataan kana ni ilaala. |
| `ui.notChecked` | not checked by a speaker | dubbataan hin mirkaneeffamne |
| `ui.byTeller` | Written by the storyteller | Seenessaan kan barreeffame |
| `ui.aiDraft` | AI draft approved by the storyteller | Wixinee AI kan seenessaan mirkaneesse |
| `signin.to.react` | Sign in to react. You will then come back to the story. | Deebii kennuuf seeni. Sana booda gara seenichaatti deebita. |
| `signin.to.comment` | Sign in to comment. You will then come back to the comments. | Yaada kennuuf seeni. Sana booda gara yaadotaatti deebita. |
| `signin.to.answer` | Sign in to answer with your own story. You will then come back to this one. | Seenaa keetiin deebisuuf seeni. Sana booda gara kanaatti deebita. |
| `reactions.like` | Like | Jaaladhe |
| `reactions.thanks` | Thank you | Galatoomi |
| `reactions.learned` | I learned something | Waan tokko baradhe |
| `reactions.my_culture` | This is my culture too | Kun aadaa kootis |
| `reactions.label` | Reactions | Deebiiwwan |
| `messages.title` | Comments | Yaadota |
| `messages.none` | No comments yet. | Hanga ammaatti yaadni hin jiru. |
| `messages.write` | Write a comment | Yaada barreessi |
| `messages.send` | Send | Ergi |
| `messages.signIn` | Sign in to comment | Yaada kennuuf seeni |
| `messages.reply` | Reply | Deebisi |
| `messages.author` | Author | Barreessaa |
| `notify.open` | Notifications | Beeksisa |
| `dm.title` | Messages | Ergaawwan |
| `ui.readIn` | Read in | Dubbisi |

### Somali (so)

| Key | English | Draft |
|---|---|---|
| `ui.home` | Home | Hoyga |
| `ui.write` | Write | Qor |
| `ui.saved` | Saved | La keydiyay |
| `ui.save` | Save | Keydi |
| `ui.back` | Back | Dib u noqo |
| `ui.skip` | Skip to content | U gudub nuxurka |
| `ui.react` | React | Ka falceli |
| `ui.comment` | Comment | Faallo |
| `ui.more` | More | Wax dheeraad ah |
| `ui.join` | Join | Ku biir |
| `ui.showMore` | Show more stories | Muuji sheekooyin kale |
| `ui.loading` | Loading… | Wuu soo degayaa… |
| `ui.retry` | Try again | Isku day mar kale |
| `ui.loadFailed` | This could not be loaded. | Lama soo dejin karin. |
| `ui.savedEmpty` | Nothing saved yet | Weli waxba ma keydin |
| `ui.savedEmptyHelp` | Press the bookmark on a story to find it again here. | Taabo calaamadda keydinta ee sheekada si aad halkan mar kale uga hesho. |
| `ui.savedDevice` | Saved on this device. Nobody else can see them. | Sheekooyinka la keydiyay waxay ku jiraan qalabkan oo keliya. Cid kale ma arki karto. |
| `ui.related` | More stories to read | Sheekooyin kale oo la akhriyo |
| `ui.proof` | Proof of authorship | Caddaynta qoraaga |
| `ui.proofHelp` | A fingerprint of each version, made when it was saved. It lets anyone check that the text has not changed since. | Faraha nooc kasta, la sameeyay markii la keydiyay. Qof kasta wuxuu ku hubin karaa inaan qoraalku isbeddelin. |
| `ui.copied` | Link copied | Isku-xirka waa la koobiyeeyay |
| `ui.noMatch` | Nothing matches these filters. | Wax u dhigma shaandhooyinkan ma jiraan. |
| `ui.clear` | Clear filters | Tirtir shaandhooyinka |
| `ui.end` | You have seen every story. | Waad wada aragtay sheekooyinka. |
| `ui.offline` | You are offline. | Khadka kama tihid. |
| `ui.photoMissing` | Photo unavailable | Sawirka lama heli karo |
| `ui.photos` | {count} photos | {count} sawir |
| `ui.translationHelp` | The free translation service is refusing requests at the moment. Try again later, or open the story in Google Translate. | Adeegga turjumaadda ee bilaashka ah hadda waa diidayaa codsiyada. Mar dambe isku day, ama sheekada ku fur Google Translate. |
| `ui.report` | Report | Soo sheeg |
| `ui.reported` | Thanks. A moderator will review this. | Mahadsanid. Dhexdhexaadiye ayaa eegi doona. |
| `ui.notChecked` | not checked by a speaker | qof ku hadla ma hubin |
| `ui.byTeller` | Written by the storyteller | Waxaa qoray sheekeeyaha |
| `ui.aiDraft` | AI draft approved by the storyteller | Qabyo AI oo sheekeeyuhu ansixiyay |
| `signin.to.react` | Sign in to react. You will then come back to the story. | Gal si aad uga falceliso. Kadib sheekada ayaad ku noqon doontaa. |
| `signin.to.comment` | Sign in to comment. You will then come back to the comments. | Gal si aad u faallooto. Kadib faallooyinka ayaad ku noqon doontaa. |
| `signin.to.answer` | Sign in to answer with your own story. You will then come back to this one. | Gal si aad sheekadaada ugu jawaabto. Kadib tan ayaad ku noqon doontaa. |
| `reactions.like` | Like | Waan jeclaaday |
| `reactions.thanks` | Thank you | Mahadsanid |
| `reactions.learned` | I learned something | Wax baan bartay |
| `reactions.my_culture` | This is my culture too | Tani waa dhaqankayga sidoo kale |
| `reactions.label` | Reactions | Falcelinnada |
| `messages.title` | Comments | Faallooyin |
| `messages.none` | No comments yet. | Weli faallo ma jirto. |
| `messages.write` | Write a comment | Qor faallo |
| `messages.send` | Send | Dir |
| `messages.signIn` | Sign in to comment | Gal si aad u faallooto |
| `messages.reply` | Reply | Jawaab |
| `messages.author` | Author | Qoraa |
| `notify.open` | Notifications | Ogeysiisyo |
| `dm.title` | Messages | Fariimo |
| `ui.readIn` | Read in | Ku akhri |

### isiZulu (zu)

| Key | English | Draft |
|---|---|---|
| `ui.home` | Home | Ikhaya |
| `ui.write` | Write | Bhala |
| `ui.saved` | Saved | Okulondoloziwe |
| `ui.save` | Save | Londoloza |
| `ui.back` | Back | Emuva |
| `ui.skip` | Skip to content | Yeqela kokuqukethwe |
| `ui.react` | React | Phendula |
| `ui.comment` | Comment | Phawula |
| `ui.more` | More | Okuningi |
| `ui.join` | Join | Joyina |
| `ui.showMore` | Show more stories | Bonisa ezinye izindaba |
| `ui.loading` | Loading… | Iyalayisha… |
| `ui.retry` | Try again | Zama futhi |
| `ui.loadFailed` | This could not be loaded. | Akukwazanga ukulayisha. |
| `ui.savedEmpty` | Nothing saved yet | Akukho okulondoloziwe okwamanje |
| `ui.savedEmptyHelp` | Press the bookmark on a story to find it again here. | Cindezela uphawu lokulondoloza endabeni ukuze uyithole lapha futhi. |
| `ui.savedDevice` | Saved on this device. Nobody else can see them. | Izindaba ezilondoloziwe zihlala kule divayisi kuphela. Akekho omunye ozibonayo. |
| `ui.related` | More stories to read | Ezinye izindaba ongazifunda |
| `ui.proof` | Proof of authorship | Ubufakazi bombhali |
| `ui.proofHelp` | A fingerprint of each version, made when it was saved. It lets anyone check that the text has not changed since. | Isigxivizo senguqulo ngayinye, esenziwe lapho ilondolozwa. Senza noma ubani akwazi ukuhlola ukuthi umbhalo awushintshile. |
| `ui.copied` | Link copied | Isixhumanisi sikopishiwe |
| `ui.noMatch` | Nothing matches these filters. | Akukho okufana nalezi zihlungi. |
| `ui.clear` | Clear filters | Sula izihlungi |
| `ui.end` | You have seen every story. | Usubone zonke izindaba. |
| `ui.offline` | You are offline. | Awuxhunyiwe ku-inthanethi. |
| `ui.photoMissing` | Photo unavailable | Isithombe asitholakali |
| `ui.photos` | {count} photos | Izithombe ezingu-{count} |
| `ui.translationHelp` | The free translation service is refusing requests at the moment. Try again later, or open the story in Google Translate. | Isevisi yokuhumusha yamahhala iyenqaba izicelo okwamanje. Zama emuva kwesikhathi, noma uvule indaba ku-Google Translate. |
| `ui.report` | Report | Bika |
| `ui.reported` | Thanks. A moderator will review this. | Siyabonga. Umongameli uzokubuyekeza lokhu. |
| `ui.notChecked` | not checked by a speaker | akuhlolwanga isikhulumi |
| `ui.byTeller` | Written by the storyteller | Kubhalwe umxoxi |
| `ui.aiDraft` | AI draft approved by the storyteller | Uhlaka lwe-AI olugunyazwe umxoxi |
| `signin.to.react` | Sign in to react. You will then come back to the story. | Ngena ukuze uphendule. Uzobe usubuyela endabeni. |
| `signin.to.comment` | Sign in to comment. You will then come back to the comments. | Ngena ukuze uphawule. Uzobe usubuyela emazwaneni. |
| `signin.to.answer` | Sign in to answer with your own story. You will then come back to this one. | Ngena ukuze uphendule ngendaba yakho. Uzobe usubuyela kule. |
| `reactions.like` | Like | Ngiyakuthanda |
| `reactions.thanks` | Thank you | Ngiyabonga |
| `reactions.learned` | I learned something | Ngifunde okuthile |
| `reactions.my_culture` | This is my culture too | Leli yisiko lami futhi |
| `reactions.label` | Reactions | Izimpendulo |
| `messages.title` | Comments | Amazwana |
| `messages.none` | No comments yet. | Awekho amazwana okwamanje. |
| `messages.write` | Write a comment | Bhala amazwana |
| `messages.send` | Send | Thumela |
| `messages.signIn` | Sign in to comment | Ngena ukuze uphawule |
| `messages.reply` | Reply | Phendula |
| `messages.author` | Author | Umbhali |
| `notify.open` | Notifications | Izaziso |
| `dm.title` | Messages | Imiyalezo |
| `ui.readIn` | Read in | Funda nge |

### isiXhosa (xh)

| Key | English | Draft |
|---|---|---|
| `ui.home` | Home | Ikhaya |
| `ui.write` | Write | Bhala |
| `ui.saved` | Saved | Ezigciniweyo |
| `ui.save` | Save | Gcina |
| `ui.back` | Back | Emva |
| `ui.skip` | Skip to content | Tsibela kumxholo |
| `ui.react` | React | Phendula |
| `ui.comment` | Comment | Gqabaza |
| `ui.more` | More | Okuninzi |
| `ui.join` | Join | Joyina |
| `ui.showMore` | Show more stories | Bonisa amanye amabali |
| `ui.loading` | Loading… | Iyalayisha… |
| `ui.retry` | Try again | Zama kwakhona |
| `ui.loadFailed` | This could not be loaded. | Akukwazanga ukulayisha. |
| `ui.savedEmpty` | Nothing saved yet | Akukho nto igciniweyo okwangoku |
| `ui.savedEmptyHelp` | Press the bookmark on a story to find it again here. | Cinezela uphawu lokugcina ebalini ukuze ulifumane apha kwakhona. |
| `ui.savedDevice` | Saved on this device. Nobody else can see them. | Amabali agciniweyo ahlala kwesi sixhobo kuphela. Akukho mntu wumbi uwabonayo. |
| `ui.related` | More stories to read | Amanye amabali onokuwafunda |
| `ui.proof` | Proof of authorship | Ubungqina bombhali |
| `ui.proofHelp` | A fingerprint of each version, made when it was saved. It lets anyone check that the text has not changed since. | Uphawu lwenguqulelo nganye, olwenziwe xa bekugcinwa. Luvumela nabani na aqinisekise ukuba umbhalo awutshintshanga. |
| `ui.copied` | Link copied | Ikhonkco likotshiwe |
| `ui.noMatch` | Nothing matches these filters. | Akukho nto ihambelana nezi zihluzi. |
| `ui.clear` | Clear filters | Cima izihluzi |
| `ui.end` | You have seen every story. | Uwabonile onke amabali. |
| `ui.offline` | You are offline. | Awukho kwi-intanethi. |
| `ui.photoMissing` | Photo unavailable | Umfanekiso awufumaneki |
| `ui.photos` | {count} photos | Imifanekiso eyi-{count} |
| `ui.translationHelp` | The free translation service is refusing requests at the moment. Try again later, or open the story in Google Translate. | Inkonzo yokuguqulela yasimahla iyazala izicelo okwangoku. Zama kamva, okanye uvule ibali kuGoogle Translate. |
| `ui.report` | Report | Chaza |
| `ui.reported` | Thanks. A moderator will review this. | Enkosi. Umongameli uza kukuphonononga oku. |
| `ui.notChecked` | not checked by a speaker | akuhlolwanga sisithethi |
| `ui.byTeller` | Written by the storyteller | Kubhalwe ngumbalisi |
| `ui.aiDraft` | AI draft approved by the storyteller | Uyilo lwe-AI olwamkelwe ngumbalisi |
| `signin.to.react` | Sign in to react. You will then come back to the story. | Ngena ukuze uphendule. Uya kubuyela ebalini. |
| `signin.to.comment` | Sign in to comment. You will then come back to the comments. | Ngena ukuze ugqabaze. Uya kubuyela kwizimvo. |
| `signin.to.answer` | Sign in to answer with your own story. You will then come back to this one. | Ngena ukuze uphendule ngebali lakho. Uya kubuyela kweli. |
| `reactions.like` | Like | Ndiyayithanda |
| `reactions.thanks` | Thank you | Enkosi |
| `reactions.learned` | I learned something | Ndifunde into |
| `reactions.my_culture` | This is my culture too | Le yinkcubeko yam nam |
| `reactions.label` | Reactions | Iimpendulo |
| `messages.title` | Comments | Izimvo |
| `messages.none` | No comments yet. | Akukho zimvo okwangoku. |
| `messages.write` | Write a comment | Bhala uluvo |
| `messages.send` | Send | Thumela |
| `messages.signIn` | Sign in to comment | Ngena ukuze ugqabaze |
| `messages.reply` | Reply | Phendula |
| `messages.author` | Author | Umbhali |
| `notify.open` | Notifications | Izaziso |
| `dm.title` | Messages | Imiyalezo |
| `ui.readIn` | Read in | Funda nge |

### Afrikaans (af)

| Key | English | Draft |
|---|---|---|
| `ui.home` | Home | Tuis |
| `ui.write` | Write | Skryf |
| `ui.saved` | Saved | Gestoor |
| `ui.save` | Save | Stoor |
| `ui.back` | Back | Terug |
| `ui.skip` | Skip to content | Gaan na inhoud |
| `ui.react` | React | Reageer |
| `ui.comment` | Comment | Lewer kommentaar |
| `ui.more` | More | Meer |
| `ui.join` | Join | Sluit aan |
| `ui.showMore` | Show more stories | Wys nog stories |
| `ui.loading` | Loading… | Laai tans… |
| `ui.retry` | Try again | Probeer weer |
| `ui.loadFailed` | This could not be loaded. | Dit kon nie laai nie. |
| `ui.savedEmpty` | Nothing saved yet | Nog niks gestoor nie |
| `ui.savedEmptyHelp` | Press the bookmark on a story to find it again here. | Druk die boekmerk by 'n storie om dit weer hier te vind. |
| `ui.savedDevice` | Saved on this device. Nobody else can see them. | Gestoorde stories bly net op hierdie toestel. Niemand anders sien dit nie. |
| `ui.related` | More stories to read | Nog stories om te lees |
| `ui.proof` | Proof of authorship | Bewys van outeurskap |
| `ui.proofHelp` | A fingerprint of each version, made when it was saved. It lets anyone check that the text has not changed since. | 'n Vingerafdruk van elke weergawe, gemaak toe dit gestoor is. Enigiemand kan daarmee nagaan dat die teks nie sedertdien verander het nie. |
| `ui.copied` | Link copied | Skakel gekopieer |
| `ui.noMatch` | Nothing matches these filters. | Niks pas by hierdie filters nie. |
| `ui.clear` | Clear filters | Maak filters skoon |
| `ui.end` | You have seen every story. | Jy het al die stories gesien. |
| `ui.offline` | You are offline. | Jy is vanlyn. |
| `ui.photoMissing` | Photo unavailable | Foto nie beskikbaar nie |
| `ui.photos` | {count} photos | {count} foto's |
| `ui.translationHelp` | The free translation service is refusing requests at the moment. Try again later, or open the story in Google Translate. | Die gratis vertaaldiens weier tans versoeke. Probeer later weer, of maak die storie in Google Translate oop. |
| `ui.report` | Report | Rapporteer |
| `ui.reported` | Thanks. A moderator will review this. | Dankie. 'n Moderator sal hierna kyk. |
| `ui.notChecked` | not checked by a speaker | nie deur 'n spreker nagegaan nie |
| `ui.byTeller` | Written by the storyteller | Deur die storieverteller geskryf |
| `ui.aiDraft` | AI draft approved by the storyteller | KI-konsep deur die storieverteller goedgekeur |
| `signin.to.react` | Sign in to react. You will then come back to the story. | Teken in om te reageer. Jy kom dan terug na die storie. |
| `signin.to.comment` | Sign in to comment. You will then come back to the comments. | Teken in om kommentaar te lewer. Jy kom dan terug na die kommentaar. |
| `signin.to.answer` | Sign in to answer with your own story. You will then come back to this one. | Teken in om met jou eie storie te antwoord. Jy kom dan terug na hierdie een. |
| `reactions.like` | Like | Hou van |
| `reactions.thanks` | Thank you | Dankie |
| `reactions.learned` | I learned something | Ek het iets geleer |
| `reactions.my_culture` | This is my culture too | Dit is ook my kultuur |
| `reactions.label` | Reactions | Reaksies |
| `messages.title` | Comments | Kommentaar |
| `messages.none` | No comments yet. | Nog geen kommentaar nie. |
| `messages.write` | Write a comment | Skryf kommentaar |
| `messages.send` | Send | Stuur |
| `messages.signIn` | Sign in to comment | Teken in om kommentaar te lewer |
| `messages.reply` | Reply | Antwoord |
| `messages.author` | Author | Outeur |
| `notify.open` | Notifications | Kennisgewings |
| `dm.title` | Messages | Boodskappe |
| `ui.readIn` | Read in | Lees in |

### Shona (sn)

| Key | English | Draft |
|---|---|---|
| `explainer.title` | New here? Three things to try | Uri mutsva pano? Zvinhu zvitatu zvekuedza |
| `ui.home` | Home | Kumba |
| `ui.write` | Write | Nyora |
| `ui.saved` | Saved | Zvakachengetwa |
| `ui.save` | Save | Chengeta |
| `ui.back` | Back | Dzokera |
| `ui.skip` | Skip to content | Enda kune zviri mukati |
| `ui.react` | React | Ratidza manzwiro |
| `ui.comment` | Comment | Taura maonero |
| `ui.more` | More | Zvimwe |
| `ui.join` | Join | Pinda |
| `ui.showMore` | Show more stories | Ratidza dzimwe nyaya |
| `ui.loading` | Loading… | Zviri kuuya… |
| `ui.retry` | Try again | Edza zvakare |
| `ui.loadFailed` | This could not be loaded. | Hazvina kukwanisa kuuya. |
| `ui.savedEmpty` | Nothing saved yet | Hapana chawakachengeta |
| `ui.savedEmptyHelp` | Press the bookmark on a story to find it again here. | Dzvanya chiratidzo chekuchengeta panyaya kuti uiwanezve pano. |
| `ui.savedDevice` | Saved on this device. Nobody else can see them. | Nyaya dzakachengetwa dzinogara pamudziyo uno chete. Hapana mumwe anodziona. |
| `ui.related` | More stories to read | Dzimwe nyaya dzekuverenga |
| `ui.proof` | Proof of authorship | Humbowo hwemunyori |
| `ui.proofHelp` | A fingerprint of each version, made when it was saved. It lets anyone check that the text has not changed since. | Chiratidzo cheshanduro yega yega, chakagadzirwa payakachengetwa. Chinoita kuti chero munhu aone kuti zvakanyorwa hazvina kuchinja. |
| `ui.copied` | Link copied | Link yakopwa |
| `ui.noMatch` | Nothing matches these filters. | Hapana chinoenderana nemafirita aya. |
| `ui.clear` | Clear filters | Bvisa mafirita |
| `ui.end` | You have seen every story. | Waona nyaya dzese. |
| `ui.offline` | You are offline. | Hausi paindaneti. |
| `ui.photoMissing` | Photo unavailable | Mufananidzo hauwanikwe |
| `ui.photos` | {count} photos | Mifananidzo {count} |
| `ui.translationHelp` | The free translation service is refusing requests at the moment. Try again later, or open the story in Google Translate. | Sevhisi yekushandura yemahara iri kuramba zvikumbiro parizvino. Edza gare gare, kana kuvhura nyaya muGoogle Translate. |
| `ui.report` | Report | Mhan'ara |
| `ui.reported` | Thanks. A moderator will review this. | Tatenda. Mutariri achazvitarisa. |
| `ui.notChecked` | not checked by a speaker | haina kuongororwa nemutauri |
| `ui.byTeller` | Written by the storyteller | Zvakanyorwa nemutauri wenyaya |
| `ui.aiDraft` | AI draft approved by the storyteller | Chinyorwa cheAI chakabvumirwa nemutauri wenyaya |
| `signin.to.react` | Sign in to react. You will then come back to the story. | Pinda kuti uratidze manzwiro. Wozodzokera kunyaya. |
| `signin.to.comment` | Sign in to comment. You will then come back to the comments. | Pinda kuti utaure maonero. Wozodzokera kumaonero. |
| `signin.to.answer` | Sign in to answer with your own story. You will then come back to this one. | Pinda kuti upindure nenyaya yako. Wozodzokera kune iyi. |
| `reactions.like` | Like | Ndafarira |
| `reactions.thanks` | Thank you | Ndatenda |
| `reactions.learned` | I learned something | Ndadzidza chimwe chinhu |
| `reactions.my_culture` | This is my culture too | Iyi itsikawo yanguwo |
| `reactions.label` | Reactions | Manzwiro |
| `messages.title` | Comments | Maonero |
| `messages.none` | No comments yet. | Hapana maonero. |
| `messages.write` | Write a comment | Nyora maonero |
| `messages.send` | Send | Tumira |
| `messages.signIn` | Sign in to comment | Pinda kuti utaure maonero |
| `messages.reply` | Reply | Pindura |
| `messages.author` | Author | Munyori |
| `notify.open` | Notifications | Zviziviso |
| `dm.title` | Messages | Mameseji |
| `ui.readIn` | Read in | Verenga ne |

### Lingala (ln)

| Key | English | Draft |
|---|---|---|
| `ui.home` | Home | Ndako |
| `ui.write` | Write | Koma |
| `ui.saved` | Saved | Ebombami |
| `ui.save` | Save | Bomba |
| `ui.back` | Back | Zonga |
| `ui.skip` | Skip to content | Kende na makambo ya kati |
| `ui.react` | React | Monisa mayoki |
| `ui.comment` | Comment | Pesa likanisi |
| `ui.more` | More | Mosusu |
| `ui.join` | Join | Kota |
| `ui.showMore` | Show more stories | Lakisa masolo mosusu |
| `ui.loading` | Loading… | Ezali koya… |
| `ui.retry` | Try again | Meka lisusu |
| `ui.loadFailed` | This could not be loaded. | Ekokaki koya te. |
| `ui.savedEmpty` | Nothing saved yet | Naino obombi eloko te |
| `ui.savedEmptyHelp` | Press the bookmark on a story to find it again here. | Finá elembo ya kobomba na lisolo mpo na kozwa yango lisusu awa. |
| `ui.savedDevice` | Saved on this device. Nobody else can see them. | Masolo obombi etikalaka kaka na apareyi oyo. Moto mosusu amonaka yango te. |
| `ui.related` | More stories to read | Masolo mosusu ya kotanga |
| `ui.proof` | Proof of authorship | Elembeteli ya mokomi |
| `ui.proofHelp` | A fingerprint of each version, made when it was saved. It lets anyone check that the text has not changed since. | Elembo ya version mokomoko, esalemaki ntango ebombamaki. Epesaka moto nyonso nzela ya kotala ete makomi ebongwanaki te. |
| `ui.copied` | Link copied | Lien ekopami |
| `ui.noMatch` | Nothing matches these filters. | Eloko moko te ekokani na ba filtres oyo. |
| `ui.clear` | Clear filters | Longola ba filtres |
| `ui.end` | You have seen every story. | Omoni masolo nyonso. |
| `ui.offline` | You are offline. | Ozali na internet te. |
| `ui.photoMissing` | Photo unavailable | Foto ezali te |
| `ui.photos` | {count} photos | Bafoto {count} |
| `ui.translationHelp` | The free translation service is refusing requests at the moment. Try again later, or open the story in Google Translate. | Mosala ya kobongola ya ofele ezali koboya masengi sikoyo. Meka na nsima, to fungola lisolo na Google Translate. |
| `ui.report` | Report | Yebisa |
| `ui.reported` | Thanks. A moderator will review this. | Matondi. Mokambi akotala yango. |
| `ui.notChecked` | not checked by a speaker | moto alobaka yango atali yango te |
| `ui.byTeller` | Written by the storyteller | Ekomami na mobeti lisolo |
| `ui.aiDraft` | AI draft approved by the storyteller | Brouillon ya AI oyo mobeti lisolo andimi |
| `signin.to.react` | Sign in to react. You will then come back to the story. | Kota mpo na komonisa mayoki. Na nsima okozonga na lisolo. |
| `signin.to.comment` | Sign in to comment. You will then come back to the comments. | Kota mpo na kopesa likanisi. Na nsima okozonga na makanisi. |
| `signin.to.answer` | Sign in to answer with your own story. You will then come back to this one. | Kota mpo na koyanola na lisolo na yo. Na nsima okozonga na oyo. |
| `reactions.like` | Like | Nalingi |
| `reactions.thanks` | Thank you | Matondi |
| `reactions.learned` | I learned something | Nayekoli eloko |
| `reactions.my_culture` | This is my culture too | Oyo ezali mpe bonkoko na ngai |
| `reactions.label` | Reactions | Mayoki |
| `messages.title` | Comments | Makanisi |
| `messages.none` | No comments yet. | Makanisi ezali naino te. |
| `messages.write` | Write a comment | Koma likanisi |
| `messages.send` | Send | Tinda |
| `messages.signIn` | Sign in to comment | Kota mpo na kopesa likanisi |
| `messages.reply` | Reply | Yanola |
| `messages.author` | Author | Mokomi |
| `notify.open` | Notifications | Bayebisi |
| `dm.title` | Messages | Mesaje |
| `ui.readIn` | Read in | Tanga na |

### Kinyarwanda (rw)

| Key | English | Draft |
|---|---|---|
| `ui.home` | Home | Ahabanza |
| `ui.write` | Write | Andika |
| `ui.saved` | Saved | Ibyabitswe |
| `ui.save` | Save | Bika |
| `ui.back` | Back | Subira |
| `ui.skip` | Skip to content | Jya ku birimo |
| `ui.react` | React | Garagaza uko wiyumva |
| `ui.comment` | Comment | Tanga igitekerezo |
| `ui.more` | More | Ibindi |
| `ui.join` | Join | Injira |
| `ui.showMore` | Show more stories | Erekana izindi nkuru |
| `ui.loading` | Loading… | Birimo gufunguka… |
| `ui.retry` | Try again | Ongera ugerageze |
| `ui.loadFailed` | This could not be loaded. | Ntibyashobotse gufungura. |
| `ui.savedEmpty` | Nothing saved yet | Nta kintu urabika |
| `ui.savedEmptyHelp` | Press the bookmark on a story to find it again here. | Kanda akamenyetso ko kubika ku nkuru kugira ngo wongere uyibone hano. |
| `ui.savedDevice` | Saved on this device. Nobody else can see them. | Inkuru wabitse ziguma kuri iki gikoresho gusa. Nta wundi uzibona. |
| `ui.related` | More stories to read | Izindi nkuru zo gusoma |
| `ui.proof` | Proof of authorship | Icyemezo cy'umwanditsi |
| `ui.proofHelp` | A fingerprint of each version, made when it was saved. It lets anyone check that the text has not changed since. | Ikirango cya buri verisiyo, cyakozwe ibitswe. Gifasha buri wese kugenzura ko umwandiko utahindutse. |
| `ui.copied` | Link copied | Ihuza ryakoporowe |
| `ui.noMatch` | Nothing matches these filters. | Nta gihuye n'aya mayunguruzo. |
| `ui.clear` | Clear filters | Kuraho amayunguruzo |
| `ui.end` | You have seen every story. | Wabonye inkuru zose. |
| `ui.offline` | You are offline. | Nta murandasi ufite. |
| `ui.photoMissing` | Photo unavailable | Ifoto ntiboneka |
| `ui.photos` | {count} photos | Amafoto {count} |
| `ui.translationHelp` | The free translation service is refusing requests at the moment. Try again later, or open the story in Google Translate. | Serivisi y'ubuntu yo guhindura ururimi iri kwanga ubusabe ubu. Ongera ugerageze nyuma, cyangwa ufungure inkuru muri Google Translate. |
| `ui.report` | Report | Tanga raporo |
| `ui.reported` | Thanks. A moderator will review this. | Murakoze. Umugenzuzi azabisuzuma. |
| `ui.notChecked` | not checked by a speaker | ntibyagenzuwe n'ukivuga |
| `ui.byTeller` | Written by the storyteller | Byanditswe n'uvuga inkuru |
| `ui.aiDraft` | AI draft approved by the storyteller | Imbanzirizamushinga ya AI yemejwe n'uvuga inkuru |
| `signin.to.react` | Sign in to react. You will then come back to the story. | Injira kugira ngo ugaragaze uko wiyumva. Uhita usubira ku nkuru. |
| `signin.to.comment` | Sign in to comment. You will then come back to the comments. | Injira kugira ngo utange igitekerezo. Uhita usubira ku bitekerezo. |
| `signin.to.answer` | Sign in to answer with your own story. You will then come back to this one. | Injira kugira ngo usubize ukoresheje inkuru yawe. Uhita usubira kuri iyi. |
| `reactions.like` | Like | Ndabikunze |
| `reactions.thanks` | Thank you | Murakoze |
| `reactions.learned` | I learned something | Nize ikintu |
| `reactions.my_culture` | This is my culture too | Uyu ni umuco wanjye nanjye |
| `reactions.label` | Reactions | Uko abantu babyumva |
| `messages.title` | Comments | Ibitekerezo |
| `messages.none` | No comments yet. | Nta bitekerezo birahari. |
| `messages.write` | Write a comment | Andika igitekerezo |
| `messages.send` | Send | Ohereza |
| `messages.signIn` | Sign in to comment | Injira kugira ngo utange igitekerezo |
| `messages.reply` | Reply | Subiza |
| `messages.author` | Author | Umwanditsi |
| `notify.open` | Notifications | Amatangazo |
| `dm.title` | Messages | Ubutumwa |
| `ui.readIn` | Read in | Soma mu |

### Malagasy (mg)

| Key | English | Draft |
|---|---|---|
| `ui.home` | Home | Fandraisana |
| `ui.write` | Write | Manoratra |
| `ui.saved` | Saved | Voatahiry |
| `ui.save` | Save | Tehirizo |
| `ui.back` | Back | Miverina |
| `ui.skip` | Skip to content | Hankany amin'ny votoaty |
| `ui.react` | React | Haneho hevitra |
| `ui.comment` | Comment | Haneho hevitra |
| `ui.more` | More | Bebe kokoa |
| `ui.join` | Join | Midira |
| `ui.showMore` | Show more stories | Asehoy ny tantara hafa |
| `ui.loading` | Loading… | Eo am-pamakiana… |
| `ui.retry` | Try again | Andramo indray |
| `ui.loadFailed` | This could not be loaded. | Tsy azo novakina ity. |
| `ui.savedEmpty` | Nothing saved yet | Mbola tsy misy voatahiry |
| `ui.savedEmptyHelp` | Press the bookmark on a story to find it again here. | Tsindrio ny marika fitehirizana amin'ny tantara mba hahitana azy eto indray. |
| `ui.savedDevice` | Saved on this device. Nobody else can see them. | Ny tantara voatahiry dia mijanona amin'ity fitaovana ity ihany. Tsy misy olon-kafa mahita azy. |
| `ui.related` | More stories to read | Tantara hafa azo vakina |
| `ui.proof` | Proof of authorship | Porofon'ny mpanoratra |
| `ui.proofHelp` | A fingerprint of each version, made when it was saved. It lets anyone check that the text has not changed since. | Marika ho an'ny kinova tsirairay, natao rehefa notahirizina. Ahafahan'ny rehetra manamarina fa tsy niova ny soratra. |
| `ui.copied` | Link copied | Voadika ny rohy |
| `ui.noMatch` | Nothing matches these filters. | Tsy misy mifanaraka amin'ireo sivana ireo. |
| `ui.clear` | Clear filters | Fafao ny sivana |
| `ui.end` | You have seen every story. | Efa hitanao ny tantara rehetra. |
| `ui.offline` | You are offline. | Tsy misy aterineto ianao. |
| `ui.photoMissing` | Photo unavailable | Tsy hita ny sary |
| `ui.photos` | {count} photos | Sary {count} |
| `ui.translationHelp` | The free translation service is refusing requests at the moment. Try again later, or open the story in Google Translate. | Mandà fangatahana ny serivisy fandikana maimaimpoana amin'izao. Andramo any aoriana, na sokafy ao amin'ny Google Translate ny tantara. |
| `ui.report` | Report | Hitatitra |
| `ui.reported` | Thanks. A moderator will review this. | Misaotra. Hojeren'ny mpanara-maso ity. |
| `ui.notChecked` | not checked by a speaker | tsy nohamarinin'ny mpiteny |
| `ui.byTeller` | Written by the storyteller | Nosoratan'ny mpitantara |
| `ui.aiDraft` | AI draft approved by the storyteller | Volavolan'ny AI nankatoavin'ny mpitantara |
| `signin.to.react` | Sign in to react. You will then come back to the story. | Midira raha haneho hevitra. Hiverina amin'ny tantara ianao avy eo. |
| `signin.to.comment` | Sign in to comment. You will then come back to the comments. | Midira raha haneho hevitra. Hiverina amin'ireo hevitra ianao avy eo. |
| `signin.to.answer` | Sign in to answer with your own story. You will then come back to this one. | Midira raha hamaly amin'ny tantaranao. Hiverina amin'ity ianao avy eo. |
| `reactions.like` | Like | Tiako |
| `reactions.thanks` | Thank you | Misaotra |
| `reactions.learned` | I learned something | Nianatra zavatra aho |
| `reactions.my_culture` | This is my culture too | Kolontsaiko koa ity |
| `reactions.label` | Reactions | Fihetseham-po |
| `messages.title` | Comments | Hevitra |
| `messages.none` | No comments yet. | Mbola tsy misy hevitra. |
| `messages.write` | Write a comment | Manorata hevitra |
| `messages.send` | Send | Alefa |
| `messages.signIn` | Sign in to comment | Midira raha haneho hevitra |
| `messages.reply` | Reply | Valio |
| `messages.author` | Author | Mpanoratra |
| `notify.open` | Notifications | Fampandrenesana |
| `dm.title` | Messages | Hafatra |
| `ui.readIn` | Read in | Vakio amin'ny |

### Wolof (wo)

| Key | English | Draft |
|---|---|---|
| `feed.composerPlaceholder` | Share something from your culture… | Séddoo dara ci sa cosaan ak aada... |
| `ui.home` | Home | Kër |
| `ui.write` | Write | Bind |
| `ui.saved` | Saved | Yi ñu denc |
| `ui.save` | Save | Denc |
| `ui.back` | Back | Dellu |
| `ui.skip` | Skip to content | Dem ci li ci biir |
| `ui.react` | React | Wone sa yég-yég |
| `ui.comment` | Comment | Joxe xalaat |
| `ui.more` | More | Yeneen |
| `ui.join` | Join | Bokk ci |
| `ui.showMore` | Show more stories | Wone yeneen jaloore |
| `ui.loading` | Loading… | Mu ngi ñëw… |
| `ui.retry` | Try again | Jéemaatal |
| `ui.loadFailed` | This could not be loaded. | Mënul ñëw. |
| `ui.savedEmpty` | Nothing saved yet | Dencagoo dara |
| `ui.savedEmptyHelp` | Press the bookmark on a story to find it again here. | Bësal màndarga denc bi ci jaloore ngir gisaat ko fii. |
| `ui.savedDevice` | Saved on this device. Nobody else can see them. | Jaloore yi nga denc ci jumtukaay bii rekk lañuy des. Kenn du leen gis. |
| `ui.related` | More stories to read | Yeneen jaloore yu ñuy jàng |
| `ui.proof` | Proof of authorship | Firnde bindkat bi |
| `ui.proofHelp` | A fingerprint of each version, made when it was saved. It lets anyone check that the text has not changed since. | Màndarga bu wuute ci version bu nekk, ñu def ko bi ñu ko dence. Dafay tax ku nekk mëna seet ne mbind mi soppeekuwul. |
| `ui.copied` | Link copied | Lëkkalekaay bi duppi nañu ko |
| `ui.noMatch` | Nothing matches these filters. | Amul lu méngoo ak segg yii. |
| `ui.clear` | Clear filters | Far segg yi |
| `ui.end` | You have seen every story. | Gis nga jaloore yépp. |
| `ui.offline` | You are offline. | Amuloo internet. |
| `ui.photoMissing` | Photo unavailable | Nataal bi amul |
| `ui.photos` | {count} photos | {count} nataal |
| `ui.translationHelp` | The free translation service is refusing requests at the moment. Try again later, or open the story in Google Translate. | Liggéeyu tekki bu amul fay bi dafa bañ laaj yi léegi. Jéemaatal ci kanam, walla ubbi jaloore bi ci Google Translate. |
| `ui.report` | Report | Yégle |
| `ui.reported` | Thanks. A moderator will review this. | Jërëjëf. Saytukat bi dina ko seet. |
| `ui.notChecked` | not checked by a speaker | waxkat bi seetagu ko |
| `ui.byTeller` | Written by the storyteller | Nettalikat bi moo ko bind |
| `ui.aiDraft` | AI draft approved by the storyteller | Brouillon AI bu nettalikat bi nangu |
| `signin.to.react` | Sign in to react. You will then come back to the story. | Duggal ngir wone sa yég-yég. Ginaaw loolu nga dellu ci jaloore bi. |
| `signin.to.comment` | Sign in to comment. You will then come back to the comments. | Duggal ngir joxe sa xalaat. Ginaaw loolu nga dellu ci xalaat yi. |
| `signin.to.answer` | Sign in to answer with your own story. You will then come back to this one. | Duggal ngir tontu ak sa jaloore. Ginaaw loolu nga dellu ci bii. |
| `reactions.like` | Like | Bëgg naa ko |
| `reactions.thanks` | Thank you | Jërëjëf |
| `reactions.learned` | I learned something | Jàng naa ci dara |
| `reactions.my_culture` | This is my culture too | Lii tamit sama aada la |
| `reactions.label` | Reactions | Yég-yég yi |
| `messages.title` | Comments | Xalaat yi |
| `messages.none` | No comments yet. | Amagul benn xalaat. |
| `messages.write` | Write a comment | Bind sa xalaat |
| `messages.send` | Send | Yónnee |
| `messages.signIn` | Sign in to comment | Duggal ngir joxe sa xalaat |
| `messages.reply` | Reply | Tontu |
| `messages.author` | Author | Bindkat |
| `notify.open` | Notifications | Yégle yi |
| `dm.title` | Messages | Bataaxal yi |
| `ui.readIn` | Read in | Jàng ci |
