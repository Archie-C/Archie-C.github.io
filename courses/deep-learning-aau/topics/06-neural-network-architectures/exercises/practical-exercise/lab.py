import numpy as np
import torch
from game import play, observe, index
from safetensors.torch import save_file


class Games:
    def __init__(self,path='quick.npz'):
        with np.load(path,allow_pickle=False) as data:
            self.data=dict(data)

    def batches(self,group,batch_size=128):
        d=self.data
        ids=np.flatnonzero(d['groups']==group)
        if group==0:
            np.random.shuffle(ids)
        for start in range(0,len(ids),batch_size):
            rows=ids[start:start+batch_size]
            t=d['ply'][rows].astype(int)
            previous=rows[:,None]-np.minimum(t[:,None],np.arange(7,-1,-1))
            x=d['boards'][previous]
            black=t%2==1
            swap=np.array([0,6,7,8,9,10,1,2,3,4,5],np.uint8)
            x[black]=swap[x[black,:,::-1,:]]
            legal=np.unpackbits(d['masks'][rows],axis=1)
            yield torch.from_numpy(x).long(),torch.from_numpy(legal).bool(),torch.from_numpy(d['targets'][rows]).long()


def epoch(model,data,group,optimizer=None):
    training=optimizer is not None
    model.train(training)
    correct=total=0
    loss_sum=0.
    with torch.set_grad_enabled(training):
        for x,legal,target in data.batches(group):
            logits=model(x)
            assert logits.shape==legal.shape and torch.isfinite(logits).all()
            logits=logits.masked_fill(~legal,-torch.inf)
            loss=torch.nn.functional.cross_entropy(logits,target)
            if training:
                optimizer.zero_grad()
                loss.backward()
                optimizer.step()
            correct+=(logits.argmax(1)==target).sum().item()
            total+=len(x)
            loss_sum+=loss.item()*len(x)
    return dict(loss=round(loss_sum/total,4),accuracy=round(correct/total,4))


def policy(model):
    model.eval()
    @torch.inference_mode()
    def choose(history,options):
        logits=model(torch.tensor([observe(history)]))[0]
        def rank(move):
            i = index(move, (len(history)-1) % 2)
            return logits[i].item(), -i
        return max(options, key=rank)
    return choose


def export(model):
    model.eval()
    save_file(model.state_dict(),'weights.safetensors')
