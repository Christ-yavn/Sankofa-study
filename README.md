![Sankofa Study](assets/sankofa-banner.jpg)

# Sankofa Study

**Sankofa Study** est une application éducative destinée aux élèves (Première D) pour comprendre leurs cours plus facilement grâce à des leçons simplifiées, des vidéos interactives animées, un tuteur IA qui guide étape par étape sans donner directement la réponse, et un mode hors-ligne utilisable même sans connexion Internet.

---

## Installation et lancement en local

### 1. Prérequis
- Python 3.11+
- Node.js 18+ et npm

### 2. Backend (API & moteur mathématique)
```bash
cd backend
python -m venv .venv

# Activation (Windows PowerShell)
.venv\Scripts\Activate.ps1
# Activation (macOS / Linux)
# source .venv/bin/activate

pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

### 3. Frontend (Application Web / PWA)
Dans un second terminal à la racine du projet :
```bash
cd frontend
npm install
npm run dev
```

L'application est ensuite accessible sur `http://localhost:5173` et l'API sur `http://localhost:8000`.
