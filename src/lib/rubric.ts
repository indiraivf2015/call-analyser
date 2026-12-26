// Raise RUBRIC_VERSION after any change to criteria, weights or the prompt, so calls are scored again.
export const RUBRIC_VERSION = "2";

export const CRITERIA = [
  {
    id: "resolution",
    name: "Understanding and resolving the query",
    weight: 25,
    guide:
      "Did the agent grasp what the customer wanted and settle it, or arrange something that will? 5: every query answered or given a definite route. 3: main query handled, others missed or left vague. 0: main query ignored or misunderstood.",
  },
  {
    id: "accuracy",
    name: "Accuracy and completeness of information",
    weight: 15,
    // Needs approved FAQs, prices and policies to check against. Until then code marks it not applicable.
    guide: null,
  },
  {
    id: "listening",
    name: "Listening and asking the right questions",
    weight: 15,
    guide:
      "Did the agent ask relevant questions, use the answers and avoid making the customer repeat themselves? 5: well-chosen questions, picks up on what was said. 3: basic questions only, or some repetition. 0: talks past the customer.",
  },
  {
    id: "empathy",
    name: "Empathy and tone",
    weight: 15,
    guide:
      "Fertility treatment is emotional. Did the agent's words show respect, patience and acknowledgement of worries? Judge wording only; you cannot hear the voice. 5: warm and specific acknowledgement. 3: polite but scripted. 0: dismissive or rude.",
  },
  {
    id: "clarity",
    name: "Clarity of communication",
    weight: 10,
    guide:
      "Were explanations simple, ordered and in the customer's own language, with medical terms explained? 5: easy to follow, checks understanding. 3: understandable but jargon-heavy or rambling. 0: confusing.",
  },
  {
    id: "closing",
    name: "Clear next steps and closing",
    weight: 10,
    guide:
      "Did the call end with who does what and when, and a polite close? 5: specific next step confirmed plus courteous close. 3: vague next step. 0: ends with nothing agreed. Not applicable if the customer cut the call off early.",
  },
  {
    id: "greeting",
    name: "Greeting and introduction",
    weight: 5,
    guide:
      "Did the agent greet, give their name and the clinic, and state the purpose? 5: all present. 3: some present. 0: none. Not applicable if the recording clearly starts mid-call.",
  },
  {
    id: "control",
    name: "Call control",
    weight: 5,
    guide:
      "Did the agent keep the call on track, warn before holds, and avoid interrupting or long unexplained silence? Use the audio measurements given. 5: smooth. 3: some unexplained waits or interruptions. 0: chaotic.",
  },
] as const;

export type CriterionId = (typeof CRITERIA)[number]["id"];

export const CRITICAL_FAILURES = {
  rudeness: "Insulting, mocking or shouting at the customer",
  guaranteed_result: "Promising that treatment will succeed or guaranteeing a pregnancy",
  unsafe_advice: "Advice that could harm: starting, stopping or changing medicine or dismissing urgent symptoms without a doctor",
  privacy_breach: "Revealing another patient's information, or this patient's to someone not entitled to it",
} as const;

export type CriticalFailureId = keyof typeof CRITICAL_FAILURES;

/** Highest score a call can get once a person has confirmed a critical failure. */
export const CRITICAL_CAP = 40;

/** Weighted score out of 100. Criteria that do not apply are left out and the rest rescaled. */
export function computeScore(ratings: Record<CriterionId, number | null>): number | null {
  let earned = 0;
  let possible = 0;
  for (const { id, weight } of CRITERIA) {
    const rating = ratings[id];
    if (rating === null) continue;
    earned += (weight * rating) / 5;
    possible += weight;
  }
  return possible === 0 ? null : Math.round((earned / possible) * 100);
}

export function scoreBand(score: number): "Excellent" | "Good" | "Needs improvement" | "Poor" {
  if (score >= 85) return "Excellent";
  if (score >= 70) return "Good";
  if (score >= 50) return "Needs improvement";
  return "Poor";
}
