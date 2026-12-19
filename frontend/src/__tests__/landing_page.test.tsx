import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AuthPage } from '../components/Auth/AuthPage';
import { LandingPage } from '../components/Landing/LandingPage';
import { SankofaLogo } from '../components/Layout/SankofaLogo';

const FORBIDDEN_JARGON = [
  'CRDT',
  'BKT',
  'SymPy',
  'ELV-',
  '± ',
  'CONFUSION_ORDRE',
  'DETERMINISTIC_SOCRATIC',
];

describe('LandingPage, AuthPage & SankofaLogo — Finition Kaggle & Néomorphique', () => {
  it('rend le logo officiel Sankofa Study avec badge Jaune solaire (#FFD700) et Noir graphite (#111827)', () => {
    const html = renderToStaticMarkup(<SankofaLogo size="md" tone="light" showBadge />);
    expect(html).toContain('/sankofa-logo.png');
    expect(html).toContain('#FFD700');
    expect(html).toContain('#111827');
    expect(html).toContain('Sankofa Study');
    expect(html).toContain('1ère D');
  });

  it('rend la Landing Page généraliste style Kaggle avec cartes encadrées, courbe interactive et zéro jargon technique', () => {
    const html = renderToStaticMarkup(
      <LandingPage
        onOpenStudent={() => undefined}
        onOpenTeacher={() => undefined}
        onOpenAdmin={() => undefined}
      />
    );

    // 1. Navbar vitrine avec pills glow
    expect(html).toContain('Méthode');
    expect(html).toContain('Parcours');
    expect(html).toContain('Enseignants');
    expect(html).toContain('sankofa-nav-pill');

    // 2. Hero généraliste + courbe interactive
    expect(html).toContain('Maîtrisez les maths à votre rythme, étape par étape.');
    expect(html).toContain('Courbe &amp; nombre dérivé en direct');
    expect(html).toContain('kaggle-card');

    // 3. Cartes Kaggle Méthode & Parcours
    expect(html).toContain('Vidéos interactives &amp; Cours PDF');
    expect(html).toContain('Première D — Mathématiques');
    expect(html).toContain('14 leçons officielles complètes');
    expect(html).toContain('Terminale D — Mathématiques');
    expect(html).toContain('Troisième — Maths &amp; Physique');

    // 4. Zéro jargon technique
    for (const term of FORBIDDEN_JARGON) {
      expect(html.includes(term), `Terme technique interdit "${term}" trouvé dans LandingPage`).toBe(
        false
      );
    }
  });

  it('rend la page de connexion néomorphique uniquement avec Nom d’utilisateur + Mot de passe (zéro bouton social)', () => {
    const html = renderToStaticMarkup(
      <AuthPage onAuthenticated={() => undefined} onBackToLanding={() => undefined} />
    );

    expect(html).toContain('Bon retour');
    expect(html).toContain('Élève');
    expect(html).toContain('Professeur');
    expect(html).toContain("Nom d&#x27;utilisateur");
    expect(html).toContain('Mot de passe');
    expect(html).toContain('Se connecter');
    expect(html).toContain('neo-card');

    // Aucun bouton social (Google / Discord / Facebook)
    expect(html).not.toContain('Google');
    expect(html).not.toContain('Discord');
    expect(html).not.toContain('Facebook');
  });
});
