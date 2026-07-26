# Use the same node major version of the VS Code 1.100+ extension host.
FROM node:24-alpine@sha256:a0b9bf06e4e6193cf7a0f58816cc935ff8c2a908f81e6f1a95432d679c54fbfd

RUN npm install -g @vscode/vsce@3.9.2

COPY . /app
WORKDIR /app
RUN npm install
RUN vsce package
