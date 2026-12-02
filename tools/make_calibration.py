"""The calibration exercise (Calibrate to my piano): a slow chromatic scale, every key from E2 to C6, one note a beat at
quarter = 60 (each held its whole beat), bass clef below middle C and treble from it, then four chords held with the pedal.
Writes samples/calibration.musicxml and, with Verovio, samples/calibration-pages/page1.svg (tools/make_calibration_pdf.cjs
lays it out as samples/calibration.pdf).   python3 tools/make_calibration.py"""
import os
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STEPS = [("C", 0), ("C", 1), ("D", 0), ("E", -1), ("E", 0), ("F", 0), ("F", 1), ("G", 0), ("A", -1), ("A", 0), ("B", -1), ("B", 0)]
def pitch(m):
    step, alter = STEPS[m % 12]
    return f"<pitch><step>{step}</step>{f'<alter>{alter}</alter>' if alter else ''}<octave>{m // 12 - 1}</octave></pitch>" + (f"<accidental>{'sharp' if alter > 0 else 'flat'}</accidental>" if alter else "")
def note(m, dur, typ, staff, chord=False, rest=False):
    if rest: return f"<note><rest/><duration>{dur}</duration><voice>{staff}</voice><type>{typ}</type><staff>{staff}</staff></note>"
    return f"<note>{'<chord/>' if chord else ''}{pitch(m)}<duration>{dur}</duration><voice>{staff}</voice><type>{typ}</type><staff>{staff}</staff></note>"
scale = list(range(40, 85))  # E2 .. C6
measures = []
for i in range(0, len(scale), 4):
    group = scale[i:i + 4]
    while len(group) < 4: group.append(None)
    up, down = [], []
    for m in group:
        if m is None: up.append(note(0, 1, "quarter", 1, rest=True)); down.append(note(0, 1, "quarter", 2, rest=True))
        elif m >= 60: up.append(note(m, 1, "quarter", 1)); down.append(note(0, 1, "quarter", 2, rest=True))
        else: up.append(note(0, 1, "quarter", 1, rest=True)); down.append(note(m, 1, "quarter", 2))
    measures.append("".join(up) + "<backup><duration>4</duration></backup>" + "".join(down))
# chords with the pedal: C major, F major, G7, C major (both hands)
chords = [([60, 64, 67, 72], [36, 48]), ([60, 65, 69, 72], [41, 53]), ([59, 62, 65, 67], [43, 55]), ([60, 64, 67, 72], [36, 48])]
for k, (rh, lh) in enumerate(chords):
    ped = '<direction placement="below"><direction-type><pedal type="start" line="no"/></direction-type><staff>2</staff></direction>'
    rel = '<direction placement="below"><direction-type><pedal type="stop" line="no"/></direction-type><staff>2</staff></direction>'
    up = "".join(note(m, 4, "whole", 1, chord=j > 0) for j, m in enumerate(rh))
    down = "".join(note(m, 4, "whole", 2, chord=j > 0) for j, m in enumerate(lh))
    measures.append(ped + up + "<backup><duration>4</duration></backup>" + down + rel)
body = []
for n, content in enumerate(measures, 1):
    attrs = ""
    if n == 1:
        attrs = ('<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves>'
                 '<clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'
                 '<direction placement="above"><direction-type><words font-style="italic">Slowly, every key, each note held</words></direction-type><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>60</per-minute></metronome></direction-type><sound tempo="60"/></direction>')
    if n == 13:
        attrs += '<direction placement="above"><direction-type><words font-style="italic">Chords, with the pedal, as you usually play</words></direction-type></direction>'
    body.append(f'<measure number="{n}">{attrs}{content}</measure>')
xml = ('<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">'
       '<score-partwise version="4.0"><movement-title>Calibrating ScoreAtlas to your piano</movement-title><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list>'
       f'<part id="P1">{"".join(body)}</part></score-partwise>')
os.makedirs(os.path.join(root, "samples", "calibration-pages"), exist_ok=True)
open(os.path.join(root, "samples", "calibration.musicxml"), "w").write(xml)
import verovio
tk = verovio.toolkit()
tk.setOptions({"pageWidth": 2100, "pageHeight": 2970, "scale": 45, "adjustPageHeight": True, "header": "none", "footer": "none", "breaks": "auto", "spacingSystem": 14})
tk.loadData(xml)
print("pages", tk.getPageCount())
for p in range(1, tk.getPageCount() + 1):
    open(os.path.join(root, "samples", "calibration-pages", f"page{p}.svg"), "w").write(tk.renderToSVG(p))
