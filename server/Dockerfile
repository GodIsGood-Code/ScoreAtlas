# The reading service: Audiveris (built from its source, a fixed release) plus the small Node service in reader.mjs.
# Built by compose.yaml; nothing here needs changing for a normal update.

# ---- build Audiveris ----
FROM eclipse-temurin:25-jdk AS audiveris
ARG AUDIVERIS_TAG=5.9.0
RUN apt-get update && apt-get install -y --no-install-recommends git curl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /build
RUN git clone --depth 1 --branch ${AUDIVERIS_TAG} https://github.com/Audiveris/audiveris.git
WORKDIR /build/audiveris
# jai-core isn't used when exporting and its download site is often unreachable.
# A one-line fix to Audiveris 5.9.0 (still in its main branch): a tempo marking whose "=" sign begins the line made
# MetronomeInter look at the word before the first one and crash, which stopped the whole PDF from being exported
# (a choir piece, "Count on Me", read by the owner in 0.6.0.2). With the fix the marking is just skipped.
RUN perl -0pi -e 's/if \(ctx\.charIndex == -1\) \{(\s*\/\/ Note not found, let)/if (ctx.charIndex == -1 \&\& equalIndex > 0) {$1/' app/src/main/java/org/audiveris/omr/sig/inter/MetronomeInter.java \
 && grep -q "equalIndex > 0" app/src/main/java/org/audiveris/omr/sig/inter/MetronomeInter.java
# ScoreAtlas's own fixes to Audiveris 5.9.0 (audiveris-patches/, each file says what it fixes; measured on real
# scans before they were added): octave lines, crashes that stopped a page, the other pages exported when one fails,
# beam thickness on scans.
COPY audiveris-patches/ /build/patches/
RUN for p in /build/patches/*.patch; do git apply "$p" || exit 1; done
RUN sed -i "s|^\(\s*\)\[group: 'javax.media', name: 'jai-core'|\1// [group: 'javax.media', name: 'jai-core'|" app/build.gradle \
 && ./gradlew --no-daemon -q :app:installDist \
 && mkdir -p /opt/tessdata \
 && curl -fsSL -o /opt/tessdata/eng.traineddata https://raw.githubusercontent.com/tesseract-ocr/tessdata/4.1.0/eng.traineddata \
 && curl -fsSL -o /opt/tessdata/ita.traineddata https://raw.githubusercontent.com/tesseract-ocr/tessdata/4.1.0/ita.traineddata

# ---- run ----
FROM eclipse-temurin:25-jre
# poppler: page counts; tesseract: the bar numbers printed on the pianist's pages (POST /v1/numbers)
RUN apt-get update && apt-get install -y --no-install-recommends poppler-utils fontconfig fonts-dejavu-core tesseract-ocr && rm -rf /var/lib/apt/lists/*
COPY --from=node:22-bookworm-slim /usr/local/bin/node /usr/local/bin/node
COPY --from=audiveris /build/audiveris/app/build/install/app /opt/audiveris
COPY --from=audiveris /opt/tessdata /opt/tessdata
COPY reader.mjs clean.mjs layout.js /srv/
RUN useradd --create-home --uid 10001 reader && mkdir -p /data && chown reader /data
USER reader
ENV TESSDATA_PREFIX=/opt/tessdata \
    JAVA_OPTS="-Xmx3g -Djava.awt.headless=true" \
    AUDIVERIS=/opt/audiveris/bin/Audiveris \
    DATA=/data \
    PORT=8080
EXPOSE 8080
CMD ["node", "/srv/reader.mjs"]
