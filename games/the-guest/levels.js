/* Every level is data. Positions are in world units: x from the left edge (the stage is 760 wide), y is height above the floor.
   par: two stars for this many beans or fewer. destruction: three stars for also breaking this share of the objects.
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
    dallah: { x: 513, y: 235 },
    coins: [[215, 250], [262, 290], [310, 315]],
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
    beans: 5, par: 2, destruction: 0.7,
    gift: { fire: 2 },
    dallah: { x: 513, y: 235 },
    coins: [[180, 196], [218, 218], [256, 232]],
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
    beans: 5, par: 2, destruction: 0.7,
    gift: { bomb: 2 },
    dallah: { x: 513, y: 235 },
    coins: [[205, 285], [262, 330], [320, 346]],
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
    hint: 'Break the lantern near the shelf.',
    beans: 6, par: 3, destruction: 0.6,
    gift: { fire: 2 },
    dallah: { x: 513, y: 235 },
    coins: [[196, 330], [226, 392], [262, 446]],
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
  }
];
