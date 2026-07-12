# 🪙 MockMint — AI Mock Interview Platform

> Powered by **IBM Watsonx.ai** · IBM **Granite** Models · Flask · Chart.js

MockMint is a production-ready, AI-powered mock interview web application. It simulates real interview experiences with adaptive difficulty, live performance scoring, and an analytics dashboard.

---

## ✨ Features

| Feature | Description |
|---|---|
| 🎭 **Staged Stress-Level Selector** | Three interview modes (Friendly HR / Standard Technical / High-Stress Panel) that dynamically alter the Granite model's system prompt persona |
| 📊 **Granular Performance Ledger** | Every answer is evaluated by Granite into structured JSON (Technical Correctness, Clarity, Tone) and rendered live on the dashboard |
| 🔀 **Adaptive Pivot System** | Scores < 4/10 → next question automatically lowers difficulty; scores ≥ 8/10 → difficulty escalates |
| 💬 **Chat UI** | Real-time interview chat with typing indicators and bubble-style messages |
| 📈 **Analytics Dashboard** | KPI cards, animated line + radar Chart.js charts, and a detailed ledger table |
| 👤 **Profile Manager** | Candidate profile (name, role, stack, bio) persisted to localStorage and injected into interview context |
| 🔧 **AGENT_INSTRUCTIONS** | Single config block in `app.py` to customise topics, industries, rubrics, safety rails, and stress personas |

---

## 🏗️ Project Structure

```
MockMint/
├── app.py                    ← Flask app + AGENT_INSTRUCTIONS + all API routes
├── requirements.txt          ← Python dependencies
├── .env.template             ← Environment variable template (copy → .env)
├── utils/
│   ├── __init__.py
│   └── watsonx_handler.py    ← IBM Watsonx.ai SDK wrapper + evaluation logic
├── templates/
│   └── index.html            ← Single-page app HTML (Chat, Analytics, Profile panels)
└── static/
    ├── css/
    │   └── style.css         ← Dark theme + glassmorphism design system
    └── js/
        └── app.js            ← Frontend logic: chat, charts, profile, state
```

---

## 🚀 Local Deployment — Step by Step

### Prerequisites

- Python **3.10 or higher**
- An **IBM Cloud account** (free tier works)
- An **IBM Watsonx.ai project** with the `ibm/granite-13b-chat-v2` model enabled

---

### Step 1 — Clone / download the project

```bash
cd MockMint
```

---

### Step 2 — Create & activate a virtual environment

```bash
# Windows
python -m venv venv
venv\Scripts\activate

# macOS / Linux
python3 -m venv venv
source venv/bin/activate
```

---

### Step 3 — Install dependencies

```bash
pip install -r requirements.txt
```

---

### Step 4 — Configure environment variables

```bash
cp .env.template .env
```

Now open `.env` and fill in your credentials:

| Variable | Where to find it |
|---|---|
| `IBM_API_KEY` | IBM Cloud Console → **Manage** → **Access (IAM)** → **API Keys** → Create |
| `WATSONX_PROJECT_ID` | Watsonx.ai → **Projects** → your project → **Manage** tab → Project ID |
| `WATSONX_URL` | Keep as `https://us-south.ml.cloud.ibm.com` (Dallas) or change region |
| `FLASK_SECRET_KEY` | Run `python -c "import secrets; print(secrets.token_hex(32))"` |
| `GRANITE_MODEL_ID` | Default: `ibm/granite-13b-chat-v2`. Change if you have access to another. |

```env
IBM_API_KEY=your_actual_api_key
WATSONX_PROJECT_ID=your_project_id
WATSONX_URL=https://us-south.ml.cloud.ibm.com
FLASK_SECRET_KEY=super_random_secret_32chars
FLASK_ENV=development
GRANITE_MODEL_ID=ibm/granite-13b-chat-v2
```

---

### Step 5 — Run the application

```bash
python app.py
```

You should see:

```
╔══════════════════════════════════════════════╗
║   MockMint — AI Mock Interview Platform       ║
║   IBM Watsonx.ai  ×  Granite Models           ║
╚══════════════════════════════════════════════╝
→ Local:   http://127.0.0.1:5000
→ Env:     development
```

Open **http://127.0.0.1:5000** in your browser.

---

### Step 6 — Use the Application

1. **(Optional)** Go to the **Profile** tab and fill in your details.
2. Select an **interview mode** from the top dropdown.
3. Click **Start Interview** on the Chat tab.
4. Answer questions in the text input (Enter to send, Shift+Enter for new line).
5. After each answer, the **Live Score** sidebar updates in real time.
6. Switch to the **Analytics** tab to see your full performance ledger and charts.

---

## 🔧 Customising Agent Behaviour

Open `app.py` and locate the **`AGENT_INSTRUCTIONS`** dictionary (around line 23).

```python
AGENT_INSTRUCTIONS = {
    "technical_topics":  [...],   # Add/remove topics
    "industry_focus":    [...],   # Sectors to tailor questions toward
    "hiring_rubrics":    {...},   # Evaluation criteria text
    "safety_rails":      [...],   # Things the agent must never do
    "stress_levels":     {...},   # Edit personas / prompts per mode
    "adaptive_pivot":    {...},   # Change score thresholds (default: 4 / 8)
}
```

No other files need to change — all behaviour flows from this single config block.

---

## 🌐 Production Deployment

### Using Gunicorn (Linux/macOS)

```bash
gunicorn -w 4 -b 0.0.0.0:8000 app:app
```

### Using Docker

```dockerfile
FROM python:3.11-slim
WORKDIR /app
COPY . .
RUN pip install -r requirements.txt
EXPOSE 5000
CMD ["gunicorn", "-w", "2", "-b", "0.0.0.0:5000", "app:app"]
```

```bash
docker build -t mockmint .
docker run -p 5000:5000 --env-file .env mockmint
```

> ⚠️ **Never commit your `.env` file.** Add it to `.gitignore`.

---

## 🔌 API Reference

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/` | Serves the main SPA |
| `POST` | `/api/session/new` | Creates a new interview session |
| `POST` | `/api/chat` | Sends a message, returns reply + evaluation |
| `GET` | `/api/analytics/<session_id>` | Returns the full score ledger |
| `POST` | `/api/session/reset` | Resets session for a fresh interview |
| `GET` | `/api/stress_levels` | Returns available stress level options |

---

## 📦 Dependencies

| Package | Version | Purpose |
|---|---|---|
| `flask` | 3.0.3 | Web framework |
| `flask-cors` | 4.0.1 | Cross-origin requests |
| `python-dotenv` | 1.0.1 | `.env` file loading |
| `ibm-watsonx-ai` | 1.1.2 | IBM Watsonx.ai SDK |
| `gunicorn` | 22.0.0 | Production WSGI server |

---

## 🛡️ Security Notes

- API keys are loaded from `.env` only — never hardcoded.
- Safety rails are injected into every system prompt.
- The evaluation JSON is server-side only — the candidate never sees raw scores in the chat.
- Sessions are in-memory (suitable for dev); replace `_sessions` dict with Redis for production.

---

*Built with IBM Watsonx.ai · IBM Granite Models · Flask · Chart.js · Bootstrap 5*
