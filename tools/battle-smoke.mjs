import * as m from '/home/ubuntu/dragontales/js/state.js';
import * as b from '/home/ubuntu/dragontales/js/battle.js';

const s = m.newGame();
s.player.level = 5;
s.dragons.push(
  { uid: 'd1', species: 'fire', level: 6, xp: 0, home: null, slot: null },
  { uid: 'd2', species: 'plant', level: 5, xp: 0, home: null, slot: null },
);
console.log('gate', JSON.stringify(b.battleGate(s)));
let wins = 0;
for (let fight = 0; fight < 20; fight += 1) {
  const bt = b.makeBattle(s, ['d1', 'd2']);
  let turns = 0;
  while (!bt.over && turns < 300) { b.useMove(bt, Math.floor(Math.random() * 3)); turns += 1; }
  if (bt.won) wins += 1;
  if (fight === 0) {
    console.log('foes', bt.foes.map((f) => `${f.name} L${f.level} hp${f.hp}`).join(', '));
    console.log('turns', turns, 'won', bt.won);
    console.log('log tail:', bt.log.slice(-4).join(' | '));
    const out = b.settleBattle(s, bt);
    console.log('settle', JSON.stringify(out), 'gold', s.gold, 'gems', s.gems, 'wins', s.battles.wins);
    console.log('double settle', b.settleBattle(s, bt));
  }
}
console.log('wins/20', wins);
console.log('eff fire vs plant', b.effectiveness('fire', ['plant']), '| plant vs fire', b.effectiveness('plant', ['fire']));
