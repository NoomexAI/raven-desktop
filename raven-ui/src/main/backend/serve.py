"""Run the installed RAVEN app on a private loopback port for Electron."""

from dataclasses import replace
from functools import lru_cache
from importlib.util import find_spec
from itertools import islice
from pathlib import Path
import json
import logging
from logging.handlers import RotatingFileHandler
import os
import re
import socket
import sys
from threading import Thread
from typing import Annotated

import uvicorn
import runpy
from fastapi import Depends, HTTPException, Query
from llama_index.core.node_parser.text.utils import split_by_sentence_tokenizer
from nraven import Raven
from nraven.core.config import load_system_config
from nraven.server.app import create_app
from nraven.server.dependencies import lease_raven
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


async def sidebar_conversations(
    raven: Annotated[Raven, Depends(lease_raven)],
    after_conversation_id: str | None = None,
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
) -> dict:
    # The installed package orders its catalog by last_edited and conversation_id.
    records = raven.list_conversations()
    start = 0
    pinned = []
    if after_conversation_id is None:
        pinned = sorted(
            (record for record in records if record["pinned"]),
            key=lambda record: (record["created_at"], record["conversation_id"]),
            reverse=True,
        )
    else:
        start = next(
            (index + 1 for index, record in enumerate(records)
             if record["conversation_id"] == after_conversation_id),
            -1,
        )
        if start < 0:
            raise HTTPException(404, "The conversation page changed. Refresh to continue.")
    recent = list(islice(
        (record for record in islice(records, start, None) if not record["pinned"]),
        limit + 1,
    ))
    return {
        "pinned": pinned,
        "items": recent[:limit],
        "next_cursor": recent[limit - 1]["conversation_id"] if len(recent) > limit else None,
    }


class BootstrapServer(uvicorn.Server):
    async def startup(self, sockets: list[socket.socket] | None = None) -> None:
        await super().startup(sockets)
        if self.started:
            logging.disable(sys.maxsize)


def main() -> None:
    home = Path(sys.argv[1]).resolve()
    configuration_path = sys.argv[2] if len(sys.argv) > 2 else str(Path(__file__).with_name("configuration.py"))
    configuration = runpy.run_path(configuration_path)
    lock = ServerOwnershipLock(home / "temp" / "server_auth" / "server.lock")
    lock.acquire()
    logging_disabled = True
    try:
        settings = replace(load_system_config(home), host="127.0.0.1")
        logging_path = home / "system_settings" / "desktop_logging.json"
        logging_content = logging_path.read_bytes() if logging_path.exists() else b"{}"
        log_level = configuration["desktop_log_level"](settings.log_level, logging_content)
        logging_disabled = log_level == "none"
        bootstrap_diagnostics = (
            logging_disabled and len(sys.argv) > 4 and sys.argv[4] == "--bootstrap-diagnostics"
        )
        handlers = [logging.NullHandler()]
        if not logging_disabled:
            settings = replace(settings, log_level=log_level)
            logs = Path(sys.argv[3]).resolve()
            logs.mkdir(parents=True, exist_ok=True)
            handlers = [RotatingFileHandler(
                logs / "raven.log", maxBytes=5 * 1024 * 1024, backupCount=3, encoding="utf-8"
            ), logging.StreamHandler()]
        elif bootstrap_diagnostics:
            handlers = [logging.StreamHandler()]
        output_level = logging.ERROR if bootstrap_diagnostics else settings.log_level.upper()
        for handler in handlers:
            handler.setLevel(output_level)
        logging.disable(sys.maxsize if logging_disabled and not bootstrap_diagnostics else logging.NOTSET)
        logging.basicConfig(
            level=output_level,
            format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
            handlers=handlers,
            force=True,
        )
        # Initialize the sentence tokenizer before Uvicorn loads its HTTP protocol.
        split_by_sentence_tokenizer()("RAVEN is ready.")
        app = create_app(home, settings)
        configuration["install_configuration_routes"](app, home, settings, logging_disabled)
        app.add_api_route(
            "/api/v1/desktop/litellm-catalog", litellm_catalog, methods=["GET"]
        )
        app.add_api_route(
            "/api/v1/desktop/conversations", sidebar_conversations, methods=["GET"]
        )
        server_type = BootstrapServer if bootstrap_diagnostics else uvicorn.Server
        server = server_type(uvicorn.Config(
            app, access_log=False, log_config=None,
            log_level="error" if bootstrap_diagnostics else settings.log_level,
            timeout_graceful_shutdown=5,
        ))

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
    except Exception:
        if not logging_disabled:
            logging.getLogger(__name__).exception("RAVEN server failed")
        raise
    finally:
        lock.release()


if __name__ == "__main__":
    main()
