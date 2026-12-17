# Toolchain & Environment Status — EnviroForge AI

Inspected on: 2026-12-16
Workspace: `D:\EnviroForge AI`
Host OS: Windows 11 (amd64)

## Installed & Verified Tools

| Tool / Runtime | Status | Version / Details | Path / Notes |
| :--- | :--- | :--- | :--- |
| **Node.js** | Installed | `v24.18.1` | `C:\Program Files\nodejs\node.exe` |
| **npm** | Installed | `11.16.0` | `C:\Program Files\nodejs\npm.ps1` |
| **Python** | Installed | `Python 3.13.7` | `C:\Users\Hp\AppData\Local\Programs\Python\Python313\python.exe` |
| **pip** | Installed | Installed with Python 3.13 | `C:\Users\Hp\AppData\Local\Programs\Python\Python313\Scripts\pip.exe` |
| **Java JDK** | Installed | `21.0.13.1` (Eclipse Adoptium) | `C:\Program Files\Eclipse Adoptium\jdk-21.0.13.10002-hotspot\bin\java.exe` |
| **Apache Maven** | Installed | `3.10.3` | `C:\Apache\apache-maven-3.10.3\bin\mvn.cmd` |
| **Docker CLI** | Installed | `29.10.1, build c48360f` | `C:\Users\Hp\AppData\Local\Programs\DockerDesktop\resources\bin\docker.exe` |
| **Docker Compose** | Installed | Installed with Docker Desktop | `C:\Users\Hp\AppData\Local\Programs\DockerDesktop\resources\bin\docker-compose.exe` |
| **Git** | Installed | `2.56.1.windows.2` | `C:\Program Files\Git\cmd\git.exe` |

## Docker Daemon Availability

- **Status:** **NOT RUNNING** at inspection time.
- **Diagnostic Output:** `failed to connect to the docker API at npipe:////./pipe/dockerDesktopLinuxEngine; check if the path is correct and if the daemon is running: open //./pipe/dockerDesktopLinuxEngine: The system cannot find the file specified.`
- **Impact & Handling:**
  - `docker-compose.yml` and service `Dockerfile`s are created and ready.
  - Docker-based container provisioning in the Environment Orchestrator automatically detects whether the Docker daemon is reachable. When Docker Desktop is stopped, environment provisioning explicitly operates in `DEMO` mode (or reports Docker unavailable) rather than claiming real containers were launched.
  - Start **Docker Desktop** before running `docker compose up --build`.

## Missing Optional Toolchains

| Tool / Runtime | Status | Impact on Scope |
| :--- | :--- | :--- |
| **Go** | Missing | Go orchestrator omitted from active runtime build to avoid empty/unverified modules; environment orchestration is implemented in Python FastAPI + Docker CLI/Kubernetes manifests. |
| **.NET SDK (`dotnet`)** | Missing | C#/.NET integration agent omitted until .NET SDK is installed. |
| **G++ / CMake** | Missing | C++ high-performance log engine omitted until a C++ toolchain is installed. |
| **Gradle** | Missing | Java Spring Boot services use installed **Apache Maven 3.10.3** instead. |
| **PostgreSQL CLI (`psql`)** | Missing | Not required for application runtime; Python SQLAlchemy + `psycopg` and Alembic handle connections, health checks, and migrations directly (targeting Neon PostgreSQL once `DATABASE_URL` is configured). |

## Primary Database Configuration Status

- **Target Provider:** Neon PostgreSQL (configurable for Railway, Supabase, Local PostgreSQL, MySQL, SQL Server)
- **Current Status:** **Awaiting `DATABASE_URL` configuration** in backend `.env`.
- **Policy:** No database credentials are hardcoded or assumed. Until `DATABASE_URL` is provided, the Database Status screen and `/api/database/status` report `unconfigured` with exact missing environment variable instructions.
