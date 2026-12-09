# projekt-frontend

[Zur Architektur-Dokumentation](docs/architektur.md)

![Frontend CI](https://github.com/fiw-softwareentwicklungsprojekt-team3/projekt-frontend/actions/workflows/frontend.yml/badge.svg)

## Ganze App mit Docker starten (empfohlen)

### Voraussetzungen
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (inkl. `docker compose`)
- Git

### 1. Beide Repositories nebeneinander klonen
```bash
git clone https://github.com/fiw-softwareentwicklungsprojekt-team3/projekt-backend.git
git clone https://github.com/fiw-softwareentwicklungsprojekt-team3/projekt-frontend.git
```

### 2. Konfiguration anlegen und starten
```bash
cd projekt-backend
cp .env.example .env
docker compose up -d --build
```

Danach sind erreichbar:
- **App (Frontend):** [http://localhost:4200](http://localhost:4200)
- **Swagger-UI (Backend API):** [http://localhost:8080/swagger-ui.html](http://localhost:8080/swagger-ui.html)

Den **Einladungscode für die Professor:innen-Registrierung** findest du in den Backend-Logs:
```bash
docker compose logs backend
```

## Voraussetzungen (lokale Entwicklung ohne Docker)

- Node.js: `v24.15.0`
- npm: `11.12.1`
- Angular CLI: `21.2.10`
- Das Backend läuft lokal auf `http://localhost:8080`

## Installation

Abhängigkeiten installieren:

```bash
npm ci
```

## Frontend starten

```bash
npm start
```

Das Frontend ist danach unter `http://localhost:4200` erreichbar.

## Entwicklung

Das Frontend verwendet eine lokale Proxy-Konfiguration, damit Aufrufe an `/api` an das Backend weitergeleitet werden.
