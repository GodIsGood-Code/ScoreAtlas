# The reading service: Audiveris (built from its source, a fixed release) plus the small Node service in reader.mjs.
# Built by compose.yaml; nothing here needs changing for a normal update.

# ---- build Audiveris ----
FROM eclipse-temurin:25-jdk AS audiveris
ARG AUDIVERIS_TAG=5.9.0
RUN apt-get update && apt-get install -y --no-install-recommends git curl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /build
RUN git clone --depth 1 --branch ${AUDIVERIS_TAG} https://github.com/Audiveris/audiveris.git
WORKDIR /build/audiveris
# jai-core isn't used when exporting and its download site is often unreachable
RUN sed -i "s|^\(\s*\)\[group: 'javax.media', name: 'jai-core'|\1// [group: 'javax.media', name: 'jai-core'|" app/build.gradle \
 && ./gradlew --no-daemon -q :app:installDist \
 && mkdir -p /opt/tessdata \
 && curl -fsSL -o /opt/tessdata/eng.traineddata https://raw.githubusercontent.com/tesseract-ocr/tessdata/4.1.0/eng.traineddata \
 && curl -fsSL -o /opt/tessdata/ita.traineddata https://raw.githubusercontent.com/tesseract-ocr/tessdata/4.1.0/ita.traineddata

# ---- run ----
FROM eclipse-temurin:25-jre
RUN apt-get update && apt-get install -y --no-install-recommends poppler-utils fontconfig fonts-dejavu-core && rm -rf /var/lib/apt/lists/*
COPY --from=node:22-bookworm-slim /usr/local/bin/node /usr/local/bin/node
COPY --from=audiveris /build/audiveris/app/build/install/app /opt/audiveris
COPY --from=audiveris /opt/tessdata /opt/tessdata
COPY reader.mjs /srv/reader.mjs
RUN useradd --create-home --uid 10001 reader && mkdir -p /data && chown reader /data
USER reader
ENV TESSDATA_PREFIX=/opt/tessdata \
    JAVA_OPTS="-Xmx3g -Djava.awt.headless=true" \
    AUDIVERIS=/opt/audiveris/bin/Audiveris \
    DATA=/data \
    PORT=8080
EXPOSE 8080
CMD ["node", "/srv/reader.mjs"]
