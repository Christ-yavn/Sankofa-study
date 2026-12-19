import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Eye, EyeOff, GraduationCap, Lock, User } from 'lucide-react';
import { loginUser, registerUser } from '../../api/client';
import type { AuthUser, UserRole } from '../../types/curriculum';

interface AuthPageProps {
  onAuthenticated: (user: AuthUser) => void;
  onBackToLanding: () => void;
  initialRole?: UserRole;
}

export const AuthPage: React.FC<AuthPageProps> = ({
  onAuthenticated,
  onBackToLanding,
  initialRole = 'student',
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [role, setRole] = useState<UserRole>(initialRole);
  const [username, setUsername] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [rememberMe, setRememberMe] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (username.trim().length < 2) {
      setError("Saisis ton nom d'utilisateur (au moins 2 caractères).");
      return;
    }
    if (password.length < 4) {
      setError('Le mot de passe doit contenir au moins 4 caractères.');
      return;
    }

    setSubmitting(true);
    const result =
      mode === 'login'
        ? await loginUser(username, password, role)
        : await registerUser(username, password, '1ère D', role);
    setSubmitting(false);

    if (result.ok && result.user) {
      onAuthenticated(result.user);
    } else {
      setError(result.error || 'Une erreur est survenue.');
    }
  };

  return (
    <div className="neo-stage relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-10">
      {/* Orbes et anneaux néomorphiques décoratifs (palette Sankofa) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full border-[14px] border-[#FFD700]/25 bg-white/50 shadow-[20px_20px_50px_rgba(17,24,39,0.08),-15px_-15px_40px_rgba(255,255,255,0.95)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-14 top-28 h-40 w-40 rounded-full bg-gradient-to-br from-[#FFFBEB] to-[#E5E7EB] shadow-[16px_16px_36px_rgba(17,24,39,0.1),-12px_-12px_28px_rgba(255,255,255,0.95)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -right-20 h-72 w-72 rounded-full border-[12px] border-[#111827]/10 bg-white/60 shadow-[18px_18px_40px_rgba(17,24,39,0.09),-14px_-14px_34px_rgba(255,255,255,0.95)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-16 -left-16 h-48 w-48 rounded-full border-4 border-[#FFD700]/35 bg-white/40"
      />

      {/* Bouton retour discret */}
      <button
        type="button"
        onClick={onBackToLanding}
        className="sankofa-nav-pill absolute left-4 top-5 z-20 inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3.5 py-2 text-xs font-bold text-[#111827] shadow-sm backdrop-blur-xs hover:bg-[#111827] hover:text-[#FFD700] sm:left-6"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Accueil
      </button>

      {/* Carte Néomorphique centrée */}
      <div className="neo-card relative z-10 w-full max-w-md rounded-[32px] px-6 py-9 sm:px-9 sm:py-11">
        {/* Badge logo officiel surélevé */}
        <div className="mx-auto mb-6 flex h-24 w-24 items-center justify-center rounded-[26px] neo-logo-badge bg-white p-2">
          <img
            src="/sankofa-logo.png"
            alt="Logo Sankofa Study"
            className="h-full w-full object-contain"
          />
        </div>

        {/* Titre */}
        <div className="mb-5 text-center">
          <h1 className="text-2xl font-extrabold tracking-tight text-[#111827] sm:text-[1.75rem]">
            {mode === 'login' ? 'Bon retour' : 'Créer un compte'}
          </h1>
          <p className="mt-1.5 text-xs font-medium tracking-wide text-[#6B7280] sm:text-sm">
            {mode === 'login'
              ? role === 'teacher'
                ? 'Connecte-toi à ton espace professeur'
                : 'Connecte-toi pour reprendre ton parcours'
              : role === 'teacher'
              ? 'Crée ton compte professeur Sankofa Study'
              : 'Rejoins Sankofa Study en quelques secondes'}
          </p>
        </div>

        {/* Sélecteur de rôle Élève / Professeur */}
        <div
          role="group"
          aria-label="Choisir le type de compte"
          className="mb-5 grid grid-cols-2 gap-2 rounded-full border border-[#E2E8F0] bg-[#F1F5F9] p-1"
        >
          <button
            type="button"
            aria-pressed={role === 'student'}
            onClick={() => {
              setRole('student');
              setError(null);
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-extrabold transition ${
              role === 'student'
                ? 'bg-[#111827] text-[#FFD700] shadow-xs'
                : 'text-[#4B5563] hover:text-[#111827]'
            }`}
          >
            <User className="h-3.5 w-3.5" />
            Élève
          </button>
          <button
            type="button"
            aria-pressed={role === 'teacher'}
            onClick={() => {
              setRole('teacher');
              setError(null);
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-extrabold transition ${
              role === 'teacher'
                ? 'bg-[#111827] text-[#FFD700] shadow-xs'
                : 'text-[#4B5563] hover:text-[#111827]'
            }`}
          >
            <GraduationCap className="h-3.5 w-3.5" />
            Professeur
          </button>
        </div>

        {/* Formulaire strictement Nom d'utilisateur + Mot de passe (zéro bouton social) */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="neo-input-wrap flex items-center gap-3 rounded-full px-5 py-3.5">
            <User className="h-4 w-4 shrink-0 text-[#6B7280]" />
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Nom d'utilisateur"
              autoComplete="username"
              required
              aria-label="Nom d'utilisateur"
              className="w-full bg-transparent text-sm font-semibold text-[#111827] placeholder-[#9CA3AF] focus:outline-none"
            />
          </div>

          <div className="neo-input-wrap flex items-center gap-3 rounded-full px-5 py-3.5">
            <Lock className="h-4 w-4 shrink-0 text-[#6B7280]" />
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mot de passe"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              required
              aria-label="Mot de passe"
              className="w-full bg-transparent text-sm font-semibold text-[#111827] placeholder-[#9CA3AF] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
              className="text-[#6B7280] transition hover:text-[#111827]"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>

          {mode === 'login' && (
            <div className="flex items-center justify-between px-1 pt-0.5 text-xs">
              <label className="inline-flex cursor-pointer items-center gap-2 font-semibold text-[#374151]">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#111827]"
                />
                <span>Se souvenir de moi</span>
              </label>
              <span className="font-semibold text-[#6B7280]">Classe : 1ère D</span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-700"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="neo-cta-btn mt-2 flex w-full items-center justify-between rounded-full px-6 py-3.5 text-sm font-extrabold text-white disabled:opacity-60"
          >
            <span className="w-8" aria-hidden="true" />
            <span>
              {submitting
                ? 'Vérification...'
                : mode === 'login'
                ? 'Se connecter'
                : 'Créer mon compte'}
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FFD700] text-[#111827]">
              <ArrowRight className="h-4 w-4" />
            </span>
          </button>
        </form>

        {/* Bascule Connexion / Inscription */}
        <div className="mt-7 text-center">
          <button
            type="button"
            onClick={() => {
              setMode((m) => (m === 'login' ? 'register' : 'login'));
              setError(null);
            }}
            className="text-xs font-bold text-[#374151] underline-offset-4 transition hover:text-[#111827] hover:underline"
          >
            {mode === 'login'
              ? role === 'teacher'
                ? 'Pas encore de compte ? Créer un compte professeur'
                : 'Pas encore de compte ? Créer un compte élève'
              : 'Déjà un compte ? Se connecter'}
          </button>

          <p className="mt-5 text-[10px] font-bold uppercase tracking-[0.22em] text-[#9CA3AF]">
            COMPRENDRE • PRATIQUER • RÉUSSIR
          </p>
        </div>
      </div>
    </div>
  );
};
