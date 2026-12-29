# Software Requirements Specification (SRS)

## StudyBuddy — Smart Academic Planner

**Implementation baseline:** Python Flask, SQLite, SQLAlchemy, Flask-Login, bcrypt, Pandas, Matplotlib, React 18, Vite, JSX, and CSS.

**Document purpose:** This SRS defines the requirements for the instructor-aligned StudyBuddy implementation in `/home/ubuntu/studybuddy-flask`. The preserved Next.js implementation is treated as a separate fallback and is not the system specified by this document.

## Table of Contents

1. [Scope of Project](#1-scope-of-project)
2. [Functional and Non-Functional Requirements](#2-functional-and-non-functional-requirements)
3. [Use Case Diagram](#3-use-case-diagram)
4. [Usage Scenarios](#4-usage-scenarios)
5. [Adopted Methodology](#5-adopted-methodology)
6. [Work Plan](#6-work-plan)
7. [Conclusion](#7-conclusion)
8. [References](#8-references)

## 1. Scope of Project

StudyBuddy is a web-based academic planning system for university students. Its purpose is to help a learner convert academic intentions into structured study plans, actionable tasks, organized notes, subject records, recorded study sessions, and visible progress. The system provides a calm dashboard rather than a general social platform: the central concern is personal academic organization and reflection.

The instructor-aligned implementation uses a three-tier structure. React is responsible for the browser interface, Flask is responsible for authentication, authorization, validation, and application services, and SQLite stores the application records. SQLAlchemy provides Python model mappings while SQLite remains the actual database engine. Pandas aggregates study-log data by subject, and Matplotlib generates the progress chart returned by the analytics endpoint.

The system scope includes email-and-password registration, administrator approval, secure login and logout, profile editing, password change, study-plan management, task management, notes, subjects, progress logging, analytics, notifications, theme preferences, timezone preferences, and administrator account control. Registration creates a pending learner account; an administrator activates the account before normal access is allowed. Administrator functions are restricted by the user role and are not available to ordinary learners.

The system scope excludes production email delivery, public social features, payment processing, real-time chat, institution-wide learning-management-system integration, and a production password-reset email service. A future forgot-password service may be added when an approved email provider is available; the delivered instructor project does not claim that external email capability.

| Boundary | Included in this implementation | Outside the current boundary |
|---|---|---|
| Users | Learner accounts, administrator approval, suspension/reactivation, role management | Public account directory or social profiles |
| Planning | Study plans with start/end dates, tasks, priorities, completion, task-to-plan assignment, and plan-card task summaries | Automated timetable import from university systems |
| Knowledge | Notes and subjects | Collaborative document editing |
| Analytics | Study-session logging, Pandas aggregation, Matplotlib chart generation | Predictive academic-risk modelling |
| Communication | In-app notifications and read state | Production email/SMS/push delivery |
| Personalization | Light/dark theme, timezone, daily goal | Organization-wide policy controls |
| Persistence | SQLite through SQLAlchemy | Distributed production database cluster |

## 2. Functional and Non-Functional Requirements

### 2.1 Functional Requirements

#### FR-01: User registration and approval

The system shall allow a visitor to register with a name, email address, and password. The email address shall be normalized and checked for uniqueness. New non-administrator accounts shall be stored with `PENDING` status. A pending learner shall not be able to sign in until an administrator changes the account status to `ACTIVE`.

#### FR-02: Secure authentication and session control

The system shall authenticate users through Flask-Login sessions. Passwords shall be stored as bcrypt hashes rather than plain text. The system shall provide login, logout, and current-session detection. Protected routes shall reject unauthenticated requests, and suspended or pending accounts shall be blocked from active access.

#### FR-03: Profile management

An authenticated user shall be able to view and update the display name. The sign-in email shall be displayed as the account identity and shall not be changed through the profile form. The user shall be able to change the password after providing the current password, a new password of at least eight characters, and matching confirmation.

#### FR-04: Administrator management

An administrator shall be able to view the account directory, filter accounts by status, approve pending learners, suspend active learners, reactivate suspended learners, and change the role between `user` and `admin`. An administrator shall not be able to remove their own active access through the ordinary user controls.

#### FR-05: Study-plan management

An authenticated user shall be able to create, list, edit, and delete study plans. A plan shall include a title and may include a description, subject, start date, end date, and status. The interface shall display tasks assigned to the plan within its study-plan card. Plan records shall be owned by the creating user.

#### FR-06: Task management

An authenticated user shall be able to create, list, edit, complete, and delete tasks. A task may include a subject, due date, priority, completion state, and optional study-plan assignment. The selected study plan shall belong to the current user before the relationship is stored.

#### FR-07: Notes and subjects

An authenticated user shall be able to create, edit, and delete notes. Notes shall support a title, content, and optional subject. The user shall also be able to create, edit, and delete subjects with a display color and selectable subject logo for organization across the interface.

#### FR-08: Study logging and progress analytics

An authenticated user shall be able to record a positive study duration, subject, and date. The analytics endpoint shall aggregate the user’s study logs with Pandas and generate a subject-hours chart with Matplotlib. When no study logs exist, the endpoint shall return zero totals, an empty chart payload, an explicit `has_data: false` flag, and a user-facing empty-state message rather than fabricating a chart.

#### FR-09: Notifications

An authenticated user shall be able to view notifications ordered from newest to oldest. Each notification shall expose a title, message, category, creation time, and read state. The user shall be able to mark one notification read or mark all notifications read.

#### FR-10: Preferences

An authenticated user shall be able to select a light or dark theme, choose a supported timezone, and store a daily study goal. The global theme control shall update the visible interface and persist the preference through the Flask API. Timezone data shall be stored with the user preference record and used as the user’s selected academic context.

#### FR-11: Dashboard navigation and feedback

The React application shall provide responsive navigation for the dashboard, tasks, study plans, progress, notes, notifications, and profile. Administration shall be visible in navigation only to users whose role is `admin`, while direct non-admin access shall be rejected by Flask. Data-loading, empty, success, validation-error, and retry states shall be visible and understandable to the user.

### 2.2 Non-Functional Requirements

| Identifier | Requirement |
|---|---|
| NFR-01 Usability | The interface shall use plain language, visible labels, responsive navigation, meaningful empty states, and action feedback appropriate for a university project demonstration. |
| NFR-02 Accessibility | Interactive controls shall be keyboard reachable, form controls shall have labels, focus states shall remain visible, and status/error messages shall use semantic roles where appropriate. |
| NFR-03 Security | Passwords shall be bcrypt-hashed; protected API routes shall require authentication; administrator routes shall enforce role checks; user-owned records shall be filtered by the current user. |
| NFR-04 Performance | The dashboard shall load through a compiled Vite bundle; analytics shall aggregate only the current user’s study logs; chart generation shall occur on demand. |
| NFR-05 Reliability | API failures shall produce readable JSON errors. React mutations shall retain recoverable error states and expose retry or refresh actions where applicable. |
| NFR-06 Maintainability | The code shall use JSX rather than TypeScript, small page components, named Flask routes, readable SQLAlchemy models, and tests that document core workflows. |
| NFR-07 Portability | The application shall run locally with Python and Node tooling and persist records in a project-local SQLite database. |
| NFR-08 Data integrity | Required values shall be validated before persistence, duplicate emails shall be rejected, task-plan ownership shall be checked, and negative study durations shall be rejected. |
| NFR-09 Theming | Light and dark themes shall preserve readable text, contrast, panels, navigation, and controls rather than merely changing the page background. |
| NFR-10 Demonstrability | The system shall be understandable during an instructor viva: the architecture, database entities, API routes, analytics flow, and test results shall correspond to the implementation. |

## 3. Use Case Diagram

The following compact diagram separates learner actions from administrator actions. The `Manage academic workspace` use case groups the CRUD actions so that the diagram remains readable; the detailed scenarios below expand the individual use cases.

```mermaid
flowchart LR
    L[ Learner ]
    A[ Administrator ]
    G((StudyBuddy))

    L --> U1[Register account]
    L --> U2[Sign in / out]
    L --> U3[Manage profile & preferences]
    L --> U4[Manage study plans]
    L --> U5[Manage tasks]
    L --> U6[Manage notes & subjects]
    L --> U7[Log study session]
    L --> U8[View progress analytics]
    L --> U9[Read notifications]

    A --> U2
    A --> U10[Manage user access]
    A --> U11[Review user directory]

    U1 --> G
    U2 --> G
    U3 --> G
    U4 --> G
    U5 --> G
    U6 --> G
    U7 --> G
    U8 --> G
    U9 --> G
    U10 --> G
    U11 --> G
```

## 4. Usage Scenarios

The scenarios use the same vocabulary as the implementation: `User`, `StudyPlan`, `Task`, `Subject`, `Note`, `StudyLog`, `Notification`, and `Preference`. Each scenario specifies the normal path, an alternative path, its conditions, author, and exceptions.

### UC-01 — Register account

| Field | Description |
|---|---|
| Use Case ID | UC-01 |
| Use Case Title | Register account |
| Author | StudyBuddy project team |
| Actor | Visitor / prospective learner |
| Actions | Enter name, email, and password; submit registration; system validates and stores the account as pending. |
| Description | Creates a learner identity that requires administrator approval before sign-in. |
| Alternative Paths | If the email already exists, the system rejects the request and suggests signing in or using another email. |
| Pre-Conditions | The visitor is not required to be signed in. |
| Post-Conditions | A unique learner record exists with bcrypt password hash and `PENDING` status. |
| Exceptions | Missing required fields, duplicate email, malformed request, or database failure. |

### UC-02 — Sign in and sign out

| Field | Description |
|---|---|
| Use Case ID | UC-02 |
| Use Case Title | Sign in and sign out |
| Author | StudyBuddy project team |
| Actor | Active learner or administrator |
| Actions | Submit email and password; Flask-Login checks credentials and status; session is created; user later selects Log out. |
| Description | Establishes and terminates an authenticated session. |
| Alternative Paths | Pending and suspended users receive an account-status message and remain signed out. |
| Pre-Conditions | The account exists, the password is correct, and status is `ACTIVE`. |
| Post-Conditions | A valid session exists after sign-in or is cleared after logout. |
| Exceptions | Invalid credentials, inactive status, expired session, or unauthenticated protected request. |

### UC-03 — Manage profile and preferences

| Field | Description |
|---|---|
| Use Case ID | UC-03 |
| Use Case Title | Manage profile and preferences |
| Author | StudyBuddy project team |
| Actor | Authenticated user |
| Actions | Edit display name; select theme; select timezone; set daily goal; optionally change password; save the relevant form. |
| Description | Personalizes the user’s account and study workspace. |
| Alternative Paths | The user may save profile details, preferences, or password independently. |
| Pre-Conditions | The user is authenticated. |
| Post-Conditions | User and preference records reflect validated values; the UI applies the selected theme. |
| Exceptions | Empty name, short password, incorrect current password, password mismatch, invalid goal, or API failure. |

### UC-04 — Manage study plans

| Field | Description |
|---|---|
| Use Case ID | UC-04 |
| Use Case Title | Manage study plans |
| Author | StudyBuddy project team |
| Actor | Authenticated learner |
| Actions | Enter plan title and optional details, start date, and end date; create; view the plan list with assigned tasks; edit; delete when no longer needed. |
| Description | Structures a larger academic objective with subject, start date, end date, and visible related-task information. |
| Alternative Paths | The learner may leave optional description, subject, start date, or end date blank, but if both dates are supplied the end date must not precede the start date. |
| Pre-Conditions | The learner is authenticated. |
| Post-Conditions | A plan owned by the learner is created or updated, or the selected plan is removed. |
| Exceptions | Missing title, invalid request, record not found, or temporary mutation failure. |

### UC-05 — Manage tasks and assign a plan

| Field | Description |
|---|---|
| Use Case ID | UC-05 |
| Use Case Title | Manage tasks and assign a plan |
| Author | StudyBuddy project team |
| Actor | Authenticated learner |
| Actions | Enter task title; optionally choose subject, due date, priority, and study plan; create; complete; edit; delete. |
| Description | Converts a plan or academic intention into a specific next action. |
| Alternative Paths | A task may remain unassigned by choosing `No study plan`. |
| Pre-Conditions | The learner is authenticated; any selected plan belongs to the learner. |
| Post-Conditions | The task is stored with correct owner and optional `plan_id`, or its completion state is updated. |
| Exceptions | Missing title, invalid plan ownership, invalid date, record not found, or mutation failure. |

### UC-06 — Manage notes and subjects

| Field | Description |
|---|---|
| Use Case ID | UC-06 |
| Use Case Title | Manage notes and subjects |
| Author | StudyBuddy project team |
| Actor | Authenticated learner |
| Actions | Add or update a subject; create a note with title and content; optionally categorize it; edit or delete records. |
| Description | Maintains reusable academic knowledge and curriculum labels. |
| Alternative Paths | Notes may use `General study` when no subject is selected. |
| Pre-Conditions | The learner is authenticated. |
| Post-Conditions | Notes and subjects are stored under the current user and visible in their workspace. |
| Exceptions | Missing title/content, invalid request, record not found, or deletion failure. |

### UC-07 — Log a study session

| Field | Description |
|---|---|
| Use Case ID | UC-07 |
| Use Case Title | Log a study session |
| Author | StudyBuddy project team |
| Actor | Authenticated learner |
| Actions | Choose or enter a subject; enter positive hours and date; submit the session. |
| Description | Adds a measurable study block to the learner’s personal activity history. |
| Alternative Paths | The user may log `General study` when a specific subject is not appropriate. |
| Pre-Conditions | The learner is authenticated and the hours value is positive. |
| Post-Conditions | A `StudyLog` record exists and is available to analytics. |
| Exceptions | Missing subject/date, zero or negative duration, non-numeric duration, or API failure. |

### UC-08 — View progress analytics

| Field | Description |
|---|---|
| Use Case ID | UC-08 |
| Use Case Title | View progress analytics |
| Author | StudyBuddy project team |
| Actor | Authenticated learner |
| Actions | Open Progress; Flask retrieves the user’s logs; Pandas groups hours by subject; Matplotlib creates the chart; React displays totals and image. |
| Description | Makes study effort visible through a real server-generated chart. |
| Alternative Paths | If no logs exist, the UI shows the empty-state message and does not show a fabricated chart. |
| Pre-Conditions | The learner is authenticated. |
| Post-Conditions | Total hours and, when data exists, a subject-hours chart are displayed. |
| Exceptions | Empty dataset, chart generation error, or failed API request. |

### UC-09 — Read notifications

| Field | Description |
|---|---|
| Use Case ID | UC-09 |
| Use Case Title | Read notifications |
| Author | StudyBuddy project team |
| Actor | Authenticated learner or administrator |
| Actions | Open Notifications; review title and message; mark one read or mark all read; refresh. |
| Description | Keeps in-app reminders and account updates visible. |
| Alternative Paths | A user with no records sees an intentional all-caught-up empty state. |
| Pre-Conditions | The user is authenticated. |
| Post-Conditions | The selected notification records have `read = true`. |
| Exceptions | Failed fetch, invalid notification ID, or update failure; the UI offers refresh/retry feedback. |

### UC-10 — Review user directory

| Field | Description |
|---|---|
| Use Case ID | UC-10 |
| Use Case Title | Review user directory |
| Author | StudyBuddy project team |
| Actor | Administrator |
| Actions | Open Administration; load users; filter by all, pending, active, or suspended status; inspect role and status. |
| Description | Gives the administrator a controlled overview of registered accounts. |
| Alternative Paths | A filter may return no accounts and displays an empty state. |
| Pre-Conditions | The actor is authenticated and has `admin` role. |
| Post-Conditions | The administrator can see the current account directory. |
| Exceptions | Non-admin request is rejected with forbidden status; fetch failure shows an error. |

### UC-11 — Manage user access

| Field | Description |
|---|---|
| Use Case ID | UC-11 |
| Use Case Title | Manage user access |
| Author | StudyBuddy project team |
| Actor | Administrator |
| Actions | Approve pending user; suspend active user; reactivate suspended user; change role. |
| Description | Controls whether registered users may use the workspace and whether they have administrator privileges. |
| Alternative Paths | The administrator may change role and status in separate operations. |
| Pre-Conditions | The actor is an authenticated administrator and the target user exists. |
| Post-Conditions | The target account reflects the approved role and status. |
| Exceptions | Forbidden non-admin request, missing user, invalid status, or mutation failure. |

## 5. Adopted Methodology

### 5.1 VU Process Model

StudyBuddy adopts the **VU Process Model**, a combined waterfall and spiral approach. Waterfall contributes a defined sequence of requirements, design, implementation, testing, and delivery documents. Spiral development contributes repeated risk-driven cycles in which the team builds a small component, evaluates it, resolves defects, and then moves to the next component. This combination is appropriate for a university project because the required documents and dates remain visible while implementation can respond to technical risks such as authentication, database ownership, analytics rendering, and preview stability.

Each iteration begins with a small objective, such as the React shell, authentication, planning, notes, or analytics. The team then designs the component, implements it, verifies it with tests and browser checks, records the result, and carries lessons into the next iteration. The final cycle consolidates the instructor-aligned Flask project, documentation, tests, and archive while preserving the Next.js fallback separately.

```mermaid
flowchart LR
    R[Requirements baseline] --> D[Design package]
    D --> I[Implementation increment]
    I --> V[Verification and browser review]
    V --> E{Risks or defects?}
    E -- Yes --> P[Plan corrective spiral]
    P --> I
    E -- No --> M[Milestone review]
    M --> N{More increments?}
    N -- Yes --> I
    N -- No --> F[Final delivery]
```

### 5.2 Process Activities

| Stage | Waterfall contribution | Spiral contribution | StudyBuddy evidence |
|---|---|---|---|
| Requirements | Freeze scope and use cases | Identify risks in authentication, ownership, and analytics | SRS and use-case scenarios |
| Design | Produce architecture, ERD, class, sequence, and database designs | Revisit designs when implementation reveals a mismatch | Design Document and Mermaid diagrams |
| Implementation | Build the planned stack | Deliver modules incrementally and keep the fallback separate | Flask backend, React pages, SQLite models |
| Verification | Test against requirements | Repeat browser checks and mutation retries after each milestone | 10 backend and 10 frontend tests, live preview checks |
| Delivery | Package the final artefacts | Record remaining limitations and preserve recoverability | ZIP archive, verification report, documentation |

## 6. Work Plan

The final project work plan uses the dates supplied for the four major academic phases. The complete project window runs from **11 May 2026** to **27 October 2026**.

| Phase | Start date | End date | Duration | Main output |
|---|---|---|---:|---|
| SRS Document | Monday, 11 May 2026 | Monday, 25 May 2026 | 15 calendar days | Requirements, use cases, methodology, baseline scope |
| Design Document | Tuesday, 26 May 2026 | Friday, 24 July 2026 | 60 calendar days | ERD, sequence diagrams, architecture, classes, database design, interfaces, tests |
| Prototype Phase | Saturday, 25 July 2026 | Wednesday, 26 August 2026 | 33 calendar days | React shell, Flask API, SQLite models, academic modules, analytics |
| Final Deliverable | Thursday, 27 August 2026 | Tuesday, 27 October 2026 | 62 calendar days | Final verification, documentation alignment, archive, presentation-ready project |

```mermaid
gantt
    title StudyBuddy final project work plan
    dateFormat  YYYY-MM-DD
    axisFormat  %d %b
    section Documentation
    SRS Document       :srs, 2026-05-11, 2026-05-26
    Design Document    :design, 2026-05-26, 2026-07-25
    section Implementation
    Prototype Phase    :prototype, 2026-07-25, 2026-08-27
    Final Deliverable  :final, 2026-08-27, 2026-10-28
```

The schedule is intentionally shown with adjacent phase boundaries. The end date of each phase is included in the academic milestone while the following phase starts on the next calendar day. The Mermaid `duration` representation therefore uses the following start dates and exclusive next-day boundaries to avoid visual gaps.

## 7. Conclusion

StudyBuddy’s requirements define a focused academic planner rather than an oversized learning platform. The system gives students a practical sequence: register and obtain approval, organize subjects and study plans, break plans into tasks, capture notes, record study sessions, inspect analytics, and respond to notifications. Administrators retain the necessary control over account approval, suspension, reactivation, and roles.

The requirements are aligned with the delivered instructor-mandated technology stack. Python Flask provides the API and session boundary, SQLite provides understandable local persistence, SQLAlchemy expresses the data models, Pandas and Matplotlib provide real analytics processing and visualization, and React provides the responsive interface. The SRS also states the project boundary honestly: external production email delivery and other nonessential services are not claimed as completed features.

The adopted VU Process Model preserves a structured waterfall-style document sequence while allowing spiral-style correction after each implementation increment. This makes the project easier to explain during a viva because every major requirement has a corresponding use case, API route, model, interface, and automated test. The final implementation and its preserved Next.js fallback can therefore be discussed separately without confusing the instructor-approved Flask project with the earlier experimental stack.

## 8. References

[1]: ../backend/app.py "StudyBuddy Flask API, models, and routes"
[2]: ../frontend/src/App.jsx "StudyBuddy React application router and preference state"
[3]: ../frontend/src/pages/ProgressPage.jsx "StudyBuddy progress analytics interface"
[4]: ../backend verification procedures "StudyBuddy Flask backend regression tests"
[5]: ../frontend component verification procedures "StudyBuddy React component and workflow tests"
[6]: PROJECT_BLUEPRINT.md "StudyBuddy Flask project blueprint"
[7]: verification_report.md "StudyBuddy final verification report"
