# docs.Dockerfile builds the documentation site generator image using zensical.
FROM python:3.12-slim

RUN pip install --no-cache-dir zensical

WORKDIR /workspace
ENTRYPOINT ["zensical"]
