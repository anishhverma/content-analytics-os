.DEFAULT_GOAL := help
SHELL := /bin/bash

# Colors
GREEN  := \033[0;32m
YELLOW := \033[0;33m
CYAN   := \033[0;36m
RED    := \033[0;31m
RESET  := \033[0m

# -----------------------------------------------------------------------------
# Setup
# -----------------------------------------------------------------------------

.PHONY: setup
setup: setup-env setup-web setup-api ## Full one-shot setup (run after fresh clone)
	@echo -e "$(GREEN)✓ Setup complete. Next: review .env files, then run 'make dev'.$(RESET)"

.PHONY: setup-env
setup-env: ## Copy .env.example files into place if missing
	@if [ ! -f apps/web/.env.local ]; then cp apps/web/.env.example apps/web/.env.local && echo "✓ Created apps/web/.env.local"; fi
	@if [ ! -f apps/api/.env ]; then cp apps/api/.env.example apps/api/.env && echo "✓ Created apps/api/.env"; fi
	@if [ ! -f .env ]; then cp .env.example .env && echo "✓ Created root .env"; fi

.PHONY: setup-web
setup-web: ## Install web dependencies (npm)
	@echo -e "$(CYAN)Installing web dependencies...$(RESET)"
	cd apps/web && npm install --no-audit --no-fund

.PHONY: setup-api
setup-api: ## Install api + worker python dependencies (uv)
	@echo -e "$(CYAN)Installing api dependencies (uv)...$(RESET)"
	@command -v uv >/dev/null 2>&1 || { echo -e "$(RED)uv not found. Install: curl -LsSf https://astral.sh/uv/install.sh | sh$(RESET)"; exit 1; }
	cd apps/api && uv sync

# -----------------------------------------------------------------------------
# Development
# -----------------------------------------------------------------------------

.PHONY: dev
dev: ## Start the full local stack via docker compose (foreground)
	@echo -e "$(CYAN)Starting infrastructure...$(RESET)"
	docker compose up -d postgres redis
	@echo -e "$(YELLOW)Waiting for postgres + redis to be healthy...$(RESET)"
	@until [ "$$(docker inspect --format='{{.State.Health.Status}}' cao-postgres 2>/dev/null)" = "healthy" ]; do sleep 1; done
	@until [ "$$(docker inspect --format='{{.State.Health.Status}}' cao-redis 2>/dev/null)" = "healthy" ]; do sleep 1; done
	@echo -e "$(GREEN)✓ Infrastructure healthy. Starting app services...$(RESET)"
	docker compose up api worker web

.PHONY: dev-bg
dev-bg: ## Start the full local stack in the background
	docker compose up -d
	@echo -e "$(GREEN)✓ Stack running in background. Use 'make logs' to follow.$(RESET)"
	@echo -e "$(CYAN)  Web:    http://localhost:3000$(RESET)"
	@echo -e "$(CYAN)  API:    http://localhost:8000$(RESET)"
	@echo -e "$(CYAN)  Docs:   http://localhost:8000/docs$(RESET)"

.PHONY: down
down: ## Stop the local stack
	docker compose down

.PHONY: restart
restart: down dev-bg ## Restart the stack (down + dev-bg)

.PHONY: clean
clean: ## Stop and remove all volumes (DESTRUCTIVE — wipes local db, redis, node_modules cache)
	@echo -e "$(RED)This will delete all local data. Continue? [y/N]$(RESET)"
	@read ans && [ "$$ans" = "y" ] || (echo "Aborted." && exit 1)
	docker compose down -v
	@echo -e "$(GREEN)✓ Cleaned.$(RESET)"

.PHONY: logs
logs: ## Tail logs from all services
	docker compose logs -f --tail=100

.PHONY: logs-api
logs-api: ## Tail api logs only
	docker compose logs -f --tail=100 api

.PHONY: logs-worker
logs-worker: ## Tail worker logs only
	docker compose logs -f --tail=100 worker

.PHONY: logs-web
logs-web: ## Tail web logs only
	docker compose logs -f --tail=100 web

.PHONY: ps
ps: ## Show running services
	docker compose ps

# -----------------------------------------------------------------------------
# Database (Phase 2+)
# -----------------------------------------------------------------------------

.PHONY: migrate
migrate: ## Run alembic migrations against the local db
	docker compose exec api alembic upgrade head

.PHONY: migrate-create
migrate-create: ## Create a new alembic migration. Usage: make migrate-create name="add users table"
	@if [ -z "$(name)" ]; then echo "Usage: make migrate-create name=\"description\""; exit 1; fi
	docker compose exec api alembic revision --autogenerate -m "$(name)"

.PHONY: migrate-down
migrate-down: ## Rollback the last migration
	docker compose exec api alembic downgrade -1

.PHONY: migrate-history
migrate-history: ## Show migration history
	docker compose exec api alembic history --verbose

.PHONY: psql
psql: ## Open a psql shell to the local db
	docker compose exec postgres psql -U postgres -d content_analytics

# -----------------------------------------------------------------------------
# Quality
# -----------------------------------------------------------------------------

.PHONY: lint
lint: lint-web lint-api ## Run all linters

.PHONY: lint-web
lint-web: ## Lint the web app
	cd apps/web && npm run lint && npm run type-check

.PHONY: lint-api
lint-api: ## Lint the api
	cd apps/api && uv run ruff check . && uv run mypy app

.PHONY: format
format: format-web format-api ## Auto-format all code

.PHONY: format-web
format-web: ## Format web app
	cd apps/web && npm run format

.PHONY: format-api
format-api: ## Format api
	cd apps/api && uv run ruff format . && uv run ruff check --fix .

.PHONY: test
test: test-api test-web ## Run all tests

.PHONY: test-web
test-web: ## Run web tests (placeholder — wired in Phase 17)
	@echo "Web tests not yet configured. Phase 17."

.PHONY: test-api
test-api: ## Run api tests
	cd apps/api && uv run pytest

# -----------------------------------------------------------------------------
# Type generation
# -----------------------------------------------------------------------------

.PHONY: types
types: ## Generate TypeScript types from FastAPI OpenAPI schema (api must be running)
	@echo -e "$(CYAN)Generating types from OpenAPI...$(RESET)"
	@curl -fsS http://localhost:8000/openapi.json > /dev/null || { echo -e "$(RED)API not reachable at :8000. Run 'make dev-bg' first.$(RESET)"; exit 1; }
	cd apps/web && npm run types:generate
	@echo -e "$(GREEN)✓ Types generated at apps/web/src/types/api.d.ts$(RESET)"

# -----------------------------------------------------------------------------
# Help
# -----------------------------------------------------------------------------

.PHONY: help
help: ## Show this help
	@echo ""
	@echo -e "$(CYAN)Content Analytics OS — Make targets$(RESET)"
	@echo ""
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | sort | awk 'BEGIN {FS = ":.*?## "}; {printf "  $(GREEN)%-20s$(RESET) %s\n", $$1, $$2}'
	@echo ""
	@echo -e "$(YELLOW)Quick start:$(RESET) make setup && make dev"
	@echo ""
