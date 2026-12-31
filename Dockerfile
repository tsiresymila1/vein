# The example app. Apps from `vein create` get a Dockerfile of their own.
FROM ubuntu:24.04 AS build
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates clang curl git lld
RUN curl -fsSL --retry 5 --retry-all-errors https://github.com/anomalyco/blood/raw/v0.0.28/tools/install/install.sh -o /tmp/install.sh && sh /tmp/install.sh --version 0.0.28
# Ubuntu's own Node.js is too old for Tailwind.
RUN curl -fsSL --retry 5 --retry-all-errors https://nodejs.org/dist/latest-v24.x/SHASUMS256.txt | grep ' node-v[0-9.]*-linux-x64.tar.gz$' > /tmp/node.sum && file=$(cut -c67- /tmp/node.sum) && curl -fsSL --retry 5 --retry-all-errors "https://nodejs.org/dist/latest-v24.x/$file" -o "/tmp/$file" && (cd /tmp && sha256sum -c node.sum) && tar -xzf "/tmp/$file" -C /usr/local --strip-components=1
# `generic` runs on any 64-bit processor, not only recent ones.
ENV PATH="/root/.blood/bin:/src/bin:$PATH" BLOOD_CPU=generic
WORKDIR /src
COPY . .
RUN blood pkg fetch && mkdir -p bin && blood build vein.cli.main -o bin/vein && cd example && npm ci && vein build

# Only what a program needs to run: it starts sooner after a pause, and holds less to attack.
FROM gcr.io/distroless/cc-debian13
WORKDIR /app
COPY --from=build /src/example/.vein .vein
COPY --from=build /src/example/public public
COPY --from=build /src/example/fonts fonts
ENV HOST=0.0.0.0 PORT=80
CMD [".vein/server"]
