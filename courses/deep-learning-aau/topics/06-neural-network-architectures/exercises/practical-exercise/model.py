"""A working baseline for Twin Gates. The arena calls create_model()."""
from torch import nn

# This is your player class. If you want this to work online in the arena you must keep the name the same.
class Player(nn.Module):

    # Define your model architecture here. You can use any PyTorch modules you want, but the input and output shapes must be as in the exercise description.
    # You may find these useful:
    # nn.Conv2d, nn.Linear, nn.ReLU, nn.Flatten, nn.Sequential
    # nn.ReLU, nn.Sigmoid, nn.Tanh, nn.Softmax, nn.LogSoftmax
    # nn.RNN, nn.LSTM, nn.GRU
    # nn.Embedding, nn.LayerNorm, nn.BatchNorm1d, nn.Dropout
    # PyTorch documentation: https://pytorch.org/docs/stable/nn.html

    def __init__(self):
        super().__init__()
        self.network = nn.Sequential(
            # This is a very simple MLP. You should change this.
            # Flatten changes the shape from (B, 8, 6, 6) to (B, 288), where B is the batch size.
            nn.Flatten(),              # (B, 8, 6, 6) -> (B, 288)
            # This just takes a 288 dimensional input and outputs a 128 dimensional vector.
            nn.Linear(8 * 6 * 6, 128),
            nn.ReLU(),
            # This outputs a score for each possible move.
            nn.Linear(128, 36 * 36),   # One score per source and destination
        )

    def forward(self, boards):
        # Piece IDs run from 0 to 10. Scale them to [0, 1] for the MLP.
        # The training loop and referee handle illegal moves.
        return self.network(boards.float() / 10)


def create_model():
    return Player()
