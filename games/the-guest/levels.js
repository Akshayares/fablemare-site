/* Every level is data. Positions are in world units: x from the left edge (the stage is 760 wide), y is height above the floor.
   par: two stars for this many beans or fewer. destruction: three stars for also breaking this share of the objects.
   far: how much further away the target stands. objects, coins and dallah move with it; way holds pieces along the road, in plain positions.
   out: played outside in the yard. arc: coins along the path of one good shot (at = share of the way).
   steps: where the guest sits, one distance after another. closer: he moves to the next one after every miss. cups: he moves after every full cup.
   gift: power beans that come free with the level. dallah: the point it tips over, on the right edge of its plinth. */
window.LEVELS = [
  {
    name: 'The First Pour',
    hint: 'Pull the bean back, aim, let go.',
    beans: 5, par: 2, destruction: 0.5,
    dallah: { x: 513, y: 235 },
    coins: [[190, 262], [255, 330], [330, 362]],
    objects: [
      { type: 'crate', x: 284, y: 28, size: 56 },
      { type: 'lantern', x: 284, y: 56 },
      { type: 'crate', x: 380, y: 35, size: 70 },
      { type: 'crate', x: 380, y: 105, size: 70 },
      { type: 'crate', x: 380, y: 175, size: 70 },
      { type: 'beam', x: 372, y: 219, w: 118, h: 18 },
      { type: 'crate', x: 396, y: 253, size: 50 },
      { type: 'pot', x: 396, y: 278 }
    ]
  },
  {
    name: 'The Wooden Stack',
    hint: 'Knock the tower into the pot.',
    beans: 5, par: 2, destruction: 0.5,
    gift: { swift: 1 },
    dallah: { x: 513, y: 235 },
    out: true, far: 260,
    arc: { deg: 40, power: 0.76, at: [0.3, 0.42, 0.54] },
    objects: [
      { type: 'canopy', x: 480, y: 396, w: 210, h: 20 },
      { type: 'crate', x: 290, y: 28, size: 56 },
      { type: 'lantern', x: 290, y: 56 },
      { type: 'crate', x: 388, y: 31, size: 62 },
      { type: 'crate', x: 388, y: 93, size: 62 },
      { type: 'crate', x: 388, y: 155, size: 62 },
      { type: 'crate', x: 388, y: 217, size: 62 },
      { type: 'crate', x: 388, y: 279, size: 62 },
      { type: 'pot', x: 388, y: 310 }
    ]
  },
  {
    name: 'The Oil and the Flame',
    hint: 'Tap the fire bean. Burn the gate.',
    beans: 5, par: 2, destruction: 0.6,
    gift: { fire: 2 },
    dallah: { x: 513, y: 235 },
    out: true, far: 420,
    arc: { deg: 38, power: 0.78, at: [0.3, 0.42, 0.54] },
    way: [
      { type: 'crate', x: 400, y: 30, size: 60 },
      { type: 'pot', x: 400, y: 60 }
    ],
    objects: [
      { type: 'canopy', x: 456, y: 384, w: 250, h: 20 },
      { type: 'gate', x: 345, y: 165, w: 100, h: 330 },
      { type: 'jar', x: 445, y: 235 },
      { type: 'crate', x: 246, y: 30, size: 60 },
      { type: 'jar', x: 246, y: 60 }
    ]
  },
  {
    name: 'The Stone Wall',
    hint: 'Tap the bomb bean. Break the stone.',
    beans: 5, par: 2, destruction: 0.5,
    gift: { bomb: 2 },
    dallah: { x: 513, y: 235 },
    out: true, far: 560,
    arc: { deg: 42, power: 0.8, at: [0.3, 0.45, 0.6] },
    way: [
      { type: 'crate', x: 380, y: 32, size: 64 },
      { type: 'crate', x: 380, y: 96, size: 64 },
      { type: 'jar', x: 380, y: 128 },
      { type: 'crate', x: 560, y: 28, size: 56 },
      { type: 'pot', x: 560, y: 56 }
    ],
    objects: [
      { type: 'canopy', x: 480, y: 412, w: 230, h: 20 },
      { type: 'stone', x: 388, y: 36, size: 72 },
      { type: 'stone', x: 388, y: 108, size: 72 },
      { type: 'stone', x: 388, y: 180, size: 72 },
      { type: 'stone', x: 388, y: 252, size: 72 },
      { type: 'stone', x: 388, y: 324, size: 72 },
      { type: 'crate', x: 285, y: 32, size: 64 },
      { type: 'pot', x: 272, y: 64 },
      { type: 'jar', x: 445, y: 235 }
    ]
  },
  {
    name: 'The Falling Shelf',
    hint: 'Far away. Send fire to the oil.',
    beans: 6, par: 3, destruction: 0.5,
    gift: { fire: 2 },
    dallah: { x: 513, y: 235 },
    out: true, far: 640,
    arc: { deg: 48, power: 0.84, at: [0.3, 0.45, 0.6] },
    way: [
      { type: 'crate', x: 520, y: 32, size: 64 },
      { type: 'jar', x: 520, y: 64 }
    ],
    objects: [
      { type: 'stone', x: 374, y: 36, size: 72 },
      { type: 'stone', x: 374, y: 108, size: 72 },
      { type: 'stone', x: 374, y: 180, size: 72 },
      { type: 'stone', x: 374, y: 252, size: 72 },
      { type: 'jar', x: 374, y: 288 },
      { type: 'shelf', x: 446, y: 392, w: 130, rope: 190 },
      { type: 'jar', x: 418, y: 402 },
      { type: 'jar', x: 472, y: 402 },
      { type: 'crate', x: 262, y: 32, size: 64 },
      { type: 'jar', x: 262, y: 64 },
      { type: 'lantern', x: 350, y: 420, hang: 130 }
    ]
  },
  {
    name: 'The Oil Road',
    hint: 'Light the first jar. Watch it run.',
    beans: 5, par: 2, destruction: 0.7,
    gift: { fire: 2 },
    dallah: { x: 513, y: 235 },
    out: true, far: 760,
    arc: { deg: 22, power: 0.62, at: [0.12, 0.2, 0.28] },
    way: [
      { type: 'crate', x: 470, y: 28, size: 56 },
      { type: 'jar', x: 470, y: 56 },
      { type: 'jar', x: 600, y: 0 },
      { type: 'jar', x: 712, y: 0 },
      { type: 'jar', x: 824, y: 0 },
      { type: 'jar', x: 936, y: 0 },
      { type: 'jar', x: 1048, y: 0 }
    ],
    objects: [
      { type: 'canopy', x: 470, y: 392, w: 250, h: 20 },
      { type: 'gate', x: 372, y: 165, w: 100, h: 330 },
      { type: 'jar', x: 446, y: 235 }
    ]
  },
  {
    name: 'The Watchtower',
    hint: 'Blow up the foot of the tower.',
    beans: 5, par: 2, destruction: 0.6,
    gift: { bomb: 2, fire: 1 },
    dallah: { x: 513, y: 235 },
    out: true, far: 860,
    arc: { deg: 45, power: 0.8, at: [0.3, 0.45, 0.6] },
    way: [
      { type: 'stone', x: 620, y: 36, size: 72 },
      { type: 'stone', x: 620, y: 108, size: 72 },
      { type: 'jar', x: 620, y: 144 },
      { type: 'crate', x: 860, y: 32, size: 64 },
      { type: 'pot', x: 860, y: 64 }
    ],
    objects: [
      { type: 'crate', x: 290, y: 32, size: 64 },
      { type: 'crate', x: 384, y: 32, size: 64 },
      { type: 'jar', x: 337, y: 0 },
      { type: 'beam', x: 337, y: 73, w: 170, h: 18 },
      { type: 'crate', x: 290, y: 114, size: 64 },
      { type: 'crate', x: 384, y: 114, size: 64 },
      { type: 'jar', x: 337, y: 82 },
      { type: 'beam', x: 337, y: 155, w: 170, h: 18 },
      { type: 'crate', x: 290, y: 196, size: 64 },
      { type: 'crate', x: 384, y: 196, size: 64 },
      { type: 'pot', x: 337, y: 164 },
      { type: 'beam', x: 337, y: 237, w: 170, h: 18 },
      { type: 'crate', x: 384, y: 278, size: 64 },
      { type: 'crate', x: 290, y: 278, size: 64 },
      { type: 'pot', x: 384, y: 310 }
    ]
  },
  {
    name: 'The Last Lantern',
    hint: 'Hit the hanging lantern above the oil.',
    beans: 6, par: 3, destruction: 0.6,
    gift: { fire: 1, bomb: 2 },
    dallah: { x: 513, y: 235 },
    out: true, far: 960,
    arc: { deg: 40, power: 0.7, at: [0.15, 0.25, 0.35] },
    way: [
      { type: 'jar', x: 560, y: 0 },
      { type: 'lantern', x: 610, y: 84, hang: 170 },
      { type: 'jar', x: 680, y: 0 },
      { type: 'crate', x: 800, y: 32, size: 64 },
      { type: 'jar', x: 800, y: 64 },
      { type: 'crate', x: 930, y: 32, size: 64 },
      { type: 'jar', x: 930, y: 64 },
      { type: 'jar', x: 1050, y: 0 },
      { type: 'jar', x: 1170, y: 0 }
    ],
    objects: [
      { type: 'gate', x: 300, y: 130, w: 80, h: 260 },
      { type: 'stone', x: 380, y: 36, size: 72 },
      { type: 'stone', x: 380, y: 108, size: 72 },
      { type: 'stone', x: 380, y: 180, size: 72 },
      { type: 'jar', x: 380, y: 216 },
      { type: 'shelf', x: 446, y: 400, w: 130, rope: 190 },
      { type: 'jar', x: 418, y: 410 },
      { type: 'jar', x: 472, y: 410 }
    ]
  },
  {
    name: 'The Silent Guest',
    hint: 'Every miss brings him closer.',
    beans: 5, par: 2, destruction: 0.25,
    gift: { swift: 1, fire: 1, bomb: 1 },
    dallah: { x: 513, y: 235 },
    out: true, far: 1000, steps: [1000, 600, 200], closer: true,
    arc: { deg: 40, power: 0.78, at: [0.2, 0.35, 0.5] },
    objects: [],
    way: [
      { type: 'crate', x: 590, y: 31, size: 62 },
      { type: 'crate', x: 590, y: 93, size: 62 },
      { type: 'crate', x: 590, y: 155, size: 62 },
      { type: 'crate', x: 590, y: 217, size: 62 },
      { type: 'pot', x: 590, y: 248 },
      { type: 'crate', x: 420, y: 28, size: 56 },
      { type: 'jar', x: 420, y: 56 },
      { type: 'gate', x: 1002, y: 165, w: 80, h: 330 },
      { type: 'shelf', x: 1200, y: 440, w: 130, rope: 170 },
      { type: 'jar', x: 1172, y: 450 },
      { type: 'jar', x: 1226, y: 450 },
      { type: 'stone', x: 1395, y: 36, size: 72 },
      { type: 'stone', x: 1395, y: 108, size: 72 },
      { type: 'stone', x: 1395, y: 180, size: 72 },
      { type: 'stone', x: 1395, y: 252, size: 72 },
      { type: 'jar', x: 1395, y: 288 }
    ]
  },
  {
    name: 'Keep Pouring',
    hint: 'Three cups tonight. Fill the first.',
    beans: 9, par: 5, destruction: 0.4,
    gift: { swift: 1, fire: 2, bomb: 2 },
    dallah: { x: 513, y: 235 },
    out: true, far: 1140, steps: [300, 720, 1140], cups: 3,
    arc: { deg: 42, power: 0.8, at: [0.35, 0.5, 0.62] },
    objects: [],
    way: [
      { type: 'crate', x: 690, y: 31, size: 62 },
      { type: 'crate', x: 690, y: 93, size: 62 },
      { type: 'crate', x: 690, y: 155, size: 62 },
      { type: 'crate', x: 690, y: 217, size: 62 },
      { type: 'pot', x: 690, y: 248 },
      { type: 'crate', x: 540, y: 28, size: 56 },
      { type: 'lantern', x: 540, y: 56 },
      { type: 'gate', x: 1095, y: 165, w: 80, h: 330 },
      { type: 'shelf', x: 1300, y: 440, w: 130, rope: 170 },
      { type: 'jar', x: 1272, y: 450 },
      { type: 'jar', x: 1326, y: 450 },
      { type: 'stone', x: 1512, y: 36, size: 72 },
      { type: 'stone', x: 1512, y: 108, size: 72 },
      { type: 'stone', x: 1512, y: 180, size: 72 },
      { type: 'stone', x: 1512, y: 252, size: 72 },
      { type: 'jar', x: 1512, y: 288 }
    ]
  }
];
