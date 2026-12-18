import React, { useMemo, useState } from 'react';
import { AlertTriangle, BarChart3, CheckCircle2, Users } from 'lucide-react';
import { NODES_ORDER, type ClassOverviewData } from '../../api/teacherAdminClient';

interface ClassOverviewPanelProps {
  overview: ClassOverviewData;
  nodeLabels: Record<string, string>;
}

type StudentFilter = 'all' | 'high_risk' | 'urbain' | 'rural';

export const ClassOverviewPanel: React.FC<ClassOverviewPanelProps> = ({
  overview,
  nodeLabels,
}) => {
  const [filter, setFilter] = useState<StudentFilter>('all');

  const globalMean = useMemo(() => {
    if (!overview.students.length) return 0;
    const sum = overview.students.reduce((acc, s) => acc + s.mean_mastery, 0);
    return Math.round((sum / overview.students.length) * 100);
  }, [overview.students]);

  const weakestNode = useMemo(() => {
    return [...NODES_ORDER].sort(
      (a, b) => (overview.heatmap[a]?.mean_mastery ?? 1) - (overview.heatmap[b]?.mean_mastery ?? 1)
    )[0];
  }, [overview.heatmap]);

  const filteredStudents = useMemo(() => {
    return overview.students.filter((st) => {
      if (filter === 'high_risk') return st.dropout_risk.toUpperCase() === 'HIGH';
      if (filter === 'urbain') return st.zone === 'urbain';
      if (filter === 'rural') return st.zone === 'rural';
      return true;
    });
  }, [overview.students, filter]);

  return (
    <div className="space-y-6">
      {/* 4 cartes KPI sobres */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-gray-500">
            <span>Effectif classe</span>
            <Users className="h-4 w-4 text-[#111827]" />
          </div>
          <p className="mt-2 text-2xl font-black text-[#111827]">{overview.student_count}</p>
          <p className="mt-0.5 text-[11px] text-gray-500">
            {overview.zone_distribution.urbain} urbain · {overview.zone_distribution.rural} rural
          </p>
        </div>

        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-gray-500">
            <span>Maîtrise moyenne</span>
            <BarChart3 className="h-4 w-4 text-[#111827]" />
          </div>
          <p className="mt-2 text-2xl font-black text-[#111827]">{globalMean} %</p>
          <p className="mt-0.5 text-[11px] text-gray-500">Sur L2 Dénombrement &amp; L5 Probabilité</p>
        </div>

        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-gray-500">
            <span>Risque décrochage HIGH</span>
            <AlertTriangle className="h-4 w-4 text-[#EA580C]" />
          </div>
          <p className="mt-2 text-2xl font-black text-[#EA580C]">{overview.at_risk_count}</p>
          <p className="mt-0.5 text-[11px] text-gray-500">Accompagnement prioritaire conseillé</p>
        </div>

        <div className="rounded-2xl border border-[#111827] bg-[#FFD700]/20 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-[#111827]">
            <span>Compétence critique</span>
            <CheckCircle2 className="h-4 w-4 text-[#111827]" />
          </div>
          <p className="mt-2 text-lg font-black text-[#111827]">
            {weakestNode} ({Math.round((overview.heatmap[weakestNode]?.mean_mastery ?? 0) * 100)} %)
          </p>
          <p className="mt-0.5 truncate text-[11px] text-[#374151]">
            {nodeLabels[weakestNode] ?? weakestNode}
          </p>
        </div>
      </div>

      {/* Heatmap des 6 compétences */}
      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-[#111827]">
              Heatmap des 6 compétences (L2 &amp; L5)
            </h2>
            <p className="text-xs text-gray-500">
              Maîtrise moyenne de la classe et nombre d&apos;élèves sous le seuil de 50 %
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {NODES_ORDER.map((nid) => {
            const cell = overview.heatmap[nid] ?? {
              mean_mastery: 0,
              below_50_count: 0,
              mastered_count: 0,
            };
            const pct = Math.round(cell.mean_mastery * 100);
            const toneClass =
              pct < 52
                ? 'border-[#EA580C]/40 bg-[#EA580C]/5'
                : pct >= 65
                ? 'border-[#16A34A]/40 bg-[#16A34A]/5'
                : 'border-[#FFD700] bg-[#FFD700]/10';

            return (
              <div key={nid} className={`rounded-xl border p-4 ${toneClass}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-md bg-[#111827] px-2 py-0.5 font-mono text-[11px] font-bold text-[#FFD700]">
                    {nid}
                  </span>
                  <span className="text-base font-black text-[#111827]">{pct} %</span>
                </div>
                <p className="mt-1.5 text-xs font-bold text-[#111827]">
                  {nodeLabels[nid] ?? nid}
                </p>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white">
                  <div
                    className="h-full rounded-full bg-[#111827]"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px] text-[#374151]">
                  <span>&lt; 50 % : {cell.below_50_count} él.</span>
                  <span>Maîtrisé : {cell.mastered_count} él.</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Liste des 80 élèves anonymisés avec filtres */}
      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-[#111827]">
              Profils synthétiques anonymisés ({filteredStudents.length} / {overview.student_count})
            </h2>
            <p className="text-xs text-gray-500">
              Identifiants synthétiques uniquement — aucune donnée personnelle réelle
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', 'Tous (80)'],
                ['high_risk', 'Risque élevé'],
                ['urbain', 'Urbain'],
                ['rural', 'Rural'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                  filter === key
                    ? 'bg-[#111827] text-[#FFD700]'
                    : 'bg-[#F3F4F6] text-[#374151] hover:bg-gray-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="max-h-80 overflow-y-auto rounded-xl border border-[#E5E7EB]">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-[#F9FAFB] text-[11px] font-bold uppercase text-gray-500">
              <tr>
                <th className="px-3 py-2.5">Identifiant</th>
                <th className="px-3 py-2.5">Zone</th>
                <th className="px-3 py-2.5">Îlot</th>
                <th className="px-3 py-2.5">Maîtrise</th>
                <th className="px-3 py-2.5">Risque</th>
                <th className="px-3 py-2.5">Remédiation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {filteredStudents.map((st) => {
                const riskUpper = st.dropout_risk.toUpperCase();
                return (
                  <tr key={st.student_id} className="hover:bg-[#F9FAFB]">
                    <td className="px-3 py-2 font-mono font-semibold text-[#111827]">
                      {st.student_id}
                    </td>
                    <td className="px-3 py-2 capitalize text-[#374151]">{st.zone}</td>
                    <td className="px-3 py-2 font-semibold text-[#111827]">Îlot {st.cluster_id}</td>
                    <td className="px-3 py-2 font-bold text-[#111827]">
                      {Math.round(st.mean_mastery * 100)} %
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                          riskUpper === 'HIGH'
                            ? 'bg-[#EA580C]/15 text-[#EA580C]'
                            : riskUpper === 'MEDIUM'
                            ? 'bg-[#FFD700]/35 text-[#111827]'
                            : 'bg-[#16A34A]/15 text-[#16A34A]'
                        }`}
                      >
                        {riskUpper}
                      </span>
                    </td>
                    <td className="px-3 py-2 font-mono text-[#374151]">
                      {st.recommended_remediation_node}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
