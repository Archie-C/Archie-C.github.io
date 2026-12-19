from torch import nn


class Policy(nn.Module):
    def __init__(self,history=True):
        super().__init__()
        self.history=history
        self.embedding=nn.Embedding(11,8)
        self.cnn=nn.Sequential(nn.Conv2d(8,16,3,padding=1),nn.ReLU(),
                               nn.Conv2d(16,12,3,padding=1),nn.ReLU(),nn.Flatten())
        self.temporal=nn.GRU(432,64,batch_first=True) if history else nn.Linear(432,64)
        self.head=nn.Linear(64,1296)

    def forward(self,x):
        if not self.history:
            x=x[:,-1:]
        b,t=x.shape[:2]
        frames=self.embedding(x.flatten(0,1)).permute(0,3,1,2)
        features=self.cnn(frames).reshape(b,t,-1)
        if self.history:
            sequence,_=self.temporal(features)
            return self.head(sequence[:,-1])
        return self.head(self.temporal(features[:,0]).relu())


def create_model():
    return Policy()
