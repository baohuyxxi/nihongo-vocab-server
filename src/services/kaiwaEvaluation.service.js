const feedback = ["grammarFeedback", "vocabularyFeedback", "naturalnessFeedback",
  "correctedAnswer", "suggestedAnswer", "overallFeedback"];

// Providers assess meaning in context. Samples illustrate possible answers only.
export function createEvaluator(provider) {
  return async function evaluate(input) {
    if (!provider?.evaluate) throw Object.assign(new Error("AI unavailable"), { status: 503 });
    const { question, expectedAnswers, userAnswer, lesson, vocabularyContext, grammarContext,
      speechRecognition } = input;
    if (!question?.jp || typeof userAnswer !== "string" || !userAnswer.trim() ||
        !Number.isSafeInteger(lesson) || lesson < 1 ||
        ![expectedAnswers, vocabularyContext, grammarContext].every(Array.isArray)) {
      throw new TypeError("Invalid evaluation input");
    }
    const result = await provider.evaluate({ question, expectedAnswers, userAnswer, lesson,
      vocabularyContext, grammarContext, speechRecognition,
      instructions: "Accept alternative relevant answers. Flag uncertain transcription separately from language errors. Never grade by exact match." });
    if (typeof result?.isRelevant !== "boolean" || feedback.some(k => typeof result[k] !== "string") ||
        (result.transcriptionFeedback != null && typeof result.transcriptionFeedback !== "string")) {
      throw Object.assign(new Error("Invalid provider response"), { status: 502 });
    }
    return { isRelevant: result.isRelevant, ...Object.fromEntries(feedback.map(k => [k, result[k]])),
      transcriptionFeedback: result.transcriptionFeedback ?? null };
  };
}
