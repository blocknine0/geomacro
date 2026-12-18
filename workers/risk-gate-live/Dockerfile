FROM python:3.12-slim@sha256:5b5fe805d367f8f5a359ded6ab2652b7f9a206453ee6ee789c0045ba6ec15016
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 RISK_GATE_STATE_DB=/data/risk_gate_events.sqlite
WORKDIR /app
COPY requirements.lock ./
RUN pip install --no-cache-dir --require-hashes -r requirements.lock
COPY core.py sources.py dispatcher.py runtime.py ./
RUN python -m compileall -q . && mkdir -p /data && chown -R 65532:65532 /data
USER 65532:65532
EXPOSE 8765
CMD ["uvicorn", "runtime:app", "--host", "0.0.0.0", "--port", "8765", "--workers", "1"]
