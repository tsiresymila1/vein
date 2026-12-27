# Build from the repository's root: docker build -f demo/Dockerfile .
FROM ubuntu:24.04 AS build
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates clang curl git lld
RUN curl -fsSL --retry 5 --retry-all-errors https://github.com/anomalyco/blood/raw/v0.0.24/tools/install/install.sh -o /tmp/install.sh && sh /tmp/install.sh --version 0.0.24
ENV PATH="/root/.blood/bin:/src/bin:$PATH" BLOOD_CPU=generic
WORKDIR /src
COPY . .
RUN blood pkg fetch && mkdir -p bin && blood build vein.cli.main -o bin/vein
RUN mkdir -p demo/vein demo/auth && cp vein/* demo/vein/ && cp auth/* demo/auth/ && cd demo && blood pkg fetch && cd web && vein build

# Only what a program needs to run: it starts sooner after a pause, and holds less to attack.
FROM gcr.io/distroless/cc-debian13
WORKDIR /app
COPY --from=build /src/demo/web/.vein .vein
COPY --from=build /src/demo/web/public public
COPY --from=build /src/demo/web/fonts fonts
ENV HOST=0.0.0.0 PORT=80 WORKERS=auto
CMD [".vein/server"]
