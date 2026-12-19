"""A working baseline for Twin Gates. The arena calls create_model()."""
from torch import nn


class Player(nn.Module):
    def __init__(self):
        super().__init__()
        self.network = nn.Sequential(
            nn.Flatten(),              # (B, 8, 6, 6) -> (B, 288)
            nn.Linear(8 * 6 * 6, 128),
            nn.ReLU(),
            nn.Linear(128, 36 * 36),   # One score per source and destination
        )

    def forward(self, boards):
        # Piece IDs run from 0 to 10. Scale them to [0, 1] for the MLP.
        # The training loop and referee handle illegal moves.
        return self.network(boards.float() / 10)


def create_model():
    return Player()
