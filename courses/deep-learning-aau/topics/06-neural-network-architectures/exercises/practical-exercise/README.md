# Twin Gates | Neural Network Architectures

You must make **two informed changes** to the supplied MLP or its training procedure. At least one change must introduce **a CNN, an RNN or a learned embedding**.
For each change, explain what you expect it to improve and why. Then check your prediction against validation accuracy and results from games against the baseline.

For example, try a CNN with 3 × 3 filters to recognise nearby threats. Then test whether removing pooling helps the model distinguish a threat beside a gate from one in the centre.

Train a model to predict Fairy-Stockfish’s preferred move and compare its
playing strength with the supplied MLP. The download includes the recorded
games and a local referee. You can run the exercise on a CPU without
installing Fairy-Stockfish.

## Setup

Extract the ZIP and open a terminal in the `twin-gates` folder. Use Python
3.11 to create the virtual environment.

    python -m venv .venv

If you’re using PowerShell on Windows, activate the environment with
`.venv\Scripts\Activate.ps1`. On macOS or Linux, use `source .venv/bin/activate`.

You can now install the packages and open the notebook by running these
two commands in the same terminal.

    python -m pip install -r requirements.txt
    python -m jupyter notebook train.ipynb

## Running experiments

Run `train.ipynb` with the supplied `model.py` to establish a baseline.
The notebook retains the trained MLP for head-to-head matches. After
editing `model.py`, rerun sections 2–4 in the same kernel. If you change
the training settings, rerun from the settings cell instead. Restarting
the kernel or rerunning the setup cell clears the baseline.

Your model receives an integer tensor of shape `(B, 8, 6, 6)` containing
eight consecutive board positions per example. It should return logits
of shape `(B, 1296)`, one per source and destination pair. The training
loop and referee handle the legal move mask.

## Device selection

The notebook tells you which device it’s using. It tries CUDA first,
then Apple Metal (MPS), and falls back to the CPU. If you’d rather use
the CPU, set `device = torch.device("cpu")` in the settings cell and rerun
from there. Keep this choice in the notebook so your player can also run
on the arena’s CPU.

If you have an NVIDIA GPU but the notebook says it’s using the CPU, check
whether the notebook’s Python environment has a version of PyTorch that
supports CUDA. For example, on Windows or Linux with a compatible driver,
you can install the [PyTorch 2.5.1 build for CUDA 12.4](https://pytorch.org/get-started/previous-versions/)
by running this command in the environment you activated earlier. Restart
the notebook kernel afterwards.

    python -m pip install --force-reinstall --no-deps torch==2.5.1 --index-url https://download.pytorch.org/whl/cu124

## How to win

You can checkmate the other king or move your own king safely onto a gate.
White’s gates are b5 and e5, while Black’s are b2 and e2.

Pawns move one square forward, capture diagonally and become queens when
they reach the far side. They can’t move two squares on their first turn.
There’s no castling or en passant.

The game ends in a draw if there’s a stalemate, if the same position comes
up three times with the same side to move, or if the players make 80 moves
between them without a winner.

## Enter the class tournament

Save a public display name on the exercise page before you submit a model.
You can use a nickname. The arena reserves the default name `Anonymous`.

The last cell saves your weights in `weights.safetensors`. Upload that file
with the copy of `model.py` you used to train it. The arena only loads those
two files, so your model can use PyTorch and Python’s standard library but
can’t rely on the other files in this folder.

The arena calls `create_model()` without any arguments. It runs your player
on one CPU with 1 GiB of memory. Your code can be up to 128 KiB and your
weights up to 20 MiB. If your model takes too long to reply or returns
invalid scores, it loses that game.

Your first published player faces up to ten opponents. It plays each one
twice, once as White and once as Black. When you want to replace your
player, the new version has to beat the last one you published. It needs
two wins or a win and a draw to go through and face up to nine opponents.
Otherwise, the previous version keeps its place. You can replay both
games privately, and neither game affects your rating.

Each new player starts at 1200 Elo. An asterisk beside the rating means
the player has played fewer than 40 ranked games. Games against the
arena’s built-in players count too. If you bring back a previous entry,
it keeps its record. The arena uses a K value of 32 when updating Elo.

Every four hours, the arena pairs your player with another entry for two
games, swapping colours for the second game. You’ll usually play someone
close to your rating. About 15% of the time the arena picks an opponent
at random. If there’s an odd number of players, you’ll take turns sitting
out a round. The class plays one final round after the submission deadline.

Other students can see your display name and the moves in your public
games. Your model files stay private. Choose a nickname and keep your
browser cookies so you can manage your entries when you come back.

## Dataset and game records

The notebook starts with `quick.npz`, which contains the first 500 games.
When you’re ready to train on all 20,000 games, set `DATASET = 'full.npz'`.
The larger file already includes those first 500 games.

Both files store the boards as small integers (`uint8`), along with the
move number within each game, the legal moves packed into bits, the
engine’s preferred move and the split each example belongs to. A split
of 0 means training, 1 means validation and 2 means testing. The code in
`lab.py` puts the boards in order from the current player’s point of view
and makes sure each history comes from a single game.

We keep games with the same first four moves in the same split. You can
still see the same position in different splits, for example when two
games start differently and reach the same board a few moves later.

If you open `games.jsonl.gz`, each line describes one game. You’ll find the
random seed, the moves the players made in UCI notation, the moves the
engine preferred and its scores from the side to move. Scores are given
in centipawns (`cp`) or as a distance to checkmate (`mate`). Each record
also tells you how the game ended and who won. White is 0, Black is 1 and
a draw is `null`.

Fairy-Stockfish 14 searched to depth 3 with MultiPV set to 3. We sometimes
played a different move from the engine’s first choice, especially near
the start, to get a wider range of positions. The training target is still
the engine’s first choice. With such a short search, it can miss good moves.

You only need the commands below if you want to generate the games
yourself. Run them from this folder with the official Fairy-Stockfish 14
executable and the supplied `twingates.ini`. These commands replace the
game records and training files, so use a separate copy of the folder
if you’d like to keep the originals.

    python generate.py /absolute/path/to/engine games.jsonl.gz
    python prepare.py
