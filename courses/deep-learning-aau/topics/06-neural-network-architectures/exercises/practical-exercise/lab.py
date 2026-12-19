import numpy as np
import torch
from game import play, observe, index
from safetensors.torch import save_file


def training_device():
    if torch.cuda.is_available():
        return torch.device("cuda")
    if torch.backends.mps.is_available():
        return torch.device("mps")
    return torch.device("cpu")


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


def epoch(model, data, group, optimizer=None, *, batch_size=128):
    device = next(model.parameters()).device
    training=optimizer is not None
    model.train(training)
    total = 0
    correct = torch.zeros((), device=device, dtype=torch.long)
    loss_sum = torch.zeros((), device=device)
    finite = torch.ones((), device=device, dtype=torch.bool)
    with torch.set_grad_enabled(training):
        for x, legal, target in data.batches(group, batch_size):
            x, legal, target = (t.to(device, non_blocking=True) for t in (x, legal, target))
            logits=model(x)
            assert logits.shape==legal.shape
            finite &= torch.isfinite(logits.detach()).all()
            logits=logits.masked_fill(~legal,-torch.inf)
            loss=torch.nn.functional.cross_entropy(logits,target)
            if training:
                optimizer.zero_grad()
                loss.backward()
                optimizer.step()
            correct += (logits.detach().argmax(1) == target).sum()
            total+=len(x)
            loss_sum += loss.detach() * len(x)
    # Read metrics once per epoch to avoid synchronising the GPU every batch.
    if not finite.item():
        raise FloatingPointError("Model returned non-finite move scores")
    return dict(loss=round(loss_sum.item()/total,4),accuracy=round(correct.item()/total,4))


def policy(model):
    model.eval()
    @torch.inference_mode()
    def choose(history,options):
        device = next(model.parameters()).device
        logits = model(torch.tensor([observe(history)], device=device))[0].cpu()
        def rank(move):
            i = index(move, (len(history)-1) % 2)
            return logits[i].item(), -i
        return max(options, key=rank)
    return choose


def export(model):
    model.eval()
    weights = {k: v.detach().cpu().contiguous() for k, v in model.state_dict().items()}
    save_file(weights,'weights.safetensors')
