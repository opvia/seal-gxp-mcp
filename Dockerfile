FROM node:22-alpine

WORKDIR /app

COPY package.json glama.json server.json LICENSE README.md ./
COPY bin ./bin
COPY skills ./skills

RUN chown -R node:node /app

USER node

ENV NODE_ENV=production

ENTRYPOINT ["node", "bin/seal-gxp-mcp.mjs"]
