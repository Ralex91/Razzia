# 📚 Documentation

This folder covers the basic setup (config, quizzes, branding) as well as more advanced usage, like running behind a reverse proxy or building your own client.

- [Configuration](configuration.md): environment variables and the `config` folder.
- [Quiz](quiz.md): creating and structuring quizzes via `config/quizz/*.json`.
- [AI question packs](ai.md): generating quizzes with Claude, Open WebUI, Ollama or any OpenAI-compatible API.
- [Branding](branding.md): optional custom theming via `config/branding/`.
- [Reverse Proxy](reverse-proxy.md): running Razzia behind Traefik, Nginx, Caddy, or another reverse proxy.
- [WebSocket Protocol](websocket-protocol.md): the player-facing event protocol, for building custom clients (e.g. a physical buzzer).
- [HTTP API](http-api.md): the `/api` surface — sessions, quiz and result CRUD, game creation.
- [Testing](testing.md): running and writing the unit, integration and e2e tests.

Back to the [main README](../README.md).
