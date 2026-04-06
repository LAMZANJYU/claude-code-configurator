#!/usr/bin/env python3
"""
Anthropic Messages API → Any Provider translator via litellm.
Based on the architecture of 1rgs/claude-code-proxy.

Usage:
    python translator.py --port 12345 --model openai/gpt-4o --api-key sk-xxx [--api-base https://...]
"""

import argparse
import json
import logging
import sys
import traceback
import uuid

import uvicorn
from fastapi import FastAPI, Request, HTTPException
from fastapi.responses import StreamingResponse, JSONResponse
from pydantic import BaseModel, Field, field_validator
from typing import List, Dict, Any, Optional, Union, Literal
import litellm

# ─── Logging ───────────────────────────────────────────────

logging.basicConfig(level=logging.WARNING, format="%(asctime)s - %(levelname)s - %(message)s")
logger = logging.getLogger(__name__)

for name in ("uvicorn", "uvicorn.access", "uvicorn.error"):
    logging.getLogger(name).setLevel(logging.WARNING)


class _BlockFilter(logging.Filter):
    def filter(self, record):
        blocked = ["LiteLLM completion()", "HTTP Request:", "selected model name"]
        if hasattr(record, "msg") and isinstance(record.msg, str):
            for phrase in blocked:
                if phrase in record.msg:
                    return False
        return True

logging.getLogger().addFilter(_BlockFilter())

# ─── App ────────────────────────────────────────────────────

app = FastAPI()

CONFIG = {
    "model": "",
    "api_key": "",
    "api_base": "",
}

# ─── Pydantic Models ────────────────────────────────────────

class ContentBlockText(BaseModel):
    type: Literal["text"]
    text: str

class ContentBlockImage(BaseModel):
    type: Literal["image"]
    source: Dict[str, Any]

class ContentBlockToolUse(BaseModel):
    type: Literal["tool_use"]
    id: str
    name: str
    input: Dict[str, Any]

class ContentBlockToolResult(BaseModel):
    type: Literal["tool_result"]
    tool_use_id: str
    content: Union[str, List[Dict[str, Any]], Dict[str, Any], List[Any], Any] = ""

class SystemContent(BaseModel):
    type: Literal["text"]
    text: str

class Message(BaseModel):
    role: Literal["user", "assistant"]
    content: Union[str, List[Union[ContentBlockText, ContentBlockImage, ContentBlockToolUse, ContentBlockToolResult, Dict[str, Any]]]]

class Tool(BaseModel):
    name: str
    description: Optional[str] = None
    input_schema: Dict[str, Any] = Field(default_factory=dict)

class ThinkingConfig(BaseModel):
    type: str = "enabled"
    budget_tokens: Optional[int] = None

class MessagesRequest(BaseModel):
    model: str
    max_tokens: int = 4096
    messages: List[Message]
    system: Optional[Union[str, List[SystemContent]]] = None
    stop_sequences: Optional[List[str]] = None
    stream: Optional[bool] = False
    temperature: Optional[float] = None
    top_p: Optional[float] = None
    top_k: Optional[int] = None
    metadata: Optional[Dict[str, Any]] = None
    tools: Optional[List[Tool]] = None
    tool_choice: Optional[Dict[str, Any]] = None
    thinking: Optional[Dict[str, Any]] = None

class TokenCountRequest(BaseModel):
    model: str
    messages: List[Message]
    system: Optional[Union[str, List[SystemContent]]] = None
    tools: Optional[List[Tool]] = None
    tool_choice: Optional[Dict[str, Any]] = None
    thinking: Optional[Dict[str, Any]] = None

class TokenCountResponse(BaseModel):
    input_tokens: int

# ─── Helpers ─────────────────────────────────────────────────

def _btype(block: Any) -> str:
    """Get block type — works for both Pydantic models and plain dicts."""
    if isinstance(block, dict):
        return block.get("type", "")
    return getattr(block, "type", "")


def _bval(block: Any, key: str, default: Any = None) -> Any:
    """Get block attribute — works for both Pydantic models and plain dicts."""
    if isinstance(block, dict):
        return block.get(key, default)
    return getattr(block, key, default)


def _sse(event: str, data: Any) -> str:
    return "event: {}\ndata: {}\n\n".format(event, json.dumps(data))


def _is_claude_model(model: str) -> bool:
    clean = model
    for prefix in ("anthropic/", "openai/", "gemini/", "openrouter/", "deepseek/", "ollama/"):
        if clean.startswith(prefix):
            clean = clean[len(prefix):]
    return clean.startswith("claude-")


def _clean_gemini_schema(schema: Any) -> Any:
    """Recursively remove fields Gemini doesn't support."""
    if isinstance(schema, dict):
        schema.pop("additionalProperties", None)
        schema.pop("default", None)
        if schema.get("type") == "string" and "format" in schema:
            allowed = {"enum", "date-time"}
            if schema["format"] not in allowed:
                schema.pop("format")
        for key, value in list(schema.items()):
            schema[key] = _clean_gemini_schema(value)
    elif isinstance(schema, list):
        return [_clean_gemini_schema(item) for item in schema]
    return schema


def _parse_tool_result_content(content: Any) -> str:
    """Normalize tool_result content into a plain string."""
    if content is None:
        return "No content provided"
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        parts = []
        for item in content:
            if isinstance(item, dict) and item.get("type") == "text":
                parts.append(item.get("text", ""))
            elif isinstance(item, str):
                parts.append(item)
            elif isinstance(item, dict):
                if "text" in item:
                    parts.append(item["text"])
                else:
                    try:
                        parts.append(json.dumps(item))
                    except Exception:
                        parts.append(str(item))
            else:
                parts.append(str(item))
        return "\n".join(parts).strip()
    if isinstance(content, dict):
        if content.get("type") == "text":
            return content.get("text", "")
        try:
            return json.dumps(content)
        except Exception:
            return str(content)
    return str(content)


# ─── Convert Anthropic → LiteLLM ────────────────────────────

def convert_anthropic_to_litellm(req: MessagesRequest) -> Dict[str, Any]:
    """Convert Anthropic Messages API request to litellm/OpenAI format."""
    is_gemini = req.model.startswith("gemini/")
    messages = []

    # System prompt
    if req.system:
        if isinstance(req.system, str):
            messages.append({"role": "system", "content": req.system})
        elif isinstance(req.system, list):
            sys_text = "\n\n".join(
                block.text for block in req.system if hasattr(block, "text")
            ).strip()
            if sys_text:
                messages.append({"role": "system", "content": sys_text})

    for msg in req.messages:
        content = msg.content

        # Simple string content
        if isinstance(content, str):
            messages.append({"role": msg.role, "content": content})
            continue

        # ── User message with possible tool_result ──
        if msg.role == "user":
            has_tool_result = any(
                _btype(b) == "tool_result" for b in content
            )

            if has_tool_result:
                text_parts = []
                for block in content:
                    btype = _btype(block)
                    if btype == "text":
                        text_parts.append(_bval(block, "text", ""))
                    elif btype == "tool_result":
                        tool_id = _bval(block, "tool_use_id", "")
                        result_text = _parse_tool_result_content(
                            _bval(block, "content", "")
                        )
                        messages.append({
                            "role": "tool",
                            "tool_call_id": tool_id,
                            "content": result_text,
                        })
                if text_parts:
                    messages.append({
                        "role": "user",
                        "content": "\n".join(text_parts).strip(),
                    })
            else:
                # Regular user content: text + images
                parts = []
                for block in content:
                    btype = _btype(block)
                    if btype == "text":
                        parts.append({"type": "text", "text": _bval(block, "text", "")})
                    elif btype == "image":
                        source = _bval(block, "source", {})
                        if source.get("type") == "base64":
                            media = source.get("media_type", "image/png")
                            data = source.get("data", "")
                            parts.append({
                                "type": "image_url",
                                "image_url": {"url": "data:{};base64,{}".format(media, data)},
                            })
                if parts:
                    messages.append({"role": "user", "content": parts})
                else:
                    messages.append({"role": "user", "content": ""})

        # ── Assistant message ──
        elif msg.role == "assistant":
            if isinstance(content, list):
                text_parts = []
                tool_calls = []
                for block in content:
                    btype = _btype(block)
                    if btype == "text":
                        text_parts.append(_bval(block, "text", ""))
                    elif btype == "tool_use":
                        tool_calls.append({
                            "type": "function",
                            "id": _bval(block, "id", ""),
                            "function": {
                                "name": _bval(block, "name", ""),
                                "arguments": json.dumps(_bval(block, "input", {})),
                            },
                        })
                    # Skip thinking, redacted_thinking, and other Claude-specific blocks
                assistant_msg = {
                    "role": "assistant",
                    "content": "\n".join(text_parts) if text_parts else "",
                }
                if tool_calls:
                    assistant_msg["tool_calls"] = tool_calls
                messages.append(assistant_msg)
            else:
                messages.append({"role": "assistant", "content": content})

    # Cap max_tokens for non-Anthropic models
    max_tokens = req.max_tokens
    if not req.model.startswith("anthropic/"):
        max_tokens = min(max_tokens, 16384)

    litellm_req = {
        "model": CONFIG["model"],
        "messages": messages,
        "max_completion_tokens": max_tokens,
        "stream": req.stream,
    }

    if CONFIG["api_key"]:
        litellm_req["api_key"] = CONFIG["api_key"]
    if CONFIG["api_base"]:
        litellm_req["api_base"] = CONFIG["api_base"]

    if req.temperature is not None:
        litellm_req["temperature"] = req.temperature
    if req.top_p is not None:
        litellm_req["top_p"] = req.top_p
    if req.stop_sequences:
        litellm_req["stop"] = req.stop_sequences

    # ── Tools ──
    if req.tools:
        openai_tools = []
        for tool in req.tools:
            input_schema = tool.input_schema or {}
            if is_gemini:
                input_schema = _clean_gemini_schema(input_schema)
            openai_tools.append({
                "type": "function",
                "function": {
                    "name": tool.name,
                    "description": tool.description or "",
                    "parameters": input_schema,
                },
            })
        litellm_req["tools"] = openai_tools

    # ── Tool choice ──
    if req.tool_choice:
        tc = req.tool_choice
        if isinstance(tc, dict):
            tctype = tc.get("type", "")
            if tctype == "auto":
                litellm_req["tool_choice"] = "auto"
            elif tctype == "any":
                litellm_req["tool_choice"] = "required"
            elif tctype == "tool" and "name" in tc:
                litellm_req["tool_choice"] = {
                    "type": "function",
                    "function": {"name": tc["name"]},
                }
        elif tc == "auto":
            litellm_req["tool_choice"] = "auto"

    return litellm_req


# ─── Convert LiteLLM response → Anthropic format ────────────

def convert_litellm_to_anthropic(litellm_resp: Any, original_model: str) -> Dict[str, Any]:
    """Convert non-streaming litellm response to Anthropic Messages API format."""

    # Extract data — handle both object and dict
    if hasattr(litellm_resp, "choices"):
        choices = litellm_resp.choices
        message = choices[0].message if choices else None
        content_text = getattr(message, "content", None) or ""
        tool_calls = getattr(message, "tool_calls", None)
        finish_reason = choices[0].finish_reason if choices else "stop"
        usage = getattr(litellm_resp, "usage", None)
        resp_id = getattr(litellm_resp, "id", "msg_{}".format(uuid.uuid4().hex[:24]))
    else:
        resp_dict = litellm_resp if isinstance(litellm_resp, dict) else {}
        choices = resp_dict.get("choices", [{}])
        message = choices[0].get("message", {}) if choices else {}
        content_text = message.get("content", "") or ""
        tool_calls = message.get("tool_calls")
        finish_reason = choices[0].get("finish_reason", "stop") if choices else "stop"
        usage = resp_dict.get("usage")
        resp_id = resp_dict.get("id", "msg_{}".format(uuid.uuid4().hex[:24]))

    content = []

    if content_text:
        content.append({"type": "text", "text": content_text})

    if tool_calls:
        if not isinstance(tool_calls, list):
            tool_calls = [tool_calls]
        for tc in tool_calls:
            if isinstance(tc, dict):
                fn = tc.get("function", {})
                tc_id = tc.get("id", "toolu_{}".format(uuid.uuid4().hex[:24]))
                name = fn.get("name", "")
                arguments = fn.get("arguments", "{}")
            else:
                fn = getattr(tc, "function", None)
                tc_id = getattr(tc, "id", "toolu_{}".format(uuid.uuid4().hex[:24]))
                name = getattr(fn, "name", "") if fn else ""
                arguments = getattr(fn, "arguments", "{}") if fn else "{}"

            try:
                input_data = json.loads(arguments) if isinstance(arguments, str) else arguments
            except json.JSONDecodeError:
                input_data = {"raw": arguments}

            content.append({
                "type": "tool_use",
                "id": tc_id,
                "name": name,
                "input": input_data,
            })

    if not content:
        content.append({"type": "text", "text": ""})

    stop_reason = "end_turn"
    if finish_reason == "tool_calls":
        stop_reason = "tool_use"
    elif finish_reason == "length":
        stop_reason = "max_tokens"

    input_tokens = 0
    output_tokens = 0
    if usage:
        if isinstance(usage, dict):
            input_tokens = usage.get("prompt_tokens", 0)
            output_tokens = usage.get("completion_tokens", 0)
        else:
            input_tokens = getattr(usage, "prompt_tokens", 0)
            output_tokens = getattr(usage, "completion_tokens", 0)

    return {
        "id": resp_id,
        "type": "message",
        "role": "assistant",
        "content": content,
        "model": original_model,
        "stop_reason": stop_reason,
        "stop_sequence": None,
        "usage": {
            "input_tokens": input_tokens,
            "output_tokens": output_tokens,
            "cache_creation_input_tokens": 0,
            "cache_read_input_tokens": 0,
        },
    }


# ─── Streaming ──────────────────────────────────────────────

async def handle_streaming(response_generator, original_model: str):
    """Handle streaming responses from litellm and convert to Anthropic SSE format."""
    try:
        message_id = "msg_{}".format(uuid.uuid4().hex[:24])

        # message_start
        yield _sse("message_start", {
            "type": "message_start",
            "message": {
                "id": message_id,
                "type": "message",
                "role": "assistant",
                "model": CONFIG["model"],
                "content": [],
                "stop_reason": None,
                "stop_sequence": None,
                "usage": {
                    "input_tokens": 0,
                    "output_tokens": 0,
                    "cache_creation_input_tokens": 0,
                    "cache_read_input_tokens": 0,
                },
            },
        })

        # Open text block immediately
        yield _sse("content_block_start", {
            "type": "content_block_start",
            "index": 0,
            "content_block": {"type": "text", "text": ""},
        })

        # Ping (Anthropic does this)
        yield _sse("ping", {"type": "ping"})

        tool_index = None
        current_tool_call = None
        tool_content = ""
        accumulated_text = ""
        text_sent = False
        text_block_closed = False
        input_tokens = 0
        output_tokens = 0
        has_sent_stop_reason = False
        last_tool_idx = 0

        async for chunk in response_generator:
            try:
                # Usage from streaming chunk
                if hasattr(chunk, "usage") and chunk.usage is not None:
                    input_tokens = getattr(chunk.usage, "prompt_tokens", input_tokens)
                    output_tokens = getattr(chunk.usage, "completion_tokens", output_tokens)

                if not chunk.choices:
                    continue

                choice = chunk.choices[0]
                delta = getattr(choice, "delta", None)
                if delta is None:
                    continue

                finish_reason = getattr(choice, "finish_reason", None)

                # ── Text content ──
                delta_content = getattr(delta, "content", None)
                if delta_content is None and isinstance(delta, dict):
                    delta_content = delta.get("content")

                if delta_content is not None and delta_content != "":
                    accumulated_text += delta_content
                    if tool_index is None and not text_block_closed:
                        text_sent = True
                        output_tokens += 1
                        yield _sse("content_block_delta", {
                            "type": "content_block_delta",
                            "index": 0,
                            "delta": {"type": "text_delta", "text": delta_content},
                        })

                # ── Tool calls ──
                delta_tool_calls = getattr(delta, "tool_calls", None)
                if delta_tool_calls:
                    # First tool call — close text block
                    if tool_index is None:
                        if text_sent and not text_block_closed:
                            text_block_closed = True
                            yield _sse("content_block_stop", {
                                "type": "content_block_stop", "index": 0,
                            })
                        elif accumulated_text and not text_sent and not text_block_closed:
                            text_sent = True
                            yield _sse("content_block_delta", {
                                "type": "content_block_delta",
                                "index": 0,
                                "delta": {"type": "text_delta", "text": accumulated_text},
                            })
                            text_block_closed = True
                            yield _sse("content_block_stop", {
                                "type": "content_block_stop", "index": 0,
                            })
                        elif not text_block_closed:
                            text_block_closed = True
                            yield _sse("content_block_stop", {
                                "type": "content_block_stop", "index": 0,
                            })

                    if not isinstance(delta_tool_calls, list):
                        delta_tool_calls = [delta_tool_calls]

                    for tc in delta_tool_calls:
                        current_index = getattr(tc, "index", None)
                        if current_index is None and isinstance(tc, dict):
                            current_index = tc.get("index", 0)
                        if current_index is None:
                            current_index = 0

                        if tool_index is None or current_index != tool_index:
                            tool_index = current_index
                            last_tool_idx += 1
                            anthropic_tool_index = last_tool_idx

                            if isinstance(tc, dict):
                                fn = tc.get("function", {})
                                name = fn.get("name", "") if isinstance(fn, dict) else ""
                                tc_id = tc.get("id", "toolu_{}".format(uuid.uuid4().hex[:24]))
                            else:
                                fn = getattr(tc, "function", None)
                                name = getattr(fn, "name", "") if fn else ""
                                tc_id = getattr(tc, "id", "toolu_{}".format(uuid.uuid4().hex[:24]))

                            yield _sse("content_block_start", {
                                "type": "content_block_start",
                                "index": anthropic_tool_index,
                                "content_block": {
                                    "type": "tool_use",
                                    "id": tc_id,
                                    "name": name,
                                    "input": {},
                                },
                            })
                            current_tool_call = tc
                            tool_content = ""

                        # Arguments
                        if isinstance(tc, dict):
                            fn = tc.get("function", {})
                            arguments = fn.get("arguments", "") if isinstance(fn, dict) else ""
                        else:
                            fn = getattr(tc, "function", None)
                            arguments = getattr(fn, "arguments", "") if fn else ""

                        if arguments:
                            tool_content += arguments if isinstance(arguments, str) else ""
                            yield _sse("content_block_delta", {
                                "type": "content_block_delta",
                                "index": anthropic_tool_index,
                                "delta": {
                                    "type": "input_json_delta",
                                    "partial_json": arguments,
                                },
                            })

                # ── Finish ──
                if finish_reason and not has_sent_stop_reason:
                    has_sent_stop_reason = True

                    # Close tool blocks
                    if tool_index is not None:
                        for i in range(1, last_tool_idx + 1):
                            yield _sse("content_block_stop", {
                                "type": "content_block_stop", "index": i,
                            })

                    # Close text block if still open
                    if not text_block_closed:
                        if accumulated_text and not text_sent:
                            yield _sse("content_block_delta", {
                                "type": "content_block_delta",
                                "index": 0,
                                "delta": {"type": "text_delta", "text": accumulated_text},
                            })
                        yield _sse("content_block_stop", {
                            "type": "content_block_stop", "index": 0,
                        })

                    stop_reason = "end_turn"
                    if finish_reason == "tool_calls":
                        stop_reason = "tool_use"
                    elif finish_reason == "length":
                        stop_reason = "max_tokens"

                    yield _sse("message_delta", {
                        "type": "message_delta",
                        "delta": {"stop_reason": stop_reason, "stop_sequence": None},
                        "usage": {"output_tokens": output_tokens},
                    })
                    yield _sse("message_stop", {"type": "message_stop"})
                    yield "data: [DONE]\n\n"
                    return

            except Exception as e:
                logger.error("Error processing chunk: {}".format(str(e)))
                continue

        # Fallback — no finish_reason received
        if not has_sent_stop_reason:
            if tool_index is not None:
                for i in range(1, last_tool_idx + 1):
                    yield _sse("content_block_stop", {"type": "content_block_stop", "index": i})

            yield _sse("content_block_stop", {"type": "content_block_stop", "index": 0})

            yield _sse("message_delta", {
                "type": "message_delta",
                "delta": {"stop_reason": "end_turn", "stop_sequence": None},
                "usage": {"output_tokens": output_tokens},
            })
            yield _sse("message_stop", {"type": "message_stop"})
            yield "data: [DONE]\n\n"

    except Exception as e:
        traceback.print_exc(file=sys.stderr)
        yield _sse("message_delta", {
            "type": "message_delta",
            "delta": {"stop_reason": "error", "stop_sequence": None},
            "usage": {"output_tokens": 0},
        })
        yield _sse("message_stop", {"type": "message_stop"})
        yield "data: [DONE]\n\n"


# ─── Endpoints ──────────────────────────────────────────────

@app.get("/health")
async def health():
    return {"status": "ok", "model": CONFIG["model"]}


@app.post("/config")
async def update_config(request: Request):
    """Hot-reload config without restarting the process."""
    try:
        body = await request.json()
    except Exception:
        return JSONResponse({"error": "Invalid JSON"}, status_code=400)

    if "model" in body:
        CONFIG["model"] = body["model"]
    if "api_key" in body:
        CONFIG["api_key"] = body["api_key"]
    if "api_base" in body:
        CONFIG["api_base"] = body["api_base"]

    print("[config] updated: model={}, api_base={}".format(
        CONFIG["model"],
        CONFIG["api_base"][:30] if CONFIG["api_base"] else "(none)"
    ), file=sys.stderr)

    return {"status": "ok", "model": CONFIG["model"]}


@app.post("/v1/messages")
async def create_message(request: MessagesRequest, raw_request: Request):
    try:
        original_model = request.model

        litellm_req = convert_anthropic_to_litellm(request)

        print("[req] model={} → {} | stream={} | tools={} | messages={}".format(
            original_model, litellm_req["model"],
            request.stream,
            len(request.tools) if request.tools else 0,
            len(litellm_req["messages"]),
        ), file=sys.stderr)

        if request.stream:
            response_generator = await litellm.acompletion(**litellm_req)
            return StreamingResponse(
                handle_streaming(response_generator, original_model),
                media_type="text/event-stream",
                headers={"Cache-Control": "no-cache", "Connection": "keep-alive"},
            )
        else:
            litellm_resp = litellm.completion(**litellm_req)
            anthropic_resp = convert_litellm_to_anthropic(litellm_resp, original_model)
            return JSONResponse(anthropic_resp)

    except Exception as e:
        traceback.print_exc(file=sys.stderr)
        error_detail = {
            "error": {
                "type": "api_error",
                "message": str(e),
            }
        }
        return JSONResponse(error_detail, status_code=502)


@app.post("/v1/messages/count_tokens")
async def count_tokens(request: TokenCountRequest, raw_request: Request):
    """Token counting endpoint that Claude Code calls."""
    try:
        # Build a minimal MessagesRequest to reuse conversion
        converted = convert_anthropic_to_litellm(MessagesRequest(
            model=request.model,
            max_tokens=100,
            messages=request.messages,
            system=request.system,
            tools=request.tools,
            tool_choice=request.tool_choice,
            thinking=request.thinking,
        ))

        try:
            from litellm import token_counter
            token_count = token_counter(
                model=converted["model"],
                messages=converted["messages"],
            )
            return TokenCountResponse(input_tokens=token_count)
        except ImportError:
            # Fallback: rough approximation
            total = 0
            for msg in converted["messages"]:
                content = msg.get("content", "")
                if isinstance(content, str):
                    total += len(content) // 4
                elif isinstance(content, list):
                    for part in content:
                        if isinstance(part, dict):
                            total += len(str(part)) // 4
            return TokenCountResponse(input_tokens=max(total, 100))

    except Exception as e:
        traceback.print_exc(file=sys.stderr)
        return TokenCountResponse(input_tokens=1000)


@app.api_route("/{path:path}", methods=["GET", "POST", "PUT", "DELETE"])
async def catch_all(request: Request, path: str):
    return JSONResponse({"error": "Endpoint /{} not supported".format(path)}, status_code=404)


# ─── Main ───────────────────────────────────────────────────

def main():
    parser = argparse.ArgumentParser(description="Anthropic Messages API translator")
    parser.add_argument("--port", type=int, required=True)
    parser.add_argument("--model", type=str, required=True)
    parser.add_argument("--api-key", type=str, default="")
    parser.add_argument("--api-base", type=str, default="")
    args = parser.parse_args()

    CONFIG["model"] = args.model
    CONFIG["api_key"] = args.api_key
    CONFIG["api_base"] = args.api_base

    print("Translator starting: port={}, model={}".format(args.port, args.model), file=sys.stderr)
    uvicorn.run(app, host="127.0.0.1", port=args.port, log_level="warning")


if __name__ == "__main__":
    main()
