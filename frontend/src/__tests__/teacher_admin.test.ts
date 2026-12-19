import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import abResults from '../data/ab_simulation_results.json';
import biasResults from '../data/bias_audit_results.json';
import econResults from '../data/economic_model_results.json';

describe('Tâche 5 — Espace Professeur, Administration / Jury & Zéro Placeholder', () => {
  it('confirme la suppression complète du dossier Placeholders/', () => {
    const placeholdersDir = path.resolve(__dirname, '../components/Placeholders');
    expect(fs.existsSync(placeholdersDir)).toBe(false);
  });

  it('impose le bandeau DONNÉES SYNTHÉTIQUES dans TeacherSpace sans double puce ●', () => {
    const teacherPath = path.resolve(__dirname, '../components/TeacherSpace/TeacherSpace.tsx');
    const content = fs.readFileSync(teacherPath, 'utf-8');
    expect(content).toContain('DONNÉES SYNTHÉTIQUES');
    expect(content).toContain('80 élèves');
    expect(content).not.toContain("'● Backend");
    expect(content).not.toContain("'● Mode Hors-Ligne");
  });

  it('traduit les statuts de supervision professeur en français dans TeacherSupervisionPanel', () => {
    const supPath = path.resolve(__dirname, '../components/TeacherSpace/TeacherSupervisionPanel.tsx');
    const content = fs.readFileSync(supPath, 'utf-8');
    expect(content).toContain('Validé par le prof');
    expect(content).toContain('Modifié par le prof');
    expect(content).toContain('Bloqué par le prof');
  });

  it('comptabilise tdCompleted et protegeConsolidated dans StudentDashboard', () => {
    const dashPath = path.resolve(__dirname, '../components/Curriculum/StudentDashboard.tsx');
    const content = fs.readFileSync(dashPath, 'utf-8');
    expect(content).toContain('tdCompleted');
    expect(content).toContain('protegeConsolidated');
  });

  it('charge des résultats réels valides (A/B, audit de biais, modèle économique) dans frontend/src/data/', () => {
    expect(abResults.is_synthetic).toBe(true);
    expect(abResults.n_total).toBe(200);
    expect(abResults.cohens_d).toBeGreaterThan(0.5);
    expect(abResults.p_value).toBeLessThan(0.01);

    expect(biasResults.is_synthetic).toBe(true);
    expect(biasResults.n_total).toBe(80);
    expect(biasResults.disparate_impact_ratio).toBeGreaterThanOrEqual(0.8);
    expect(biasResults.passes_four_fifths_rule).toBe(true);

    expect(econResults.fx_fcfa_per_usd).toBe(600);
    expect(econResults.scales).toHaveLength(3);
    expect(econResults.scales.map((s) => s.scale)).toEqual([1000, 100000, 1000000]);
  });
});
