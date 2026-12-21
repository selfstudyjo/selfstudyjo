// Renders one offline formula board with the real drawing engine: ?f=<formula id>.
import { FORMULA_LIST, formulaSketch } from '../../src/utils/skills/router';
import { renderScene } from '../../src/components/draw/drawEngine';
const id = new URLSearchParams(location.search).get('f') || 'circle_radius';
const f = FORMULA_LIST.find(x => x.id === id)!;
const sk = formulaSketch(f)!;
const ctx = (document.getElementById('c') as HTMLCanvasElement).getContext('2d')!;
renderScene(ctx, sk.steps.flatMap(s => s.elements), { kind: 'grid', width: 1600, height: 900, colour: '#ffffff' }, new Map());
document.title = 'ready';
