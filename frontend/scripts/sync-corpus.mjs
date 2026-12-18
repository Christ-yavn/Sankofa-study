import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '../..');
const destDir = path.resolve(__dirname, '../src/data');

fs.mkdirSync(destDir, { recursive: true });

const filesToSync = [
  {
    src: path.join(repoRoot, 'curriculum', 'apc_1d_maths.json'),
    dest: path.join(destDir, 'apc_1d_maths.json'),
    required: true,
  },
  {
    src: path.join(repoRoot, 'curriculum', 'synthetic_class_80.json'),
    dest: path.join(destDir, 'synthetic_class_80.json'),
    required: true,
  },
  {
    src: path.join(repoRoot, 'evaluation', 'results', 'ab_simulation_results.json'),
    dest: path.join(destDir, 'ab_simulation_results.json'),
    required: false,
  },
  {
    src: path.join(repoRoot, 'evaluation', 'results', 'bias_audit_results.json'),
    dest: path.join(destDir, 'bias_audit_results.json'),
    required: false,
  },
  {
    src: path.join(repoRoot, 'evaluation', 'results', 'economic_model_results.json'),
    dest: path.join(destDir, 'economic_model_results.json'),
    required: false,
  },
];

for (const item of filesToSync) {
  const filename = path.basename(item.dest);
  if (fs.existsSync(item.src)) {
    fs.copyFileSync(item.src, item.dest);
    console.log(`[sync-corpus] Synchronisé : ${filename}`);
    continue;
  }

  // En build isolé (ex: Vercel avec Root Directory = frontend/), on réutilise les JSON versionnés dans src/data/
  if (fs.existsSync(item.dest)) {
    console.log(`[sync-corpus] Source parente absente — conservation du fichier local : ${filename}`);
    continue;
  }

  if (item.required) {
    console.error(`[sync-corpus] Fichier requis introuvable (source et local) : ${filename}`);
    process.exit(1);
  }
}
