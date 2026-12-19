import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Lock, Sparkles } from 'lucide-react';
import {
  fetchCurrentUser,
  fetchCurriculumResilient,
  fetchReexplanationResilient,
  fetchStudentContestationsResilient,
  fetchStudentProgressResilient,
  saveStudentProgressResilient,
  getStoredAuthUser,
  localCurriculum,
  logoutUser,
  normalizeUserRole,
  startBackendKeepAlive,
} from './api/client';
import { AuthPage } from './components/Auth/AuthPage';
import { ChapterSidebar } from './components/Curriculum/ChapterSidebar';
import { LessonPdfViewer } from './components/Curriculum/LessonPdfViewer';
import { PreviewChapterCard } from './components/Curriculum/PreviewChapterCard';
import { StepperBar } from './components/Curriculum/StepperBar';
import { StudentDashboard } from './components/Curriculum/StudentDashboard';
import { LandingPage } from './components/Landing/LandingPage';
import { MobileBottomNav } from './components/Layout/MobileBottomNav';
import { TopNavbar } from './components/Layout/TopNavbar';
import { IllusionThermometer } from './components/MotionPlayer/IllusionThermometer';
import { MotionPlayer } from './components/MotionPlayer/MotionPlayer';
import { ReexplainPanel } from './components/MotionPlayer/ReexplainPanel';
import { AdminSpace } from './components/AdminSpace/AdminSpace';
import { TeacherSpace } from './components/TeacherSpace/TeacherSpace';
import {
  PracticeWorkshop,
  type ExerciseSessionState,
} from './components/PracticeWorkshop/PracticeWorkshop';
import { StudentSummaryView } from './components/PracticeWorkshop/StudentSummaryView';
import {
  loadAllProgress,
  loadStudentMemos,
  markNodeProgress,
  type StudentMemoRecord,
  type StudentProgressRecord,
} from './db/sankofaDb';
import type {
  AccessibilitySettings,
  AuthUser,
  Chapter,
  CurriculumData,
  ExplanationWay,
  LessonStep,
  MainTab,
  ReexplainResult,
  StudentContestationRecord,
  UserRole,
} from './types/curriculum';

export const App: React.FC = () => {
  const [curriculum, setCurriculum] = useState<CurriculumData>(localCurriculum);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(() => getStoredAuthUser());
  const [activeTab, setActiveTab] = useState<MainTab>('landing');
  const [authInitialRole, setAuthInitialRole] = useState<UserRole>('student');
  const [studentViewMode, setStudentViewMode] = useState<'dashboard' | 'lesson'>('dashboard');
  const [selectedChapterId, setSelectedChapterId] = useState<string>('L1');
  const [selectedNodeId, setSelectedNodeId] = useState<string>('L1_V1');
  const [activeStep, setActiveStep] = useState<LessonStep>('video');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  const [a11y, setA11y] = useState<AccessibilitySettings>({
    dyslexiaFont: false,
    highContrast: false,
    simpleFrench: false,
  });

  const [progressMap, setProgressMap] = useState<Record<string, StudentProgressRecord>>({});
  const [memos, setMemos] = useState<StudentMemoRecord[]>([]);
  const [contestations, setContestations] = useState<StudentContestationRecord[]>([]);
  const [sessionsByExercise, setSessionsByExercise] = useState<
    Record<string, ExerciseSessionState>
  >({});

  // État des 3 façons d'expliquer
  const [activeWay, setActiveWay] = useState<ExplanationWay>('way_1_official');
  const [loadingWay, setLoadingWay] = useState<boolean>(false);
  const [reexplainData, setReexplainData] = useState<ReexplainResult | null>(null);

  const refreshCurriculumAndFeedback = useCallback(() => {
    void fetchCurriculumResilient().then((data) => {
      if (data?.chapters?.length) {
        setCurriculum(data);
      }
    });
    void fetchStudentContestationsResilient().then((rows) => {
      setContestations(rows);
    });
  }, []);

  // Chargement résilient du corpus + session SQLite + progression locale Dexie + Keep-Alive /ping
  useEffect(() => {
    let active = true;
    const stopKeepAlive = startBackendKeepAlive();

    fetchCurrentUser().then((user) => {
      if (!active) return;
      setCurrentUser(user);
      if (user) {
        const role = normalizeUserRole(user.role);
        setActiveTab((prev) => {
          if (role === 'student' && prev === 'teacher') return 'courses';
          if (role === 'teacher' && prev === 'courses') return 'teacher';
          return prev;
        });
      }
    });
    fetchCurriculumResilient().then((data) => {
      if (active && data?.chapters?.length) {
        setCurriculum(data);
      }
    });
    return () => {
      active = false;
      stopKeepAlive();
    };
  }, []);

  // Rechargement strict de la progression et des mémos par compte élève (SQLite + IndexedDB)
  const activeStudentId = currentUser?.student_id || 'STD_KOUADIO_CHRIST';
  useEffect(() => {
    let active = true;
    Promise.all([
      loadAllProgress(activeStudentId),
      fetchStudentProgressResilient(activeStudentId),
    ]).then(([localMap, remoteMap]) => {
      if (!active) return;
      const merged: Record<string, StudentProgressRecord> = { ...localMap };
      for (const [nid, rec] of Object.entries(remoteMap)) {
        const loc = merged[nid];
        merged[nid] = {
          nodeId: nid,
          studentId: activeStudentId,
          videoCompleted: Boolean(loc?.videoCompleted || rec.videoCompleted),
          thermometerPassed: Boolean(loc?.thermometerPassed || rec.thermometerPassed),
          tdCompleted: Boolean(loc?.tdCompleted || rec.tdCompleted),
          protegeConsolidated: Boolean(loc?.protegeConsolidated || rec.protegeConsolidated),
          lastUpdatedAt: Math.max(loc?.lastUpdatedAt ?? 0, rec.lastUpdatedAt ?? 0),
        };
      }
      setProgressMap(merged);
    });
    loadStudentMemos(activeStudentId).then((rows) => {
      if (active) setMemos(rows);
    });
    fetchStudentContestationsResilient().then((rows) => {
      if (active) setContestations(rows);
    });
    return () => {
      active = false;
    };
  }, [activeStudentId]);

  const selectedChapter = useMemo(
    () => curriculum.chapters.find((c) => c.id === selectedChapterId) ?? curriculum.chapters[0],
    [curriculum.chapters, selectedChapterId]
  );

  const activeNodeMeta = useMemo(
    () => curriculum.causal_graph.nodes.find((n) => n.id === selectedNodeId),
    [curriculum.causal_graph.nodes, selectedNodeId]
  );

  const activeCapsule = curriculum.motion_capsules[selectedNodeId];
  const nodeExercises = useMemo(() => {
    const chapterEx = curriculum.exercises.filter((ex) => ex.chapter_id === selectedChapterId);
    const exact = chapterEx.filter((ex) => ex.node_id === selectedNodeId);
    const others = chapterEx.filter((ex) => ex.node_id !== selectedNodeId);
    return [...exact, ...others];
  }, [curriculum.exercises, selectedChapterId, selectedNodeId]);

  const activeOrderedNodes = useMemo(
    () => curriculum.causal_graph.nodes.map((n) => n.id),
    [curriculum.causal_graph.nodes]
  );

  const nextNodeMeta = useMemo(() => {
    const idx = activeOrderedNodes.indexOf(selectedNodeId);
    if (idx >= 0 && idx < activeOrderedNodes.length - 1) {
      const nid = activeOrderedNodes[idx + 1];
      return curriculum.causal_graph.nodes.find((n) => n.id === nid) ?? null;
    }
    return null;
  }, [activeOrderedNodes, curriculum.causal_graph.nodes, selectedNodeId]);

  const resetWayState = useCallback(() => {
    setActiveWay('way_1_official');
    setReexplainData(null);
    setLoadingWay(false);
  }, []);

  const handleSelectChapter = (chapter: Chapter, initialStep: LessonStep = 'video') => {
    setSelectedChapterId(chapter.id);
    setStudentViewMode('lesson');
    if (chapter.status === 'active' && chapter.nodes.length > 0) {
      if (!chapter.nodes.includes(selectedNodeId)) {
        setSelectedNodeId(chapter.nodes[0]);
      }
      setActiveStep(initialStep);
      resetWayState();
    }
  };

  const handleSelectNode = (chapterId: string, nodeId: string) => {
    setSelectedChapterId(chapterId);
    setSelectedNodeId(nodeId);
    setStudentViewMode('lesson');
    setActiveStep('video');
    resetWayState();
  };

  const handleJumpToActiveChapter = (chapterId: string) => {
    const ch = curriculum.chapters.find((c) => c.id === chapterId);
    if (ch) handleSelectChapter(ch);
  };

  const handleSelectWay = useCallback(
    async (way: ExplanationWay, targetNodeOverride?: string) => {
      const targetNode = targetNodeOverride ?? selectedNodeId;
      setActiveWay(way);
      if (way === 'way_1_official') {
        setReexplainData(null);
        return;
      }
      setLoadingWay(true);
      const res = await fetchReexplanationResilient(curriculum, targetNode, way);
      setReexplainData(res);
      setLoadingWay(false);
    },
    [curriculum, selectedNodeId]
  );

  const updateLocalProgress = useCallback(
    async (
      nodeId: string,
      patch: Partial<Omit<StudentProgressRecord, 'nodeId' | 'studentKey' | 'studentId' | 'lastUpdatedAt'>>
    ) => {
      await markNodeProgress(nodeId, patch, activeStudentId);
      void saveStudentProgressResilient(activeStudentId, nodeId, patch);
      setProgressMap((prev) => ({
        ...prev,
        [nodeId]: {
          nodeId,
          studentId: activeStudentId,
          videoCompleted: prev[nodeId]?.videoCompleted ?? false,
          thermometerPassed: prev[nodeId]?.thermometerPassed ?? false,
          tdCompleted: prev[nodeId]?.tdCompleted ?? false,
          protegeConsolidated: prev[nodeId]?.protegeConsolidated ?? false,
          ...patch,
          lastUpdatedAt: Date.now(),
        },
      }));
    },
    [activeStudentId]
  );

  const handleVideoCompleted = useCallback(() => {
    void updateLocalProgress(selectedNodeId, { videoCompleted: true });
  }, [selectedNodeId, updateLocalProgress]);

  const handleThermometerPassed = useCallback(() => {
    void updateLocalProgress(selectedNodeId, { thermometerPassed: true });
  }, [selectedNodeId, updateLocalProgress]);

  const handleExerciseSolved = useCallback(
    (nodeId: string) => {
      void updateLocalProgress(nodeId, { tdCompleted: true });
    },
    [updateLocalProgress]
  );

  const handleProtegeConsolidated = useCallback(
    (nodeId: string) => {
      void updateLocalProgress(nodeId, { tdCompleted: true, protegeConsolidated: true });
      loadStudentMemos(activeStudentId).then((rows) => setMemos(rows));
    },
    [updateLocalProgress]
  );

  const handleNeedWay2 = useCallback(() => {
    setActiveStep('video');
    void handleSelectWay('way_2_analogy');
  }, [handleSelectWay]);

  const handleBackToVideoFromTd = useCallback(
    (targetNodeId?: string, useWay2 = false) => {
      const destinationNode = targetNodeId ?? selectedNodeId;
      const nodeMeta = curriculum.causal_graph.nodes.find((n) => n.id === destinationNode);
      if (nodeMeta) {
        setSelectedChapterId(nodeMeta.chapter_id);
        setSelectedNodeId(nodeMeta.id);
      }
      setStudentViewMode('lesson');
      setActiveStep('video');
      if (useWay2) {
        void handleSelectWay('way_2_analogy', destinationNode);
      } else {
        resetWayState();
      }
    },
    [curriculum.causal_graph.nodes, handleSelectWay, resetWayState, selectedNodeId]
  );

  const handleGoNextNode = () => {
    if (!nextNodeMeta) return;
    setSelectedChapterId(nextNodeMeta.chapter_id);
    setSelectedNodeId(nextNodeMeta.id);
    setStudentViewMode('lesson');
    setActiveStep('video');
    resetWayState();
  };

  const handleSelectTab = (tab: MainTab) => {
    setMobileMenuOpen(false);
    const role = currentUser ? normalizeUserRole(currentUser.role) : null;

    if (tab === 'teacher') {
      if (!currentUser) {
        setAuthInitialRole('teacher');
        setActiveTab('auth');
        return;
      }
      if (role !== 'teacher') {
        setStudentViewMode('dashboard');
        setActiveTab('courses');
        return;
      }
    }

    if (tab === 'courses' && role === 'teacher') {
      setActiveTab('teacher');
      return;
    }

    if (tab === 'auth') {
      setAuthInitialRole('student');
    }

    setActiveTab(tab);
    if (tab === 'courses') {
      refreshCurriculumAndFeedback();
    }
  };

  const handleAuthenticated = (user: AuthUser) => {
    setCurrentUser(user);
    if (normalizeUserRole(user.role) === 'teacher') {
      setActiveTab('teacher');
    } else {
      setStudentViewMode('dashboard');
      setActiveTab('courses');
    }
    refreshCurriculumAndFeedback();
  };

  const isTeacher = Boolean(currentUser && normalizeUserRole(currentUser.role) === 'teacher');

  const handleLogout = () => {
    void logoutUser();
    setCurrentUser(null);
    setActiveTab('landing');
  };

  const rootClasses = [
    'min-h-screen bg-[#FFFFFF] text-[#111827]',
    a11y.dyslexiaFont ? 'a11y-dyslexia' : '',
    a11y.highContrast ? 'a11y-contrast' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const currentProgress = progressMap[selectedNodeId];
  const isCapsuleEdited =
    Boolean(activeCapsule?.teacher_edited) ||
    activeCapsule?.validation_status === 'EDITED_BY_TEACHER';

  if (activeTab === 'landing') {
    return (
      <div className={rootClasses}>
        <LandingPage
          currentUser={currentUser}
          onOpenStudent={() => {
            setStudentViewMode('dashboard');
            handleSelectTab('courses');
          }}
          onOpenAuth={() => handleSelectTab('auth')}
          onOpenTeacher={() => handleSelectTab('teacher')}
          onOpenAdmin={() => handleSelectTab('admin')}
        />
      </div>
    );
  }

  if (activeTab === 'auth') {
    return (
      <div className={rootClasses}>
        <AuthPage
          initialRole={authInitialRole}
          onAuthenticated={handleAuthenticated}
          onBackToLanding={() => handleSelectTab('landing')}
        />
      </div>
    );
  }

  return (
    <div className={rootClasses}>
      <TopNavbar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        a11y={a11y}
        onChangeA11y={setA11y}
        mobileMenuOpen={mobileMenuOpen}
        onToggleMobileMenu={() => setMobileMenuOpen((o) => !o)}
        currentUser={currentUser}
        onLogout={handleLogout}
      />

      {activeTab === 'teacher' && isTeacher && (
        <TeacherSpace
          curriculum={curriculum}
          currentUser={currentUser}
          onBackToCourses={() => handleSelectTab('courses')}
          onCurriculumUpdated={refreshCurriculumAndFeedback}
          hideBackToCourses
        />
      )}

      {activeTab === 'admin' && (
        <AdminSpace
          curriculum={curriculum}
          onBackToCourses={() => handleSelectTab(isTeacher ? 'teacher' : 'courses')}
        />
      )}

      {activeTab === 'courses' && (
        <div className="mx-auto flex max-w-7xl pb-20 md:pb-8">
          <ChapterSidebar
            chapters={curriculum.chapters}
            nodes={curriculum.causal_graph.nodes}
            selectedChapterId={selectedChapterId}
            selectedNodeId={selectedNodeId}
            isDashboardActive={studentViewMode === 'dashboard'}
            progressMap={progressMap}
            onOpenDashboard={() => setStudentViewMode('dashboard')}
            onSelectChapter={(ch) => handleSelectChapter(ch, 'video')}
            onSelectNode={handleSelectNode}
            onOpenPdf={() => setActiveStep('pdf')}
            collapsed={sidebarCollapsed}
            onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
            mobileOpen={mobileMenuOpen}
            onCloseMobile={() => setMobileMenuOpen(false)}
          />

          <main className="min-w-0 flex-1 px-4 py-5 sm:px-6 lg:px-8">
            {studentViewMode === 'dashboard' ? (
              <StudentDashboard
                user={currentUser}
                chapters={curriculum.chapters}
                progressMap={progressMap}
                onOpenLesson={(chapter, step = 'video') => handleSelectChapter(chapter, step)}
              />
            ) : selectedChapter?.status === 'preview' ? (
              <PreviewChapterCard
                chapter={selectedChapter}
                onJumpToActive={handleJumpToActiveChapter}
              />
            ) : activeCapsule ? (
              <div className="space-y-5">
                {/* En-tête sobre de la leçon active + retour au tableau de bord */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setStudentViewMode('dashboard')}
                        className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-0.5 text-[11px] font-bold text-[#374151] transition hover:border-[#111827] hover:text-[#111827]"
                      >
                        <ArrowLeft className="h-3 w-3" />
                        Toutes les leçons
                      </button>
                      <p className="text-xs font-bold uppercase tracking-wider text-gray-500">
                        Leçon {selectedChapter.lesson_number} · {selectedChapter.title}
                      </p>
                      {isCapsuleEdited && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#FFD700]/35 px-2.5 py-0.5 text-[11px] font-extrabold text-[#111827]">
                          <Sparkles className="h-3 w-3" />
                          Mis à jour par votre professeur
                        </span>
                      )}
                    </div>
                    <h1 className="text-xl font-extrabold tracking-tight text-[#111827] sm:text-2xl">
                      {activeNodeMeta?.title ?? activeCapsule.title}
                    </h1>
                  </div>
                  <span className="rounded-full bg-[#F3F4F6] px-3 py-1 text-xs font-semibold text-[#374151]">
                    Durée conseillée : {Math.max(1, Math.round(activeCapsule.duration_sec / 60))} min
                  </span>
                </div>

                {/* Stepper incluant l'onglet discret Cours PDF */}
                <StepperBar
                  activeStep={activeStep}
                  videoCompleted={Boolean(currentProgress?.videoCompleted)}
                  thermometerPassed={Boolean(currentProgress?.thermometerPassed)}
                  tdCompleted={Boolean(currentProgress?.tdCompleted)}
                  onSelectStep={setActiveStep}
                />

                {/* Étapes 1 & 2 : Cours Animé + Question Flash + 3 Façons */}
                {(activeStep === 'video' || activeStep === 'thermometer') &&
                  (activeCapsule.is_blocked_by_teacher ? (
                    <div className="kaggle-card p-8 text-center">
                      <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#111827] text-[#FFD700]">
                        <Lock className="h-6 w-6" />
                      </div>
                      <h2 className="text-base font-extrabold text-[#111827]">
                        Ce contenu est en cours de révision par votre professeur
                      </h2>
                      <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-[#4B5563]">
                        {activeCapsule.block_reason ||
                          'Ton professeur ajuste cette explication. Reviens dans un instant ou passe aux exercices disponibles.'}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {isCapsuleEdited && activeCapsule.intro_tutor_3lines.length > 0 && (
                        <div className="rounded-2xl border border-[#FFD700]/70 bg-[#FFD700]/15 p-4 text-xs leading-relaxed text-[#111827]">
                          <p className="mb-1 font-extrabold">
                            Mot de votre professeur sur cette leçon :
                          </p>
                          <p>{activeCapsule.intro_tutor_3lines.join(' ')}</p>
                        </div>
                      )}

                      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
                        <div className="xl:col-span-8">
                          <MotionPlayer
                            capsule={activeCapsule}
                            overrideTitle={
                              activeWay === 'way_1_official' ? null : reexplainData?.title ?? null
                            }
                            overrideScenes={
                              activeWay === 'way_1_official' ? null : reexplainData?.scenes ?? null
                            }
                            simpleFrench={a11y.simpleFrench}
                            onToggleSimpleFrench={() =>
                              setA11y((prev) => ({ ...prev, simpleFrench: !prev.simpleFrench }))
                            }
                            onVideoCompleted={handleVideoCompleted}
                          />
                        </div>

                        <div className="space-y-4 xl:col-span-4">
                          <IllusionThermometer
                            nodeId={selectedNodeId}
                            data={activeCapsule.illusion_thermometer}
                            onPassed={handleThermometerPassed}
                            onGoToTd={() => setActiveStep('td')}
                            onNeedWay2={handleNeedWay2}
                          />

                          <ReexplainPanel
                            activeWay={activeWay}
                            loadingWay={loadingWay}
                            activeSummary={reexplainData?.explanation_fr ?? null}
                            onSelectWay={(w) => void handleSelectWay(w)}
                          />
                        </div>
                      </div>
                    </div>
                  ))}

                {/* Onglet discret : Cours Officiel PDF */}
                {activeStep === 'pdf' && (
                  <LessonPdfViewer
                    chapter={selectedChapter}
                    onGoToVideo={() => setActiveStep('video')}
                    onGoToTd={() => setActiveStep('td')}
                  />
                )}

                {/* Étape 3 : Atelier TD Multimodal */}
                {activeStep === 'td' && (
                  <PracticeWorkshop
                    lessonTitle={`Leçon ${selectedChapter.lesson_number} : ${selectedChapter.title}`}
                    sectionLabel={activeNodeMeta?.short_label ?? activeCapsule.title}
                    exercises={nodeExercises}
                    sourceOfficielle={selectedChapter.source_officielle}
                    sessionsByExercise={sessionsByExercise}
                    onUpdateSession={(exerciseId, next) =>
                      setSessionsByExercise((prev) => ({ ...prev, [exerciseId]: next }))
                    }
                    onExerciseSolved={handleExerciseSolved}
                    onProtegeConsolidated={handleProtegeConsolidated}
                    onBackToVideo={handleBackToVideoFromTd}
                    onGoToSummary={() => setActiveStep('summary')}
                  />
                )}

                {/* Étape 4 : Bilan Élève & Mémo d'erreurs évitées */}
                {activeStep === 'summary' && (
                  <StudentSummaryView
                    nodes={curriculum.causal_graph.nodes}
                    progressMap={progressMap}
                    memos={memos}
                    contestations={contestations}
                    currentNodeId={selectedNodeId}
                    nextNode={nextNodeMeta}
                    onSelectNode={handleSelectNode}
                    onGoNextNode={handleGoNextNode}
                  />
                )}
              </div>
            ) : null}
          </main>

          <MobileBottomNav
            activeStep={activeStep}
            onOpenSidebar={() => setMobileMenuOpen(true)}
            onSelectStep={(step) => {
              setStudentViewMode('lesson');
              setActiveStep(step);
            }}
          />
        </div>
      )}
    </div>
  );
};

export default App;
