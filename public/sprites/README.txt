8-Directional (8-POV) Sprite Sheet Drop-In Guide
=================================================

Drop external PNG sprite sheets using this directory convention to override
the built-in 32-bit procedural 8-POV atlases automatically on load:

  public/sprites/{character}/{motion}.png

Characters:
  warrior -> Vaelen (Warrior)         [64x64 per frame -> 256x512 PNG]
  mage    -> Lyra (Frost Mage)        [64x64 per frame -> 256x512 PNG]
  archer  -> Rowan (Venom Archer)     [64x64 per frame -> 256x512 PNG]
  goblin  -> Goblin Raider            [64x64 per frame -> 256x512 PNG]
  boss    -> Aurelian (Minotaur Boss) [128x128 per frame -> 512x1024 PNG]

Motions (1 atlas per motion, 4 columns x 8 rows):
  idle.png    -> 8 POVs x 4 frames
  walk.png    -> 8 POVs x 4 frames
  attack.png  -> 8 POVs x 4 frames
  hurt.png    -> 8 POVs x 4 frames (hurt recoil / BREAK! stagger / skill)

8-POV Row Mapping (top to bottom):
  Row 0: S   (Front / Facing Down)
  Row 1: SW  (Front-Left)
  Row 2: W   (Left)
  Row 3: NW  (Back-Left)
  Row 4: N   (Back / Facing Up)
  Row 5: NE  (Back-Right)
  Row 6: E   (Right)
  Row 7: SE  (Front-Right)

Auto Chroma-Keying:
  Solid #FF00FF magenta or the top-left pixel background color is automatically
  stripped to alpha = 0 on load. Transparent PNGs are preserved cleanly.
