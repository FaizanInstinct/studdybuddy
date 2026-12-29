# StudyBuddy Installation and Run Guide

## 1. Project Overview

StudyBuddy is a smart academic planner built with a Python Flask backend, SQLite database, SQLAlchemy ORM, Flask-Login authentication, Pandas and Matplotlib analytics, Gmail SMTP email reminders, and a React 18 frontend written in JavaScript and JSX.

The application runs as two parts during development. The React Vite development server provides the browser interface with fast reloads, while Flask provides the REST API and database services. For a simple supervisor demonstration, the React application can be compiled into static files and served directly by Flask as one local application.

## 2. Required Software

| Software | Recommended version | Purpose |
|---|---:|---|
| Python | 3.10 or newer | Runs the Flask backend and analytics code |
| pip | Current version | Installs Python dependencies |
| Node.js | 18 or newer | Builds and serves the React frontend |
| pnpm or npm | pnpm 8+ or npm 9+ | Installs JavaScript dependencies |
| SQLite | Included with Python on most systems | Stores application data locally |
| Git | Optional | Version control and source management |

Windows users should install Python from python.org and select **Add Python to PATH** during setup. Node.js can be installed from nodejs.org. On Ubuntu or Debian, the equivalent packages are normally available through the system package manager.

On Windows, extract the project to a normal user-writable location such as `C:\FYP\studybuddy` or `Documents\studybuddy`. Avoid protected operating-system locations such as `C:\Program Files`, `C:\Windows`, or a security-controlled temporary/IDE folder. StudyBuddy creates and updates `instance\studybuddy.db` at runtime, so the account running the application must have write permission for the project folder.

## 3. Project Structure

```text
studybuddy
├── backend/
│   ├── app.py                 Flask application, models, APIs, and services
│   └── requirements.txt       Python dependency pins
├── frontend/
│   ├── src/                   React JSX components and pages
│   ├── public/assets/         Local StudyBuddy logo
│   ├── package.json           JavaScript dependencies and scripts
│   └── vite.config.js         Vite configuration
├── instance/
│   └── studybuddy.db          Created automatically on first run
├── scripts/                   Optional database and reminder utilities
├── docs/                      SRS, design document, diagrams, and learning guide
└── run.py                     Local Flask entrypoint
```

## 4. Install the Backend

Open a terminal in the project directory:

```bash
cd studybuddy
```

Create and activate a virtual environment. On Windows PowerShell use:

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
```

On macOS or Linux use:

```bash
python3 -m venv .venv
source .venv/bin/activate
```

Install the pinned Python packages:

```bash
python -m pip install --upgrade pip
python -m pip install -r backend/requirements.txt
```

The backend dependencies provide Flask routing, SQLAlchemy database access, Flask-Login sessions, CORS support, bcrypt password hashing, Pandas aggregation, Matplotlib chart generation, and Gunicorn support for a production-style process.

## 5. Install the Frontend

Install Node dependencies from the frontend directory:

```bash
cd frontend
pnpm install
```

If pnpm is not installed, use npm instead:

```bash
npm install
```

Return to the project root before starting Flask:

```bash
cd ..
```

## 6. Configure Optional Email Reminders

Set GMAIL_EMAIL and GMAIL_APP_PASSWORD in Windows User Variables or the Flask process environment. See [email setup](docs/EMAIL_PROVIDER_NOTES.md). Restart Flask after changes.

## 7. Run the Application as One Local Server

From the project root, start Flask:

```bash
python run.py
```

Open the following address in a browser:

```text
http://127.0.0.1:5000
```

The first start creates the `instance/studybuddy.db` SQLite database and applies the additive schema setup. The Flask process listens on port 5000 and serves the compiled React frontend from `frontend/dist`.

Before the first single-server run, compile the frontend:

```bash
cd frontend
pnpm run build
cd ..
python run.py
```

The application automatically creates the default administrator account documented in the project instructions. Register new learner accounts through the interface; an administrator must approve them before they can sign in.

## 8. One-Click Windows Launcher

For a supervisor demonstration on Windows, double-click `START_STUDYBUDDY.bat` in the project root. The launcher creates `.venv` if necessary, installs the backend dependencies, installs frontend packages when needed, builds the React frontend, creates the `instance` folder, and starts Flask at `http://127.0.0.1:5000`. No PowerShell execution-policy change is required because the launcher calls the virtual-environment Python executable directly.

The launcher is designed for first-time setup as well as later launches. It does not remove or reset `instance\studybuddy.db`, so existing accounts and academic records are preserved.

## 9. Run Frontend and Backend Separately During Development

For frontend development with Vite hot reload, open two terminals.

Terminal 1:

```bash
cd studybuddy
source .venv/bin/activate   # macOS/Linux; use the Windows activation command above on Windows
python run.py
```

Terminal 2:

```bash
cd studybuddy/frontend
pnpm run dev
```

Open the Vite address displayed in Terminal 2. The Flask API remains available on `http://127.0.0.1:5000`.

## 10. Core Features Included

The application includes user registration and secure login, password recovery, administrator approval and suspension controls, study plans with start and end dates, tasks linked to plans, selectable subject icons, notes with a read-only popup viewer, real-time dashboard statistics, daily/weekly/monthly study goals, Pandas and Matplotlib progress analytics, in-app notifications, and Gmail SMTP deadline reminders.

Pending deadline reminders support a configurable first reminder and a final 12-hour window. The reminder utility can be invoked from the Notifications page or with:

```bash
python scripts/send_deadline_reminders.py
```

The task owner receives email reminders at the registered account email address. The sender is controlled by `GMAIL_EMAIL`. If Gmail SMTP is unavailable, the application reports the fallback status and creates an in-app notification where applicable.

### Password Reset

The sign-in screen includes a **Forgot your password?** action. A student enters the registered account email address and receives a one-time password-reset link that expires after 30 minutes. Reset tokens are stored only as hashes in SQLite, are invalidated after use, and are replaced whenever a newer reset request is created.

Gmail delivers the reset link to the registered address. Set STUDYBUDDY_PUBLIC_URL to an accessible HTTPS origin for users on other devices.

## 11. Database and Reset Instructions

SQLite data is stored in `instance/studybuddy.db`. To preserve accounts and academic records, back up this file before moving or reinstalling the project. To start with a completely new local database, stop Flask, copy the database for backup, and then remove `instance/studybuddy.db`; the next application start creates a fresh database.

Do not delete the database on machine unless a clean demonstration dataset is required.

## 12. Troubleshooting

If the page is blank or Flask returns the frontend fallback, run `pnpm run build` inside `frontend` and then restart Flask. If Python reports a missing module, activate `.venv` and rerun `python -m pip install -r backend/requirements.txt`. If Node reports a missing package, run `pnpm install` or `npm install` inside `frontend`.

If the port is already in use, stop the previous Flask process or run the application behind a local reverse proxy. The project entrypoint intentionally uses port 5000 to match the supplied demonstration environment. If SQLite reports a permission or read-only error, stop Flask and move the complete project to a normal writable folder; do not switch databases or split the project into a second temporary directory.

If email delivery fails, check the Flask log, Gmail app password and outbound access to smtp.gmail.com on port 465.

For password recovery, use the **Forgot your password?** action on the sign-in screen. The link is available only by email.
