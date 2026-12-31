# Build with the repository root as context. Blood 0.0.28 targets linux/amd64.
FROM debian:trixie-slim AS toolchain
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates curl git clang lld build-essential libssl-dev \
    && rm -rf /var/lib/apt/lists/*
RUN curl -fsSL --retry 3 -o /tmp/blood.tgz \
    https://github.com/anomalyco/blood/releases/download/v0.0.28/blood-0.0.28-linux-x86_64.tar.gz \
    && echo '6722f48ec0407017595c0539682077132385607710f1657e3766884a6483365b  /tmp/blood.tgz' | sha256sum -c - \
    && mkdir /opt/blood && tar -C /opt/blood -xzf /tmp/blood.tgz && rm /tmp/blood.tgz
ENV PATH=/opt/blood:$PATH
WORKDIR /src
COPY workspace.blood package.lock ./
COPY native/package.blood native/openssl.c native/resolver.c ./native/
RUN blood --version && blood pkg fetch

FROM toolchain AS wasm
WORKDIR /src/wasm
COPY wasm/package.blood wasm/*.blood wasm/*.js wasm/index.html wasm/favicon.svg wasm/styles.css wasm/build.sh ./
RUN ./build.sh && test -s dist/obol.wasm && test -s dist/index.html

FROM toolchain AS build
WORKDIR /src
COPY native/*.blood ./native/
RUN blood check --all-errors && blood lint && blood build obol.main --release -o /src/obol

FROM build AS tests
RUN rm -rf /root/.cache/blood/v1/ws && blood test --release

FROM debian:trixie-slim AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates tini libssl3t64 \
    && rm -rf /var/lib/apt/lists/* \
    && install -d -o 10001 -g 10001 -m 0750 /data \
    && install -d -o root -g 10001 -m 0750 /run/secrets
COPY --from=build /src/obol /usr/local/bin/obol
COPY --from=wasm /src/wasm/dist /app/web
ENV OBOL_DB_PATH=/data/obol.db \
    OBOL_HOST=0.0.0.0 \
    OBOL_PORT=8080 \
    OBOL_STATIC_DIR=/app/web \
    OBOL_SYNC_INTERVAL_HOURS=12
USER 10001:10001
WORKDIR /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 CMD ["/usr/local/bin/obol", "healthcheck"]
ENTRYPOINT ["/usr/bin/tini", "--", "/usr/local/bin/obol"]
CMD ["serve"]
