import random
import unittest
from unittest.mock import Mock
import gates
from game import START, state, observe, index, SQUARES


class GatesTest(unittest.TestCase):
    def test_positions(self):
        moves,_ = state([START])
        self.assertEqual(len(moves),10)
        self.assertEqual(state([START]*5)[1],(None,'repetition'))
        self.assertEqual(index('b5b4',True),index('b2b3',False))
        x = observe([START,moves['b2b3']])
        self.assertEqual(x[0], x[-2])
        self.assertEqual(x[-1][3][1],6)
        for king, targets, side in [('K',['b5','e5'],0),('k',['b2','e2'],1)]:
            for target in targets:
                b = list(START.replace(king,'.'))
                b[SQUARES.index(target)] = king
                self.assertEqual(state([''.join(b)])[1],(side,'gate'))

    def test_promotion(self):
        board = 'K' + '.'*23+'P'+'.'*10+'k'
        self.assertEqual(state([board])[0]['a5a6q'][30],'Q')

    def test_mask(self):
        model=Mock()
        model.read.return_value={'output':[list(range(1296))]}
        moves,_=state([START])
        self.assertIn(gates.choose(model,[START],moves),moves)
        model.read.return_value={'output':[[1]*1296]}
        with self.assertRaises(gates.EvaluationError):
            gates.choose(model,[START],moves)

    def test_fixture(self):
        for seed in range(30):
            games=gates.fixture([gates.bot(n, random.Random(seed)) for n in ('Random','Greedy')], seed)
            self.assertEqual(games[0]['moves'][:4],games[1]['moves'][:4])
            for game in games:
                h=[START]
                for move in game['moves']:
                    h.append(state(h)[0][move])
                self.assertEqual(state(h)[1],(game['winner'],game['reason']))

    def test_fresh_opening_for_rematch(self):
        players = [gates.bot('Random', random.Random(i)) for i in range(2)]
        previous = gates.fixture(players, 'seed')[0]['moves'][:4]
        rematch = gates.fixture(players, 'seed', [previous])
        self.assertNotEqual(rematch[0]['moves'][:4], previous)
        self.assertEqual(rematch[0]['moves'][:4], rematch[1]['moves'][:4])

    def test_forfeit(self):
        def broken(h,o):
            raise gates.EvaluationError('timeout')
        games=gates.fixture([broken,gates.bot('Random',random.Random(1))], 4)
        self.assertEqual([g['winner'] for g in games],[1,0])
