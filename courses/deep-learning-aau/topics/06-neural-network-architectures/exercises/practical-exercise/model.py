from torch import nn

HISTORY = True
WIDTH = 8


class Player(nn.Module):
    def __init__(self):
        super().__init__()
        self.embedding = None  # TODO 1: 11 piece IDs -> WIDTH features
        self.cnn = nn.Sequential(
            # TODO 2: insert a 3x3 convolution from WIDTH to 16 channels, padding 1
            nn.ReLU(), nn.Conv2d(16, 12, 3, padding=1), nn.ReLU(), nn.Flatten())
        self.temporal = None  # TODO 3: batch-first GRU, 12*6*6 inputs and 64 hidden units
        if not HISTORY:
            self.temporal = nn.Linear(432, 64)
        self.head = nn.Linear(64, 1296)

    def forward(self, boards):
        if self.embedding is None or self.temporal is None or len(self.cnn) != 5:
            raise NotImplementedError("Complete the three TODOs in model.py")
        if not HISTORY:
            boards = boards[:, -1:]
        b, t = boards.shape[:2]
        frames = self.embedding(boards.flatten(0, 1)).permute(0, 3, 1, 2)
        features = self.cnn(frames).reshape(b, t, -1)
        if HISTORY:
            sequence, _ = self.temporal(features)
            return self.head(sequence[:, -1])
        return self.head(self.temporal(features[:, 0]).relu())


def create_model():
    return Player()
