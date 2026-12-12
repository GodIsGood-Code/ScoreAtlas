Audiveris patches being measured (not used by the server yet). Once they pass the reading benchmark and the owner's
recordings, they move to ../audiveris-patches (applied in order by the Dockerfile) with their defaults switched on:
minStrongHeadGrade 0.4 (08), minClefOverHeads 0.7 (09), rescueTimes true (10), inferMissing true (11: a staff whose
opening clef isn't recognized gets one from the other staff of its piano pair, else from the same staff in the line above;
before, it fell back to treble and a bass staff was read a tenth off).
