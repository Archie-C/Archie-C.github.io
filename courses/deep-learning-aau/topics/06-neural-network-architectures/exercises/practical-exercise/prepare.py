"""Validate records and build compact arrays. No chess engine needed."""
import gzip, hashlib, json
from itertools import islice
import numpy as np
from game import START, PIECES, state, index


def split(moves):
    family = ' '.join(moves[:4]).encode()
    bucket = int(hashlib.sha256(family).hexdigest(),16)%10
    return min(2,max(0,bucket-7))


def prepare(source='games.jsonl.gz',output='full.npz',limit=None):
    boards,targets,legal,groups,ply=[],[],[],[],[]
    with gzip.open(source,'rt') as f:
        for i,line in enumerate(islice(f,limit)):
            g=json.loads(line)
            h=[START]
            group=split(g['moves'])
            for t,(move,label) in enumerate(zip(g['moves'],g['labels'],strict=True)):
                options,end=state(h)
                assert not end and label in options
                boards.append(bytes(map(PIECES.index,h[-1])))
                targets.append(index(label,t%2))
                mask=np.zeros(1296,dtype=np.uint8)
                mask[[index(m,t%2) for m in options]]=1
                legal.append(np.packbits(mask).tobytes())
                groups.append(group)
                ply.append(t)
                h.append(options[move])
            assert state(h)[1]==(g['winner'],g['reason'])
            if (i+1)%2000==0:
                print(i+1,flush=True)
    print(output,len(targets),np.bincount(groups),flush=True)
    np.savez_compressed(output,boards=np.frombuffer(b''.join(boards),np.uint8).reshape(-1,6,6),
        masks=np.frombuffer(b''.join(legal),np.uint8).reshape(-1,162),
        targets=np.array(targets,np.int16),groups=np.array(groups,np.uint8),ply=np.array(ply,np.uint8))


if __name__=='__main__':
    prepare(output='quick.npz',limit=500)
    prepare()
