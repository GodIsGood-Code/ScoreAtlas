#!/usr/bin/env bash
# A stand-in for Audiveris in tests: "reads" any PDF into tests/fixtures/aba_dc.mxl after a moment.
# Called like Audiveris: -batch -export -output DIR file.pdf. FAKE_FAIL=1 reads nothing; FAKE_SLOW=seconds per page, FAKE_PARTIAL=1 page 2 breaks down.
out=""; while [ $# -gt 1 ]; do [ "$1" = "-output" ] && out="$2"; shift; done
pdf="$1"
for p in 1 2; do echo "INFO [x#$p] SheetStub | Loaded image #$p 2550x3299 from $pdf"; sleep "${FAKE_SLOW:-0.3}"; done
case "$pdf" in *clean.pdf) [ "${FAKE_FAIL_CLEAN:-0}" = 1 ] && { echo "WARN  [x#1] nothing here"; exit 1; } ;; esac
[ "${FAKE_FAIL:-0}" = 1 ] && { echo "WARN  [x#2] SheetStub 1412 | Error in performing [LOAD, BINARY] java.lang.IndexOutOfBoundsException"; exit 1; }
# FAKE_PARTIAL=1: page 2 breaks down and the others are exported (our patched Audiveris)
[ "${FAKE_PARTIAL:-0}" = 1 ] && { echo "WARN  [x#2] SheetStub 1412 | Error in performing [LOAD, BINARY] java.lang.NullPointerException"; echo "WARN  [x] Book 608  | Transcription failed on some sheets, exporting the 1 sheets done: [#1]"; }
mkdir -p "$out" && cp "$(dirname "$0")/fixtures/aba_dc.mxl" "$out/$(basename "${pdf%.pdf}").mxl"
