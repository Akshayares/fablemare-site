/* Every level is data. Positions are in world units: x from the left edge (the stage is 760 wide), y is height above the floor. */
window.LEVELS = [
  {
    name: 'The First Pour',
    hint: 'Pull back, aim, let go.',
    beans: 5,
    par: 2,            // two stars: this many beans or fewer
    destruction: 0.5,  // three stars: also break this share of the breakable objects
    dallah: { x: 513, y: 235 },   // the point it tips over, on the right edge of its plinth
    objects: [
      { type: 'crate', x: 284, y: 28, size: 56 },
      { type: 'lantern', x: 284, y: 56 },
      { type: 'crate', x: 380, y: 35, size: 70 },
      { type: 'crate', x: 380, y: 105, size: 70 },
      { type: 'crate', x: 380, y: 175, size: 70 },
      { type: 'beam', x: 372, y: 219, w: 118, h: 18 },
      { type: 'pot', x: 398, y: 228 }
    ]
  }
];
