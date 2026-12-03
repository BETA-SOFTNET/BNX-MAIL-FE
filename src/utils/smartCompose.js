/**
 * Contextual Smart Compose (Writing Suggestions) utility for BNX Mail.
 * Provides real-time phrase and sentence completions as the user types.
 */

const SMART_COMPOSE_PHRASES = [
  // Gratitude & responses
  "Thank you for your response.",
  "Thank you for your time and consideration.",
  "Thank you for your help with this.",
  "Thank you for reaching out.",
  "Thank you for the update.",
  "Thanks for getting back to me.",
  "I appreciate your quick response.",

  // Greetings & openings
  "I hope you are doing well.",
  "I hope this email finds you well.",
  "I hope you're having a great day.",
  "Good morning,",
  "Good afternoon,",

  // Follow-ups & requests
  "Please let me know if you have any questions.",
  "Let me know if you need any further assistance.",
  "Please find attached the requested document.",
  "I have attached the file for your review.",
  "Could you please share an update on this?",
  "Would you be able to review this and share your feedback?",
  "Just following up on my previous email.",
  "I wanted to follow up on our earlier conversation.",
  "I am writing to follow up on this.",
  "I apologize for the delay in getting back to you.",

  // Closings & sign-offs
  "I am looking forward to hearing from you.",
  "Looking forward to hearing from you soon.",
  "I look forward to your response.",
  "Have a great day!",
  "Best regards,",
  "Kind regards,",
];

// Explicit phrase corrections/completions where trailing word may be slightly incomplete
// e.g. "Thank you for you" -> "Thank you for your response."
const NORMALIZED_PREFIX_OVERRIDES = [
  {
    pattern: /(?:^|[\s\n])(thank you for you)$/i,
    completion: "r response.",
    fullPhrase: "Thank you for your response.",
  },
];

/**
 * Generates a contextual writing suggestion for the text immediately before the cursor.
 *
 * @param {string} textBeforeCursor - Plain text from the start of the editor up to the caret
 * @param {string} [subject] - Optional email subject for context
 * @returns {{
 *   completion: string,
 *   fullSuggestion: string,
 *   triggerText: string
 * } | null}
 */
export const getSmartComposeSuggestion = (textBeforeCursor = "", subject = "") => {
  if (!textBeforeCursor || typeof textBeforeCursor !== "string") return null;

  // Only suggest on the current active line / clause (do not cross newlines)
  const lastNewlineIdx = textBeforeCursor.lastIndexOf("\n");
  const currentLine = lastNewlineIdx >= 0 ? textBeforeCursor.slice(lastNewlineIdx + 1) : textBeforeCursor;

  if (!currentLine || currentLine.trim().length < 6) return null;

  // Do not suggest if the user just finished a sentence with punctuation
  if (/[.!?]\s*$/.test(currentLine)) return null;

  // Extract the current sentence/clause after the last sentence-ending punctuation
  const clauseMatch = currentLine.match(/(?:^|[.!?]\s+)([^.!?]+)$/);
  const activeClause = clauseMatch ? clauseMatch[1] : currentLine;
  const trimmedStartClause = activeClause.trimStart();

  if (trimmedStartClause.length < 6) return null;

  // 1. Check explicit partial-word phrase overrides (e.g. "Thank you for you" -> "r response.")
  for (const rule of NORMALIZED_PREFIX_OVERRIDES) {
    const m = trimmedStartClause.match(rule.pattern);
    if (m) {
      return {
        completion: rule.completion,
        fullSuggestion: rule.fullPhrase,
        triggerText: trimmedStartClause,
      };
    }
  }

  // 2. Match against contextual email phrases (requiring at least 2 words or >= 10 chars)
  const lowerClause = trimmedStartClause.toLowerCase();
  const wordCount = lowerClause.trim().split(/\s+/).filter(Boolean).length;
  if (wordCount < 2 && lowerClause.length < 10) return null;

  // Prioritize phrases relevant to subject keywords if any
  const lowerSubject = (subject || "").toLowerCase();
  const orderedPhrases = lowerSubject.includes("attach") || lowerSubject.includes("document") || lowerSubject.includes("file")
    ? [
        ...SMART_COMPOSE_PHRASES.filter((p) => p.toLowerCase().includes("attach")),
        ...SMART_COMPOSE_PHRASES.filter((p) => !p.toLowerCase().includes("attach")),
      ]
    : SMART_COMPOSE_PHRASES;

  for (const phrase of orderedPhrases) {
    const lowerPhrase = phrase.toLowerCase();

    // Direct prefix match
    if (lowerPhrase.startsWith(lowerClause) && lowerPhrase.length > lowerClause.length) {
      const remaining = phrase.slice(trimmedStartClause.length);
      if (!remaining || remaining.length < 2) continue;

      return {
        completion: remaining,
        fullSuggestion: phrase,
        triggerText: trimmedStartClause,
      };
    }
  }

  return null;
};
