"""Event-triggered queue consumer and isolated inference image on Modal."""
from pathlib import Path, PurePosixPath
import os
import sys
import time
from functools import lru_cache

import modal

REMOTE_ROOT = PurePosixPath("/opt/rocket-repo")
REMOTE_WORKER = REMOTE_ROOT / "supabase/model-worker"
REMOTE_PRACTICAL = REMOTE_ROOT / "courses/deep-learning-aau/topics/03-neural-networks/exercises/practical-exercise"
app = modal.App("rocket-model-worker")

@lru_cache(maxsize=1)
def get_sandbox_image():
    # Twin Gates runs inside the Function. Rocket runs in a child process.
    # Only the worker image has the repository copy at REMOTE_WORKER.
    directory = Path(__file__).resolve().parent if modal.is_local() else REMOTE_WORKER
    return (modal.Image.debian_slim(python_version="3.11")
        .run_commands("pip install --index-url https://download.pytorch.org/whl/cpu torch==2.5.1")
        .pip_install("safetensors==0.4.5")
        .add_local_file(directory / "sandbox.py", "/opt/worker/sandbox.py", copy=True))

# Modal imports this module from /root in each Function container, including the
# lightweight web endpoint, which does not contain the repository. Only build
# image recipes where the repository exists: on the deployment machine and in
# the evaluator subprocess, which runs from the worker image's copied checkout.
if modal.is_local():
    ROOT = Path(__file__).resolve().parents[2]
    WORKER = ROOT / "supabase/model-worker"
    PRACTICAL = ROOT / "courses/deep-learning-aau/topics/03-neural-networks/exercises/practical-exercise"
    worker_image = modal.Image.debian_slim(python_version="3.11").pip_install("numpy==1.26.4", "modal==1.6.4")
    for filename in ("worker.py", "evaluate.py", "modal_app.py", "sandbox.py", "gates.py", "private_cases.py", "Dockerfile"):
        worker_image = worker_image.add_local_file(WORKER / filename, str(REMOTE_WORKER / filename), copy=True)
    game = ROOT / 'courses/deep-learning-aau/topics/06-neural-network-architectures/exercises/practical-exercise/game.py'
    worker_image = worker_image.add_local_file(game, str(REMOTE_WORKER / 'game.py'), copy=True)
    for filename in ("rocket_closed_loop.py", "rocket_runtime.py", "rocket_physics.py",
                     "rocket_scoring.py", "rocket_wind.py", "rocket_calibration.py", "rocket_sampling.py"):
        worker_image = worker_image.add_local_file(PRACTICAL / filename, str(REMOTE_PRACTICAL / filename), copy=True)
else:
    # The images are already selected when the deployed Functions start.
    worker_image = modal.Image.debian_slim(python_version="3.11")



@app.function(image=worker_image, secrets=[modal.Secret.from_name("rocket-model-worker")],
              timeout=1920, max_containers=1)
def consume_queue():
    # Import in the container, where the trusted simulator dependencies exist.
    sys.path.insert(0, str(REMOTE_WORKER))
    import worker
    os.environ["MODEL_BACKEND"] = "modal"
    worker.test_version(os.environ.get("MODEL_PRIVATE_SEED", ""))
    api = worker.API(os.environ.get("MODEL_WORKER_URL", ""), os.environ.get("MODEL_WORKER_TOKEN", ""))
    claim = api.json("claim", {"exercise": "nn-rocket"}).get("claim")
    if claim:
        worker.run_job(api, claim, 1800)


@app.function(image=worker_image, secrets=[modal.Secret.from_name("rocket-model-worker")],
              timeout=3600, max_containers=4, schedule=modal.Cron('0 */4 * * *'))
def consume_gates():
    # Match the UTC boundaries used by gate_tick. Notifications also wake this worker.
    sys.path.insert(0, str(REMOTE_WORKER))
    import gates
    import worker
    api = worker.API(os.environ.get("MODEL_WORKER_URL", ""), os.environ.get("MODEL_WORKER_TOKEN", ""))
    # Reuse this invocation while work remains. Reserve enough time for
    # a full 15-minute lease plus cleanup before the function timeout.
    cutoff = time.monotonic() + 2500
    while time.monotonic() < cutoff:
        if not gates.consume(api):
            return
    consume_gates.spawn()


@app.function(image=modal.Image.debian_slim(python_version="3.11").pip_install("fastapi[standard]"), timeout=60)
@modal.fastapi_endpoint(method="POST", requires_proxy_auth=True)
def notify_queued(exercise: str = "nn-rocket"):
    # The proxy-authenticated endpoint accepts only an exercise selector.
    if exercise == "twin-gates":
        consume_gates.spawn()
    elif exercise == "nn-rocket":
        consume_queue.spawn()
    else:
        return {"accepted": False}
    return {"accepted": True}
