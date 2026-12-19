# Twin Gates | Neural Network Architectures

Extract the ZIP. Open a terminal in the twin-gates folder. Use Python 3.11 and run
`python -m venv .venv`. Activate with `.venv\Scripts\Activate.ps1` on Windows
or `source .venv/bin/activate` on macOS and Linux. Then run

    python -m pip install -r requirements.txt
    python -m jupyter notebook train.ipynb

Complete the three TODOs in model.py. Keep all files together. No engine or GPU
is required. The server imports model.py alone and calls create_model() with no
arguments. Use only PyTorch and Python's standard library in that file.
Use the notebook to save weights.safetensors. Upload both files together
(128 KiB source, 20 MiB weights). The evaluator runs on one CPU with 1 GiB RAM.

Win by checkmate or a safe king move to b5/e5 for White or b2/e2 for Black.
Pawns take one step, capture diagonally and promote to queens. No castling,
double pawn move or en passant. Stalemate, threefold repetition and 80 plies
are draws. The referee picks the highest-scoring legal move. Invalid inference
or a timeout forfeits the game.

## Data

quick.npz contains the first 500 games, also included in full.npz. Each archive
has uint8 boards in absolute coordinates, ply offsets, bit-packed legal masks,
integer targets and split IDs (0 train, 1 validation, 2 test). lab.py constructs
player-relative histories without crossing game boundaries. Keep the assigned
split even if you switch datasets.

games.jsonl.gz contains all 20,000 games. Each JSON line records a seed,
played UCI moves, preferred moves (labels), engine scores (cp or mate, from
the moving side), winner (0 White, 1 Black, null draw) and termination reason.
Fairy-Stockfish 14 searched to depth 3 with MultiPV 3. Early exploration and
occasional alternate moves diversify positions. The labels are shallow engine
choices and can be wrong. The first four plies determine the split. Earlier
positions and transpositions can still recur across splits.

Optional regeneration from this folder with the official Fairy-Stockfish 14
executable and its version-specific twingates.ini

    python generate.py /absolute/path/to/engine games.jsonl.gz
    python prepare.py

The class Elo starts at 1200 with K=32. An asterisk marks a provisional rating
until 40 ranked games. Every four hours, active models play one opponent
twice with colours reversed. Most opponents have similar ratings, with a
15% chance of a random pairing. Byes rotate when the class size is odd.
One final round follows the submission deadline.

Your first publication plays up to
ten opponents twice each. A replacement must beat your last published model
in a private, unrated two-game match with colours reversed. Two wins or a win
and a draw qualify it for up to nine opponents twice each. A tie or loss keeps
your previous entry. Review the qualifier replays before submitting a revision.
Restoring an existing submission preserves its record. Reference games count.
Public games reveal move sequences and display names. Model files stay
private. Use a nickname and keep your browser cookies to manage your entries.
