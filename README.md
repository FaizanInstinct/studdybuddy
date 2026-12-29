# StudyBuddy — Flask / SQLite / React

StudyBuddy is a smart academic planner for university students. This package is built with Python Flask, SQLite, Pandas, Matplotlib, and React and is ready to install and run independently on a local computer. See `LOCAL_SETUP_GUIDE.md` for the complete setup procedure.

## Technology Stack

The backend uses Python 3, Flask, Flask-Login, Flask-SQLAlchemy, Flask-CORS, and bcrypt. SQLite is the persistence layer. Pandas aggregates study-session records and Matplotlib generates the server-side subject-hours chart. The frontend uses React 18, Vite, JSX, and CSS; it does not use TypeScript.

## Completed Feature Inventory

| Module | Delivered capability |
|---|---|
| Authentication | Email/password registration, bcrypt hashing, Flask-Login sessions, logout, current-session detection, and mandatory administrator approval |
| Administration | User directory, status filtering, approve, suspend, reactivate, and role changes |
| Study Plans | Create, edit, delete, status, subject, description, start/end dates, and embedded assigned-task summaries |
| Tasks | Create, edit, complete, delete, priorities, due dates, and optional assignment to a study plan |
| Notes | Create, edit, delete, title, content, and subject categorization |
| Subjects | Create, edit, delete, color swatches, selectable subject logos, and subject organization |
| Progress | Study-session logging, real Pandas aggregation, Matplotlib chart data, totals, and honest no-data state |
| Notifications | In-app notification list, unread count, mark one read, mark all read, refresh, loading/error/empty states |
| Profile | Display-name update, read-only account email, password change with current-password validation |
| Preferences | Light/dark theme, timezone, daily/weekly/monthly goals, deadline email reminder options, lead-time selector, server persistence, and global theme toggle |
| Dashboard | Live user-owned plan/task/study-hour aggregation, weekly bars, daily/weekly/monthly goal progress cards, upcoming deadlines, loading/retry states, and honest empty states |
| Reminders | Gmail SMTP email deadline notification integration, user preference opt-in, task-level duplicate protection, manual check trigger, and in-app fallback |
| UX quality | Responsive sidebar, branded shell with enhanced top-header wordmark, semantic labels, empty states, success feedback, validation messages, and retry actions |

Gmail SMTP deadline email reminders are integrated with server-side app password configuration (see [email setup](docs/EMAIL_PROVIDER_NOTES.md)), duplicate protection, and in-app fallback. Public social login and external institution integrations remain outside the local university-project boundary.

## Project Structure

```text
studybuddy-flask/
├── backend/
│   ├── app.py                         # Flask app, models, routes, analytics
│   └── requirements.txt               # Python dependencies
├── frontend/
│   ├── src/
│   │   ├── components/                # AppShell, Sidebar, branding, theme control
│   │   ├── pages/                     # Dashboard, auth, planning, notes, progress, notifications, profile
│   │   ├── App.jsx                    # React routing and global preference state
│   │   ├── index.css                  # Responsive light/dark design system
│   │   └── main.jsx
│   ├── index.html
│   └── package.json
├── instance/
│   └── studybuddy.db                  # Local SQLite database
├── docs/
│   ├── PROJECT_BLUEPRINT.md
│   ├── SRS_FLASK_ALIGNED.md
│   └── DESIGN_DOCUMENT_FLASK_ALIGNED.md
├── LOCAL_SETUP_GUIDE.md              # Complete local installation and run instructions
└── run.py
```

## Run the Integrated Application

Install the backend dependencies and start Flask from the repository root:

```bash
cd studybuddy-flask
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements.txt
cd frontend
pnpm install
pnpm run build
cd ..
python run.py
```

The integrated Flask preview listens on `http://127.0.0.1:5000`. Flask serves the compiled React files from `frontend/dist` when that directory exists.

For frontend development, use a separate terminal:

```bash
cd studybuddy-flask/frontend
pnpm install
pnpm run dev
```

The Vite development server provides the local frontend port shown by Vite. The production-style integrated preview is the Flask port above.

## Local Administrator

Set STUDYBUDDY_ADMIN_EMAIL to your own address before first startup. For a private local installation you can instead put the address in instance/admin-email.txt. Without either setting the fallback is admin@studybuddy.local. Set STUDYBUDDY_ADMIN_PASSWORD before first startup or configure Gmail and use Forgot password with a real address. Existing accounts retain their passwords.

## API Surface

The main protected API groups are `/api/dashboard`, `/api/plans`, `/api/tasks`, `/api/subjects`, `/api/notes`, `/api/study-logs`, `/api/notifications`, `/api/preferences`, `/api/profile`, and `/api/profile/password`. The dashboard endpoint returns current-user plan counts, task completion/open counts, total and weekly study hours, streak, goal progress, and upcoming deadlines; it never fabricates sample rows. Authentication uses `/api/auth/register`, `/api/auth/login`, `/api/auth/logout`, and `/api/auth/me`. Administrator actions use `/api/admin/users` and `/api/admin/users/<id>`. Analytics uses `/api/analytics` and returns `total_hours`, `chart_base64`, `has_data`, and an explanatory `message` when no records exist.

## Verification Commands

Run the backend syntax check and backend tests:

```bash
cd /home/ubuntu/studybuddy-flask
python3 -m py_compile backend/app.py
python3 backend verification procedures
```

Run the frontend tests and production build:

```bash
cd /home/ubuntu/studybuddy-flask/frontend
npm test -- --run
npm run build
```

The final verification baseline is **17 backend tests passing**, **21 frontend tests passing**, a successful Vite build, and an HTTP 200 response from the integrated Flask preview.

## Documentation

The final requirements and design documents are available here:

- [SRS — Flask-aligned StudyBuddy](docs/SRS_FLASK_ALIGNED.md)
- [Design Document — Flask-aligned StudyBuddy](docs/DESIGN_DOCUMENT_FLASK_ALIGNED.md)
- [Project Blueprint](docs/PROJECT_BLUEPRINT.md)
- [Setup guide](SETUP_GUIDE.md)

## Local data and sessions

Keep the instance directory private. The app generates a local signing key there unless SECRET_KEY is configured. For shared deployments, provide the same private SECRET_KEY to every worker. Configure STUDYBUDDY_PUBLIC_URL with the HTTPS origin when serving over HTTPS. Sessions expire after eight hours of inactivity. Password changes invalidate other sessions.

The schema upgrade adds nullable subject references to plans, tasks, notes and logs. Matching uses the same account and a unique trimmed name. Free-form labels remain available. Renaming a subject updates linked records. Deleting a subject retains their text. Deleting a plan keeps tasks by default. The explicit tasks=delete option removes associated tasks in the same transaction.

## Planning and tracking

Task times are optional and use the Profile timezone. Existing date-only tasks keep the end-of-day deadline. Reminder checks run every 15 minutes while the local server runs. Plan completion uses completed tasks divided by all linked tasks. A plan without tasks shows zero percent. Reopening a task updates the percentage.

Progress includes today, the current week starting Monday, the current month, inclusive custom dates and all time. Editing or deleting a study session recalculates the selected charts. The current streak counts consecutive study days through today, or through yesterday if today has no sessions yet.

Changing Theme in Profile takes effect immediately. Use Save goals & reminders for the other settings. Clear all in Notifications removes both read and unread items for the signed-in account, regardless of the current filter.
