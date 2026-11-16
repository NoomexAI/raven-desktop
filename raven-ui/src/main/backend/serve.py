"""Run the installed RAVEN app on a private loopback port for Electron."""

from dataclasses import replace
from functools import lru_cache
from importlib.util import find_spec
from pathlib import Path
import json
import os
import re
import socket
import sys
from threading import Thread

import uvicorn
from fastapi import HTTPException
from llama_index.core.node_parser.text.utils import split_by_sentence_tokenizer
from nraven.core.config import load_system_config
from nraven.server.app import create_app
from nraven.server.ownership import ServerOwnershipLock


@lru_cache(maxsize=1)
def litellm_catalog() -> dict:
    """Read the installed LiteLLM model map without importing LiteLLM or fetching updates."""
    package = find_spec("litellm")
    if package is None or package.origin is None:
        raise HTTPException(status_code=503, detail="LiteLLM is not installed.")
    catalog = Path(package.origin).with_name("model_prices_and_context_window_backup.json")
    try:
        entries = json.loads(catalog.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        raise HTTPException(status_code=503, detail="The bundled LiteLLM catalog is unavailable.") from None

    roles = {"chat": "llm", "embedding": "embedding"}
    result = {role: {} for role in roles.values()}
    for model, metadata in sorted(entries.items()):
        if not isinstance(metadata, dict) or model == "sample_spec":
            continue
        provider = metadata.get("litellm_provider")
        role = roles.get(metadata.get("mode"))
        if (
            not role
            or not isinstance(provider, str)
            or not re.fullmatch(r"[a-z0-9_-]+", provider)
            or provider in {"ollama", "ollama_chat"}
        ):
            continue
        entry = {"id": model}
        tool_calling = metadata.get("supports_function_calling")
        if role == "llm" and isinstance(tool_calling, bool):
            entry["toolCalling"] = tool_calling
        result[role].setdefault(provider, []).append(entry)
    return result


def main() -> None:
    home = Path(sys.argv[1]).resolve()
    lock = ServerOwnershipLock(home / "temp" / "server_auth" / "server.lock")
    lock.acquire()
    try:
        # Initialize the sentence tokenizer before Uvicorn loads its HTTP protocol.
        split_by_sentence_tokenizer()("RAVEN is ready.")
        settings = replace(load_system_config(home), host="127.0.0.1")
        app = create_app(home, settings)
        app.add_api_route(
            "/api/v1/desktop/litellm-catalog", litellm_catalog, methods=["GET"]
        )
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
