"""Trusted Twin Gates driver. Never import student code into this process."""
from contextlib import ExitStack
from pathlib import Path
import hashlib
import json
import random
import sys
import tempfile
import time
import uuid

from evaluate import EvaluationError, ModalModel

sys.path.append(str(Path(__file__).resolve().parents[2] / 'courses/deep-learning-aau/topics/06-neural-network-architectures/exercises/practical-exercise'))
from game import START, SQUARES, index, observe, state


def choose(model, history, options):
    try:
        model.process.stdin.write((json.dumps([observe(history)]) + '\n').encode())
        model.process.stdin.drain()
        rows = model.read(5).get('output')
    except (BrokenPipeError, OSError):
        raise EvaluationError('runtime')
    if not isinstance(rows, list) or len(rows) != 1 or not isinstance(rows[0], list):
        raise EvaluationError('invalid_shape')
    order = rows[0]
    if len(order) != 1296 or any(type(i) is not int for i in order) or set(order) != set(range(1296)):
        raise EvaluationError('invalid_shape')
    legal = {index(m, (len(history)-1) % 2): m for m in options}
    return next(legal[i] for i in order if i in legal)


def load(api, stack, submission, token, pair=None, claim=None):
    with tempfile.TemporaryDirectory() as directory:
        for name, limit, key in [('model.py',131072,'model_sha256'),
                                 ('weights.safetensors',20971520,'weights_sha256')]:
            data = api.call('artifact', dict(submission_id=submission, claim_token=token,
                                             pair_id=pair, file=name), limit)
            if claim and claim.get(key) and hashlib.sha256(data).hexdigest() != claim[key]:
                raise RuntimeError('Artifact checksum mismatch')
            (Path(directory) / name).write_bytes(data)
        model = ModalModel(directory, 'gates-' + uuid.uuid4().hex, gates=True)
        stack.callback(model.close)
        return model


def validate(api, claim):
    start = time.monotonic()
    error = None
    with ExitStack() as stack:
        try:
            model = load(api, stack, claim['submission_id'], claim['claim_token'], claim=claim)
            history = [START]
            for _ in range(4):
                options, end = state(history)
                if end:
                    break
                history.append(options[choose(model, history, options)])
        except EvaluationError as exc:
            error = exc.category
    api.json('finish', dict(submission_id=claim['submission_id'], claim_token=claim['claim_token'],
                            error_category=error, duration_ms=int(1000*(time.monotonic()-start)),
                            evaluator_version='twin-gates-v1', test_set_version='validation-v1',
                            metrics=dict(elo=1200,wins=0,draws=0,losses=0) if not error else None))


def bot(name, rng):
    def play(history, options):
        moves = list(options)
        rng.shuffle(moves)
        if name == 'Random':
            return moves[0]
        def value(move):
            if state(history+[options[move]])[1] in ((0,'gate'),(1,'gate'),(0,'mate'),(1,'mate')):
                return 100
            return '.PNRQ'.index(history[-1][SQUARES.index(move[2:4])].upper())
        return max(moves, key=value)
    return play


def fixture(players, seed, recent_openings=()):
    rng = random.Random(seed)
    for _ in range(100):
        opening, boards = [], [START]
        for ply in range(4):
            options, end = state(boards)
            if end:
                break
            m = rng.choice(sorted(options))
            boards.append(options[m])
            opening.append(m)
        if opening not in recent_openings and not state(boards)[1]:
            break
    else:
        raise RuntimeError('No fresh playable opening found')
    games = []
    for swap in range(2):
        history, moves = boards.copy(), opening.copy()
        while True:
            options, end = state(history)
            if end:
                break
            side = len(moves) % 2
            try:
                move = players[side ^ swap](history, options)
            except EvaluationError:
                end = (1-side, 'forfeit')
                break
            moves.append(move)
            history.append(options[move])
        games.append(dict(moves=moves, winner=end[0], reason=end[1]))
    return games


def consume(api):
    claim = api.json('claim', {'exercise':'twin-gates'}).get('claim')
    if claim:
        validate(api, claim)
        return True
    pair = api.json('gate-claim', {}).get('claim')
    if not pair:
        return False

    def forfeit(history, options):
        raise EvaluationError('model_loading')

    with ExitStack() as stack:
        players = []
        for slot in ('a','b'):
            if not pair[slot]:
                players.append(bot(pair['bot'], random.Random(pair['id'])))
                continue
            try:
                model = load(api, stack, pair[slot], pair['claim_token'], pair['id'])
                players.append(lambda h, o, model=model: choose(model, h, o))
            except EvaluationError:
                players.append(forfeit)
        games = fixture(players, pair['id'], pair.get('recent_openings', []))
    api.json('gate-finish', dict(id=pair['id'], claim_token=pair['claim_token'], games=games))
    return True
