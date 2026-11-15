"""Run the installed RAVEN app on a private loopback port for Electron."""

from dataclasses import replace
from pathlib import Path
import json
import os
import re
import socket
import sys
from threading import Thread

import uvicorn
from nraven.core.config import load_system_config
from nraven.server.app import create_app
from nraven.server.ownership import ServerOwnershipLock


def main() -> None:
    home = Path(sys.argv[1]).resolve()
    lock = ServerOwnershipLock(home / "temp" / "server_auth" / "server.lock")
    lock.acquire()
    try:
        settings = replace(load_system_config(home), host="127.0.0.1")
        app = create_app(home, settings)
        server = uvicorn.Server(uvicorn.Config(app, access_log=False, timeout_graceful_shutdown=5))

        def listen_to_parent() -> None:
            for line in sys.stdin.buffer:
                try:
                    command = json.loads(line)
                    ref = command["ref"]
                    value = command["value"]
                    if not re.fullmatch(r"RAVEN_DESKTOP_KEY_[0-9a-f]{32}", ref):
                        continue
                    if not isinstance(value, str) or not value or "\0" in value:
                        continue
                    os.environ[ref] = value
                    print("RAVEN_DESKTOP_KEY_READY " + ref, flush=True)
                except (KeyError, TypeError, ValueError):
                    continue
            server.should_exit = True

        with socket.socket() as listener:
            listener.bind(("127.0.0.1", 0))
            port = listener.getsockname()[1]
            Thread(target=listen_to_parent, daemon=True).start()
            # Electron consumes this line privately and probes readiness before serving IPC.
            print(
                "RAVEN_DESKTOP " + json.dumps({"port": port, "token": app.state.bearer_token}),
                flush=True,
            )
            server.run(sockets=[listener])
    finally:
        lock.release()


if __name__ == "__main__":
    main()
