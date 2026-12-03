/**
 * Contextual Grammar Check utility for BNX Mail Compose Editor.
 * Detects subject-verb agreement errors, verb tense mismatches,
 * auxiliary/modal verb errors, article mismatches, and repeated words.
 */

const IRREGULAR_PAST = {
  go: "went",
  goes: "went",
  come: "came",
  comes: "came",
  see: "saw",
  sees: "saw",
  do: "did",
  does: "did",
  have: "had",
  has: "had",
  make: "made",
  makes: "made",
  take: "took",
  takes: "took",
  give: "gave",
  gives: "gave",
  get: "got",
  gets: "got",
  write: "wrote",
  writes: "wrote",
  send: "sent",
  sends: "sent",
  meet: "met",
  meets: "met",
  leave: "left",
  leaves: "left",
  run: "ran",
  runs: "ran",
  eat: "ate",
  eats: "ate",
  drink: "drank",
  drinks: "drank",
  speak: "spoke",
  speaks: "spoke",
  tell: "told",
  tells: "told",
  say: "said",
  says: "said",
  think: "thought",
  thinks: "thought",
  know: "knew",
  knows: "knew",
  find: "found",
  finds: "found",
  buy: "bought",
  buys: "bought",
  bring: "brought",
  brings: "brought",
  begin: "began",
  begins: "began",
  keep: "kept",
  keeps: "kept",
  hold: "held",
  holds: "held",
  read: "read",
  pay: "paid",
  pays: "paid",
  hear: "heard",
  hears: "heard",
  sleep: "slept",
  sleeps: "slept",
  win: "won",
  wins: "won",
  lose: "lost",
  loses: "lost",
  drive: "drove",
  drives: "drove",
  fly: "flew",
  flies: "flew",
  break: "broke",
  breaks: "broke",
  choose: "chose",
  chooses: "chose",
  fall: "fell",
  falls: "fell",
  feel: "felt",
  feels: "felt",
  forget: "forgot",
  forgets: "forgot",
  grow: "grew",
  grows: "grew",
  hide: "hid",
  hides: "hid",
  lead: "led",
  leads: "led",
  lose: "lost",
  put: "put",
  sit: "sat",
  sits: "sat",
  stand: "stood",
  stands: "stood",
  teach: "taught",
  teaches: "taught",
  understand: "understood",
  understands: "understood",
  wear: "wore",
  wears: "wore",
};

const REGULAR_PRESENT_TO_PAST = {
  work: "worked",
  works: "worked",
  finish: "finished",
  finishes: "finished",
  complete: "completed",
  completes: "completed",
  call: "called",
  calls: "called",
  visit: "visited",
  visits: "visited",
  attend: "attended",
  attends: "attended",
  start: "started",
  starts: "started",
  arrive: "arrived",
  arrives: "arrived",
  receive: "received",
  receives: "received",
  submit: "submitted",
  submits: "submitted",
  update: "updated",
  updates: "updated",
  check: "checked",
  checks: "checked",
  talk: "talked",
  talks: "talked",
  walk: "walked",
  walks: "walked",
  play: "played",
  plays: "played",
  watch: "watched",
  watches: "watched",
  help: "helped",
  helps: "helped",
  ask: "asked",
  asks: "asked",
  answer: "answered",
  answers: "answered",
  join: "joined",
  joins: "joined",
  open: "opened",
  opens: "opened",
  close: "closed",
  closes: "closed",
  cancel: "cancelled",
  cancels: "cancelled",
  approve: "approved",
  approves: "approved",
  review: "reviewed",
  reviews: "reviewed",
  prepare: "prepared",
  prepares: "prepared",
  discuss: "discussed",
  discusses: "discussed",
  decide: "decided",
  decides: "decided",
  reach: "reached",
  reaches: "reached",
  return: "returned",
  returns: "returned",
  stay: "stayed",
  stays: "stayed",
  travel: "traveled",
  travels: "traveled",
  try: "tried",
  tries: "tried",
  apply: "applied",
  applies: "applied",
  reply: "replied",
  replies: "replied",
};

const BASE_TO_3SG = {
  go: "goes",
  do: "does",
  have: "has",
  come: "comes",
  work: "works",
  want: "wants",
  need: "needs",
  know: "knows",
  think: "thinks",
  make: "makes",
  take: "takes",
  see: "sees",
  look: "looks",
  seem: "seems",
  feel: "feels",
  give: "gives",
  tell: "tells",
  say: "says",
  get: "gets",
  find: "finds",
  call: "calls",
  ask: "asks",
  try: "tries",
  use: "uses",
  live: "lives",
  write: "writes",
  send: "sends",
  receive: "receives",
  finish: "finishes",
  watch: "watches",
  teach: "teaches",
  reach: "reaches",
  pass: "passes",
};

const PAST_OR_3SG_TO_BASE = {
  went: "go",
  goes: "go",
  came: "come",
  comes: "come",
  saw: "see",
  sees: "see",
  did: "do",
  does: "do",
  had: "have",
  has: "have",
  made: "make",
  makes: "make",
  took: "take",
  takes: "take",
  gave: "give",
  gives: "give",
  got: "get",
  gets: "get",
  wrote: "write",
  writes: "write",
  sent: "send",
  sends: "send",
  worked: "work",
  works: "work",
  finished: "finish",
  finishes: "finish",
  completed: "complete",
  completes: "complete",
  received: "receive",
  receives: "receive",
  was: "be",
  were: "be",
  is: "be",
  are: "be",
  am: "be",
};

const PAST_TIME_MARKER_REGEX =
  /\b(yesterday|last\s+(?:night|week|month|year|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|(?:two|three|four|five|six|seven|eight|nine|ten|\d+)\s+(?:minutes?|hours?|days?|weeks?|months?|years?)\s+ago|earlier\s+today)\b/i;

const matchCase = (source, target) => {
  if (!source || !target) return target;
  if (source === source.toUpperCase() && source !== source.toLowerCase()) {
    return target.toUpperCase();
  }
  if (source[0] === source[0].toUpperCase()) {
    return target.charAt(0).toUpperCase() + target.slice(1);
  }
  return target;
};

const splitSentencesWithOffsets = (text) => {
  const sentences = [];
  const regex = /[^.!?\n]+(?:[.!?]+|\n|$)/g;
  let match;
  while ((match = regex.exec(text)) !== null) {
    const raw = match[0];
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const leadingSpaces = raw.length - raw.trimStart().length;
    sentences.push({
      text: trimmed,
      start: match.index + leadingSpaces,
      end: match.index + leadingSpaces + trimmed.length,
    });
  }
  return sentences;
};

const addIssue = (issues, occupiedRanges, issue) => {
  if (!issue || issue.length <= 0 || issue.originalText === issue.suggestion) return;
  const issueEnd = issue.start + issue.length;
  // Avoid overlapping highlights
  const overlaps = occupiedRanges.some(
    (r) => issue.start < r.end && issueEnd > r.start
  );
  if (overlaps) return;

  occupiedRanges.push({ start: issue.start, end: issueEnd });
  issues.push({
    ...issue,
    id: `${issue.start}:${issue.originalText}->${issue.suggestion}`,
  });
};

/**
 * Analyzes plain text and returns an array of grammar issues with exact offsets
 * and suggested corrections.
 *
 * @param {string} text
 * @returns {Array<{
 *   id: string,
 *   start: number,
 *   length: number,
 *   originalText: string,
 *   suggestion: string,
 *   fullSentenceSuggestion?: string,
 *   reason: string,
 *   category: string
 * }>}
 */
export const checkGrammar = (text) => {
  if (!text || typeof text !== "string" || !text.trim()) return [];

  const issues = [];
  const occupied = [];
  const sentences = splitSentencesWithOffsets(text);

  for (const sentence of sentences) {
    const sText = sentence.text;
    const sStart = sentence.start;
    const hasPastMarker = PAST_TIME_MARKER_REGEX.test(sText);

    // 1. Past time marker + present-tense verb (e.g., "He go to the office yesterday.")
    if (hasPastMarker) {
      const subjVerbRegex = /\b(I|you|we|they|he|she|it)\s+([a-z]+)\b/gi;
      let m;
      while ((m = subjVerbRegex.exec(sText)) !== null) {
        const subject = m[1];
        const verb = m[2];
        const lowerVerb = verb.toLowerCase();
        const pastForm = IRREGULAR_PAST[lowerVerb] || REGULAR_PRESENT_TO_PAST[lowerVerb];

        if (pastForm && pastForm !== lowerVerb) {
          const verbOffset = m.index + m[0].length - verb.length;
          const correctedVerb = matchCase(verb, pastForm);
          const fullSentenceSuggestion =
            sText.slice(0, verbOffset) + correctedVerb + sText.slice(verbOffset + verb.length);

          addIssue(issues, occupied, {
            start: sStart + verbOffset,
            length: verb.length,
            originalText: verb,
            suggestion: correctedVerb,
            fullSentenceSuggestion,
            reason: `Use past tense "${correctedVerb}" with past time reference.`,
            category: "Verb Tense",
          });
        }
      }
    }

    // 2. 3rd-person singular subject + plural/base auxiliary or verb
    // e.g., "She have completed the work.", "He are going", "It don't work"
    const singularSubjAuxRegex = /\b(he|she|it)\s+(have|are|were|do(?!\s+not\b|\s*$)|don't)\b/gi;
    let m;
    while ((m = singularSubjAuxRegex.exec(sText)) !== null) {
      const verb = m[2];
      const lowerVerb = verb.toLowerCase();
      let replacement = null;
      let reason = "Subject-verb agreement error.";

      if (lowerVerb === "have") {
        replacement = matchCase(verb, "has");
        reason = `Use "${replacement}" with "${m[1]}".`;
      } else if (lowerVerb === "are") {
        replacement = matchCase(verb, "is");
        reason = `Use "${replacement}" with "${m[1]}".`;
      } else if (lowerVerb === "were") {
        replacement = matchCase(verb, "was");
        reason = `Use "${replacement}" with "${m[1]}".`;
      } else if (lowerVerb === "don't") {
        replacement = matchCase(verb, "doesn't");
        reason = `Use "${replacement}" with "${m[1]}".`;
      } else if (lowerVerb === "do") {
        replacement = matchCase(verb, "does");
        reason = `Use "${replacement}" with "${m[1]}".`;
      }

      if (replacement) {
        const verbOffset = m.index + m[0].length - verb.length;
        const fullSentenceSuggestion =
          sText.slice(0, verbOffset) + replacement + sText.slice(verbOffset + verb.length);
        addIssue(issues, occupied, {
          start: sStart + verbOffset,
          length: verb.length,
          originalText: verb,
          suggestion: replacement,
          fullSentenceSuggestion,
          reason,
          category: "Subject-Verb Agreement",
        });
      }
    }

    // 3rd-person singular subject + base verb without past marker (e.g. "He go to office")
    if (!hasPastMarker) {
      const singularBaseVerbRegex = /\b(he|she|it)\s+([a-z]+)\b/gi;
      while ((m = singularBaseVerbRegex.exec(sText)) !== null) {
        const verb = m[2];
        const lowerVerb = verb.toLowerCase();
        if (BASE_TO_3SG[lowerVerb]) {
          const replacement = matchCase(verb, BASE_TO_3SG[lowerVerb]);
          const verbOffset = m.index + m[0].length - verb.length;
          const fullSentenceSuggestion =
            sText.slice(0, verbOffset) + replacement + sText.slice(verbOffset + verb.length);
          addIssue(issues, occupied, {
            start: sStart + verbOffset,
            length: verb.length,
            originalText: verb,
            suggestion: replacement,
            fullSentenceSuggestion,
            reason: `Use "${replacement}" with singular subject "${m[1]}".`,
            category: "Subject-Verb Agreement",
          });
        }
      }
    }

    // 3. Plural / 2nd-person subject + singular verb
    // e.g., "They is going to school.", "We was late.", "They has arrived."
    const pluralSubjRegex = /\b(they|we|you)\s+(is|was|has|does|doesn't)\b/gi;
    while ((m = pluralSubjRegex.exec(sText)) !== null) {
      const verb = m[2];
      const lowerVerb = verb.toLowerCase();
      let replacement = null;
      if (lowerVerb === "is") replacement = "are";
      else if (lowerVerb === "was") replacement = "were";
      else if (lowerVerb === "has") replacement = "have";
      else if (lowerVerb === "does") replacement = "do";
      else if (lowerVerb === "doesn't") replacement = "don't";

      if (replacement) {
        replacement = matchCase(verb, replacement);
        const verbOffset = m.index + m[0].length - verb.length;
        const fullSentenceSuggestion =
          sText.slice(0, verbOffset) + replacement + sText.slice(verbOffset + verb.length);
        addIssue(issues, occupied, {
          start: sStart + verbOffset,
          length: verb.length,
          originalText: verb,
          suggestion: replacement,
          fullSentenceSuggestion,
          reason: `Use "${replacement}" with "${m[1]}".`,
          category: "Subject-Verb Agreement",
        });
      }
    }

    // 4. First-person singular "I" + wrong auxiliary
    // e.g., "I has received your email.", "I is ready.", "I are going."
    const firstPersonRegex = /\b(I)\s+(has|is|are|does|doesn't)\b/g;
    while ((m = firstPersonRegex.exec(sText)) !== null) {
      const verb = m[2];
      const lowerVerb = verb.toLowerCase();
      let replacement = null;
      if (lowerVerb === "has") replacement = "have";
      else if (lowerVerb === "is" || lowerVerb === "are") replacement = "am";
      else if (lowerVerb === "does") replacement = "do";
      else if (lowerVerb === "doesn't") replacement = "don't";

      if (replacement) {
        const verbOffset = m.index + m[0].length - verb.length;
        const fullSentenceSuggestion =
          sText.slice(0, verbOffset) + replacement + sText.slice(verbOffset + verb.length);
        addIssue(issues, occupied, {
          start: sStart + verbOffset,
          length: verb.length,
          originalText: verb,
          suggestion: replacement,
          fullSentenceSuggestion,
          reason: `Use "${replacement}" with "I".`,
          category: "Subject-Verb Agreement",
        });
      }
    }

    // 5. Modal / "did" + non-base verb (e.g., "will went", "did went", "can goes")
    const modalVerbRegex = /\b(will|would|can|could|should|must|may|might|did)\s+([a-z]+)\b/gi;
    while ((m = modalVerbRegex.exec(sText)) !== null) {
      const modal = m[1];
      const verb = m[2];
      const lowerVerb = verb.toLowerCase();
      const base = PAST_OR_3SG_TO_BASE[lowerVerb];
      if (base && base !== lowerVerb) {
        const replacement = matchCase(verb, base);
        const verbOffset = m.index + m[0].length - verb.length;
        const fullSentenceSuggestion =
          sText.slice(0, verbOffset) + replacement + sText.slice(verbOffset + verb.length);
        addIssue(issues, occupied, {
          start: sStart + verbOffset,
          length: verb.length,
          originalText: verb,
          suggestion: replacement,
          fullSentenceSuggestion,
          reason: `Use base verb "${replacement}" after "${modal}".`,
          category: "Verb Form",
        });
      }
    }

    // 6. Repeated consecutive words (e.g., "the the", "is is")
    const repeatRegex = /\b([a-zA-Z]{2,})\s+\1\b/gi;
    while ((m = repeatRegex.exec(sText)) !== null) {
      const fullMatch = m[0];
      const firstWord = m[1];
      addIssue(issues, occupied, {
        start: sStart + m.index,
        length: fullMatch.length,
        originalText: fullMatch,
        suggestion: firstWord,
        reason: `Remove repeated word "${firstWord}".`,
        category: "Repetition",
      });
    }

    // 7. Article "a" vs "an" before common vowel/consonant sounds
    const aBeforeVowelRegex = /\b(a)\s+([aeiou][a-z]{2,})\b/gi;
    while ((m = aBeforeVowelRegex.exec(sText)) !== null) {
      const nextWord = m[2].toLowerCase();
      // Skip words starting with consonant "yoo" sound like university, user, unique, unit, uniform, one
      if (/^(uni|use|usu|uk|eu|one|once)/.test(nextWord)) continue;
      const article = m[1];
      const replacement = matchCase(article, "an");
      addIssue(issues, occupied, {
        start: sStart + m.index,
        length: article.length,
        originalText: article,
        suggestion: replacement,
        reason: `Use "${replacement}" before "${m[2]}".`,
        category: "Articles",
      });
    }
  }

  return issues.sort((a, b) => a.start - b.start);
};
