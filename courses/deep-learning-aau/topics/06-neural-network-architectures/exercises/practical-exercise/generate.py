"""Run from this directory with an absolute path to Fairy-Stockfish 14."""
import argparse, collections, gzip, json, random, subprocess
from concurrent.futures import ProcessPoolExecutor
from game import START, state


def batch(args):
    exe,start,count,depth=args
    engine=subprocess.Popen([exe],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
    def send(command):
        print(command,file=engine.stdin,flush=True)
    def until(prefix):
        for line in engine.stdout:
            yield line
            if line.startswith(prefix):
                return
        raise RuntimeError('engine stopped')
    send('load twingates.ini\nsetoption name UCI_Variant value twingates\nsetoption name Use NNUE value false\nsetoption name MultiPV value 3\nisready')
    assert any('variant twingates' in line for line in list(until('readyok')))
    games=[]
    try:
        for seed in range(start,start+count):
            rng=random.Random(seed)
            send('ucinewgame')
            history,moves,labels,scores=[START],[],[],[]
            while True:
                options,end=state(history)
                if end:
                    break
                send('position startpos moves '+' '.join(moves))
                if seed<500:
                    send('go perft 1')
                    actual={l.split(':')[0] for l in until('Nodes searched') if ': 1' in l and not l.startswith('Nodes')}
                    assert actual==set(options),(moves,actual,set(options))
                send(f'go depth {depth}')
                pv={}
                for line in until('bestmove'):
                    t=line.split()
                    if 'multipv' in t and 'pv' in t:
                        pv[int(t[t.index('multipv')+1])]=(t[t.index('pv')+1],t[t.index('score')+1:t.index('score')+3])
                best=line.split()[1]
                assert best in options,(moves,best)
                labels.append(best)
                scores.append(pv[1][1])
                candidates=[v[0] for v in pv.values()]
                if len(moves)<4 and rng.random()<0.65:
                    move=rng.choice(list(options))
                elif rng.random()<(0.5 if len(moves)<10 else 0.13):
                    move=rng.choice(candidates)
                else:
                    move=best
                history.append(options[move])
                moves.append(move)
            games.append(dict(seed=seed,moves=moves,labels=labels,scores=scores,winner=end[0],reason=end[1]))
    finally:
        send('quit')
        engine.wait()
    return games


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('exe')
    parser.add_argument('output')
    parser.add_argument('--count',type=int,default=20000)
    parser.add_argument('--workers',type=int,default=8)
    parser.add_argument('--depth',type=int,default=3)
    a=parser.parse_args()
    stats=collections.Counter()
    openings=set()
    with ProcessPoolExecutor(a.workers) as pool,gzip.open(a.output,'wt') as out:
        for games in pool.map(batch,[(a.exe,i,min(50,a.count-i),a.depth) for i in range(0,a.count,50)]):
            for g in games:
                stats[g['reason']]+=1
                stats[str(g['winner'])]+=1
                stats['positions']+=len(g['moves'])
                openings.add(tuple(g['moves'][:4]))
                print(json.dumps(g,separators=(',',':')),file=out)
            if (g['seed']+1)%500==0:
                print(g['seed']+1,stats,len(openings),flush=True)
