/**
 * SMART ZERO Deterministic Engine — Prompt Parsing Helpers
 */

export function extractNumbersFromPrompt(prompt: string): number[] {
  const matches = prompt.match(/-?\d+/g);
  if (!matches) return [];
  const allNums = matches.map((n) => parseInt(n, 10));

  // Skip leading count prefix like "13 insertions: 50, 25, ..." or "20 nodes: 40, 20, ..."
  const hasCountPrefix =
    /\b\d+\s+(?:insertions?|nodes?|elements?|keys?|values?|numbers?|items?)\b(?:\s*[:,-]|\s+of|\s+with)?/i.test(
      prompt,
    ) && allNums.length > 2;

  return hasCountPrefix ? allNums.slice(1) : allNums;
}

export function isPurelyConceptualQuestion(prompt: string): boolean {
  const lower = prompt.trim().toLowerCase();
  // Questions like "what is the time complexity of..." or "compare X and Y" without simulation request
  return (
    /^(?:what is the difference between|who invented|define\b|why is .+ faster than)/i.test(
      lower,
    ) && !/\b(visual|step|insert|sort|search|trace|simulate|demonstrate|show)\b/i.test(lower)
  );
}
