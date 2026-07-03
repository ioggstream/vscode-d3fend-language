# Use the same node major version of the VS Code 1.100+ extension host.
FROM node:22-alpine@sha256:16e22a550f3863206a3f701448c45f7912c6896a62de43add43bb9c86130c3e2

RUN npm install -g @vscode/vsce@3.9.2

COPY . /app
WORKDIR /app
RUN npm install
RUN vsce package
