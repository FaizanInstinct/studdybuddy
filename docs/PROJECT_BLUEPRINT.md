# StudyBuddy Project Blueprint

## 1. Product Vision

StudyBuddy is a smart academic planner that helps university students organize study plans, manage tasks, record notes, monitor progress, and maintain a consistent study routine. The application is designed around a calm, focused workspace where progress is visible without becoming distracting.

This implementation follows the instructor-approved technology boundary: Python Flask for the backend, SQLite for persistence, Pandas for analytical aggregation, Matplotlib for server-generated charts, and React for the user interface.

## 2. Functional Scope

| Area | Core capabilities |
|---|---|
| Authentication | Email/password registration, secure login/logout, session management, profile information, password change, forgot-password foundation, and administrator approval before account activation. |
| Dashboard | Study overview, task counts, active plans, daily goal, upcoming deadlines, progress summary, and recent activity. |
| Study plans | Create, view, edit, archive, and track study plans with subjects, descriptions, target dates, and status. |
| Tasks | Create, update, complete, delete, prioritize, assign due dates, and filter tasks by subject or status. |
| Notes | Create, edit, search, and organize study notes by subject. |
| Subjects | Maintain the subjects used by plans, tasks, notes, and progress tracking. |
| Progress | Record study sessions, calculate totals and trends with Pandas, and present charts generated with Matplotlib. |
| Notifications | Display deadline reminders and account-related notices. |
| Administration | Review pending users, approve or suspend accounts, update roles, and remove users while protecting administrator-only actions. |
| Preferences | Support dark/light theme and timezone preferences. |

## 3. Three-Tier Architecture

### Presentation tier

React provides the single-page interface. Components are organized by responsibility: branding, layout, navigation, theme controls, dashboard cards, forms, tables, charts, and feedback states. The visual language uses a deep blue gradient sidebar, bright blue action states, rounded white or dark panels, generous spacing, and restrained shadows.

### Application tier

Flask exposes REST endpoints under `/api`. Authentication uses Flask-Login sessions and bcrypt password hashing. Route handlers validate inputs, enforce authentication and role authorization, call the database layer, and return predictable JSON responses. Pandas is used for progress aggregation and Matplotlib generates analytics images or encoded chart payloads.

### Data tier

SQLite stores users, study plans, tasks, subjects, notes, study logs, notifications, and preference data. SQLAlchemy provides readable Python model definitions while SQLite remains the actual database engine required by the instructor.

## 4. Brand and Visual System

The StudyBuddy owl logo is bundled with the React frontend and is used in the application shell, authentication screens, and browser-facing brand areas. The local asset path is:

`frontend/public/assets/StudyBuddy.png`

The design system uses navy `#123665` and `#173f7a` for the sidebar, blue `#3b82f6` for primary actions, purple and pink gradient accents for the StudyBuddy identity, warm amber for reminders, and neutral surfaces that adapt between light and dark themes. The interface uses visible focus states, keyboard-accessible controls, semantic headings, readable contrast, responsive navigation, loading states, empty states, and clear error messages.

## 5. Component Plan

The frontend will be built in this order:

1. `BrandLogo`: official logo, compact mark mode, accessible alternative text, and consistent sizing.
2. `ThemeToggle`: light/dark preference persisted in local storage and applied without layout shifts.
3. `Sidebar`: responsive navigation for Dashboard, Tasks, Study Plans, Progress, Notes, Notifications, Profile, and Administration.
4. `AppShell`: page header, active navigation state, user identity, responsive menu behavior, and content region.
5. `StatCard`, `ProgressCard`, `DeadlineList`, and `ActivityList`: reusable dashboard presentation components.
6. Authentication screens and forms.
7. Feature pages and data-fetching hooks.
8. Analytics charts and administrative tables.

## 6. API Contract Direction

The React application communicates with Flask using same-origin `/api` paths in production and a Vite development proxy locally. Every endpoint returns JSON with a consistent shape. Successful mutations return a `message` and the updated entity; validation errors return an `error`; list endpoints return an array or a named collection object.

## 7. Quality Targets

The implementation should be readable by a university student reviewing it during a viva. Functions should have one clear responsibility, route logic should not contain duplicated validation, database operations should remain isolated from presentation code, and user-facing errors should be understandable. The implementation is organized so authentication rules, administrator approval, CRUD validation, analytics aggregation, and React components can be validated independently during development.

## 8. Migration Principle

The Flask implementation reuses the domain vocabulary, use cases, visual design decisions, mockup direction, and scenarios already created for StudyBuddy. It uses Flask-specific routing, SQLAlchemy models, Flask-Login sessions, and React API calls rather than framework-specific server code from another implementation.

## 9. Development Sequence

The project is built incrementally. The React shell and visual system provide the interface foundation. Flask authentication and SQLite models provide the application core. Academic modules use real API calls, followed by Pandas and Matplotlib analytics, administrator workflows, reminder delivery, and delivery documentation.

> The goal is to provide a clean, explainable implementation that satisfies the instructor’s stack requirements and can be installed and run independently on a local computer.

## 10. Current Project Paths

| Project | Path | Purpose |
|---|---|---|
| Local project root | `studybuddy-flask` | Complete Flask, SQLite, Pandas, Matplotlib, and React implementation. |
| Bundled logo source | `frontend/public/assets/StudyBuddy.png` | Self-contained logo included in the local package. |
| Browser logo URL | `/assets/StudyBuddy.png` | URL used by the React frontend and compiled Flask frontend. |

## 11. First Development Milestone

The first implementation milestone is the responsive React shell: official logo, theme toggle, sidebar navigation, header, active page state, responsive mobile behavior, empty/loading states, and the StudyBuddy dashboard visual language. No authentication or business logic will be hidden inside this shell; those concerns will be connected afterward through Flask APIs.
