import React, { useMemo } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Circle,
  FileText,
  LayoutGrid,
  PanelLeftClose,
  PanelLeftOpen,
  PlayCircle,
  X,
} from 'lucide-react';
import type { StudentProgressRecord } from '../../db/sankofaDb';
import type { CausalNode, Chapter } from '../../types/curriculum';

interface ChapterSidebarProps {
  chapters: Chapter[];
  nodes: CausalNode[];
  selectedChapterId: string;
  selectedNodeId: string;
  isDashboardActive?: boolean;
  progressMap: Record<string, StudentProgressRecord>;
  onOpenDashboard?: () => void;
  onSelectChapter: (chapter: Chapter) => void;
  onSelectNode: (chapterId: string, nodeId: string) => void;
  onOpenPdf?: () => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const ChapterSidebar: React.FC<ChapterSidebarProps> = ({
  chapters,
  nodes,
  selectedChapterId,
  selectedNodeId,
  isDashboardActive = false,
  progressMap,
  onOpenDashboard,
  onSelectChapter,
  onSelectNode,
  onOpenPdf,
  collapsed = false,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}) => {
  const nodesById = useMemo(() => {
    const map: Record<string, CausalNode> = {};
    for (const n of nodes) {
      map[n.id] = n;
    }
    return map;
  }, [nodes]);

  const activeChapter = useMemo(
    () => chapters.find((ch) => ch.id === selectedChapterId) ?? chapters[0],
    [chapters, selectedChapterId]
  );

  // Progression globale (sur le dashboard) ou progression de la leçon active (en mode leçon)
  const completedGlobal = chapters.reduce(
    (acc, ch) =>
      acc +
      ch.nodes.filter((nid) => {
        const p = progressMap[nid];
        return p && (p.thermometerPassed || p.videoCompleted);
      }).length,
    0
  );
  const totalGlobal = chapters.reduce((acc, ch) => acc + ch.nodes.length, 0);

  const activeLessonDone = activeChapter
    ? activeChapter.nodes.filter((nid) => {
        const p = progressMap[nid];
        return p && (p.thermometerPassed || p.videoCompleted);
      }).length
    : 0;
  const activeLessonTotal = activeChapter?.nodes.length ?? 0;

  const isFocusedLessonMode = !isDashboardActive && Boolean(activeChapter);

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white">
      {/* En-tête : soit mode Leçon focalisée, soit mode Tableau de bord 14 leçons */}
      <div className="border-b border-[#E5E7EB] p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
              {isFocusedLessonMode ? `Leçon ${activeChapter.lesson_number}` : 'Programme Officiel'}
            </p>
            <h2 className="truncate text-sm font-extrabold text-[#111827]">
              {isFocusedLessonMode ? activeChapter.title : 'Mathématiques 1ère D'}
            </h2>
          </div>

          {onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              title="Rétracter le sommaire"
              aria-label="Rétracter le sommaire"
              className="hidden shrink-0 rounded-lg p-1.5 text-gray-500 transition hover:bg-gray-100 hover:text-[#111827] md:inline-flex"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}

          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Fermer le sommaire"
            className="shrink-0 rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 md:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Bouton retour vers toutes les leçons */}
        {onOpenDashboard && (
          <button
            type="button"
            onClick={() => {
              onOpenDashboard();
              onCloseMobile();
            }}
            className={`mt-3 flex w-full items-center gap-2 rounded-xl border px-3 py-2 text-xs font-extrabold transition ${
              isDashboardActive
                ? 'border-[#111827] bg-[#111827] text-[#FFD700] shadow-sm'
                : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#111827] hover:border-[#111827] hover:bg-[#FFD700]/20'
            }`}
          >
            {isFocusedLessonMode ? (
              <>
                <ArrowLeft className="h-4 w-4 shrink-0" />
                <span>Toutes les leçons</span>
              </>
            ) : (
              <>
                <LayoutGrid className="h-4 w-4 shrink-0" />
                <span>Tableau de bord (14 leçons)</span>
              </>
            )}
          </button>
        )}

        {/* Barre de progression contextuelle */}
        <div className="mt-3">
          <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-[#374151]">
            <span>{isFocusedLessonMode ? 'Parties de cette leçon' : 'Modules complétés'}</span>
            <span className="font-bold text-[#111827]">
              {isFocusedLessonMode
                ? `${activeLessonDone} / ${activeLessonTotal}`
                : `${completedGlobal} / ${totalGlobal}`}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[#F3F4F6]">
            <div
              className="h-full rounded-full bg-[#FFD700] transition-all duration-300"
              style={{
                width: `${
                  isFocusedLessonMode
                    ? activeLessonTotal > 0
                      ? Math.round((activeLessonDone / activeLessonTotal) * 100)
                      : 0
                    : totalGlobal > 0
                    ? Math.round((completedGlobal / totalGlobal) * 100)
                    : 0
                }%`,
              }}
            />
          </div>
        </div>
      </div>

      {/* Corps scrollable : UNIQUEMENT la leçon active et ses sous-parties quand on est dans une leçon */}
      <div className="flex-1 overflow-y-auto p-3">
        {isFocusedLessonMode ? (
          <div className="space-y-3">
            {/* Carte d'en-tête de la leçon active */}
            <div className="rounded-xl border border-[#111827] bg-[#FFD700] px-3 py-2.5 text-[#111827] shadow-xs">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#111827] text-[11px] font-extrabold text-[#FFD700]">
                  {activeChapter.lesson_number}
                </span>
                <span className="text-xs font-extrabold leading-snug">
                  {activeChapter.title}
                </span>
              </div>
              <p className="mt-1 text-[10px] font-bold text-[#111827]/80">
                {activeChapter.duration_hours} h · {activeChapter.nodes.length} partie
                {activeChapter.nodes.length > 1 ? 's' : ''} du cours officiel
              </p>
            </div>

            {/* Liste défilante de toutes les sous-parties de cette leçon */}
            <div>
              <p className="mb-2 px-1 text-[10px] font-extrabold uppercase tracking-wider text-gray-500">
                Plan de la leçon
              </p>
              <ul className="space-y-1.5">
                {activeChapter.nodes.map((nodeId, idx) => {
                  const node = nodesById[nodeId];
                  const prog = progressMap[nodeId];
                  const isNodeSelected = nodeId === selectedNodeId;
                  const isDone = Boolean(prog?.thermometerPassed);
                  const isStarted = Boolean(prog?.videoCompleted);

                  return (
                    <li key={nodeId}>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectNode(activeChapter.id, nodeId);
                          onCloseMobile();
                        }}
                        className={`flex w-full items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left text-xs transition ${
                          isNodeSelected
                            ? 'border-[#111827] bg-[#111827] font-bold text-white shadow-sm'
                            : 'border-[#E2E8F0] bg-white text-[#374151] hover:border-[#111827]/50 hover:bg-[#FFFBEB]/60'
                        }`}
                      >
                        <span className="mt-0.5 shrink-0">
                          {isDone ? (
                            <CheckCircle2
                              className={`h-4 w-4 ${
                                isNodeSelected ? 'text-[#FFD700]' : 'text-[#16A34A]'
                              }`}
                            />
                          ) : isStarted ? (
                            <PlayCircle
                              className={`h-4 w-4 ${
                                isNodeSelected ? 'text-[#FFD700]' : 'text-[#111827]'
                              }`}
                            />
                          ) : (
                            <Circle
                              className={`h-4 w-4 ${
                                isNodeSelected ? 'text-gray-400' : 'text-gray-300'
                              }`}
                            />
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <span className="block leading-snug">
                            {node?.short_label ?? `Partie ${idx + 1}`}
                          </span>
                          {node?.title && node.title !== node.short_label && (
                            <span
                              className={`mt-0.5 block truncate text-[10px] font-normal ${
                                isNodeSelected ? 'text-gray-300' : 'text-gray-500'
                              }`}
                            >
                              {node.title}
                            </span>
                          )}
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Accès rapide au PDF officiel de la leçon active */}
            {onOpenPdf && (
              <button
                type="button"
                onClick={() => {
                  onOpenPdf();
                  onCloseMobile();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#111827]/20 bg-[#F9FAFB] px-3 py-2.5 text-xs font-extrabold text-[#111827] transition hover:border-[#111827] hover:bg-[#FFD700]/25"
              >
                <FileText className="h-4 w-4 text-[#D97706]" />
                <span>Lire le PDF officiel du cours</span>
              </button>
            )}
          </div>
        ) : (
          /* Mode Tableau de bord : liste des 14 leçons officielles */
          <ul className="space-y-1.5">
            {chapters.map((chapter) => (
              <li key={chapter.id} className="rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    onSelectChapter(chapter);
                    onCloseMobile();
                  }}
                  className="flex w-full items-start gap-2.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2.5 text-left text-[#111827] transition hover:border-[#111827]/50 hover:bg-[#FFFBEB]/60"
                >
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#111827]/10 text-[11px] font-extrabold text-[#111827]">
                    {chapter.lesson_number}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate text-xs font-bold leading-snug">
                        {chapter.title}
                      </span>
                      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-gray-400" />
                    </div>

                    <div className="mt-1 flex items-center gap-2 text-[10px] text-gray-500">
                      <span>
                        {chapter.duration_hours} h · {chapter.nodes.length} partie
                        {chapter.nodes.length > 1 ? 's' : ''}
                      </span>
                    </div>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Pied de sommaire discret */}
      <div className="border-t border-[#E5E7EB] bg-[#F9FAFB] px-4 py-2.5 text-[11px] text-gray-500">
        Mon École à la Maison · MENA / DPFC
      </div>
    </div>
  );

  return (
    <>
      {/* Barre latérale PC rétractable */}
      <aside
        className={`hidden shrink-0 border-r border-[#E5E7EB] bg-white transition-all duration-300 md:block ${
          collapsed ? 'w-14' : 'w-72'
        }`}
      >
        <div className="sticky top-14 h-[calc(100vh-3.5rem)]">
          {collapsed ? (
            <div className="flex h-full flex-col items-center gap-3 py-4">
              {onToggleCollapse && (
                <button
                  type="button"
                  onClick={onToggleCollapse}
                  title="Déplier le sommaire"
                  aria-label="Déplier le sommaire"
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[#111827] shadow-xs transition hover:border-[#111827] hover:bg-[#FFD700]"
                >
                  <PanelLeftOpen className="h-4 w-4" />
                </button>
              )}
              {onOpenDashboard && (
                <button
                  type="button"
                  onClick={onOpenDashboard}
                  title="Toutes les leçons"
                  aria-label="Toutes les leçons"
                  className={`flex h-10 w-10 items-center justify-center rounded-xl transition ${
                    isDashboardActive
                      ? 'bg-[#111827] text-[#FFD700]'
                      : 'text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]'
                  }`}
                >
                  <LayoutGrid className="h-4 w-4" />
                </button>
              )}
              {isFocusedLessonMode && activeChapter && (
                <div className="mt-2 flex flex-1 flex-col items-center gap-1.5 overflow-y-auto px-1">
                  {activeChapter.nodes.map((nid, idx) => {
                    const isSel = nid === selectedNodeId;
                    return (
                      <button
                        key={nid}
                        type="button"
                        onClick={() => onSelectNode(activeChapter.id, nid)}
                        title={nodesById[nid]?.short_label ?? `Partie ${idx + 1}`}
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[11px] font-extrabold transition ${
                          isSel
                            ? 'bg-[#FFD700] text-[#111827] ring-1 ring-[#111827]'
                            : 'bg-[#F3F4F6] text-[#374151] hover:bg-[#111827] hover:text-[#FFD700]'
                        }`}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            sidebarContent
          )}
        </div>
      </aside>

      {/* Tiroir mobile */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-[#111827]/60 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-80 max-w-[85vw] shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
};
