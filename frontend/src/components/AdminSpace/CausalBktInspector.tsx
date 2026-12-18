import React, { useMemo, useState } from 'react';
import { Activity, AlertCircle, Brain, CalendarClock, MessageSquareWarning } from 'lucide-react';
import syntheticClassJson from '../../data/synthetic_class_80.json';
import type { CurriculumData } from '../../types/curriculum';

interface CausalBktInspectorProps {
  curriculum: CurriculumData;
  contestations: Array<Record<string, unknown>>;
}

interface NodeStats {
  nodeId: string;
  label: string;
  alpha: number;
  beta: number;
  mean: number;
  ciHalf: number;
  nextReviewDays: number;
  wheelSpinning: boolean;
}

const NODE_POSITIONS: Record<string, { x: number; y: number }> = {
  L2_V1: { x: 85, y: 120 },
  L2_V2: { x: 225, y: 55 },
  L2_V3: { x: 375, y: 55 },
  L5_V1: { x: 225, y: 185 },
  L5_V2: { x: 375, y: 185 },
  L5_V3: { x: 530, y: 120 },
};

export const CausalBktInspector: React.FC<CausalBktInspectorProps> = ({
  curriculum,
  contestations,
}) => {
  const [selectedNodeId, setSelectedNodeId] = useState<string>('L2_V3');

  const nodeStats = useMemo<Record<string, NodeStats>>(() => {
    const raw = syntheticClassJson as unknown as {
      students: Array<{
        bkt_vectors: Record<string, { alpha: number; beta: number; p_mastery: number }>;
      }>;
    };
    const sample = raw.students[0];
    const map: Record<string, NodeStats> = {};

    for (const node of curriculum.causal_graph.nodes) {
      const vec = sample?.bkt_vectors?.[node.id] ?? { alpha: 4.5, beta: 4.5, p_mastery: 0.5 };
      const a = vec.alpha;
      const b = vec.beta;
      const mean = a / (a + b);
      const variance = (a * b) / ((a + b) ** 2 * (a + b + 1));
      const sigma = Math.sqrt(variance);
      const ciHalf = 1.96 * sigma;
      const nextReviewDays = Number(Math.max(1, Math.round(mean * 10)).toFixed(1));
      map[node.id] = {
        nodeId: node.id,
        label: node.short_label,
        alpha: Number(a.toFixed(2)),
        beta: Number(b.toFixed(2)),
        mean: Number(mean.toFixed(3)),
        ciHalf: Number(ciHalf.toFixed(3)),
        nextReviewDays,
        wheelSpinning: mean < 0.52,
      };
    }
    return map;
  }, [curriculum.causal_graph.nodes]);

  const active = nodeStats[selectedNodeId];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Graphe Causal SVG interactif */}
        <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs lg:col-span-7">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-[#111827]">
                Graphe Causal-BKT (6 nœuds L2 → L5)
              </h2>
              <p className="text-xs text-gray-500">
                Clique sur un nœud pour inspecter Beta(α, β), IC 95 % et révision espacée
              </p>
            </div>
            <Brain className="h-5 w-5 text-[#111827]" />
          </div>

          <svg viewBox="0 0 620 245" className="w-full rounded-xl bg-[#F9FAFB] p-2">
            <defs>
              <marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                <path d="M0,0 L8,4 L0,8 Z" fill="#6B7280" />
              </marker>
            </defs>

            {curriculum.causal_graph.edges.map((edge, idx) => {
              const from = NODE_POSITIONS[edge.from];
              const to = NODE_POSITIONS[edge.to];
              if (!from || !to) return null;
              return (
                <line
                  key={idx}
                  x1={from.x + 42}
                  y1={from.y}
                  x2={to.x - 45}
                  y2={to.y}
                  stroke="#9CA3AF"
                  strokeWidth="2"
                  markerEnd="url(#arrow)"
                />
              );
            })}

            {Object.values(nodeStats).map((ns) => {
              const pos = NODE_POSITIONS[ns.nodeId];
              if (!pos) return null;
              const isSelected = ns.nodeId === selectedNodeId;
              return (
                <g
                  key={ns.nodeId}
                  onClick={() => setSelectedNodeId(ns.nodeId)}
                  className="cursor-pointer"
                >
                  <rect
                    x={pos.x - 44}
                    y={pos.y - 26}
                    width="88"
                    height="52"
                    rx="12"
                    fill={isSelected ? '#111827' : '#FFFFFF'}
                    stroke={isSelected ? '#FFD700' : '#111827'}
                    strokeWidth={isSelected ? '3' : '1.5'}
                  />
                  <text
                    x={pos.x}
                    y={pos.y - 6}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="800"
                    fill={isSelected ? '#FFD700' : '#111827'}
                  >
                    {ns.nodeId}
                  </text>
                  <text
                    x={pos.x}
                    y={pos.y + 12}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="700"
                    fill={isSelected ? '#FFFFFF' : '#374151'}
                  >
                    {Math.round(ns.mean * 100)}% ± {Math.round(ns.ciHalf * 100)}%
                  </text>
                </g>
              );
            })}
          </svg>
        </section>

        {/* Fiche détaillée du nœud sélectionné */}
        {active && (
          <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs lg:col-span-5">
            <div className="mb-3 flex items-center justify-between">
              <span className="rounded-lg bg-[#111827] px-2.5 py-1 font-mono text-xs font-extrabold text-[#FFD700]">
                {active.nodeId}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                  active.wheelSpinning
                    ? 'bg-[#EA580C]/15 text-[#EA580C]'
                    : 'bg-[#16A34A]/15 text-[#16A34A]'
                }`}
              >
                {active.wheelSpinning ? 'Alerte wheel-spinning' : 'Progression stable'}
              </span>
            </div>

            <h3 className="text-base font-extrabold text-[#111827]">{active.label}</h3>

            <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-[#F9FAFB] p-3">
                <span className="text-gray-500">Loi Beta(α, β)</span>
                <p className="mt-1 font-mono text-sm font-black text-[#111827]">
                  Beta({active.alpha}, {active.beta})
                </p>
              </div>
              <div className="rounded-xl bg-[#F9FAFB] p-3">
                <span className="text-gray-500">Maîtrise μ̂ (IC 95 %)</span>
                <p className="mt-1 font-mono text-sm font-black text-[#111827]">
                  {(active.mean * 100).toFixed(1)}% ± {(active.ciHalf * 100).toFixed(1)}%
                </p>
              </div>
              <div className="rounded-xl bg-[#F9FAFB] p-3">
                <span className="inline-flex items-center gap-1 text-gray-500">
                  <CalendarClock className="h-3.5 w-3.5" />
                  Prochaine révision
                </span>
                <p className="mt-1 text-sm font-black text-[#111827]">
                  J + {active.nextReviewDays} jours
                </p>
              </div>
              <div className="rounded-xl bg-[#F9FAFB] p-3">
                <span className="inline-flex items-center gap-1 text-gray-500">
                  <Activity className="h-3.5 w-3.5" />
                  Facteur de décision
                </span>
                <p className="mt-1 text-xs font-bold text-[#111827]">
                  {active.wheelSpinning ? 'Backtracking prérequis' : 'Consolidation / Avance'}
                </p>
              </div>
            </div>
          </section>
        )}
      </div>

      {/* Journal des contestations élèves */}
      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs">
        <div className="mb-3 flex items-center gap-2">
          <MessageSquareWarning className="h-4 w-4 text-[#111827]" />
          <h3 className="text-sm font-extrabold text-[#111827]">
            Journal des contestations élèves ({contestations.length})
          </h3>
        </div>
        {contestations.length === 0 ? (
          <div className="flex items-center gap-2 rounded-xl bg-[#F9FAFB] p-3.5 text-xs text-[#374151]">
            <AlertCircle className="h-4 w-4 text-gray-400" />
            <span>
              Aucune contestation enregistrée pour le moment. Toute contestation soumise depuis
              « Pourquoi cette suggestion ? » apparaît ici et dans le cockpit professeur.
            </span>
          </div>
        ) : (
          <ul className="space-y-2 text-xs">
            {contestations.map((c, idx) => (
              <li
                key={idx}
                className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3 text-[#111827]"
              >
                <span className="font-mono font-bold">{String(c.target_node_id ?? 'N/A')}</span> —{' '}
                {String(c.reason_fr ?? '')}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};
