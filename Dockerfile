# The test site with its comment layer. Build context: this folder, with the release in site/.
FROM python:3.13-alpine
WORKDIR /app
COPY server.py layer.js ./
COPY site/ site/
RUN mkdir /data && chown nobody /data
USER nobody
ENV HOST=0.0.0.0 DB=/data/comments.db TRUST_PROXY=1 PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
CMD ["python3", "server.py"]
