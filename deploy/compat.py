"""Build the ogres.app v0.2.5 compatibility client from the upstream release."""
from pathlib import Path
import subprocess
import sys

revision = "f7ebd6faae9a35205e1f86da8901fbd40220ab7e"
version = "v0.2.5"
dest = Path(sys.argv[1]) / version
dest.mkdir(parents=True, exist_ok=True)


def asset(name):
    return subprocess.check_output(["git", "show", f"{revision}:release/{version}/{name}"])


# Keep the room protocol and serialized state of the host's exact release.
# Force ArrayBuffer delivery so that the decoder does not await Blob reads.
js = asset("ogres.app.js").decode()
for old, new in [
    ('"/release/v0.2.5/', '"/ogres/release/v0.2.5/'),
    ('fetch("/releases.txt")', 'fetch("/ogres/release/v0.2.5/releases.txt")'),
    ('wss://ogres.app/ws', 'wss://quizzical-instrument.com/ogres/upstream-ws'),
    ('new WebSocket(', 'openGameSocket('),
    ('p.data.arrayBuffer().then(function(q){return YH.decode(q)}',
     'Promise.resolve(p.data).then(function(q){return YH.decode(q)}'),
]:
    if old not in js:
        raise ValueError(f"Unexpected release bundle, missing {old!r}")
    js = js.replace(old, new)

socket = 'function openGameSocket(url){const ws=new WebSocket(url);ws.binaryType="arraybuffer";return ws}\n'
for name in ["icons.svg", "ogres.app.css"]:
    (dest / name).write_bytes(asset(name))
(dest / "ogres.app.js").write_text(socket + js)
(dest / "releases.txt").write_text(version + "\n")
