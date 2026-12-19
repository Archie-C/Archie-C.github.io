import random,time
import numpy as np
import torch
from reference import Policy
from lab import Games,epoch,policy,play,training_device
from game import START,state

torch.set_num_threads(4)
device = training_device()
print('Training device', device)
data=Games()
players=[]
for history in (False,True):
    torch.manual_seed(7)
    np.random.seed(7)
    model=Policy(history).to(device)
    opt=torch.optim.Adam(model.parameters(),lr=.003)
    start=time.monotonic()
    for i in range(4):
        print(history,i,epoch(model,data,0,opt),epoch(model,data,1),round(time.monotonic()-start,1),flush=True)
    print('test',epoch(model,data,2),flush=True)
    players.append(policy(model))
rng=random.Random(3)
for opponent in (lambda h,o:rng.choice(list(o)),players[0]):
    scores=[0,0,0]
    for i in range(25):
        history=[START]
        opening=[]
        for _ in range(4):
            options,_=state(history)
            m=rng.choice(list(options))
            history.append(options[m])
            opening.append(m)
        for side in range(2):
            result=play(*[players[1],opponent][::1-2*side],opening)
            scores[2 if result['winner'] is None else int(result['winner']!=side)]+=1
    print('wins losses draws',scores,flush=True)
