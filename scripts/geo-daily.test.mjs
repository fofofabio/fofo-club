import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

async function load(relative) {
  const source = readFileSync(new URL(relative, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
}

const geo = await load('../src/lib/geoDaily.ts');

// What selecting the German results panel and copying it gives you.
const GERMAN_PANEL = `Runde 1
150 Pkt
5.227 km
2 Min, 51 s
68 Schritte
Runde 2
4.177 Pkt
268 km
1 Min, 15 s
26 Schritte
Runde 3
4.312 Pkt
221 km
34 s
4 Schritte
Runde 4
2.705 Pkt
917 km
1 Min, 37 s
19 Schritte
Runde 5
4.998 Pkt
551 m
58 s
4 Schritte
Gesamt
16.342 Pkt
6.634 km
7 Min, 15 s
121 Schritte`;

test('the German results panel reads into five rounds with every detail', () => {
  const parsed = geo.parseResultText(GERMAN_PANEL);
  assert.ok(parsed);
  assert.deepEqual(parsed.rounds.map((r) => r.score), [150, 4177, 4312, 2705, 4998]);
  assert.deepEqual(parsed.rounds.map((r) => r.meters), [5227000, 268000, 221000, 917000, 551]);
  assert.deepEqual(parsed.rounds.map((r) => r.seconds), [171, 75, 34, 97, 58]);
  assert.deepEqual(parsed.rounds.map((r) => r.steps), [68, 26, 4, 19, 4]);
  assert.equal(parsed.total, 16342);
  assert.equal(geo.totalOf(parsed.rounds), 16342);
});

test('the panel copied on one line, with the header above it, still reads', () => {
  const flat = 'SPIELER Du 2 121 16.342 ' + GERMAN_PANEL.replace(/\n/g, ' ');
  const parsed = geo.parseResultText(flat);
  assert.ok(parsed);
  assert.deepEqual(parsed.rounds.map((r) => r.score), [150, 4177, 4312, 2705, 4998]);
  assert.equal(parsed.rounds[4].meters, 551);
  assert.equal(parsed.total, 16342);
});

test('English lines and miles read too', () => {
  const parsed = geo.parseResultText(
    'Round 1: 4,950 pts (0.8 mi, 1 min 2 sec)\nRound 2: 5,000 pts\nRound 3: 312 points\nRound 4: 3,001 pts\nRound 5: 0 pts\nTotal: 13,263 pts',
  );
  assert.ok(parsed);
  assert.deepEqual(parsed.rounds.map((r) => r.score), [4950, 5000, 312, 3001, 0]);
  assert.equal(parsed.rounds[0].meters, 1287);
  assert.equal(parsed.rounds[0].seconds, 62);
  assert.equal(parsed.rounds[1].meters, null);
  assert.equal(parsed.total, 13263);
});

test('five bare numbers are five rounds, and a sixth is the total', () => {
  assert.deepEqual(geo.parseResultText('150 4177 4312 2705 4998').rounds.map((r) => r.score), [150, 4177, 4312, 2705, 4998]);
  const withTotal = geo.parseResultText('150, 4.177, 4.312, 2.705, 4.998 = 16.342');
  assert.deepEqual(withTotal.rounds.map((r) => r.score), [150, 4177, 4312, 2705, 4998]);
  assert.equal(withTotal.total, 16342);
});

test('text that is not a result gives nothing rather than a guess', () => {
  assert.equal(geo.parseResultText(''), null);
  assert.equal(geo.parseResultText('good morning'), null);
  assert.equal(geo.parseResultText('1 2 3'), null);
  assert.equal(geo.parseResultText('9000 1 2 3 4'), null, 'no round is worth more than 5,000');
  assert.equal(geo.parseResultText('Runde 1 150 Pkt Runde 2 4.177 Pkt'), null, 'two rounds are not a result');
});

test('figures tell thousands marks from decimals', () => {
  assert.equal(geo.parseFigure('5.227'), 5227);
  assert.equal(geo.parseFigure('5,227'), 5227);
  assert.equal(geo.parseFigure('1,5'), 1.5);
  assert.equal(geo.parseFigure('0.8'), 0.8);
  assert.equal(geo.parseFigure('1.234,5'), 1234.5);
  assert.equal(geo.parseFigure('12'), 12);
  assert.equal(geo.parseFigure('km'), null);
});

test('rounds from the wire are checked one by one', () => {
  const ok = [1, 2, 3, 4, 5].map((score) => ({ score, meters: 12.4, seconds: null, steps: undefined }));
  assert.deepEqual(geo.cleanRounds(ok)[0], { score: 1, meters: 12, seconds: null, steps: null });
  assert.equal(typeof geo.cleanRounds(ok.slice(0, 4)), 'string');
  assert.match(geo.cleanRounds([...ok.slice(0, 4), { score: 5001 }]), /Round 5/);
  assert.match(geo.cleanRounds([...ok.slice(0, 4), { score: '4000' }]), /Round 5/);
  assert.match(geo.cleanRounds([...ok.slice(0, 4), { score: 10, meters: -1 }]), /Round 5/);
});

test('dates work in league time and on the calendar', () => {
  // 23:30 UTC on 9 December is already the 10th in Vienna.
  assert.equal(geo.leagueDate(new Date('2026-12-09T23:30:00Z')), '2026-12-10');
  assert.equal(geo.leagueDate(new Date('2026-07-01T21:59:00Z')), '2026-07-01');
  assert.equal(geo.isIsoDate('2026-02-29'), false);
  assert.equal(geo.isIsoDate('2028-02-29'), true);
  assert.equal(geo.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(geo.mondayOf('2026-12-13'), '2026-12-07');
  assert.equal(geo.isoWeek('2026-12-10'), 50);
  assert.equal(geo.isoWeek('2027-01-01'), 53);
  assert.equal(geo.isoWeek('2025-12-29'), 1);
  assert.deepEqual(geo.periodRange('month', '2026-02-14'), { from: '2026-02-01', to: '2026-02-28' });
  assert.deepEqual(geo.periodRange('week', '2026-12-10'), { from: '2026-12-07', to: '2026-12-13' });
});

test('a streak survives weekends and a today that is not over yet', () => {
  const dates = new Set(['2026-12-03', '2026-12-04', '2026-12-07', '2026-12-08', '2026-12-09']);
  assert.equal(geo.streakOf(dates, '2026-12-10'), 5, 'Thursday not logged yet, weekend skipped');
  dates.add('2026-12-10');
  assert.equal(geo.streakOf(dates, '2026-12-10'), 6);
  assert.equal(geo.streakOf(dates, '2026-12-12'), 0, 'an unplayed Friday does');
  dates.add('2026-12-11');
  assert.equal(geo.streakOf(dates, '2026-12-14'), 7, 'a weekend off does not');
  assert.equal(geo.streakOf(new Set(['2026-12-08']), '2026-12-10'), 0, 'a missed Wednesday does');
});

function result(player, date, scores, extra = {}) {
  return {
    id: `${player}-${date}`,
    player,
    playerKey: geo.playerKey(player),
    date,
    total: scores.reduce((a, b) => a + b, 0),
    rounds: scores.map((score) => ({ score, meters: null, seconds: null, steps: null })),
    note: '',
    createdAt: `${date}T09:00:00.000Z`,
    updatedAt: `${date}T09:00:00.000Z`,
    ...extra,
  };
}

test('the week ranks by points, with ties sharing the day', () => {
  const results = [
    result('Fabio', '2026-12-07', [5000, 5000, 5000, 5000, 0]),
    result('Anna', '2026-12-07', [5000, 5000, 5000, 5000, 0]),
    result('Anna', '2026-12-08', [4000, 4000, 4000, 4000, 4000]),
    result('Lukas', '2026-12-08', [4500, 4500, 4500, 4500, 4500]),
    result('Fabio', '2026-11-30', [5000, 5000, 5000, 5000, 5000]),
  ];
  const table = geo.standings(results, 'week', '2026-12-10');
  assert.deepEqual(table.rows.map((r) => r.name), ['Anna', 'Lukas', 'Fabio']);
  assert.deepEqual(table.rows.map((r) => r.wins), [1, 1, 1]);
  assert.equal(table.rows[0].sum, 40000);
  assert.deepEqual(table.clubDays, ['2026-12-07', '2026-12-08']);
});

test('longer periods rank by average among players who played half the days', () => {
  const results = [
    result('Anna', '2026-12-01', [4000, 4000, 4000, 4000, 4000]),
    result('Anna', '2026-12-02', [4000, 4000, 4000, 4000, 4000]),
    result('Anna', '2026-12-03', [4000, 4000, 4000, 4000, 4000]),
    result('Lukas', '2026-12-04', [5000, 5000, 5000, 5000, 5000]),
    result('fabio ', '2026-12-01', [3000, 3000, 3000, 3000, 3000]),
    result('Fabio', '2026-12-04', [3500, 3500, 3500, 3500, 3500], { updatedAt: '2026-12-04T10:00:00.000Z' }),
  ];
  const table = geo.standings(results, 'month', '2026-12-10');
  assert.equal(table.minPlayed, 2);
  assert.deepEqual(table.rows.map((r) => [r.name, r.ranked, r.average]), [
    ['Anna', true, 20000],
    ['Fabio', true, 16250],
    ['Lukas', false, 25000],
  ]);
  assert.equal(table.rows[2].perfect, 5);
});

test('records name the best day, the closest guess and the leaders', () => {
  const results = [
    result('Anna', '2026-12-01', [4000, 4000, 4000, 4000, 4000]),
    result('Lukas', '2026-12-01', [5000, 5000, 1, 1, 1]),
    result('Fabio', '2026-12-02', [4999, 4999, 4999, 4999, 4999]),
  ];
  results[0].rounds[2].meters = 41;
  results[2].rounds[0].meters = 9;
  const best = geo.records(results);
  assert.equal(best.bestDay.player, 'Fabio');
  assert.deepEqual([best.closest.result.player, best.closest.round, best.closest.meters], ['Fabio', 1, 9]);
  assert.deepEqual(best.mostSummits, { name: 'Lukas', count: 2 });
  assert.equal(best.mostWins.count, 1);
});

test('figures print the way the board shows them', () => {
  assert.equal(geo.formatPoints(16342), '16,342');
  assert.equal(geo.formatDistance(551), '551 m');
  assert.equal(geo.formatDistance(12_340), '12.3 km');
  assert.equal(geo.formatDistance(5_227_000), '5,227 km');
  assert.equal(geo.formatDuration(34), '34 s');
  assert.equal(geo.formatDuration(171), '2:51');
  assert.equal(geo.bandOf(5000), 'summit');
  assert.equal(geo.bandOf(4998), 'crag');
  assert.equal(geo.bandOf(150), 'deep');
  assert.equal(geo.playerKey('  FaBio  '), 'fabio');
});
