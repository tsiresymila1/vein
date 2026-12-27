# The example app. Apps from `vein create` get a Dockerfile of their own.
FROM ubuntu:24.04 AS build
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates clang curl git lld nodejs npm
RUN curl -fsSL --retry 5 --retry-all-errors https://github.com/anomalyco/blood/raw/v0.0.24/tools/install/install.sh -o /tmp/install.sh && sh /tmp/install.sh --version 0.0.24
# `generic` runs on any 64-bit processor, not only recent ones.
ENV PATH="/root/.blood/bin:/src/bin:$PATH" BLOOD_CPU=generic
WORKDIR /src
COPY . .
RUN blood pkg fetch && mkdir -p bin && blood build vein.cli.main -o bin/vein && cd example && npm ci && vein build

FROM ubuntu:24.04
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates
WORKDIR /app
COPY --from=build /src/example/.vein .vein
COPY --from=build /src/example/public public
COPY --from=build /src/example/fonts fonts
ENV HOST=0.0.0.0 PORT=80
CMD [".vein/server"]
