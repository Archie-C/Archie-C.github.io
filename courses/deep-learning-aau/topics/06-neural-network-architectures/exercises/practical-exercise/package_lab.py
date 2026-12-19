"""Run prepare.py before packaging, or pass an existing full.npz path."""
from pathlib import Path
import gzip,json,sys,zipfile

with gzip.open('games.jsonl.gz','rt') as f:
    demos={}
    for line in f:
        g=json.loads(line)
        if g['reason'] in ('gate','mate') and 15<len(g['moves'])<36:
            demos.setdefault(g['reason'],{k:g[k] for k in ('moves','winner','reason')})
        if len(demos)==2:
            break
Path('examples.json').write_text(json.dumps([demos['gate'],demos['mate']]))
with zipfile.ZipFile('twin-gates.zip','w',zipfile.ZIP_DEFLATED) as z:
    for name in 'train.ipynb model.py lab.py game.py README.md requirements.txt quick.npz games.jsonl.gz generate.py prepare.py twingates.ini full.npz'.split():
        path=sys.argv[1] if name=='full.npz' and len(sys.argv)>1 else name
        z.write(path,'twin-gates/'+name)
