# AI question packs

Managers can generate question packs (quizzes) with an AI model, add AI-written questions to existing packs, rewrite a selection of questions with a prompt in the quiz editor, and illustrate questions with free pictures. These features are hidden until a provider is configured.

## Setup

Set these variables in your `.env` (see [Configuration](configuration.md)) and restart Razzia:

| Variable             | Default                                        | What it does                                                                                                                                 |
| -------------------- | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `AI_PROVIDER`        | _(empty: AI off)_                              | `anthropic` for Claude, or `openai` for any OpenAI-compatible API (OpenAI, Open WebUI, Ollama, LM Studio, OpenRouter, Mistral, Groq, vLLM…). |
| `AI_API_KEY`         | _(none)_                                       | API key of the provider. With `anthropic`, falls back to `ANTHROPIC_API_KEY`. Can be left empty for local servers that need no key.          |
| `AI_MODEL`           | `claude-opus-5-5` (anthropic)                  | Model to use. **Required** with `openai`, e.g. `gpt-4o`, `llama3.1:8b`, or the model id shown in Open WebUI.                                 |
| `AI_BASE_URL`        | Anthropic API / `https://api.openai.com/v1`    | Root of the API. Requests go to `<AI_BASE_URL>/chat/completions` with `openai`.                                                              |
| `AI_MAX_QUESTIONS`   | `30`                                           | Most questions a manager can request at once (1–50).                                                                                         |
| `AI_TIMEOUT`         | `180`                                          | Seconds to wait for the model before giving up.                                                                                              |
| `AI_MAX_TOKENS`      | `16000` (anthropic), provider default (openai) | Output token limit. Raise it if large packs come back cut off.                                                                               |
| `AI_EFFORT`          | _(model default)_                              | `anthropic` only: `low`, `medium`, `high`, `xhigh` or `max`. Lower is faster and cheaper. Leave empty for models that do not support effort. |
| `AI_IMAGES`          | `wikimedia`                                    | Where pictures come from when a manager asks for them: `wikimedia` (Wikimedia Commons) or `off` to hide the option.                          |
| `AI_RESPONSE_FORMAT` | `json_schema`                                  | `openai` only: `json_schema`, `json_object` or `none`. If the server rejects the format, Razzia retries once without it.                     |

### Open WebUI

Open WebUI exposes an OpenAI-compatible API under `/api`. Create an API key in **Settings → Account → API keys** (an admin may need to enable API keys first), then:

```bash
AI_PROVIDER=openai
AI_BASE_URL=https://openwebui.example.com/api
AI_API_KEY=sk-...
AI_MODEL=llama3.1:8b   # the model id as listed in Open WebUI
```

Running Razzia in Docker next to Open WebUI on the same host? Use a URL the container can reach, e.g. `http://host.docker.internal:3000/api` or the Open WebUI service name on a shared Docker network, not `localhost`.

Small local models make more mistakes: Razzia drops the questions it cannot repair and tells you how many it discarded. Models of 8B parameters and up give much better packs.

### Anthropic (Claude)

```bash
AI_PROVIDER=anthropic
AI_API_KEY=sk-ant-...
# AI_MODEL=claude-opus-5-5
```

Claude answers through structured outputs, so its replies always match the expected format.

## Using it

In the manager dashboard, open the **Quizz** tab:

- **✨ next to "Create Quizz"**: generate a new pack from a topic, a language, a mode (quiz or survey), a number of questions, a difficulty, the question types to use (single, multiple, estimation), the answer time and optional extra instructions. Review the result, remove questions you don't like, rename it, then **Save**, **Save and edit** (opens it in the editor to add media or fine-tune), or **Regenerate**.
- **✨ on a pack**: generate more questions for that pack. The AI receives the existing questions so it does not repeat them, and the new ones are appended after you review them.

Nothing is written to `config/quizz` until you save, and generated packs are ordinary quiz files: edit, export, or delete them like any other.

### AI editor

In the quiz editor, **AI editor** at the top of the question list switches to selection mode: click the questions to revise (or **All**), then **Revise with AI** and describe the change in your own words, or pick a suggestion (fix mistakes, easier, harder, shorter, better wrong answers, explanations, translate, pictures).

The preview shows each revised question and the one it replaces. **Apply to quizz** puts them in the editor; nothing is stored until you **Save** the quiz as usual. Settings the AI never sees are kept from the original question: time, cooldown, points, penalty, scoring mode, slider or input mode, and its media unless a new picture was found. The AI may also add questions (e.g. "split this into two"): they are inserted after the last selected question. A selected question the AI did not return stays unchanged.

### Pictures

Turn on **Add pictures** when generating, extending or revising. The AI suggests search keywords for questions a picture helps (and never one that gives the answer away), and Razzia picks the best matching image from [Wikimedia Commons](https://commons.wikimedia.org), a library of freely licensed media. Questions without a good match simply stay without picture.

- Pictures are linked from Wikimedia, not copied: the screens showing the game need internet access. To keep a copy, download the picture and upload it in the editor's media library.
- Many Commons pictures require attribution (e.g. CC BY-SA). Razzia stores the author and license in `media.credit` and shows it under the picture during the game.
- Razzia's server sends the search keywords to Wikimedia. Set `AI_IMAGES=off` to disable this.

### Marking

Every question written or rewritten by the AI is marked (`"aiGenerated": true` in the quiz file). Packs containing such questions show an **AI** badge in the manager lists, and the questions show a ✨ in the editor.

## Good to know

- Every question the model returns is checked against the same rules as the editor. Invalid ones are repaired where possible (e.g. a "single" question with two correct answers becomes "multi") or discarded.
- AI adds pictures only, from Wikimedia Commons: add audio or video in the editor.
- AI makes factual mistakes. Check the answers before playing.
- Each manager can run one generation at a time.
- The API key stays on the server. The browser only sees whether AI is enabled, the provider and the model name.
