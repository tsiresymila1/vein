# Runs on Vercel, Fly.io, Railway, Cloud Run or any host that takes a container.
FROM ubuntu:24.04 AS build
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates clang curl git lld
RUN curl -fsSL --retry 5 --retry-all-errors https://github.com/anomalyco/blood/raw/v0.0.28/tools/install/install.sh -o /tmp/install.sh && sh /tmp/install.sh --version 0.0.28
RUN curl -fsSL --retry 5 --retry-all-errors https://github.com/tsiresymila1/vein/releases/download/v0.15.4/vein-linux-x64.tar.gz | tar -xz -C /root/.blood/bin
# `generic` runs on any 64-bit processor, not only recent ones.
ENV PATH="/root/.blood/bin:$PATH" BLOOD_CPU=generic
WORKDIR /src
COPY . .
# Only for apps with packages from npm. Ubuntu's own Node.js is too old for some of them.
RUN if [ -f web/package.json ]; then curl -fsSL --retry 5 --retry-all-errors https://nodejs.org/dist/latest-v24.x/SHASUMS256.txt | grep ' node-v[0-9.]*-linux-x64.tar.gz$' > /tmp/node.sum && file=$(cut -c67- /tmp/node.sum) && curl -fsSL --retry 5 --retry-all-errors "https://nodejs.org/dist/latest-v24.x/$file" -o "/tmp/$file" && (cd /tmp && sha256sum -c node.sum) && tar -xzf "/tmp/$file" -C /usr/local --strip-components=1 && cd web && npm ci; fi
RUN blood pkg fetch && cd web && vein build

# Only what a program needs to run: it starts sooner after a pause, and holds less to attack.
FROM gcr.io/distroless/cc-debian13
WORKDIR /app
COPY --from=build /src/web/.vein .vein
COPY --from=build /src/web/public public
# Files your pages read at run time, such as fonts, need a COPY line as well.
ENV HOST=0.0.0.0 PORT=80 WORKERS=auto
CMD [".vein/server"]