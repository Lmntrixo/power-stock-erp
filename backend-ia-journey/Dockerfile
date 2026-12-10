# ============================================================
# Dockerfile multi-stage pour l'API FastAPI
# ============================================================
# ANALOGIE : une usine a 2 etages.
#   - Etage 1 (builder) : installe les dependances, prepare le code
#   - Etage 2 (runtime) : copie SEULEMENT le necessaire depuis l'etage 1
# Resultat : image finale ~200 Mo au lieu de ~1 Go
# ============================================================

# ---------- Stage 1 : Builder ----------

FROM python:3.14-slim as builder

#variable d'environnement python pour ne pas generer de fichier .pyc
ENV PYTHONDONTWRITEBYTECODE=1\
#variable d'environnement python pour ne pas bufferiser les logs
    PYTHONUNBUFFERED=1\
    PIP_NO_CACHE_DIR=1

WORKDIR /app

#installation des dependansces systeme neccessaires pour compiler les packages python
#(psycopg pour postgreSQL, gcc pour compiler les packages python)
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    libpq-dev \
    && rm -rf /var/lib/apt/lists/*

#copie seulement requirements.txt pour profiter du cache docker
COPY requirements.txt .
RUN pip install -r requirements.txt


# ---------- Stage 2 : Runtime ----------
FROM python:3.14-slim as runtime

ENV PYTHONDONTWRITEBYTECODE=1\
    PYTHONUNBUFFERED=1
    

WORKDIR /app

#installe seulement le runtime postgreSQL (pas build-essential, pas libpq-dev)
RUN apt-get update && apt-get install -y --no-install-recommends libpq5 \
    curl \
    && rm -rf /var/lib/apt/lists/*
#Copie les packages python installes dans l'etage 1
#COPY --from=builder /root/.local /root/.local
COPY --from=builder /usr/local/lib/python3.14/site-packages /usr/local/lib/python3.14/site-packages
COPY --from=builder /usr/local/bin /usr/local/bin

#copie le code de l'application
COPY  app/ ./app/
COPY migrations/ ./migrations/
COPY alembic.ini .
COPY scripts/ ./scripts/

# AJOUT : garantit que le dossier existe avec les droits appuser pour le volume Docker
RUN mkdir -p app/static/logos
#Utiliser non-root (securite: si l'app est compromis, l'attaquant n'a pas les droits root)
RUN useradd -m -u 1000 appuser && chown -R appuser:appuser /app
USER appuser

#Port expose (informatif)
EXPOSE 8000

#Healthcheck pour docker (verifie que l'API est bien demarree toute les 30s)
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD curl -f http://localhost:8000/health || exit 1

#Commande par defaut pour demarrer l'API
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--reload"]

