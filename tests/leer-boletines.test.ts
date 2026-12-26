import assert from 'node:assert/strict';
import test from 'node:test';
import { compare, describeShelter, findPublished, readBulletin, type Piece, type Published } from '../src/lib/bulletin.ts';

const at = (y: number, ...parts: [x: number, text: string][]): Piece[] => parts.map(([x, text]) => ({ x, y, width: text.length * 4, text }));
const row = (y: number, n: number, place: string, name: string, end: string) =>
  at(y, [20, String(n)], [40, place], [260, 'Albergue temporal'], [360, name], [560, '2026-12-24'], [640, end]);
const published = (id: string, title: string, province: string, city: string, operational_status = 'habilitada'): Published =>
  ({ id, title, province, city, operational_status, address_or_ref: null });

const page = [
  ...at(20, [20, 'Se han activado 2 alojamientos temporales']),
  ...at(40, [20, 'Alojamientos temporales abiertos']),
  ...row(60, 1, 'Manabí Chone Convento', 'Escuela Aurora', '5 21'),
  ...row(90, 2, 'Los Ríos Vinces Antonio Sotomayor', 'Unidad Educativa', '3 9'),
  ...at(97, [360, 'Horizonte']),
  ...at(130, [20, 'Alojamientos temporales cerrados']),
  ...row(150, 1, 'Guayas Balzar Balzar', 'Refugio Lucero', '2026-12-26'),
];

test('lee cada albergue con su lugar, su estado y sus personas', () => {
  const { shelters, announced } = readBulletin([page]);
  assert.equal(announced, 2);
  assert.deepEqual(shelters.map((s) => [s.province, s.canton, s.parish, s.name, s.status, s.families, s.people]), [
    ['Manabí', 'Chone', 'Convento', 'Escuela Aurora', 'abierto', 5, 21],
    ['Los Ríos', 'Vinces', 'Antonio Sotomayor', 'Unidad Educativa Horizonte', 'abierto', 3, 9],
    ['Guayas', 'Balzar', 'Balzar', 'Refugio Lucero', 'cerrado', null, null],
  ]);
  assert.deepEqual([shelters[0].page, shelters[0].row, shelters[0].opened], [1, 1, '2026-12-24']);
});

test('une las palabras que el PDF parte en trozos', () => {
  const split = row(60, 1, 'Manabí Chone Convento', 'Escuela Aur', '5 21');
  split.push({ x: 360 + 'Escuela Aur'.length * 4, y: 60, width: 12, text: 'ora' });
  const { shelters } = readBulletin([[...at(40, [20, 'Alojamientos temporales abiertos']), ...split]]);
  assert.equal(shelters[0].name, 'Escuela Aurora');
});

test('un PDF sin esa tabla no inventa nada', () => {
  assert.deepEqual(readBulletin([at(40, [20, 'Boletín del clima'], [200, '2026-12-24'])]), { shelters: [], announced: null });
  assert.deepEqual(readBulletin([]), { shelters: [], announced: null });
});

test('separa los que faltan, los que cerraron y los que ya están', () => {
  const { shelters } = readBulletin([page]);
  const result = compare(shelters, [
    published('1', 'Albergue en la Escuela Aurora (Convento)', 'Manabí', 'Chone'),
    published('2', 'Refugio Lucero (Balzar)', 'Guayas', 'Balzar'),
  ]);
  assert.equal(result.same, 1);
  assert.deepEqual(result.missing.map((s) => s.name), ['Unidad Educativa Horizonte']);
  assert.deepEqual(result.closed.map((c) => c.item.id), ['2']);
});

test('un albergue ya cerrado en la web no se repite, y el que reabre no sale como cerrado', () => {
  const { shelters } = readBulletin([page]);
  assert.equal(compare(shelters, [published('2', 'Refugio Lucero (Balzar)', 'Guayas', 'Balzar', 'cerrado_temporal')]).closed.length, 0);
  const reopened = { ...shelters[2], status: 'abierto' as const };
  assert.equal(compare([...shelters, reopened], [published('2', 'Refugio Lucero (Balzar)', 'Guayas', 'Balzar')]).closed.length, 0);
});

test('el mismo nombre en otra provincia es otro lugar', () => {
  const [shelter] = readBulletin([page]).shelters;
  assert.equal(findPublished(shelter, [published('1', 'Escuela Aurora', 'Guayas', 'Balzar')]), null);
});

test('el texto para revisar dice qué viene del boletín', () => {
  const [shelter] = readBulletin([page]).shelters;
  assert.equal(describeShelter(shelter), 'Albergue: Escuela Aurora\nAbierto desde el 2026-12-24, según el boletín. Acogía a 21 personas de 5 familias.');
});
