# Twin Gates operations

The static course page, examples and downloadable lab work independently of
the arena. Deploy the services below to enable online submissions.

## Existing rocket installation

1. Apply [setup.sql](setup.sql) and then [twin-gates.sql](twin-gates.sql) in the Supabase SQL editor as the
   database owner. For a fresh project first follow [setup](README.md) and
   the [Modal setup](../model-worker/README.md). The migration is repeatable.
2. From the repository root, using the existing linked Supabase project and
   Modal environment, run

       supabase functions deploy model-worker --no-verify-jwt
       supabase functions deploy model-submissions --no-verify-jwt
       modal deploy supabase/model-worker/modal_app.py

   Both functions do their own authentication. Preserve the existing
   MODEL_WORKER_TOKEN, site origin, Modal proxy settings and rocket secrets.
   Deploy the submission function before the Modal app. The protected
   notification URL now receives the exercise ID as a query parameter.
   Rocket uploads start only the rocket worker. Twin Gates submissions and
   publications start only the chess worker. An untagged legacy request
   defaults to the rocket worker.
3. Publish the static site through the normal Pages workflow. Confirm the
   configured origin matches the domain. Test using two browser profiles.
   Upload two completed models with matching weights, wait for validation,
   then publish each model. Check that the second model plays both colours
   against the first, the replays match, and each player sees only their
   own private uploads. Check that rocket validation and replays still work.
4. Monitor Modal duration, sandbox usage and Supabase storage before opening
   the class. The database test uses synthetic scores and cannot measure
   hosting cost. Initial seeding for 30 players with one publication each and
   no replacements creates 264 pairs, 528 games and up to 509 match sandboxes
   plus 30 validation sandboxes. Jobs run in up to four concurrent consumers.
   A new publication can add another ten pairs. Every four hours 30 active
   players generate 15 more pairs, or 180 games a day. Set provider spending
   alerts and configure the deadline before opening the exercise.

## Four-hour rounds

For the scheduling update alone, deploy model-submissions and then the
Modal app. No database changes are needed. Modal runs the chess worker
at 00, 04, 08, 12, 16 and 20 UTC using `0 */4 * * *`. Each match claim
checks the current UTC slot, so a notification near a round boundary
cannot duplicate a draw. An outage skips missed rounds and resumes with
the latest due round.

The worker processes consecutive jobs until the queue is empty, then
returns immediately. After about 42 minutes of continuous processing it
hands off to another invocation to leave time for sandbox cleanup.
There is no separate recovery timer. A missed notification or an expired
lease can wait until the next chess event or four-hour round.

**A null deadline keeps rounds running indefinitely.** Set an absolute
timestamp with a timezone in the Supabase SQL editor. Replace the placeholder
with the actual submission cutoff.

    update public.model_exercises
    set deadline = '<YYYY-MM-DD HH:MM:SS+00>'::timestamptz
    where id = 'twin-gates';

The deadline blocks uploads and new challenges. Pending qualifiers finish
before the final draw on the first UTC boundary strictly after the cutoff.
Already queued games drain normally. No further rounds are created. The
four-hour schedule still wakes the worker to check for work until you
disable it. To inspect recent draws, run

    select r.slot, r.bye, count(p.id) as pairings, count(p.finished) as completed
    from public.gate_rounds r left join public.gate_pairs p on p.round_slot=r.slot
    group by r.slot order by r.slot desc limit 12;

The first row created at installation records the current slot without
starting a round. Each round uses only published submissions. The least
recently rested participant gets the bye when needed. In shuffled order,
each unmatched player draws from the five nearest available ratings, with
lower priority for opponents drawn in the last 12 hours. For 15% of draws
the opponent is uniform across all available players. The referee avoids
the last 32 completed openings for each pair of models.

## Match rules and recovery

The referee samples a reproducible four-ply opening from the pair ID. It
runs both colours against the same opponent in separate network-blocked
sandboxes. Each inference has five seconds. The referee selects the first
legal move in descending score order, breaking ties by lower move index.
The ledger uses a 1200 starting rating and sequential Elo updates with K=32.
Random and Greedy are fixed reference opponents at 900 and 1200. Peer
ratings move in opposite directions. Ratings below 40 ranked games are provisional.

For the display name requirement, reapply both SQL files in order, redeploy
the model-submissions function and publish the site. Twin Gates uses the
existing browser identity. Anonymous entries need a saved display name
before the worker can claim validation or match jobs. The first publication
gets up to ten ranked opponents. Replacements first face the last published
model, even when it is hidden. Only a score above 1 out of 2 promotes the
challenger and schedules up to nine ranked opponents for a new entry.
Qualifiers have private replays and do not change Elo or W–D–L. A failed
challenger cannot retry against the same incumbent. Unpublishing the active
model cancels a pending challenge. The worker uses the same paired-game protocol.

Each submission has one record. Switching back to an old model preserves
its record. Inactive entries do not start new pairs. An already claimed
pair may finish against the historical submission. Failed infrastructure
jobs expire after 15 minutes. A later wake-up can reclaim a job up to
three times. Inspect stalled pairs as the database owner with

    select id, created_at, attempts, expires
    from gate_pairs
    where finished is null and attempts >= 3 and expires < now();

After fixing an infrastructure problem, reset attempts to zero for the
affected unfinished, expired IDs only. Never replay a completed job.
To pause uploads set model_exercises.deadline to now() for twin-gates.
To stop background processing, disable the Twin Gates consumer and its
schedule in the Modal deployment. Preserve the database and model artifacts.

## Local verification

From the repository root with Node 22, Python 3.11 and the dependencies
from the student requirements plus Modal 1.6.4 installed, run

    npm install --no-save --package-lock=false @electric-sql/pglite
    npm test
    node tools/test-twin-gates.mjs
    node supabase/model-submissions/test-gates.mjs
    node --experimental-strip-types supabase/functions/model-submissions/test-integration.mjs
    node --experimental-strip-types supabase/functions/model-worker/test-integration.mjs
    python -m unittest discover -s supabase/model-worker -p "test_*.py"

The browser test intercepts the external service and uses synthetic data.
The PostgreSQL test checks paired claims, stale tokens, scoring, duplicate
completion, restricted artifact access, private history and model replacement.

## Exercise version 1

Generation used Fairy-Stockfish 14 x86-64 modern, depth 3, MultiPV 3,
seeds 0 through 19999. The first 500 games were the pilot and were checked
against engine legal moves at every nonterminal position. All records were
replayed with the Python referee. There were 7,512 distinct four-ply openings,
11,653 mates, 5,965 gate wins and 2,382 draws. White won 9,319 games and Black
won 8,299. The split contains 897,860 training, 114,635 validation and 106,626
test positions. Some positions such as the initial board occur in every split.

From the practical directory run prepare.py to regenerate both arrays from
games.jsonl.gz, then package_lab.py to rebuild the ZIP and examples.
The full array is distributed inside the ZIP. Keep full.npz out of Git.
Run benchmark.py for the reference CNN and CNN–GRU comparison. The four-epoch
quick-set run produced 27.39% and 27.95% held-out accuracy respectively.
The recurrent model scored 30 wins, 18 draws and 2 losses against random,
and 25 wins, 9 draws and 16 losses against the CNN. These are single runs,
not estimates of general superiority. The notebook instead selects its
checkpoint using validation loss.
