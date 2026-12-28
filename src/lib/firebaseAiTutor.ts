// Firebase AI Logic SDK coaching tutor for free-tier learners.
// STRICT COMPLIANCE WITH QURAN LAB NPL-1.3 & ENGINE RULE:
// - This tutor NEVER listens to audio, NEVER diffs transcripts, NEVER creates,
//   alters, or overrides TajweedFormer flags, and NEVER judges live chunks.
// - It ONLY explains the already-computed post-take flags from
//   `src/lib/tajweedEngine.ts` in calm, encouraging language (no religious rulings).

import { getAI, getGenerativeModel, GoogleAIBackend } from 'firebase/ai';
import { app } from './firebase';
import type { EngineResult } from './tajweedEngine';
import type { AppLanguage } from './i18n';

let aiInstance: ReturnType<typeof getAI> | null = null;

function getFirebaseAi() {
  if (!aiInstance) {
    aiInstance = getAI(app, { backend: new GoogleAIBackend() });
  }
  return aiInstance;
}

export interface TutorRequest {
  surahName: string;
  surahNumber: number;
  ayahNumber: number;
  language: AppLanguage;
  engineResult: EngineResult;
}

function summarizeEngineFlags(res: EngineResult): string {
  const lines: string[] = [];
  for (const s of res.activeSiteFlags) {
    lines.push(`- Word ${s.word + 1}: site class "${s.siteClass}" (alternative ${s.label}, fused LLR ${s.fused.toFixed(2)})`);
  }
  for (const m of res.activeMaddFlags) {
    lines.push(
      `- Word ${m.word + 1}: madd (${m.maddClass}) expected ${m.expected.join('/')} counts, heard ${m.heardCount} counts`
    );
  }
  for (const q of res.activeQalqalahFlags) {
    lines.push(`- Word ${q.word + 1}: qalqalah site p_burst=${q.pBurst.toFixed(2)}`);
  }
  for (const g of res.activeGeminationFlags) {
    lines.push(`- Word ${g.word + 1}: gemination site p_held=${g.pHeld.toFixed(2)}`);
  }
  for (const w of res.activeWordFlags) {
    lines.push(`- Word ${w.word + 1}: word readout flag (${w.label}, fused LLR ${w.fused.toFixed(2)})`);
  }
  return lines.length > 0 ? lines.join('\n') : '(No spots were flagged under the strict preset.)';
}

export async function generateTutorExplanation(
  req: TutorRequest,
  onChunk?: (partialText: string) => void
): Promise<string> {
  const ai = getFirebaseAi();
  const langName =
    req.language === 'ar'
      ? 'Arabic (العربية)'
      : req.language === 'en'
        ? 'English'
        : 'Bahasa Indonesia';

  const systemInstruction = [
    `You are a warm, calm, concise Quran practice tutor helping a learner understand the post-take output produced by Quran Lab's calibrated TajweedFormer feedback engine.`,
    `CRITICAL RULES:`,
    `1. ONLY explain the exact flags provided in the prompt. NEVER invent new mistakes, NEVER claim a different word was wrong, and NEVER re-evaluate or override the engine's output.`,
    `2. NEVER use wording that sounds like a religious ruling (no "haram", "invalid", "sinful", "wrong recitation verdict"). Frame each point gently as "may need another look" / "perlu dicek kembali".`,
    `3. If no spots were flagged, warmly encourage the learner and suggest one gentle practice habit (e.g., calm breath control or listening to a reciter).`,
    `4. Keep the response concise (3-5 short sentences + 1 practical practice tip) in ${langName}.`,
    `5. Do not mention internal LLR numbers in the final advice; translate them into plain learner-friendly articulation advice.`,
  ].join('\n');

  const model = getGenerativeModel(ai, {
    model: 'gemini-2.5-flash',
    systemInstruction,
  });

  const prompt = [
    `Surah: ${req.surahName} (${req.surahNumber}), Ayah: ${req.ayahNumber}`,
    `Post-take flags from TajweedFormer documented engine (strict preset, validated checks only):`,
    summarizeEngineFlags(req.engineResult),
    ``,
    `Please give calm, encouraging coaching tips in ${langName} based strictly on the list above.`,
  ].join('\n');

  if (onChunk) {
    const streamResult = await model.generateContentStream(prompt);
    let fullText = '';
    for await (const chunk of streamResult.stream) {
      const piece = chunk.text();
      if (piece) {
        fullText += piece;
        onChunk(fullText);
      }
    }
    return fullText.trim();
  }

  const result = await model.generateContent(prompt);
  return result.response.text().trim();
}
