# Use the same node major version of the VS Code 1.100+ extension host.
FROM node:24-alpine@sha256:d32cdf619f63fe0471182d08996dd516c6275bb5fd31ae06e55a570bd9e1ad43

# Create the workdir up-front so it is owned by `node`, not root.
RUN mkdir -p /app && chown node:node /app

# Global installs default to the root-owned /usr/local prefix; move it under
# the user's home so everything below runs unprivileged.
ENV NPM_CONFIG_PREFIX=/home/node/.npm-global
ENV PATH=/home/node/.npm-global/bin:$PATH

USER node
WORKDIR /app

RUN npm install -g @vscode/vsce@3.9.2

COPY --chown=node:node . /app
RUN npm install
RUN npm test
RUN vsce package

HEALTHCHECK none
