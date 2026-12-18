FROM python:3.12-slim@sha256:5b5fe805d367f8f5a359ded6ab2652b7f9a206453ee6ee789c0045ba6ec15016

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

COPY requirements.lock ./
RUN pip install --no-cache-dir --require-hashes -r requirements.lock

COPY worker.py ./
COPY production_entrypoint.py ./
COPY nws_alerts_loop.py ./
COPY corroboration_loop.py ./
COPY supervisor.py ./
COPY archive_loop.py ./

CMD ["python", "supervisor.py"]