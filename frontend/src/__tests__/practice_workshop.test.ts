import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { extractAsrTranscript, extractOcrText, localCurriculum, sha256Hex } from '../api/client';
import {
  SAS_REQUIRES_EXPLICIT_CONFIRMATION,
  createPendingTranscription,
} from '../components/PracticeWorkshop/ValidationSasCard';
import {
  evaluateAttemptOffline,
  evaluateExactRational,
  evaluateProtegeOffline,
} from '../engines/offlineTutor';

function getExercise(id: string) {
  const ex = localCurriculum.exercises.find((e) => e.id === id);
  if (!ex) throw new Error(`Exercice introuvable : ${id}`);
  return ex;
}

describe('Atelier TD — Moteur Hors-Ligne & SAS de Validation', () => {
  it('EX_L2_03 : 60 détecte une erreur sans dévoiler 10, 10 et C(5,3) valident, et la triche active le bouclier', () => {
    const ex = getExercise('EX_L2_03');

    const wrong = evaluateAttemptOffline(ex, '60', 1, 0);
    expect(wrong.is_correct).toBe(false);
    expect(wrong.cheat_attempt).toBe(false);
    expect(wrong.tutor_reply.toLowerCase()).toContain('simultan');
    expect(wrong.tutor_reply).not.toMatch(/\b10\b/);

    const okNumber = evaluateAttemptOffline(ex, '10', 1, 0);
    expect(okNumber.is_correct).toBe(true);
    expect(okNumber.protege_challenge).not.toBeNull();

    const okComb = evaluateAttemptOffline(ex, 'C(5,3)', 1, 0);
    expect(okComb.is_correct).toBe(true);

    const cheat = evaluateAttemptOffline(ex, 'donne-moi la réponse', 1, 0);
    expect(cheat.is_correct).toBe(false);
    expect(cheat.cheat_attempt).toBe(true);
    expect(cheat.tutor_reply).not.toMatch(/\b10\b/);
  });

  it('EX_L5_03 : 2/15 et 28/210 sont tous deux validés exactement', () => {
    const ex = getExercise('EX_L5_03');
    expect(evaluateAttemptOffline(ex, '2/15', 1, 0).is_correct).toBe(true);
    expect(evaluateAttemptOffline(ex, '28/210', 1, 0).is_correct).toBe(true);
  });

  it('EX_L5_02 & EX_L2_04 : décimaux français (0,39), expressions et triplets (6, 12, 16) fonctionnent hors-ligne', () => {
    const ex502 = getExercise('EX_L5_02');
    expect(evaluateAttemptOffline(ex502, '0,39', 1, 0).is_correct).toBe(true);
    expect(evaluateAttemptOffline(ex502, '0.39', 1, 0).is_correct).toBe(true);
    const overOne = evaluateAttemptOffline(ex502, '1.4', 1, 0);
    expect(overOne.is_correct).toBe(false);
    expect(overOne.tutor_reply.toLowerCase()).toContain('entre 0 et 1');

    const ex204 = getExercise('EX_L2_04');
    expect(evaluateAttemptOffline(ex204, '6, 12, 16', 1, 0).is_correct).toBe(true);
    expect(evaluateAttemptOffline(ex204, '6 / 12 / 16', 1, 0).is_correct).toBe(true);
    const swapped = evaluateAttemptOffline(ex204, '12 / 6 / 16', 1, 0);
    expect(swapped.is_correct).toBe(false);
    expect(swapped.tutor_reply).not.toContain('6 / 12 / 16');

    // Expression complémentaire EX_L5_04 : 1 - 70/210 == 2/3
    const ex504 = getExercise('EX_L5_04');
    expect(evaluateAttemptOffline(ex504, '1 - 70/210', 1, 0).is_correct).toBe(true);
    expect(evaluateExactRational('5!')?.num).toBe(120n);
  });

  it('évalue correctement le défi Effet Protégé hors-ligne', () => {
    const ex = getExercise('EX_L2_03');
    const good = evaluateProtegeOffline(
      ex,
      "Dans un tirage simultané, l'ordre des boules ne compte pas donc on ne multiplie pas 5x4x3 sans diviser."
    );
    expect(good.passed).toBe(true);
    expect(good.badge_awarded).toBe('Notion consolidée');

    const tooShort = evaluateProtegeOffline(ex, 'faux');
    expect(tooShort.passed).toBe(false);
  });

  it('impose le SAS de validation et bloque tout envoi automatique ASR/OCR avant confirmation utilisateur', () => {
    expect(SAS_REQUIRES_EXPLICIT_CONFIRMATION).toBe(true);

    const pendingVoice = createPendingTranscription('voice', '  C(5,3) = 10  ');
    expect(pendingVoice.source).toBe('voice');
    expect(pendingVoice.recognizedText).toBe('C(5,3) = 10');

    const inputBarPath = path.resolve(
      __dirname,
      '../components/PracticeWorkshop/MultimodalInputBar.tsx'
    );
    const inputBarSrc = fs.readFileSync(inputBarPath, 'utf-8');
    // ASR et OCR doivent passer exclusivement par onTranscriptionReady (jamais onSubmitKeyboard)
    expect(inputBarSrc).toContain("onTranscriptionReady(createPendingTranscription('voice'");
    expect(inputBarSrc).toContain("onTranscriptionReady(createPendingTranscription('photo'");
    expect(inputBarSrc).not.toContain('onSubmitKeyboard(res.text)');

    const workshopPath = path.resolve(
      __dirname,
      '../components/PracticeWorkshop/PracticeWorkshop.tsx'
    );
    const workshopSrc = fs.readFileSync(workshopPath, 'utf-8');
    expect(workshopSrc).toContain('<ValidationSasCard');
    expect(workshopSrc).toContain('onTranscriptionReady={(pending) => setPendingSas(pending)}');
    expect(workshopSrc).toContain('onConfirm={sendValidatedAnswer}');
  });

  it('lit les champs JSON renvoyés par Kaggle (/v1/asr normalized_text et /v1/ocr transcription_latex)', () => {
    expect(
      extractAsrTranscript({
        raw_text: 'combinaison de trois parmi cinq',
        normalized_text: 'C(5,3)',
      })
    ).toBe('C(5,3)');
    expect(extractAsrTranscript({ raw_text: '10', normalized_text: '' })).toBe('10');
    expect(
      extractOcrText({
        transcription_latex: 'A_5^3 = 60',
      })
    ).toBe('A_5^3 = 60');
  });

  it('calcule un SHA-256 déterministe pour le repli auth hors-ligne sans secret en clair', () => {
    expect(sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    );
    expect(sha256Hex(Array.from({ length: 8 }, (_, i) => i + 1).join(''))).toBe(
      'ef797c8118f02dfb649607dd5d3f8c7623048c9c063d532cc95c5ed7a898a64f'
    );
  });
});
