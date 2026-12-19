// npm install --no-save --package-lock=false @electric-sql/pglite
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
const sql = (name) => readFileSync(new URL(name, import.meta.url), "utf8");
const one = async (q, params = []) => (await db.query(q, params)).rows[0];
try {
  await db.exec(`create role anon;create role authenticated;create role service_role;
 create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint);
 create table storage.objects(id uuid,bucket_id text,name text,metadata jsonb);
 alter table storage.objects enable row level security;`);
  await db.exec(
    sql("setup.sql").replace(
      "create extension if not exists pgcrypto with schema extensions;",
      "",
    ),
  );
  await db.exec(sql("twin-gates.sql"));
  await db.exec(sql("twin-gates.sql"));
  let first;
  for (let i = 0; i < 30; i++) {
    const { id } = await one(
      "insert into model_participants(secret_hash) values ($1) returning id",
      [String(i)],
    );
    first ??= id;
    if (i === 0) {
      assert.equal(
        (await one("select gate_dashboard($1,'twin-gates') d", [id])).d.name,
        null,
      );
      await assert.rejects(
        one("select model_create($1,'twin-gates')", [id]),
        /Save a display name/,
      );
      await one("select model_create($1,'nn-rocket')", [id]);
      await one("select model_name($1,'  aNoNyMoUs  ')", [id]);
      await assert.rejects(
        one("select model_create($1,'twin-gates')", [id]),
        /Save a display name/,
      );
    }
    const s = await one(
      `insert into model_submissions(participant_id,exercise_id,status,model_path,weights_path,result)
   values ($1,'twin-gates','completed',$2,$3,'{"elo":1200,"wins":0,"losses":0,"draws":0}') returning id`,
      [id, i + "m", i + "w"],
    );
    if (i === 0)
      await assert.rejects(
        one("select model_publish($1,'twin-gates',$2)", [id, s.id]),
        /Save a display name/,
      );
    await one("select model_name($1,$2)", [id, "Student " + i]);
    await one("select model_publish($1,'twin-gates',$2)", [id, s.id]);
  }
  let count = 0;
  const finish = (pair, games) =>
    one("select gate_finish($1,$2,$3) ok", [
      pair.id,
      pair.claim_token,
      JSON.stringify(games),
    ]);
  for (;;) {
    const { pair } = await one("select gate_claim() pair");
    if (!pair) break;
    const games = [
      { moves: [], winner: 0, reason: "forfeit" },
      { moves: [], winner: null, reason: "repetition" },
    ];
    assert.ok((await finish(pair, games)).ok);
    assert.equal((await finish(pair, games)).ok, false);
    count++;
  }
  assert.equal(count, 264);
  const { d } = await one("select gate_dashboard($1,'twin-gates') d", [first]);
  assert.equal(d.pending, false);
  assert.equal(d.leaderboard.length, 30);
  assert.equal(
    d.arena.length,
    d.submissions[0].metrics.wins +
      d.submissions[0].metrics.draws +
      d.submissions[0].metrics.losses,
  );
  assert.equal(
    d.leaderboard.reduce((sum, p) => sum + p.metrics.draws, 0),
    count * 2 - 19,
  );
  assert.equal(
    (await one("select gate_dashboard(null,'twin-gates') d")).d.arena.length,
    0,
  );
  const original = d.submissions[0].id;
  const { id: replacement } = await one(
    `insert into model_submissions(participant_id,exercise_id,status,model_path,weights_path,result)
   values ($1,'twin-gates','queued','replacement/model','replacement/weights',null) returning id`,
    [first],
  );
  await one("select model_name($1,'Anonymous')", [first]);
  assert.equal((await one("select model_claim('twin-gates') job")).job, null);
  await one("select model_name($1,'Student 0')", [first]);
  const { job } = await one("select model_claim('twin-gates') job");
  assert.equal(job.submission_id, replacement);
  await one(
    `select model_finish($1,$2,'{"elo":1200,"wins":0,"losses":0,"draws":0}',5,'test','test')`,
    [replacement, job.claim_token],
  );
  const publish = (id) =>
    one("select model_publish($1,'twin-gates',$2)", [first, id]);
  await publish(replacement);
  const dashboard = async () =>
    (await one("select gate_dashboard($1,'twin-gates') d", [first])).d;
  const selected = async () =>
    (await dashboard()).submissions.find((s) => s.selected);
  assert.equal((await selected()).id, original);
  assert.equal((await dashboard()).qualifiers[replacement], "pending");
  await publish(replacement);
  const games = (...winners) =>
    winners.map((winner) => ({
      moves: [],
      winner,
      reason: winner === null ? "repetition" : "mate",
    }));
  const { pair } = await one("select gate_claim() pair");
  assert.equal(pair.a, replacement);
  assert.equal(pair.b, original);
  assert.equal((await one("select gate_claim() pair")).pair, null);
  const artifact = (id) =>
    one("select gate_artifact($1,$2,$3,'model.py') path", [
      pair.id,
      pair.claim_token,
      id,
    ]);
  assert.equal((await artifact(original)).path, "0m");
  assert.equal(
    (
      await artifact(
        (await one("select id from model_submissions where model_path='1m'"))
          .id,
      )
    ).path,
    null,
  );
  assert.equal((await artifact(replacement)).path, "replacement/model");
  await db.query(
    "update gate_pairs set expires=now()-interval '1 second' where id=$1",
    [pair.id],
  );
  assert.equal((await artifact(replacement)).path, null);
  assert.equal((await finish(pair, [])).ok, false);
  const { pair: retry } = await one("select gate_claim() pair");
  assert.equal(retry.id, pair.id);
  assert.notEqual(retry.claim_token, pair.claim_token);
  assert.ok((await finish(retry, games(0, 0))).ok); // split wins
  await publish(replacement);
  assert.equal((await dashboard()).qualifiers[replacement], "failed");
  assert.deepEqual((await selected()).metrics, d.submissions[0].metrics);
  assert.equal((await one("select gate_claim() pair")).pair, null);
  await publish(null);
  assert.equal(await selected(), undefined);
  for (const [name, outcomes] of [
    ["loss", [1, 0]],
    ["draw", [null, null]],
    ["win", [null, 1]],
  ]) {
    const { id } = await one(
      `insert into model_submissions(participant_id,exercise_id,status,model_path,weights_path,result)
     values ($1,'twin-gates','completed',$2,$3,'{"elo":1200,"wins":0,"losses":0,"draws":0}') returning id`,
      [first, name + "m", name + "w"],
    );
    await publish(id);
    const { pair: test } = await one("select gate_claim() pair");
    assert.equal(test.b, original);
    assert.equal(test.a, id);
    assert.equal((await one("select gate_claim() pair")).pair, null);
    assert.ok((await finish(test, games(...outcomes))).ok);
    assert.equal((await finish(test, games(...outcomes))).ok, false);
    if (name !== "win") {
      assert.equal((await dashboard()).qualifiers[id], "failed");
      assert.equal((await one("select gate_claim() pair")).pair, null);
      await publish(original);
      assert.equal((await selected()).id, original);
    } else {
      assert.equal((await selected()).id, id);
      assert.deepEqual((await selected()).metrics, {
        elo: 1200,
        wins: 0,
        losses: 0,
        draws: 0,
      });
      assert.equal(
        (await dashboard()).arena.filter((g) => g.qualifier).length,
        8,
      );
      assert.equal(
        (await dashboard()).submissions.find((s) => s.id === original).metrics
          .elo,
        d.submissions[0].metrics.elo,
      );
      for (let i = 0; i < 9; i++) {
        const { pair: ranked } = await one("select gate_claim() pair");
        assert.equal(ranked.a, id);
        assert.notEqual(ranked.b, original);
      }
      assert.equal((await one("select gate_claim() pair")).pair, null);
    }
  }
  // Advance a private database clock. Concurrent or repeated ticks must
  // reserve just one slot, including when a worker wakes after downtime.
  const { start } = await one("select min(slot) as start from gate_rounds");
  const time = (h) => new Date(+new Date(start) + h * 3600000).toISOString();
  const tick = (h) => one("select gate_tick($1::timestamptz)", [time(h)]);
  async function checkRound(hour, expected) {
    await tick(hour);
    await tick(hour + 0.25);
    const { rows } = await db.query(
      "select a,b from gate_pairs where round_slot=$1",
      [time(hour)],
    );
    assert.equal(rows.length, expected);
    const roster = new Set(rows.flatMap(({ a, b }) => [a, b]));
    assert.equal(roster.size, expected * 2);
    assert(!roster.has(original));
    assert(!roster.has(replacement));
    return roster;
  }
  await checkRound(4, 15);
  const { pair: roundPair } = await one("select gate_claim() pair");
  assert.ok(roundPair.a && roundPair.b);
  assert.ok((await finish(roundPair, games(0, 1))).ok);
  await publish(null);
  const byes = new Set();
  for (const h of [8, 12, 16]) {
    await checkRound(h, 14);
    const { bye } = await one("select bye from gate_rounds where slot=$1", [
      time(h),
    ]);
    assert.ok(bye && bye !== first);
    byes.add(bye);
  }
  assert.equal(byes.size, 3);
  await db.query(
    "update model_exercises set deadline=$1 where id='twin-gates'",
    [time(17)],
  );
  await tick(40);
  await checkRound(20, 14);
  await tick(48);
  assert.equal((await one("select count(*)::int n from gate_rounds")).n, 6);
  assert.equal(
    (
      await one(
        "select count(*)::int n from gate_pairs where round_slot is not null",
      )
    ).n,
    71,
  );
  await db.exec(
    "update model_exercises set deadline=now()-interval '1 minute' where id='twin-gates'",
  );
  assert.equal((await dashboard()).closed, true);
  await assert.rejects(publish(original), /Submissions are closed/);
  // With two players, repeats must work in either colour order.
  await db.exec(`update model_exercises set deadline=null where id='twin-gates';
    delete from model_leaderboard where exercise_id='twin-gates' and submission_id not in
      (select submission_id from model_leaderboard where exercise_id='twin-gates' limit 2);
    update gate_pairs set finished=now() where finished is null;`);
  const opening = ["a2a3", "a5a4", "b2b3", "b5b4"];
  await checkRound(52, 1);
  const { pair: meeting } = await one("select gate_claim() pair");
  assert.ok(
    (
      await finish(
        meeting,
        games(0, 1).map((g) => ({ ...g, moves: opening })),
      )
    ).ok,
  );
  await checkRound(56, 1);
  const { pair: rematch } = await one("select gate_claim() pair");
  assert.deepEqual(rematch.recent_openings[0], opening);
  // Return to real time to verify the cutoff during a pending challenge.
  await db.exec(`delete from gate_pairs where round_slot is not null;
    delete from gate_rounds;
    insert into gate_rounds(slot) values(date_bin('4 hours',now(),timestamptz '2000-01-01 00:00+00'));`);
  const challenger = await one(
    `insert into model_submissions(participant_id,exercise_id,status,model_path,weights_path,result)
     select participant_id,'twin-gates','completed','late/m','late/w',
       '{"elo":1200,"wins":0,"losses":0,"draws":0}' from model_submissions where id=$1
     returning id,participant_id`,
    [rematch.a],
  );
  await one("select model_publish($1,'twin-gates',$2)", [
    challenger.participant_id,
    challenger.id,
  ]);
  await db.exec(
    "update model_exercises set deadline=now()-interval '1 minute' where id='twin-gates'",
  );
  const { pair: late } = await one("select gate_claim() pair");
  assert.equal(late.a, challenger.id);
  await tick(8);
  assert.equal(
    (
      await one(
        "select count(*)::int n from gate_pairs where round_slot is not null",
      )
    ).n,
    0,
  );
  assert.ok((await finish(late, games(0, 1))).ok);
  await tick(8);
  const final = await one(
    "select a,b from gate_pairs where round_slot is not null",
  );
  assert.deepEqual(
    new Set([final.a, final.b]),
    new Set([challenger.id, rematch.b]),
  );
  console.log(
    "Recurring rounds, rotating byes, inactive models and deadline passed",
  );
  console.log(
    "30 players,",
    count,
    "paired fixtures, duplicate completions rejected",
  );
} catch (e) {
  console.error(e.message, e.where, e.position);
  process.exitCode = 1;
} finally {
  await db.close();
}
