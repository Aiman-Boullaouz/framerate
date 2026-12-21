# Flash Step (mids)
Beat sheet: visible coil (dash 0) 0-0.07 s, launch streak (dash 0.25) at 0.1, hidden blink travel 0.11 s (unchanged speed), arrive 0.21 in tornado coil (CONTACT.tornado*0.5 -> *0.6), kick out + spin to CONTACT.tornado at HIT_T 0.33, spin follow-through + land + settle to amount 1 at 0.69 (was 0.46, 1.5x). R 1.0 -> 1.2 for the later hit. Reads CONTACT.tornado (pose owned by quick).
KEEP IF hit lands with the leg out (CONTACT.tornado) ±1 frame, no long statue after the spin.
baseline | qa/out/move_code-RRU_view-game_frames-40_label-mids-flash: hit #12 on plain stance (tornado 1), spin in 6 frames (822/708 rad/s pops), stands still #20-35
pass 1 | re-time as above | qa/out/move_code-RRU_view-game_frames-50_label-mids-flash-p1: coil #0-5, streak #6, hidden #7-11, arrive lunge->coil #12-15, kick snaps out #16 (577), hit #19 at tornado 0.505 with the leg extended (#17-19), spin-land #36-41, settle #42-49 | keep | stop
Still: the 577 rad/s single-frame kick-out at #16 comes from the tornado pose's 0.3->0.375 key (quick's).
