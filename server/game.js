import { CASES } from './cases.js';

export function sortedCases(cases = CASES) {
  return [...cases].sort((a, b) => a.sortOrder - b.sortOrder);
}

/** The next case a caller has not solved yet. Falls back to the last case. */
export function pickCaseForCaller(cases, caller) {
  const list = sortedCases(cases);
  const solved = new Set(caller?.solvedCaseIds || []);
  return list.find((caseFile) => !solved.has(caseFile.id)) || list[list.length - 1] || null;
}

export function allSolvedFor(cases, caller) {
  const list = sortedCases(cases);
  const solved = new Set(caller?.solvedCaseIds || []);
  return list.length > 0 && list.every((caseFile) => solved.has(caseFile.id));
}

/**
 * The welcome greeting is spoken by Twilio before the WebSocket is ready, so
 * it is built here from what we know about the caller. The same text is
 * passed to the relay as a custom parameter and becomes the first line of the
 * transcript.
 */
export function greetingFor({ caller, allSolved = false }) {
  const firstName = caller?.name ? String(caller.name).trim().split(/\s+/)[0] : null;
  const solvedCount = (caller?.solvedCaseIds || []).length;

  if (allSolved) {
    return `Marlowe Vance here. Well, partner${firstName ? `, ${firstName}` : ''}. Every file on my desk is closed. I had a feeling you would call.`;
  }
  if (firstName) {
    return `Marlowe Vance here. Back again, ${firstName}? Pull up a chair. I have a file with your name on it.`;
  }
  if (solvedCount > 0) {
    return 'Marlowe Vance, private eye. Back on the night line, I see. I have another file waiting for you.';
  }
  return 'Marlowe Vance, private eye. You have reached the night line. What have you got for me?';
}

/** Public view of a case for the dashboard: never includes the culprit or verdict. */
export function publicCase(caseFile, caseStats = {}) {
  const { culpritId, verdict, ...safe } = caseFile;
  return {
    ...safe,
    played: Number(caseStats.played || 0),
    solved: Number(caseStats.solved || 0),
  };
}
