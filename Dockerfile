FROM python:3.11-slim

WORKDIR /app

# Dépendances système légères pour ReportLab / NumPy
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    && rm -rf /var/lib/apt/lists/*

COPY backend/requirements.txt /app/backend/requirements.txt
RUN pip install --no-cache-dir -r /app/backend/requirements.txt

COPY backend /app/backend
COPY curriculum /app/curriculum
COPY evaluation /app/evaluation

# Dossier SQLite inscriptible (compatible Hugging Face Spaces UID non-root 1000)
RUN mkdir -p /app/backend/data && chmod -R 777 /app/backend/data

ENV AI_MODE=AUTO
ENV CORS_ORIGINS=*
ENV PORT=7860

EXPOSE 7860

CMD ["uvicorn", "app.main:app", "--app-dir", "backend", "--host", "0.0.0.0", "--port", "7860"]
