import React, { useState } from 'react';
import { Download, Layers, Printer, Users } from 'lucide-react';
import {
  downloadTeacherWorksheetsPdf,
  type ClusterSummary,
  type TeacherScope,
} from '../../api/teacherAdminClient';

interface ClusterGroupsPanelProps {
  clusters: ClusterSummary[];
  nodeLabels: Record<string, string>;
  scope?: TeacherScope;
}

export const ClusterGroupsPanel: React.FC<ClusterGroupsPanelProps> = ({
  clusters,
  nodeLabels,
  scope = 'simulation',
}) => {
  const [downloading, setDownloading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const handleDownloadWorksheets = async () => {
    setDownloading(true);
    setNotice(null);
    const ok = await downloadTeacherWorksheetsPdf(scope);
    setDownloading(false);
    if (!ok) {
      setNotice(
        "Mode hors-ligne actif : ouverture de l'impression structurée des 4 Fiches TD Papier (prête à sauvegarder en PDF)."
      );
      if (typeof window !== 'undefined' && typeof window.print === 'function') {
        window.print();
      }
    }
  };

  return (
    <div className="space-y-5">
      {/* Bandeau Double Boucle Papier + Bouton Jaune principal */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#111827] bg-[#111827] p-5 text-white shadow-sm">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFD700] px-2.5 py-0.5 text-[11px] font-extrabold text-[#111827]">
            <Layers className="h-3.5 w-3.5" />
            Clustering K-Means · Double Boucle Papier
          </span>
          <h2 className="mt-2 text-lg font-extrabold">
            4 Îlots de Niveau différenciés (Classe de 80 élèves)
          </h2>
          <p className="mt-1 text-xs text-gray-300">
            Génère instantanément 4 fiches d&apos;exercices papier adaptées aux lacunes de chaque
            îlot pour la séance de TD en présentiel.
          </p>
        </div>

        <button
          type="button"
          disabled={downloading}
          onClick={handleDownloadWorksheets}
          className="inline-flex items-center gap-2 rounded-xl bg-[#FFD700] px-5 py-3 text-xs font-black text-[#111827] shadow-md transition hover:bg-[#FACC15] disabled:opacity-50"
        >
          {downloading ? <Printer className="h-4 w-4" /> : <Download className="h-4 w-4" />}
          <span>Télécharger les 4 Fiches TD Papier (PDF)</span>
        </button>
      </div>

      {notice && (
        <div className="rounded-xl border border-[#FFD700] bg-[#FFD700]/15 px-4 py-2.5 text-xs font-semibold text-[#111827]">
          {notice}
        </div>
      )}

      {/* Grille des 4 îlots */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {clusters.map((cl) => (
          <article
            key={cl.cluster_id}
            className="flex flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs"
          >
            <div>
              <div className="mb-3 flex items-center justify-between gap-2">
                <span className="rounded-lg bg-[#FFD700] px-2.5 py-1 text-xs font-black text-[#111827]">
                  {cl.label}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#F3F4F6] px-2.5 py-1 text-xs font-bold text-[#111827]">
                  <Users className="h-3.5 w-3.5" />
                  {cl.student_count} élèves
                </span>
              </div>

              <div className="mb-3 grid grid-cols-2 gap-2.5 rounded-xl bg-[#F9FAFB] p-3 text-xs">
                <div>
                  <span className="text-gray-500">Maîtrise moyenne</span>
                  <p className="text-base font-black text-[#111827]">
                    {Math.round(cl.mean_mastery * 100)} %
                  </p>
                </div>
                <div>
                  <span className="text-gray-500">Lacune prioritaire</span>
                  <p className="font-mono text-sm font-extrabold text-[#EA580C]">
                    {cl.weakest_node_id}
                  </p>
                  <p className="truncate text-[10px] text-gray-500">
                    {nodeLabels[cl.weakest_node_id] ?? cl.weakest_node_id}
                  </p>
                </div>
              </div>

              <p className="text-xs leading-relaxed text-[#374151]">
                <strong className="text-[#111827]">Consigne pédagogique : </strong>
                {cl.pedagogical_focus}
              </p>
            </div>

            <div className="mt-4 border-t border-[#E5E7EB] pt-3 text-[11px] text-gray-500">
              Extrait : {cl.student_ids.slice(0, 4).join(', ')}
              {cl.student_ids.length > 4 ? ` (+${cl.student_ids.length - 4})` : ''}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
};
