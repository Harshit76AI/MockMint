"""
MockMint — IBM Watsonx.ai Handler
SDK   : ibm-watsonx-ai 1.3.3
Auth  : Credentials(url, api_key)  →  ModelInference  [IBM Cloud SaaS]
Model : meta-llama/llama-3-3-70b-instruct
        (only supported model for interview use in au-syd region)

Available models in au-syd:
  - ibm/granite-8b-code-instruct
  - ibm/granite-guardian-3-8b
  - meta-llama/llama-3-3-70b-instruct  ← used here
"""

import os
import json
import re

from ibm_watsonx_ai import Credentials
from ibm_watsonx_ai.foundation_models import ModelInference
from ibm_watsonx_ai.metanames import GenTextParamsMetaNames as P

# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------
_DAI_TO_ML = {
    "us-south.dai.cloud.ibm.com": "https://us-south.ml.cloud.ibm.com",
    "eu-gb.dai.cloud.ibm.com":    "https://eu-gb.ml.cloud.ibm.com",
    "eu-de.dai.cloud.ibm.com":    "https://eu-de.ml.cloud.ibm.com",
    "jp-tok.dai.cloud.ibm.com":   "https://jp-tok.ml.cloud.ibm.com",
    "au-syd.dai.cloud.ibm.com":   "https://au-syd.ml.cloud.ibm.com",
}

_DEFAULT_URL   = "https://us-south.ml.cloud.ibm.com"
_DEFAULT_MODEL = "meta-llama/llama-3-3-70b-instruct"

# ---------------------------------------------------------------------------
# Singletons
# ---------------------------------------------------------------------------
_model_chat: ModelInference | None = None
_model_eval: ModelInference | None = None


def _clean_url(raw: str) -> str:
    """Strip whitespace/quotes/slashes and auto-correct dai→ml URLs."""
    url = raw.strip().strip('"').strip("'").rstrip("/")
    if not url.startswith("https://"):
        url = "https://" + url.lstrip("http://")
    host = url.replace("https://", "").split("/")[0]
    if host in _DAI_TO_ML:
        corrected = _DAI_TO_ML[host]
        print(f"  [MockMint] URL auto-corrected: {url} → {corrected}")
        return corrected
    if "ml.cloud.ibm.com" not in host:
        print(f"  [MockMint] Unknown URL '{url}', using default {_DEFAULT_URL}")
        return _DEFAULT_URL
    return url


def _make_model(temperature: float) -> ModelInference:
    """Create a ModelInference instance using IBM Cloud SaaS credentials."""
    api_key    = os.environ.get("IBM_API_KEY",        "").strip().strip('"').strip("'")
    project_id = os.environ.get("WATSONX_PROJECT_ID", "").strip().strip('"').strip("'")
    raw_url    = os.environ.get("WATSONX_URL",        _DEFAULT_URL)
    model_id   = os.environ.get("GRANITE_MODEL_ID",   _DEFAULT_MODEL).strip()

    if not api_key:
        raise EnvironmentError("IBM_API_KEY not found in .env file.")
    if not project_id:
        raise EnvironmentError("WATSONX_PROJECT_ID not found in .env file.")

    url = _clean_url(raw_url)

    print(f"  [MockMint] Initialising model  : {model_id}")
    print(f"  [MockMint] Endpoint            : {url}")
    print(f"  [MockMint] Project ID          : {project_id[:8]}...")
    print(f"  [MockMint] Temperature         : {temperature}")

    creds = Credentials(url=url, api_key=api_key)

    return ModelInference(
        model_id=model_id,
        credentials=creds,
        project_id=project_id,
        params={
            P.MAX_NEW_TOKENS:     1024,
            P.TEMPERATURE:        temperature,
            P.TOP_P:              0.9,
            P.REPETITION_PENALTY: 1.1,
        },
    )


def _get_chat_model() -> ModelInference:
    global _model_chat
    if _model_chat is None:
        _model_chat = _make_model(temperature=0.7)
        print("  [MockMint] Chat model ready.")
    return _model_chat


def _get_eval_model() -> ModelInference:
    global _model_eval
    if _model_eval is None:
        _model_eval = _make_model(temperature=0.1)
        print("  [MockMint] Eval model ready.")
    return _model_eval


# ---------------------------------------------------------------------------
# Prompt builder — Llama-3 instruct format
# ---------------------------------------------------------------------------
def _build_prompt(system: str, history: list[dict]) -> str:
    parts = [
        "<|begin_of_text|>",
        f"<|start_header_id|>system<|end_header_id|>\n\n{system}<|eot_id|>\n",
    ]
    for turn in history:
        role = "user" if turn["role"] == "user" else "assistant"
        parts.append(
            f"<|start_header_id|>{role}<|end_header_id|>\n\n{turn['content']}<|eot_id|>\n"
        )
    parts.append("<|start_header_id|>assistant<|end_header_id|>\n\n")
    return "".join(parts)


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------
def generate_response(system_prompt: str, conversation_history: list[dict]) -> str:
    """Send a chat turn to the model and return its reply."""
    model  = _get_chat_model()
    prompt = _build_prompt(system_prompt, conversation_history)
    result = model.generate_text(prompt=prompt)
    return result.strip()


# ---------------------------------------------------------------------------
EVAL_SYSTEM = """You are an expert technical interview evaluator.
Respond with ONLY a valid JSON object — no markdown fences, no extra text:

{
  "technical_correctness": <integer 1-10>,
  "communication_clarity": <integer 1-10>,
  "tone": <integer 1-10>,
  "overall": <integer 1-10>,
  "feedback": "<one concise sentence of constructive feedback>"
}

Rubric:
- technical_correctness : accuracy and depth of technical answer (50% weight)
- communication_clarity : structure, logic, and articulation (30% weight)
- tone                  : professionalism and composure (20% weight)
- overall               : holistic weighted score"""


def evaluate_response(question: str, answer: str) -> dict:
    """Evaluate a candidate answer; returns structured scores dict."""
    model = _get_eval_model()
    prompt = _build_prompt(
        EVAL_SYSTEM,
        [{"role": "user",
          "content": f"Question: {question}\n\nCandidate Answer: {answer}"}]
    )
    raw = model.generate_text(prompt=prompt).strip()

    # Strip markdown code fences if model wraps output
    raw = re.sub(r"^```[a-zA-Z]*\n?", "", raw)
    raw = re.sub(r"\n?```$",           "", raw)

    try:
        data = json.loads(raw)
        for k in ("technical_correctness", "communication_clarity", "tone", "overall"):
            data[k] = max(1, min(10, int(data.get(k, 5))))
        data.setdefault("feedback", "No feedback provided.")
        return data
    except (json.JSONDecodeError, ValueError):
        return {
            "technical_correctness": 5,
            "communication_clarity": 5,
            "tone":                  5,
            "overall":               5,
            "feedback": "Could not parse evaluation — defaulting to neutral scores.",
        }
