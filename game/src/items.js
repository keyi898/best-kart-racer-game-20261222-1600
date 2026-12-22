// items.js — the Ember Cove item set. Crates hand out comebacks: leaders get
// defence, tail-enders get the big boosts. All names and art are our own.

export const ITEMS = {
  pepper:  { label: 'Turbo Pepper',  icon: '🌶', color: '#ff5a3c', blurb: 'A fiery burst of speed' },
  triple:  { label: 'Pepper Trio',   icon: '🌶🌶', color: '#d93b3b', blurb: 'Three fiery bursts' },
  shield:  { label: 'Bubble Shield', icon: '🫧', color: '#37e0c8', blurb: 'Blocks one hit' },
  coconut: { label: 'Coconut',       icon: '🥥', color: '#a9743f', blurb: 'Hurls ahead — spins a rival' },
  slick:   { label: 'Seaweed Slick', icon: '🌿', color: '#27b463', blurb: 'Dropped behind you' },
  star:    { label: 'Comet Star',    icon: '⭐', color: '#ffd23c', blurb: 'Briefly unstoppable' },
};

// Weighted draw by race position (1 = leading). Comeback-friendly by design.
export function drawItem(position, fieldSize, rand = Math.random) {
  const backness = fieldSize <= 1 ? 0 : (position - 1) / (fieldSize - 1); // 0 leader → 1 last
  const table = [
    ['slick',   26 - backness * 18],
    ['coconut', 24],
    ['shield',  22 - backness * 8],
    ['pepper',  14 + backness * 22],
    ['triple',  4 + backness * 16],
    ['star',    1 + backness * 11],
  ];
  let total = 0; for (const [, w] of table) total += Math.max(0.5, w);
  let roll = rand() * total;
  for (const [id, w] of table) { roll -= Math.max(0.5, w); if (roll <= 0) return id; }
  return 'pepper';
}

export const BOOST_TIME = { pepper: 1.15, triple: 1.0, star: 2.6, pad: 0.85, drift1: 0.55, drift2: 1.05 };
