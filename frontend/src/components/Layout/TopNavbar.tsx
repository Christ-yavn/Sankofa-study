import React, { useEffect, useRef, useState } from 'react';
import {
  Accessibility,
  BookOpen,
  GraduationCap,
  LogIn,
  LogOut,
  Menu,
  Settings,
  User,
  X,
} from 'lucide-react';
import { normalizeUserRole } from '../../api/client';
import type { AccessibilitySettings, AuthUser, MainTab } from '../../types/curriculum';
import { SankofaLogo } from './SankofaLogo';

interface TopNavbarProps {
  activeTab: MainTab;
  onSelectTab: (tab: MainTab) => void;
  a11y: AccessibilitySettings;
  onChangeA11y: (next: AccessibilitySettings) => void;
  mobileMenuOpen: boolean;
  onToggleMobileMenu: () => void;
  currentUser?: AuthUser | null;
  onLogout?: () => void;
}

export const TopNavbar: React.FC<TopNavbarProps> = ({
  activeTab,
  onSelectTab,
  a11y,
  onChangeA11y,
  mobileMenuOpen,
  onToggleMobileMenu,
  currentUser,
  onLogout,
}) => {
  const [a11yOpen, setA11yOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (ev: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(ev.target as Node)) {
        setA11yOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const toggleSetting = (key: keyof AccessibilitySettings) => {
    onChangeA11y({ ...a11y, [key]: !a11y[key] });
  };

  const userRole = currentUser ? normalizeUserRole(currentUser.role) : null;
  const isTeacher = userRole === 'teacher';
  const isStudent = userRole === 'student';

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#111827] text-white">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-3 sm:px-6">
        {/* Gauche : Menu mobile + Logo Sankofa */}
        <div className="flex items-center gap-2.5">
          {activeTab === 'courses' && (
            <button
              type="button"
              onClick={onToggleMobileMenu}
              aria-label={mobileMenuOpen ? 'Fermer le sommaire' : 'Ouvrir le sommaire'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20 md:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          )}

          <button
            type="button"
            onClick={() => onSelectTab('landing')}
            title="Retour à l'accueil"
            className="flex items-center text-left transition hover:opacity-90"
          >
            <SankofaLogo size="sm" tone="light" showBadge />
          </button>
        </div>

        {/* Centre : Navigation strictement séparée par rôle Élève / Professeur */}
        <nav aria-label="Navigation principale" className="hidden items-center gap-1.5 md:flex">
          {!isTeacher && (
            <button
              type="button"
              onClick={() => onSelectTab('courses')}
              className={`sankofa-nav-pill inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold ${
                activeTab === 'courses' ? 'sankofa-nav-pill-active' : 'text-gray-300'
              }`}
            >
              <BookOpen className="h-4 w-4" />
              Mes Cours
            </button>
          )}
          {!isStudent && (
            <button
              type="button"
              onClick={() => onSelectTab('teacher')}
              className={`sankofa-nav-pill inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold ${
                activeTab === 'teacher' ? 'sankofa-nav-pill-active' : 'text-gray-300'
              }`}
            >
              <GraduationCap className="h-4 w-4" />
              Espace Professeur
            </button>
          )}
        </nav>

        {/* Droite : Profil connecté + Accessibilité + Administration */}
        <div className="flex items-center gap-1.5">
          {currentUser ? (
            <div className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 py-1 pl-2.5 pr-1.5">
              <User className="h-3.5 w-3.5 text-[#FFD700]" />
              <span className="max-w-[110px] truncate text-[11px] font-bold text-white sm:max-w-[160px]">
                {currentUser.display_name}
              </span>
              {onLogout && (
                <button
                  type="button"
                  onClick={onLogout}
                  title="Se déconnecter"
                  aria-label="Se déconnecter"
                  className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-white/10 text-gray-300 transition hover:bg-[#FFD700] hover:text-[#111827]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onSelectTab('auth')}
              className="sankofa-glow-btn inline-flex items-center gap-1.5 bg-[#FFD700] px-3 py-1.5 text-xs font-extrabold text-[#111827]"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Connexion</span>
            </button>
          )}

          {/* Popover Accessibilité */}
          <div className="relative" ref={popoverRef}>
            <button
              type="button"
              onClick={() => setA11yOpen((o) => !o)}
              aria-expanded={a11yOpen}
              aria-label="Options d'accessibilité"
              className={`sankofa-nav-pill inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold ${
                a11yOpen || a11y.dyslexiaFont || a11y.highContrast || a11y.simpleFrench
                  ? 'bg-white/20 text-[#FFD700]'
                  : 'text-gray-300'
              }`}
            >
              <Accessibility className="h-4 w-4" />
              <span className="hidden lg:inline">Accessibilité</span>
            </button>

            {a11yOpen && (
              <div className="absolute right-0 mt-2 w-64 rounded-2xl border border-[#E5E7EB] bg-white p-3.5 text-[#111827] shadow-xl">
                <p className="mb-2.5 text-xs font-extrabold uppercase tracking-wide text-gray-500">
                  Confort de lecture
                </p>
                <div className="space-y-2">
                  <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2 text-xs font-semibold">
                    <span>Police Dyslexie</span>
                    <input
                      type="checkbox"
                      checked={a11y.dyslexiaFont}
                      onChange={() => toggleSetting('dyslexiaFont')}
                      className="h-4 w-4 accent-[#111827]"
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2 text-xs font-semibold">
                    <span>Contraste +</span>
                    <input
                      type="checkbox"
                      checked={a11y.highContrast}
                      onChange={() => toggleSetting('highContrast')}
                      className="h-4 w-4 accent-[#111827]"
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2 text-xs font-semibold">
                    <span>Français simplifié</span>
                    <input
                      type="checkbox"
                      checked={a11y.simpleFrench}
                      onChange={() => toggleSetting('simpleFrench')}
                      className="h-4 w-4 accent-[#111827]"
                    />
                  </label>
                </div>
              </div>
            )}
          </div>

          {/* Engrenage discret Administration */}
          <button
            type="button"
            onClick={() => onSelectTab('admin')}
            aria-label="Administration"
            title="Administration"
            className={`sankofa-nav-pill inline-flex h-8 w-8 items-center justify-center ${
              activeTab === 'admin' ? 'sankofa-nav-pill-active' : 'text-gray-400'
            }`}
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
