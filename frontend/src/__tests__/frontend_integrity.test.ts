import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { localCurriculum } from '../api/client';
import { TEMPLATE_REGISTRY } from '../components/MotionPlayer/templates';
import type { VisualTemplateType } from '../types/curriculum';

const ALL_EXPECTED_TEMPLATES: VisualTemplateType[] = [
  'VENN_LAB',
  'CHOICE_TREE',
  'ORDER_SLOTS',
  'URN_SIM',
  'STEP_FORMULA',
  'LIFE_ANALOGY',
  'FUNCTION_GRAPH',
  'RICH_COURSE_BOARD',
];

const FORBIDDEN_STUDENT_JARGON = [
  'CRDT',
  'BKT',
  'SymPy',
  'CONFUSION_ORDRE',
  'DETERMINISTIC_SOCRATIC',
  'ELV-',
  '± ',
  'offline_socratic_engine',
];

function collectTsxFiles(dir: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsxFiles(full));
    } else if (entry.name.endsWith('.tsx') || entry.name.endsWith('.ts')) {
      results.push(full);
    }
  }
  return results;
}

describe('Sankofa Study 1ère D — Intégrité Frontend V3 & Hors-Ligne', () => {
  it('charge les 14 chapitres officiels de 1ère D tous actifs avec leur fiche cours PDF', () => {
    expect(localCurriculum.chapters).toHaveLength(14);
    const activeIds = localCurriculum.chapters
      .filter((c) => c.status === 'active')
      .map((c) => c.id);

    expect(activeIds).toHaveLength(14);
    expect(activeIds).toContain('L1');
    expect(activeIds).toContain('L2');
    expect(activeIds).toContain('L5');
    expect(activeIds).toContain('L15');
    for (const ch of localCurriculum.chapters) {
      expect(ch.course_pdf?.subtitle).toBeTruthy();
      expect(ch.official_pdf_file).toBeTruthy();
      expect(ch.nodes.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('mappe les 7 templates visuels animés sans aucun repli manquant sur les 18 capsules', () => {
    for (const tpl of ALL_EXPECTED_TEMPLATES) {
      expect(TEMPLATE_REGISTRY[tpl]).toBeDefined();
      expect(typeof TEMPLATE_REGISTRY[tpl]).toBe('function');
    }

    const capsules = Object.values(localCurriculum.motion_capsules);
    expect(capsules).toHaveLength(50);

    const usedTemplates = new Set<string>();
    for (const cap of capsules) {
      expect(cap.scenes.length).toBeGreaterThanOrEqual(2);
      expect(cap.illusion_thermometer.options.length).toBeGreaterThanOrEqual(2);
      expect(cap.fallback_analogies.length).toBeGreaterThanOrEqual(2);
      for (const scene of cap.scenes) {
        expect(TEMPLATE_REGISTRY[scene.visual_type]).toBeDefined();
        usedTemplates.add(scene.visual_type);
      }
    }

    for (const tpl of ALL_EXPECTED_TEMPLATES) {
      expect(usedTemplates.has(tpl)).toBe(true);
    }
  });

  it("garantit l'absence totale de jargon technique sur LandingPage, AuthPage et tous les composants de l'écran élève", () => {
    const srcRoot = path.resolve(__dirname, '..');
    const studentDirs = [
      path.join(srcRoot, 'components', 'Landing'),
      path.join(srcRoot, 'components', 'Auth'),
      path.join(srcRoot, 'components', 'Layout'),
      path.join(srcRoot, 'components', 'Curriculum'),
      path.join(srcRoot, 'components', 'MotionPlayer'),
      path.join(srcRoot, 'components', 'PracticeWorkshop'),
    ];
    const studentFiles = [
      ...studentDirs.flatMap(collectTsxFiles),
      path.join(srcRoot, 'App.tsx'),
    ];

    expect(studentFiles.length).toBeGreaterThan(20);

    for (const filePath of studentFiles) {
      const content = fs.readFileSync(filePath, 'utf-8');
      for (const forbidden of FORBIDDEN_STUDENT_JARGON) {
        expect(
          content.includes(forbidden),
          `Terme technique interdit "${forbidden}" trouvé dans ${path.relative(srcRoot, filePath)}`
        ).toBe(false);
      }
    }
  });
});
