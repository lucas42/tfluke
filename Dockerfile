FROM node:26.15.1-alpine

ARG VERSION
ENV VERSION=$VERSION

RUN apk add --no-cache curl

WORKDIR /usr/src/app
COPY package* ./

RUN npm ci

COPY src ./

## Run the build step and then delete everything which only gets used for the build
RUN npm run build

RUN rm -rf node_modules client.js serviceworker.js webpack*
RUN npm ci --omit=dev

ENV NODE_ENV production

CMD [ "npm", "start" ]