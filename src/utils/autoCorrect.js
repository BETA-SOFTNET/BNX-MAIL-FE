// Unambiguous common typos, contractions, and standard corrections.
// Avoids valid English words (e.g. "lets", "ill", "well", "were", "id"), names, and technical terms.
export const AUTO_CORRECT_DICT = {
  // Common Typos
  "teh": "the",
  "hte": "the",
  "adn": "and",
  "nad": "and",
  "taht": "that",
  "tath": "that",
  "thier": "their",
  "waht": "what",
  "whta": "what",
  "wich": "which",
  "whcih": "which",
  "becuase": "because",
  "beacuse": "because",
  "becasue": "because",
  "becouse": "because",
  "jsut": "just",
  "knwo": "know",
  "konw": "know",
  "liek": "like",
  "mkae": "make",
  "moeny": "money",
  "niether": "neither",
  "peopel": "people",
  "poeple": "people",
  "realy": "really",
  "relly": "really",
  "shoudl": "should",
  "somthing": "something",
  "sometihng": "something",
  "somethign": "something",
  "thansk": "thanks",
  "thnaks": "thanks",
  "thankyou": "thank you",
  "thougth": "thought",
  "tihs": "this",
  "htis": "this",
  "togther": "together",
  "togehter": "together",
  "untill": "until",
  "whiel": "while",
  "wiht": "with",
  "wtih": "with",
  "woudl": "would",
  "yuo": "you",
  "yuor": "your",
  "yoru": "your",
  "recieve": "receive",
  "recieved": "received",
  "recieves": "receives",
  "recieving": "receiving",
  "reciept": "receipt",
  "seperate": "separate",
  "seperated": "separated",
  "seperately": "separately",
  "seperation": "separation",
  "definately": "definitely",
  "definatly": "definitely",
  "definitly": "definitely",
  "definetly": "definitely",
  "truely": "truly",
  "wierd": "weird",
  "beleive": "believe",
  "beleived": "believed",
  "beleives": "believes",
  "belive": "believe",
  "acheive": "achieve",
  "acheived": "achieved",
  "acheivement": "achievement",
  "adress": "address",
  "adresses": "addresses",
  "addres": "address",
  "alot": "a lot",
  "occured": "occurred",
  "occuring": "occurring",
  "occurence": "occurrence",
  "occurrance": "occurrence",
  "goverment": "government",
  "governemt": "government",
  "accomodate": "accommodate",
  "acommodate": "accommodate",
  "accomodation": "accommodation",
  "calender": "calendar",
  "tommorrow": "tomorrow",
  "tommorow": "tomorrow",
  "tomorow": "tomorrow",
  "beutiful": "beautiful",
  "beautifull": "beautiful",
  "neccessary": "necessary",
  "necesary": "necessary",
  "unneccessary": "unnecessary",
  "begining": "beginning",
  "beggining": "beginning",
  "enviroment": "environment",
  "enviorment": "environment",
  "availabe": "available",
  "avalable": "available",
  "availble": "available",
  "availible": "available",
  "buisness": "business",
  "busines": "business",
  "bussiness": "business",
  "comming": "coming",
  "comunicate": "communicate",
  "comunication": "communication",
  "congradulations": "congratulations",
  "congratualtions": "congratulations",
  "conveniance": "convenience",
  "convienient": "convenient",
  "convinient": "convenient",
  "decison": "decision",
  "desicion": "decision",
  "develope": "develop",
  "developement": "development",
  "diffrent": "different",
  "differnt": "different",
  "disapointed": "disappointed",
  "discribe": "describe",
  "discription": "description",
  "docuemnt": "document",
  "documnet": "document",
  "documentaton": "documentation",
  "emial": "email",
  "eamil": "email",
  "exmaple": "example",
  "exampel": "example",
  "excelent": "excellent",
  "excellant": "excellent",
  "experiance": "experience",
  "experince": "experience",
  "explaination": "explanation",
  "familar": "familiar",
  "febuary": "February",
  "finaly": "finally",
  "foward": "forward",
  "forwrd": "forward",
  "forword": "forward",
  "freind": "friend",
  "freindly": "friendly",
  "genral": "general",
  "gratefull": "grateful",
  "greatful": "grateful",
  "guarentee": "guarantee",
  "gaurantee": "guarantee",
  "happenned": "happened",
  "hapened": "happened",
  "helpfull": "helpful",
  "hieght": "height",
  "hopefuly": "hopefully",
  "immedately": "immediately",
  "immediatly": "immediately",
  "importent": "important",
  "improtant": "important",
  "independant": "independent",
  "informatoin": "information",
  "infromation": "information",
  "intrest": "interest",
  "intresting": "interesting",
  "knowlege": "knowledge",
  "knowledgable": "knowledgeable",
  "langauge": "language",
  "languge": "language",
  "liason": "liaison",
  "libraray": "library",
  "lisence": "license",
  "maintenence": "maintenance",
  "managment": "management",
  "mangement": "management",
  "mesage": "message",
  "messege": "message",
  "mispell": "misspell",
  "mispelled": "misspelled",
  "necesarily": "necessarily",
  "noticable": "noticeable",
  "nowdays": "nowadays",
  "occassion": "occasion",
  "ocassion": "occasion",
  "oficial": "official",
  "oportunity": "opportunity",
  "opprotunity": "opportunity",
  "orginal": "original",
  "orginial": "original",
  "parrallel": "parallel",
  "particluar": "particular",
  "particularily": "particularly",
  "persue": "pursue",
  "pleae": "please",
  "plese": "please",
  "plase": "please",
  "posible": "possible",
  "possibel": "possible",
  "prefered": "preferred",
  "prepair": "prepare",
  "priviledge": "privilege",
  "probaly": "probably",
  "probabaly": "probably",
  "proffesional": "professional",
  "profesional": "professional",
  "progam": "program",
  "promiss": "promise",
  "questionaire": "questionnaire",
  "quikly": "quickly",
  "recommand": "recommend",
  "reccomend": "recommend",
  "recomend": "recommend",
  "refered": "referred",
  "refference": "reference",
  "regrad": "regard",
  "regrads": "regards",
  "relavant": "relevant",
  "relevent": "relevant",
  "rememeber": "remember",
  "remeber": "remember",
  "reponse": "response",
  "responce": "response",
  "responsibile": "responsible",
  "responsiblity": "responsibility",
  "resturant": "restaurant",
  "reveiw": "review",
  "rythm": "rhythm",
  "scedule": "schedule",
  "schedual": "schedule",
  "shedule": "schedule",
  "secratary": "secretary",
  "sendign": "sending",
  "serivce": "service",
  "servcie": "service",
  "similiar": "similar",
  "sincerly": "sincerely",
  "sinceerly": "sincerely",
  "softare": "software",
  "specifc": "specific",
  "speeling": "spelling",
  "succesful": "successful",
  "successfull": "successful",
  "sucess": "success",
  "sucessful": "successful",
  "suprise": "surprise",
  "surprize": "surprise",
  "tecnical": "technical",
  "techincal": "technical",
  "temprary": "temporary",
  "thankfull": "thankful",
  "therefor": "therefore",
  "throug": "through",
  "thruogh": "through",
  "tuseday": "Tuesday",
  "thrusday": "Thursday",
  "sturday": "Saturday",
  "wensday": "Wednesday",
  "wedensday": "Wednesday",
  "transfered": "transferred",
  "upadte": "update",
  "udpate": "update",
  "usefull": "useful",
  "usally": "usually",
  "usualy": "usually",
  "vaccuum": "vacuum",
  "vacum": "vacuum",
  "vehical": "vehicle",
  "visable": "visible",
  "writting": "writing",
  "writen": "written",
  "wrok": "work",
  "wroking": "working",

  // Contractions (unambiguous)
  "dont": "don't",
  "cant": "can't",
  "wont": "won't",
  "didnt": "didn't",
  "isnt": "isn't",
  "arent": "aren't",
  "wasnt": "wasn't",
  "werent": "weren't",
  "havent": "haven't",
  "hasnt": "hasn't",
  "hadnt": "hadn't",
  "wouldnt": "wouldn't",
  "couldnt": "couldn't",
  "shouldnt": "shouldn't",
  "youre": "you're",
  "theyre": "they're",
  "weve": "we've",
  "youve": "you've",
  "theyve": "they've",
  "thats": "that's",
  "whats": "what's",
  "hows": "how's",
  "wheres": "where's",
  "theres": "there's",
  "i'm": "I'm",
  "i've": "I've",
  "i'll": "I'll",
  "i'd": "I'd",
  "im": "I'm",
  "ive": "I've",

  // Standalone 'i'
  "i": "I",
};

const TRIGGER_CHARS = new Set([' ', '\u00a0', '\n', '.', ',', '!', '?', ';', ':']);
const TRIGGER_KEYS = new Set([' ', 'Enter', '.', ',', '!', '?', ';', ':']);
const CASE_SENSITIVE_I_WORDS = new Set(['i', 'im', 'ive', "i'm", "i've", "i'll", "i'd"]);

/**
 * Returns the corrected version of a word if found, preserving capitalization.
 */
export function getAutoCorrectWord(rawWord) {
  if (!rawWord || typeof rawWord !== 'string') return null;
  const lower = rawWord.toLowerCase();
  const target = AUTO_CORRECT_DICT[lower];
  if (!target) return null;

  // Do not turn uppercase acronyms like "IM" or "IVE" into contractions
  if (CASE_SENSITIVE_I_WORDS.has(lower)) {
    if (rawWord.length > 1 && rawWord === rawWord.toUpperCase()) {
      return null;
    }
    return target === rawWord ? null : target;
  }

  let formatted = target;
  if (rawWord.length > 1 && rawWord === rawWord.toUpperCase()) {
    formatted = target.toUpperCase();
  } else if (rawWord[0] === rawWord[0].toUpperCase()) {
    formatted = target.charAt(0).toUpperCase() + target.slice(1);
  }

  return formatted === rawWord ? null : formatted;
}

/**
 * Extracts a standalone word ending right at the end of `textBeforeCursor`.
 * Skips email addresses (contains `@`), URLs (`://`, `www.`, slashes, dots),
 * filenames, snake_case/kebab-case identifiers, and words containing digits.
 */
export function extractTrailingAutoCorrectWord(textBeforeCursor) {
  if (!textBeforeCursor || typeof textBeforeCursor !== 'string') return null;

  // Extract the contiguous non-whitespace token ending immediately at cursor
  const tokenMatch = textBeforeCursor.match(/(?:^|[\s\u00a0])([^\s\u00a0]+)$/);
  if (!tokenMatch) return null;

  const rawToken = tokenMatch[1];
  // Allow only simple opening quotes/brackets before the word
  const cleanedMatch = rawToken.match(/^[(\[{"'\u201c\u2018]*([a-zA-Z']+)$/);
  if (!cleanedMatch) return null;

  const word = cleanedMatch[1];
  // Reject words starting with apostrophe or containing multiple apostrophes
  if (word.startsWith("'") || word.endsWith("'")) return null;

  return {
    word,
    offsetFromEnd: word.length,
  };
}

function getSingleInsertedTrigger(delta) {
  if (!delta || !Array.isArray(delta.ops)) return null;
  let retain = 0;
  let insertedChar = null;

  for (const op of delta.ops) {
    if (!op || typeof op !== 'object') return null;
    if (op.delete != null) return null;
    if (typeof op.retain === 'number') {
      if (insertedChar !== null) return null;
      retain += op.retain;
      continue;
    }
    if (op.retain != null) return null;
    if (typeof op.insert === 'string') {
      if (insertedChar !== null || op.insert.length !== 1) return null;
      insertedChar = op.insert;
      continue;
    }
    return null;
  }

  if (insertedChar === null || !TRIGGER_CHARS.has(insertedChar)) {
    return null;
  }

  return { triggerIndex: retain, triggerChar: insertedChar };
}

function rangeHasRestrictedFormat(quill, start, length) {
  try {
    const startFmt = typeof quill.getFormat === 'function' ? quill.getFormat(start, length) : null;
    if (startFmt && (startFmt.link || startFmt.code || startFmt['code-block'])) {
      return true;
    }
    if (typeof quill.getContents === 'function') {
      const contents = quill.getContents(start, length);
      if (contents && Array.isArray(contents.ops)) {
        for (const op of contents.ops) {
          const attrs = op?.attributes;
          if (attrs && (attrs.link || attrs.code || attrs['code-block'])) {
            return true;
          }
        }
      }
    }
  } catch {
    // Ignore format inspection errors on detached editors
  }
  return false;
}

function applyQuillWordReplacement(quill, wordStart, wordLen, corrected, preservedFormats) {
  const DeltaCtor = quill.constructor?.import?.('delta');
  const cleanAttrs = preservedFormats && typeof preservedFormats === 'object'
    ? Object.fromEntries(
        Object.entries(preservedFormats).filter(([key, val]) => val !== undefined && key !== 'link')
      )
    : undefined;

  if (typeof DeltaCtor === 'function' && typeof quill.updateContents === 'function') {
    const delta = new DeltaCtor().retain(wordStart).delete(wordLen);
    if (cleanAttrs && Object.keys(cleanAttrs).length > 0) {
      delta.insert(corrected, cleanAttrs);
    } else {
      delta.insert(corrected);
    }
    quill.updateContents(delta, 'user');
    return;
  }

  quill.deleteText(wordStart, wordLen, 'user');
  if (cleanAttrs && Object.keys(cleanAttrs).length > 0) {
    quill.insertText(wordStart, corrected, cleanAttrs, 'user');
  } else {
    quill.insertText(wordStart, corrected, 'user');
  }
}

/**
 * Attaches an auto-correct listener to a Quill instance.
 * Updates the enabled getter if already attached and returns a safe cleanup function.
 */
export function attachQuillAutoCorrect(quill, isEnabledGetter) {
  if (!quill) return () => {};

  const normalizeGetter = typeof isEnabledGetter === 'function'
    ? isEnabledGetter
    : () => Boolean(isEnabledGetter);

  // Always update the live enabled getter so React state changes never stay stuck on stale closures
  quill.__autoCorrectEnabledGetter = normalizeGetter;

  if (quill.__autoCorrectAttached) {
    return typeof quill.__autoCorrectCleanup === 'function'
      ? quill.__autoCorrectCleanup
      : () => {};
  }

  const root = quill.root;
  if (!root) return () => {};

  quill.__autoCorrectAttached = true;
  let isApplyingAutoCorrect = false;
  let blockAutoCorrectUntil = 0;

  const handleKeyDown = (e) => {
    if (!e) return;
    if (
      e.isComposing ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      e.key === 'Backspace' ||
      e.key === 'Delete'
    ) {
      blockAutoCorrectUntil = Date.now() + 180;
    }
  };

  const handlePaste = () => {
    blockAutoCorrectUntil = Date.now() + 180;
  };

  const handleTextChange = (delta, _oldDelta, source) => {
    if (isApplyingAutoCorrect || source !== 'user') return;

    const enabledGetter = quill.__autoCorrectEnabledGetter;
    const enabled = typeof enabledGetter === 'function' ? enabledGetter() : Boolean(enabledGetter);
    if (!enabled) return;

    if (Date.now() < blockAutoCorrectUntil) return;

    const triggerInfo = getSingleInsertedTrigger(delta);
    if (!triggerInfo || triggerInfo.triggerIndex <= 0) return;

    const { triggerIndex } = triggerInfo;
    const lookback = 80;
    const startPos = Math.max(0, triggerIndex - lookback);
    const checkLength = triggerIndex - startPos;
    if (checkLength <= 0) return;

    let textBefore = '';
    try {
      textBefore = quill.getText(startPos, checkLength);
    } catch {
      return;
    }

    const extracted = extractTrailingAutoCorrectWord(textBefore);
    if (!extracted) return;

    const rawWord = extracted.word;
    const corrected = getAutoCorrectWord(rawWord);
    if (!corrected || corrected === rawWord) return;

    const wordLen = rawWord.length;
    const wordStart = triggerIndex - wordLen;
    if (wordStart < 0) return;

    // Never alter words inside links or code blocks
    if (rangeHasRestrictedFormat(quill, wordStart, wordLen)) return;

    // Preserve inline text formatting (bold, italic, underline, color, font, size)
    let preservedFormats = null;
    try {
      preservedFormats = typeof quill.getFormat === 'function' ? quill.getFormat(wordStart, 1) : null;
    } catch {
      preservedFormats = null;
    }

    const prevSelection = typeof quill.getSelection === 'function' ? quill.getSelection() : null;
    const lengthDelta = corrected.length - wordLen;

    isApplyingAutoCorrect = true;
    try {
      quill.history?.cutoff?.();
      applyQuillWordReplacement(quill, wordStart, wordLen, corrected, preservedFormats);
      quill.history?.cutoff?.();

      const hasEditorFocus =
        typeof quill.hasFocus === 'function'
          ? quill.hasFocus()
          : (typeof document !== 'undefined' &&
              (document.activeElement === root || root.contains(document.activeElement)));

      if (hasEditorFocus && typeof quill.setSelection === 'function') {
        const baseCursor = prevSelection ? prevSelection.index : triggerIndex + 1;
        const nextCursor = Math.max(0, baseCursor + lengthDelta);
        quill.setSelection(nextCursor, 0, 'silent');
      }
    } catch (err) {
      console.warn('AutoCorrect error:', err);
    } finally {
      isApplyingAutoCorrect = false;
    }
  };

  root.addEventListener('keydown', handleKeyDown, true);
  root.addEventListener('paste', handlePaste, true);
  if (typeof quill.on === 'function') {
    quill.on('text-change', handleTextChange);
  }

  const cleanup = () => {
    root.removeEventListener('keydown', handleKeyDown, true);
    root.removeEventListener('paste', handlePaste, true);
    if (typeof quill.off === 'function') {
      quill.off('text-change', handleTextChange);
    }
    quill.__autoCorrectAttached = false;
    quill.__autoCorrectCleanup = null;
  };

  quill.__autoCorrectCleanup = cleanup;
  return cleanup;
}

function setReactControlledInputValue(input, nextValue) {
  if (!input) return;
  const proto =
    typeof HTMLTextAreaElement !== 'undefined' && input instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : (typeof HTMLInputElement !== 'undefined' ? HTMLInputElement.prototype : null);
  const descriptor = proto ? Object.getOwnPropertyDescriptor(proto, 'value') : null;
  if (descriptor && typeof descriptor.set === 'function') {
    descriptor.set.call(input, nextValue);
  } else {
    input.value = nextValue;
  }
}

/**
 * Handles auto-correct on standard input / textarea on KeyDown.
 */
export function handleStandardInputAutoCorrect(e, isEnabled) {
  if (!isEnabled || !e) return;
  if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
  if (!TRIGGER_KEYS.has(e.key)) return;

  const input = e.target;
  if (!input || input.type === 'email') return;

  const start = input.selectionStart;
  const end = input.selectionEnd;
  const value = input.value;
  if (start === null || start === undefined || start === 0 || end !== start || typeof value !== 'string') {
    return;
  }

  const checkLength = Math.min(start, 80);
  const textBefore = value.slice(start - checkLength, start);
  const extracted = extractTrailingAutoCorrectWord(textBefore);
  if (!extracted) return;

  const rawWord = extracted.word;
  const corrected = getAutoCorrectWord(rawWord);
  if (!corrected || corrected === rawWord) return;

  const wordStart = start - rawWord.length;
  const wordLen = rawWord.length;
  if (wordStart < 0) return;

  const prevValueLength = value.length;
  const isEnterKey = e.key === 'Enter';

  // Defer replacement right after key insertion completes (or stays unchanged if Enter was prevented)
  setTimeout(() => {
    const curVal = input.value;
    if (typeof curVal !== 'string') return;
    if (curVal.slice(wordStart, wordStart + wordLen) !== rawWord) return;

    const afterStart = curVal.slice(wordStart + wordLen);
    const insertedLen = Math.max(0, curVal.length - prevValueLength);
    // Avoid advancing if Enter did not insert a character (e.g. prevented in single-line Subject)
    const effectiveAfterWordOffset = isEnterKey && insertedLen === 0 ? 0 : (insertedLen || 1);

    const newVal = curVal.slice(0, wordStart) + corrected + afterStart;
    setReactControlledInputValue(input, newVal);

    const newPos = Math.min(newVal.length, wordStart + corrected.length + effectiveAfterWordOffset);
    if (typeof input.setSelectionRange === 'function') {
      input.setSelectionRange(newPos, newPos);
    }
    if (typeof input.dispatchEvent === 'function' && typeof Event === 'function') {
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }, 0);
}
