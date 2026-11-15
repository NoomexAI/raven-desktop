"""Run the installed RAVEN app on a private loopback port for Electron."""

from dataclasses import replace
from pathlib import Path
import json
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

        def stop_on_parent_close() -> None:
            sys.stdin.buffer.read()
            server.should_exit = True

        with socket.socket() as listener:
            listener.bind(("127.0.0.1", 0))
            port = listener.getsockname()[1]
            Thread(target=stop_on_parent_close, daemon=True).start()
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
