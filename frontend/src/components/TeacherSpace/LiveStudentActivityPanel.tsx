import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  MessageSquareWarning,
  RefreshCw,
  ShieldAlert,
  UserPlus,
} from 'lucide-react';
import {
  createTeacherStudentResilient,
  NODES_ORDER,
  resolveContestationResilient,
  type LiveActivityData,
} from '../../api/teacherAdminClient';

interface LiveStudentActivityPanelProps {
  liveData: LiveActivityData;
  loading: boolean;
  nodeLabels: Record<string, string>;
  onRefresh: () => void;
}

export const LiveStudentActivityPanel: React.FC<LiveStudentActivityPanelProps> = ({
  liveData,
  loading,
  nodeLabels,
  onRefresh,
}) => {
  const [replyById, setReplyById] = useState<Record<number, string>>({});
  const [decisionById, setDecisionById] = useState<Record<number, 'ACCEPTED' | 'REJECTED'>>({});
  const [resolvingId, setResolvingId] = useState<number | null>(null);
  const [newStudentId, setNewStudentId] = useState<string>('');
  const [creatingStudent, setCreatingStudent] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);

  const primaryStudent =
    liveData.active_students.find((s) => s.student_id === selectedStudentId) ??
    liveData.active_students[0] ??
    liveData.active_students.find((s) => s.student_id === 'DEMO_STUDENT_001') ??
    null;

  const pendingContestations = liveData.contestations.filter(
    (c) => c.status === 'RECORDED_FOR_TEACHER'
  );
  const resolvedContestations = liveData.contestations.filter(
    (c) => c.status !== 'RECORDED_FOR_TEACHER'
  );

  const handleResolve = async (contestationId: number) => {
    const reply = (replyById[contestationId] || '').trim();
    if (reply.length < 2) {
      setStatusMessage('Veuillez saisir un commentaire pédagogique avant de valider.');
      return;
    }
    const decision = decisionById[contestationId] ?? 'ACCEPTED';
    setResolvingId(contestationId);
    setStatusMessage(null);
    const res = await resolveContestationResilient(contestationId, decision, reply);
    setResolvingId(null);
    if (res.ok) {
      setStatusMessage(
        `Décision professeur enregistrée en SQLite pour la contestation #${contestationId}.`
      );
      setReplyById((prev) => ({ ...prev, [contestationId]: '' }));
      onRefresh();
    } else {
      setStatusMessage('Impossible de joindre SQLite : démarrez le backend pour persister.');
    }
  };

  const handleCreateStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newStudentId.trim();
    if (clean.length < 3) return;
    setCreatingStudent(true);
    setStatusMessage(null);
    const res = await createTeacherStudentResilient(clean, '1ère D', 'urbain');
    setCreatingStudent(false);
    if (res.ok) {
      setNewStudentId('');
      setStatusMessage(`Profil élève anonymisé « ${res.studentId ?? clean} » créé en SQLite.`);
      onRefresh();
    } else {
      setStatusMessage('Backend hors-ligne : création impossible en mode local.');
    }
  };

  return (
    <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#111827] text-[#FFD700]">
            <Activity className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-[#111827]">
              Activité Élève en Direct (SQLite Temps Réel)
            </h2>
            <p className="text-xs text-gray-500">
              Essais TD réels, maîtrise BKT actualisée et boîte de réception des contestations
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#111827] bg-white px-3.5 py-2 text-xs font-extrabold text-[#111827] transition hover:bg-[#F9FAFB] disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Actualiser
        </button>
      </div>

      {statusMessage && (
        <div className="mt-3 rounded-xl border border-[#16A34A]/40 bg-[#16A34A]/10 px-3.5 py-2 text-xs font-semibold text-[#16A34A]">
          {statusMessage}
        </div>
      )}

      {liveData.source === 'offline_local' ? (
        <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900">
          <p className="font-bold">Mode Hors-Ligne Local actif</p>
          <p className="mt-1">
            Démarrez le backend FastAPI (`uvicorn app.main:app --app-dir backend`) pour suivre les
            essais réels de <strong>DEMO_STUDENT_001</strong> et répondre aux contestations en
            SQLite.
          </p>
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Colonne gauche : Profil élève actif + 6 compétences + création profil test */}
          <div className="space-y-4 lg:col-span-5">
            {liveData.active_students.length > 1 && (
              <div className="flex flex-wrap gap-1.5">
                {liveData.active_students.map((st) => {
                  const active = primaryStudent?.student_id === st.student_id;
                  return (
                    <button
                      key={st.student_id}
                      type="button"
                      onClick={() => setSelectedStudentId(st.student_id)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                        active
                          ? 'bg-[#111827] text-[#FFD700]'
                          : 'border border-[#E5E7EB] bg-white text-[#374151] hover:bg-[#F9FAFB]'
                      }`}
                    >
                      {st.display_name || st.student_id} ({Math.round(st.mean_mastery * 100)} %)
                    </button>
                  );
                })}
              </div>
            )}

            {primaryStudent ? (
              <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                      Élève actif suivi
                    </p>
                    <p className="text-sm font-extrabold text-[#111827]">
                      {primaryStudent.display_name || primaryStudent.student_id} · {primaryStudent.classe}
                    </p>
                    {primaryStudent.display_name && primaryStudent.display_name !== primaryStudent.student_id && (
                      <p className="text-[10px] font-medium text-gray-400">
                        ID : {primaryStudent.student_id} · Modules validés : {primaryStudent.completed_modules_count ?? 0}
                      </p>
                    )}
                  </div>
                  <span className="rounded-full bg-[#111827] px-2.5 py-0.5 text-[11px] font-extrabold text-[#FFD700]">
                    Maîtrise {Math.round(primaryStudent.mean_mastery * 100)} %
                  </span>
                </div>

                <div className="mt-3 space-y-2">
                  {NODES_ORDER.map((nid) => {
                    const p = primaryStudent.nodes_detailed?.[nid]?.p_mastery ?? 0.5;
                    const pct = Math.round(p * 100);
                    return (
                      <div key={nid} className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-[#374151]">
                            {nid} — {nodeLabels[nid] ?? nid}
                          </span>
                          <span className="font-extrabold text-[#111827]">{pct} %</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-200">
                          <div
                            className="h-full rounded-full bg-[#FFD700]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] text-gray-600">
                  <span className="rounded-md bg-white px-2 py-0.5 font-semibold">
                    Badges : {primaryStudent.badges.length}
                  </span>
                  <span className="rounded-md bg-white px-2 py-0.5 font-semibold">
                    Mémos : {primaryStudent.memos_count}
                  </span>
                  <span className="rounded-md bg-white px-2 py-0.5 font-semibold">
                    Profils actifs SQLite : {liveData.active_students.length}
                  </span>
                </div>
              </div>
            ) : null}

            {/* Créer un profil élève anonymisé */}
            <form
              onSubmit={handleCreateStudent}
              className="rounded-xl border border-[#E5E7EB] bg-white p-3.5"
            >
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-extrabold text-[#111827]">
                <UserPlus className="h-3.5 w-3.5" />
                Créer un profil élève anonymisé (SQLite)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newStudentId}
                  onChange={(e) => setNewStudentId(e.target.value)}
                  placeholder="Ex: ELEVE_CLASSE_1D_01"
                  className="min-w-0 flex-1 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-1.5 text-xs text-[#111827] focus:border-[#111827] focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={creatingStudent || newStudentId.trim().length < 3}
                  className="rounded-lg bg-[#111827] px-3 py-1.5 text-xs font-extrabold text-[#FFD700] disabled:opacity-40"
                >
                  Créer
                </button>
              </div>
            </form>
          </div>

          {/* Colonne droite : Essais réels + Boîte de réception des Contestations */}
          <div className="space-y-4 lg:col-span-7">
            {/* Contestations en attente */}
            <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <h3 className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#111827]">
                  <MessageSquareWarning className="h-4 w-4 text-[#EA580C]" />
                  Contestations élèves en attente ({pendingContestations.length})
                </h3>
                {resolvedContestations.length > 0 && (
                  <span className="text-[11px] font-semibold text-gray-500">
                    {resolvedContestations.length} traitée(s)
                  </span>
                )}
              </div>

              {pendingContestations.length === 0 ? (
                <p className="rounded-lg bg-[#F9FAFB] p-3 text-xs text-gray-500">
                  Aucune contestation en attente. Lorsqu&apos;un élève conteste une remédiation,
                  elle apparaît ici en temps réel.
                </p>
              ) : (
                <div className="space-y-3">
                  {pendingContestations.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-xl border border-[#FFD700] bg-[#FFD700]/10 p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-extrabold text-[#111827]">
                          {c.student_id} · Nœud {c.target_node_id}
                        </span>
                        <span className="rounded-full bg-[#EA580C]/15 px-2 py-0.5 text-[10px] font-bold text-[#EA580C]">
                          En attente Professeur
                        </span>
                      </div>
                      <p className="mt-1 text-[#374151]">« {c.reason_fr} »</p>

                      <div className="mt-2.5 space-y-2">
                        <div className="flex gap-2">
                          <select
                            value={decisionById[c.id] ?? 'ACCEPTED'}
                            onChange={(e) =>
                              setDecisionById((prev) => ({
                                ...prev,
                                [c.id]: e.target.value as 'ACCEPTED' | 'REJECTED',
                              }))
                            }
                            className="rounded-lg border border-[#E5E7EB] bg-white px-2 py-1.5 text-xs font-bold text-[#111827]"
                          >
                            <option value="ACCEPTED">Accepter</option>
                            <option value="REJECTED">Maintenir la révision</option>
                          </select>
                          <input
                            type="text"
                            value={replyById[c.id] ?? ''}
                            onChange={(e) =>
                              setReplyById((prev) => ({ ...prev, [c.id]: e.target.value }))
                            }
                            placeholder="Commentaire pédagogique visible par l'élève..."
                            className="min-w-0 flex-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs text-[#111827] focus:border-[#111827] focus:outline-none"
                          />
                        </div>
                        <div className="flex justify-end">
                          <button
                            type="button"
                            disabled={resolvingId === c.id}
                            onClick={() => void handleResolve(c.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFD700] px-3 py-1.5 text-xs font-extrabold text-[#111827] hover:bg-[#FACC15] disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Valider la décision Professeur
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Historique réel des essais TD */}
            <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
              <h3 className="mb-2.5 text-xs font-extrabold uppercase tracking-wider text-[#111827]">
                Derniers essais TD &amp; Effet Protégé ({liveData.recent_attempts.length})
              </h3>
              {liveData.recent_attempts.length === 0 ? (
                <p className="rounded-lg bg-[#F9FAFB] p-3 text-xs text-gray-500">
                  Aucun essai TD enregistré pour le moment. Soumettez une réponse dans Mes Cours
                  puis cliquez sur Actualiser.
                </p>
              ) : (
                <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                  {liveData.recent_attempts.slice(0, 8).map((att) => (
                    <div
                      key={att.event_id}
                      className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-2.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="font-extrabold text-[#111827]">
                          {att.student_id} · {att.exercise_id}
                        </span>
                        {att.entity_type === 'PROTEGE_SUBMITTED' ? (
                          <span className="rounded-full bg-[#111827] px-2 py-0.5 text-[10px] font-bold text-[#FFD700]">
                            Effet Protégé {att.protege_passed ? 'Validé' : 'À préciser'}
                          </span>
                        ) : att.cheat_attempt ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                            <ShieldAlert className="h-3 w-3" />
                            Anti-triche
                          </span>
                        ) : att.is_correct ? (
                          <span className="rounded-full bg-[#16A34A]/15 px-2 py-0.5 text-[10px] font-bold text-[#16A34A]">
                            Correct
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#EA580C]/15 px-2 py-0.5 text-[10px] font-bold text-[#EA580C]">
                            <AlertTriangle className="h-3 w-3" />
                            {att.error_code || 'Erreur détectée'}
                          </span>
                        )}
                      </div>
                      {att.student_response && (
                        <p className="mt-1 text-[#374151]">
                          Réponse : <strong>{att.student_response}</strong>
                        </p>
                      )}
                      {att.protege_refutation && (
                        <p className="mt-1 text-[#374151]">
                          Explication : <em>{att.protege_refutation}</em>
                        </p>
                      )}
                      {att.diagnosis_fr && !att.is_correct && (
                        <p className="mt-0.5 text-[11px] text-gray-600">{att.diagnosis_fr}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
