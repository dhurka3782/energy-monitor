FROM python:3.12-slim
WORKDIR /app
ENV PYTHONUNBUFFERED=1 DB_PATH=/data/energy.db
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY main.py simulate.py ./
VOLUME /data
EXPOSE 8000
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
