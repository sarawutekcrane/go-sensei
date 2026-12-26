/**
 * Plays opponents against each other with the real KataGo WebAssembly build and prints the results.
 *   node scripts/calibrate.ts <black> <white> <games> [size] [rules]
 * An opponent is a KataGo level (k1..k5) or a light-engine level (l1..l5). Colours swap every game.
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { LIGHT_PLAYOUTS, LightSearch, deadFromOwnership, planFor, positionQuery, selectMove, type KataGoQuery, type KataGoReply, type Level } from '../packages/ai/src/index.ts';
import { newGame, pass, play, score, type BoardSize, type GameState, type RuleSet } from '../packages/rules/src/index.ts';

const require = createRequire(import.meta.url);
const dir = dirname(require.resolve('xiaokuihua-engine-go/katago.js'));
const engine = await require(`${dir}/katago.js`)({ locateFile: (f: string) => `${dir}/${f}` });
engine.FS.writeFile('/net.bin.gz', readFileSync(`${dir}/go-net.data`));
if (!engine.ccall('kg_init', 'number', ['string'], ['/net.bin.gz'])) throw new Error('KataGo failed to start');
const ask = (q: KataGoQuery): KataGoReply => {
  const r = JSON.parse(engine.ccall('kg_query', 'string', ['string'], [JSON.stringify(q)])) as KataGoReply;
  if (r.error) throw new Error(r.error);
  return r;
};

function choose(g: GameState, who: string) {
  const level = Number(who[1]) as Level;
  if (who[0] === 'l') {
    const s = new LightSearch(g);
    s.run(LIGHT_PLAYOUTS[level]);
    return s.best();
  }
  const { visits, wideRootNoise, rootPolicyTemperature } = planFor(level, 'balanced');
  return selectMove(g, ask({ ...positionQuery(g.config, g.actions), visits, wideRootNoise, rootPolicyTemperature }), planFor(level, 'balanced'));
}

const [a = 'k2', b = 'k1', games = '4', size = '9', rules = 'chinese'] = process.argv.slice(2);
let wins = 0;
for (let n = 0; n < Number(games); n++) {
  const [black, white] = n % 2 ? [b, a] : [a, b];
  let g = newGame({ size: Number(size) as BoardSize, rules: rules as RuleSet, komi: 6.5, handicap: 0 });
  const t = Date.now();
  while (g.phase === 'play' && g.actions.length < g.board.length * 2) {
    const m = choose(g, g.toPlay === 'B' ? black : white);
    g = m === 'pass' ? pass(g) : play(g, m.x, m.y); // Throws if any engine move is illegal.
  }
  const own = ask({ ...positionQuery(g.config, [...g.actions, { type: 'resume' }]), visits: 16, ownership: true }).ownership!;
  const s = score(g, { dead: deadFromOwnership(g, own), seki: [] });
  const winner = s.winner === 'B' ? black : white;
  if (winner === a) wins++;
  console.log(`${size}x${size} ${rules} B=${black} W=${white}: ${winner} +${s.margin}, ${g.actions.length} moves${g.phase === 'play' ? ' (move limit)' : ''}, ${Math.round((Date.now() - t) / g.actions.length)} ms/move`);
}
console.log(`${a} beat ${b} in ${wins} of ${games}`);
