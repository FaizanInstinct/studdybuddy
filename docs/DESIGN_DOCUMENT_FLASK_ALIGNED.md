# Design Document

## StudyBuddy — Smart Academic Planner

**Implementation baseline:** Python Flask, SQLite, SQLAlchemy, Flask-Login, bcrypt, Pandas, Matplotlib, React 18, Vite, JSX, and CSS.

**Document purpose:** This document translates the StudyBuddy requirements into a design that directly matches the delivered instructor-aligned source code at `/home/ubuntu/studybuddy-flask`.

## Table of Contents

1. [Introduction of Design Document](#1-introduction-of-design-document)
2. [Entity Relationship Diagram](#2-entity-relationship-diagram)
3. [Sequence Diagrams](#3-sequence-diagrams)
4. [Architecture Design Diagram](#4-architecture-design-diagram)
5. [UML Class Diagram](#5-uml-class-diagram)
6. [Database Design](#6-database-design)
7. [Interface Design](#7-interface-design)
8. [Test Cases](#8-test-cases)
9. [References](#9-references)

## 1. Introduction of Design Document

### What is included

This document presents the technical design of StudyBuddy after the requirements baseline has been established. It defines the data objects and their relationships, the sequence of major interactions, the three-tier architecture, the Python classes and React responsibilities, the SQLite schema, the main user interfaces, and the test cases used to verify the implementation.

The document uses Mermaid source blocks for the diagrams so that the diagrams can be rendered or recreated in Microsoft Visio, draw.io, Mermaid Live, Rational Rose, or another approved drawing tool. The Mermaid blocks are intentionally kept readable and modular. The ERD and database diagrams focus on data relationships, the sequence diagrams focus on the request flow, and the architecture diagram focuses on communication between tiers.

### Benefits of the design phase in software development

The design phase converts requirements into a structure that can be implemented and reviewed. It exposes missing entities before database code is written, gives developers a shared vocabulary, makes responsibilities visible, and gives testers a traceable path from a requirement to a scenario. It also reduces rework because ownership rules, authorization boundaries, validation, and data flow are decided before every page creates its own interpretation.

For StudyBuddy, the design phase is especially important because the project has two implementation histories. The design establishes that the instructor-aligned deliverable is the Flask/SQLite/Pandas/Matplotlib/React implementation, while the earlier Next.js project is preserved separately as a fallback. This prevents the documentation from describing one stack while the submitted code uses another.

### Purpose of this phase

The purpose of this phase is to provide an explainable and testable blueprint for implementation and viva discussion. Every major design choice is connected to a requirement: Flask owns request handling and authorization, SQLite stores the entities, Pandas and Matplotlib implement analytics, and React renders responsive screens and feedback states. The design also makes clear which functions are intentionally out of scope, such as production email delivery and external institution integration.

## 2. Entity Relationship Diagram

### 2.1 Entities involved in StudyBuddy

The following descriptions use the same names as the SQLAlchemy models. The administrator is **not a separate database entity**; an administrator is a `User` row whose `role` value is `admin`. This keeps the ERD normalized and makes the role available to every user-management operation without duplicating identity data.

1. **USER**
   - Primary entity representing a learner or administrator using StudyBuddy.
   - Stores identity, bcrypt password hash, account role, approval status, and timezone.
   - One user owns plans, tasks, study logs, subjects, notes, notifications, and one preference record.

2. **STUDY_PLAN**
   - Represents a larger academic objective or study programme.
   - Stores title, description, subject, start date, end date, and status. The React plan card also renders the tasks related through `Task.plan_id`.
   - Belongs to exactly one user and may be referenced by many tasks.

3. **TASK**
   - Represents a concrete academic action such as reviewing a chapter or completing an assignment.
   - Stores title, subject, priority, due date, completion state, owner, and an optional study-plan reference.
   - Belongs to exactly one user and may be unassigned to a plan.

4. **SUBJECT**
   - Represents a course or academic area used to organize study activity.
   - Stores a display name, accent color, selected subject logo, and owner.
   - A subject is a user-owned label; current plan, task, note, and log records keep their subject value as readable text for a simple local design.

5. **NOTE**
   - Represents a saved explanation, reminder, formula, or personal study observation.
   - Stores title, content, optional subject, creation time, update time, and owner.

6. **STUDY_LOG**
   - Represents one focused study session.
   - Stores subject, positive study hours, date, and owner.
   - Is the source record for Pandas aggregation and Matplotlib chart generation.

7. **NOTIFICATION**
   - Represents an in-app reminder or account message.
   - Stores title, message, kind, read flag, creation time, and owner.

8. **PREFERENCE**
   - Represents one user’s workspace preferences.
   - Stores light/dark theme, timezone, and daily goal hours.
   - Has a unique one-to-one relationship with the owning user.

9. **ADMINISTRATOR ROLE**
   - A security role represented by `USER.role = 'admin'`.
   - It is deliberately modeled as an attribute rather than a standalone table or entity because an administrator still has the same identity and ownership semantics as a user.

### 2.2 Relationships and cardinalities

| Relationship | Cardinality | Explanation |
|---|---:|---|
| User owns StudyPlan | 1 : many | A user may create many plans; every plan has one owner. |
| StudyPlan groups Task | 1 : many, optional on Task | A plan may have many tasks; a task may have no plan or one plan. |
| User owns Task | 1 : many | Tasks are private to their owner. |
| User owns Subject | 1 : many | A user maintains their own subject palette. |
| User owns Note | 1 : many | Notes are private to their owner. |
| User owns StudyLog | 1 : many | A user may record many study sessions. |
| User receives Notification | 1 : many | Notifications are addressed to one user. |
| User has Preference | 1 : 1 | Preference is unique per user and created when first requested. |
| User has role | 1 : 1 attribute | `admin` and `user` are values on the user record. |

### 2.3 ERD diagram

```mermaid
erDiagram
    USER ||--o{ STUDY_PLAN : owns
    USER ||--o{ TASK : owns
    USER ||--o{ SUBJECT : owns
    USER ||--o{ NOTE : owns
    USER ||--o{ STUDY_LOG : records
    USER ||--o{ NOTIFICATION : receives
    USER ||--|| PREFERENCE : configures
    STUDY_PLAN o|--o{ TASK : groups

    USER {
        int id PK
        string name
        string email UK
        string password_hash
        string role
        string status
        string timezone
        datetime created_at
    }
    STUDY_PLAN {
        int id PK
        int user_id FK
        string title
        text description
        string subject
        string start_date
        string end_date
        string status
    }
    TASK {
        int id PK
        int user_id FK
        int plan_id FK_NULL
        string title
        string subject
        string priority
        string due_date
        boolean completed
    }
    SUBJECT {
        int id PK
        int user_id FK
        string name
        string color
        string icon
    }
    NOTE {
        int id PK
        int user_id FK
        string title
        text content
        string subject
        datetime created_at
        datetime updated_at
    }
    STUDY_LOG {
        int id PK
        int user_id FK
        string subject
        float hours
        string date
    }
    NOTIFICATION {
        int id PK
        int user_id FK
        string title
        text message
        string kind
        boolean read
        datetime created_at
    }
    PREFERENCE {
        int id PK
        int user_id FK_UK
        string theme
        string timezone
        float daily_goal_hours
    }
```

## 3. Sequence Diagrams

The following diagrams show the main chatbot-equivalent interaction for StudyBuddy—the learner interacting with the academic planner—and the specific system functions represented by the use cases. Each sequence is intentionally compact so it can be recreated as an individual diagram in a drawing tool.

### 3.1 Main StudyBuddy workspace interaction

```mermaid
sequenceDiagram
    actor Learner
    participant React as React SPA
    participant Flask as Flask API
    participant Login as Flask-Login
    participant SQLite

    Learner->>React: Open StudyBuddy
    React->>Flask: GET /api/auth/me
    Flask->>Login: Read session cookie
    Login-->>Flask: Current user or anonymous
    Flask-->>React: User JSON / 401
    Learner->>React: Choose a workspace module
    React->>Flask: GET module data
    Flask->>SQLite: Query current user's records
    SQLite-->>Flask: Rows
    Flask-->>React: JSON list or empty state
    React-->>Learner: Render module, feedback, and actions
```

### 3.2 UC-01 — Registration

```mermaid
sequenceDiagram
    actor Visitor
    participant React
    participant Flask
    participant bcrypt
    participant SQLite

    Visitor->>React: Submit name, email, password
    React->>Flask: POST /api/auth/register
    Flask->>SQLite: Check unique email
    alt New email
        Flask->>bcrypt: Hash password
        bcrypt-->>Flask: Password hash
        Flask->>SQLite: Insert User(PENDING)
        SQLite-->>Flask: Commit
        Flask-->>React: 201 registration message
    else Existing email
        Flask-->>React: 400 duplicate email error
    end
    React-->>Visitor: Show approval message
```

### 3.3 UC-02 — Sign in and sign out

```mermaid
sequenceDiagram
    actor User
    participant React
    participant Flask
    participant bcrypt
    participant Login as Flask-Login
    participant SQLite

    User->>React: Submit credentials
    React->>Flask: POST /api/auth/login
    Flask->>SQLite: Find user by email
    Flask->>bcrypt: Check password hash
    alt Correct password and ACTIVE
        Flask->>Login: Create session
        Login-->>Flask: Session cookie
        Flask-->>React: 200 user payload
    else Invalid or inactive account
        Flask-->>React: 401/403 error
    end
    User->>React: Click Log out
    React->>Flask: POST /api/auth/logout
    Flask->>Login: Clear session
    Flask-->>React: 200 OK
```

### 3.4 UC-03 — Profile and preferences

```mermaid
sequenceDiagram
    actor User
    participant React
    participant Flask
    participant SQLite

    User->>React: Open Profile
    React->>Flask: GET /api/preferences and GET /api/profile
    Flask->>SQLite: Read user and preference rows
    SQLite-->>Flask: Profile data
    Flask-->>React: JSON forms
    User->>React: Save name, theme, timezone, goal
    React->>Flask: PATCH /api/profile and PATCH /api/preferences
    Flask->>SQLite: Validate and commit changes
    SQLite-->>Flask: Updated rows
    Flask-->>React: Updated payload
    React-->>User: Success feedback and applied theme
```

### 3.5 UC-04 — Study plans

```mermaid
sequenceDiagram
    actor Learner
    participant React
    participant Flask
    participant SQLite

    Learner->>React: Fill plan form with start and end dates
    React->>Flask: POST /api/plans
    Flask->>SQLite: Insert StudyPlan(user_id=current_user)
    SQLite-->>Flask: New plan
    Flask-->>React: 201 plan payload with related tasks
    React-->>Learner: Add plan and task summary to list
    Learner->>React: Edit or delete plan
    React->>Flask: PATCH/DELETE /api/plans/id
    Flask->>SQLite: Check owner and mutate
    SQLite-->>Flask: Commit
    Flask-->>React: Updated result
```

### 3.6 UC-05 — Tasks and plan assignment

```mermaid
sequenceDiagram
    actor Learner
    participant React
    participant Flask
    participant SQLite

    Learner->>React: Choose optional study plan
    React->>Flask: POST /api/tasks with plan_id
    Flask->>SQLite: Find plan for current user
    alt Plan belongs to user
        Flask->>SQLite: Insert Task(plan_id)
        SQLite-->>Flask: New task
        Flask-->>React: Task with plan_title
    else Invalid ownership
        Flask-->>React: 400 plan ownership error
    end
    React-->>Learner: Render task and assignment
```

### 3.7 UC-06 — Notes and subjects

```mermaid
sequenceDiagram
    actor Learner
    participant React
    participant Flask
    participant SQLite

    Learner->>React: Submit note or subject with optional logo
    React->>Flask: POST /api/notes or /api/subjects
    Flask->>SQLite: Validate owner and required values
    SQLite-->>Flask: Created row
    Flask-->>React: 201 entity payload
    React-->>Learner: Update collection
    Learner->>React: Edit or delete
    React->>Flask: PATCH/DELETE entity/id
    Flask->>SQLite: Check owner and mutate
    Flask-->>React: Result or readable error
```

### 3.8 UC-07 — Study session logging

```mermaid
sequenceDiagram
    actor Learner
    participant React
    participant Flask
    participant SQLite

    Learner->>React: Enter subject, hours, date
    React->>Flask: POST /api/study-logs
    Flask->>Flask: Validate hours > 0
    alt Valid duration
        Flask->>SQLite: Insert StudyLog
        SQLite-->>Flask: Commit
        Flask-->>React: 201 log payload
    else Invalid duration
        Flask-->>React: 400 validation error
    end
    React-->>Learner: Success message and refresh analytics
```

### 3.9 UC-08 — Pandas and Matplotlib analytics

```mermaid
sequenceDiagram
    actor Learner
    participant React
    participant Flask
    participant SQLite
    participant Pandas
    participant Matplotlib

    Learner->>React: Open Progress
    React->>Flask: GET /api/study-logs and GET /api/analytics
    Flask->>SQLite: Query current user's logs
    alt Logs exist
        SQLite-->>Flask: StudyLog rows
        Flask->>Pandas: Build DataFrame and group by subject
        Pandas-->>Flask: Aggregated hours
        Flask->>Matplotlib: Render subject-hours bar chart
        Matplotlib-->>Flask: PNG bytes
        Flask-->>React: total_hours, has_data, data URI
    else No logs
        SQLite-->>Flask: Empty rows
        Flask-->>React: Zero totals and empty-state message
    end
    React-->>Learner: Metrics, chart, or honest empty state
```

### 3.10 UC-09 — Notifications

```mermaid
sequenceDiagram
    actor User
    participant React
    participant Flask
    participant SQLite

    User->>React: Open Notifications
    React->>Flask: GET /api/notifications
    Flask->>SQLite: Query notification rows by user
    SQLite-->>Flask: Rows ordered newest first
    Flask-->>React: Notification JSON
    User->>React: Mark one or all read
    React->>Flask: PATCH /api/notifications
    Flask->>SQLite: Update read flag
    SQLite-->>Flask: Commit
    Flask-->>React: Update confirmation
    React-->>User: Refresh unread count
```

### 3.11 UC-10 — Administrator directory

```mermaid
sequenceDiagram
    actor Admin
    participant React
    participant Flask
    participant SQLite

    Admin->>React: Open Administration
    React->>Flask: GET /api/admin/users
    Flask->>Flask: Check current_user.role
    alt Admin role
        Flask->>SQLite: Query users
        SQLite-->>Flask: Account directory
        Flask-->>React: User rows and counts
    else Ordinary user
        Flask-->>React: 403 Forbidden
    end
```

### 3.12 UC-11 — Administrator access mutation

```mermaid
sequenceDiagram
    actor Admin
    participant React
    participant Flask
    participant SQLite

    Admin->>React: Approve, suspend, reactivate, or change role
    React->>Flask: PATCH /api/admin/users/id
    Flask->>Flask: Check administrator role
    Flask->>SQLite: Find target and update status/role
    SQLite-->>Flask: Commit
    Flask-->>React: Success or error JSON
    React-->>Admin: Refresh row and status badge
```

## 4. Architecture Design Diagram

### 4.1 Major components

StudyBuddy uses a conventional three-tier architecture. The presentation tier is the React SPA and contains pages, reusable shell components, forms, charts, empty states, and retry feedback. The application tier is Flask and contains route handlers, Flask-Login session management, bcrypt verification, role authorization, input validation, SQLAlchemy operations, Pandas aggregation, and Matplotlib rendering. The data tier is SQLite with the eight domain tables described in the ERD.

### 4.2 Data flow

A user action begins in React and is sent as a same-origin HTTP request to a Flask route. Flask reads the session and establishes the current user. The route validates the payload, checks ownership or administrator privileges, performs a SQLAlchemy query, and returns JSON. For analytics, Flask converts the current user’s study logs into a Pandas DataFrame, groups the data by subject, renders a Matplotlib chart in memory, base64-encodes the PNG, and returns the chart in the JSON response. React then renders the updated state, success feedback, or an honest error/empty state.

### 4.3 Communication protocols

The browser communicates with Flask using HTTP requests and JSON payloads. Flask-Login uses a secure session cookie in the normal local application flow. The React development server uses Vite during development and the compiled `frontend/dist` files are served by Flask in the integrated preview. SQLite communication occurs through SQLAlchemy in the Python process; Pandas and Matplotlib are in-process analytics libraries.

### 4.4 Architecture diagram

```mermaid
flowchart TB
    subgraph Presentation[Presentation Tier — React 18 SPA]
        Shell[AppShell + Sidebar]
        Auth[AuthPage]
        Modules[Dashboard / Plans / Tasks / Notes / Subjects]
        Personal[Progress / Notifications / Profile]
        Theme[ThemeToggle + light/dark CSS]
    end

    subgraph Application[Application Tier — Python Flask]
        Routes[REST API routes]
        Session[Flask-Login session + bcrypt]
        Rules[Validation + owner / admin authorization]
        ORM[SQLAlchemy models and queries]
        Analytics[Pandas aggregation + Matplotlib chart]
    end

    subgraph Data[Data Tier — SQLite]
        Tables[(User, StudyPlan, Task, Subject, Note, StudyLog, Notification, Preference)]
    end

    Shell --> Modules
    Shell --> Personal
    Theme --> Shell
    Auth --> Routes
    Modules -->|HTTP/JSON| Routes
    Personal -->|HTTP/JSON| Routes
    Routes --> Session
    Routes --> Rules
    Rules --> ORM
    ORM --> Tables
    Routes --> Analytics
    Analytics --> Tables
    Analytics -->|PNG data URI| Personal
```

## 5. UML Class Diagram

### 5.1 Classes and objects

The Python class layer contains the `User`, `StudyPlan`, `Task`, `StudyLog`, `Subject`, `Note`, `Notification`, and `Preference` SQLAlchemy models. The Flask application object exposes route handlers and helper functions such as `plan_payload`, `task_payload`, `note_payload`, and `notification_payload`. React components are not database classes; they are presentation objects that call the HTTP contract and maintain local view state.

### 5.2 Inheritance and relationships

`User` inherits from both `UserMixin` and `db.Model`, which provides Flask-Login identity behavior and SQLAlchemy persistence. The other model classes inherit from `db.Model`. `Task` has a nullable relationship to `StudyPlan`. User ownership is represented by foreign keys and route-level filters. Administrator behavior is represented by the `role` attribute on `User`, not by subclassing `User` into a separate `Administrator` table.

### 5.3 UML diagram

```mermaid
classDiagram
    class User {
        +int id
        +string name
        +string email
        +string password_hash
        +string role
        +string status
        +string timezone
        +datetime created_at
        +get_id()
    }
    class StudyPlan {
        +int id
        +int user_id
        +string title
        +string description
        +string subject
        +string start_date
        +string end_date
        +string status
    }
    class Task {
        +int id
        +int user_id
        +int plan_id?
        +string title
        +string subject
        +string priority
        +string due_date
        +bool completed
    }
    class Subject {
        +int id
        +int user_id
        +string name
        +string color
    }
    class Note {
        +int id
        +int user_id
        +string title
        +text content
        +string subject
        +datetime created_at
        +datetime updated_at
    }
    class StudyLog {
        +int id
        +int user_id
        +string subject
        +float hours
        +string date
    }
    class Notification {
        +int id
        +int user_id
        +string title
        +text message
        +string kind
        +bool read
        +datetime created_at
    }
    class Preference {
        +int id
        +int user_id
        +string theme
        +string timezone
        +float daily_goal_hours
    }
    class FlaskAPI {
        +register()
        +login()
        +logout()
        +profile()
        +plans()
        +tasks()
        +notes()
        +subjects()
        +notifications()
        +study_logs()
        +preferences()
        +analytics()
    }
    class ReactApp {
        +activePath
        +currentUser
        +preferences
        +render()
        +handleThemeToggle()
    }

    User "1" --> "0..*" StudyPlan : owns
    User "1" --> "0..*" Task : owns
    User "1" --> "0..*" Subject : owns
    User "1" --> "0..*" Note : owns
    User "1" --> "0..*" StudyLog : records
    User "1" --> "0..*" Notification : receives
    User "1" --> "1" Preference : has
    StudyPlan "0..1" --> "0..*" Task : groups
    FlaskAPI --> User : persists
    FlaskAPI --> ReactApp : JSON contract
```

## 6. Database Design

### 6.1 Database schema

The database is SQLite and is created through SQLAlchemy’s `db.create_all()` at application startup. The database file is stored at `instance/studybuddy.db` in the Flask project. The schema is intentionally understandable for a university demonstration: each private resource has a `user_id`, the optional task-plan relationship is represented by `plan_id`, and preferences are unique per user.

### 6.2 Tables and relationships

| Table | Primary key | Important foreign keys | Purpose |
|---|---|---|---|
| `user` | `id` | None | Identity, credentials, role, approval status, timezone |
| `study_plan` | `id` | `user_id → user.id` | Academic plans owned by users |
| `task` | `id` | `user_id → user.id`, optional `plan_id → study_plan.id` | Actionable study tasks |
| `subject` | `id` | `user_id → user.id` | User-owned academic labels and colors |
| `note` | `id` | `user_id → user.id` | Study notes and timestamps |
| `study_log` | `id` | `user_id → user.id` | Study duration records for analytics |
| `notification` | `id` | `user_id → user.id` | In-app messages and read state |
| `preference` | `id` | unique `user_id → user.id` | Theme, timezone, and daily goal |

### 6.3 Database design diagram

```mermaid
graph TD
    U[user\nUser]
    P[study_plan\nStudyPlan]
    T[task\nTask]
    S[subject\nSubject]
    N[note\nNote]
    L[study_log\nStudyLog]
    M[notification\nNotification]
    R[preference\nPreference]

    U -->|user_id| P
    U -->|user_id| T
    U -->|user_id| S
    U -->|user_id| N
    U -->|user_id| L
    U -->|user_id| M
    U -->|user_id unique| R
    P -.->|plan_id nullable| T
```

## 7. Interface Design

The implemented interface uses the design direction established in the earlier StudyBuddy mockups: a deep navy sidebar, bright blue primary actions, rounded panels, soft shadows, a compact top bar, and the official StudyBuddy logo. Every module is rendered in JSX and uses the same `AppShell`, `Sidebar`, and theme system.

### 7.1 Authentication interface

The authentication screen contains the official StudyBuddy logo, a branded introduction panel, sign-in and registration tabs, labeled inputs, validation feedback, an approval-state explanation, and a preview entry for local demonstration. The form sends JSON to `/api/auth/login` or `/api/auth/register` and does not pretend that production email verification is available.

### 7.2 Dashboard interface

The dashboard contains stat cards for active plans, completed tasks, study time, and streak; a weekly momentum chart; a daily goal ring; upcoming deadlines; and a motivational study panel. Actions lead to the plan, task, and progress modules. The dashboard is responsive and retains the sidebar on larger screens while switching to a mobile menu on narrow screens.

### 7.3 Planning interface

The Study Plans and Tasks tabs share the planning workspace. Study Plans provide plan creation and collection management. Tasks provide a form with title, subject, due date, study-plan selector, priority, and a task list with completion, edit, and delete actions. The selected study plan is visible in the task row, allowing the instructor to verify the relationship in the running system.

### 7.4 Progress interface

The Progress page presents total hours, sessions logged, active subjects, a Matplotlib-generated image, a study-session form, and the recent study log. The chart area shows a truthful empty state when the user has no logs. It does not insert demo study records merely to make the chart appear populated.

### 7.5 Notifications interface

The Notifications page includes refresh and mark-all-read actions, unread count, notification icons by kind, timestamp presentation, per-row mark-read actions, a loading state, an error state with retry, and a clear empty state.

### 7.6 Profile interface

The Profile page contains three cards: profile details with read-only email identity, workspace preferences with theme/timezone/daily-goal controls, and account security with current/new/confirmation password fields. The global header theme control updates the same server-backed preference used by the profile form.

### 7.7 Interface capture guidance

For the final submission, capture the following four screenshots from the running Flask preview at port 5000: the authenticated Dashboard, the Study Plans/Tasks workspace showing a selected plan, the Progress page with a real chart after logging a session, and the Profile page in dark theme. These screenshots are implementation captures rather than fabricated mockups and therefore remain aligned with the final code.

## 8. Test Cases

The test cases below correspond to the use-case scenarios and are implemented or represented by the project’s development verification procedures.

### TC-01 — Registration creates pending account

| Field | Value |
|---|---|
| Test Case ID | TC-01 |
| Related Use Case | UC-01 |
| Preconditions | Test database is available; test email is unused. |
| Steps | Submit name, unique email, and password to `/api/auth/register`. |
| Expected Result | Response is 201; `User` exists with `role=user` and `status=PENDING`. |
| Exception Check | Empty fields return 400; duplicate email returns 400. |
| Status | Passed in `backend verification procedures`. |

### TC-02 — Pending account cannot sign in

| Field | Value |
|---|---|
| Test Case ID | TC-02 |
| Related Use Case | UC-01, UC-02 |
| Preconditions | A pending user exists. |
| Steps | Submit valid credentials to `/api/auth/login`. |
| Expected Result | Response is 403 with approval/status message; no active workspace session. |
| Exception Check | Invalid password returns 401. |
| Status | Passed in `backend verification procedures`. |

### TC-03 — Administrator approves a learner

| Field | Value |
|---|---|
| Test Case ID | TC-03 |
| Related Use Case | UC-10, UC-11 |
| Preconditions | Administrator is active; learner is pending. |
| Steps | Open admin directory and patch learner status to `ACTIVE`. |
| Expected Result | Response is 200; learner can then sign in. |
| Exception Check | Non-admin receives 403. |
| Status | Passed in backend and frontend suites. |

### TC-04 — Profile and password validation

| Field | Value |
|---|---|
| Test Case ID | TC-04 |
| Related Use Case | UC-03 |
| Preconditions | User is active and signed in. |
| Steps | Update name; submit blank name; submit incorrect current password; submit mismatched confirmation; submit valid new password. |
| Expected Result | Valid operations succeed; invalid operations return readable 400 errors; new password permits later sign-in. |
| Status | Passed in `test_profile_password_and_preference_management`. |

### TC-05 — Study plan CRUD

| Field | Value |
|---|---|
| Test Case ID | TC-05 |
| Related Use Case | UC-04 |
| Preconditions | User is signed in. |
| Steps | Create plan; edit title; delete plan. |
| Expected Result | List reflects each mutation and API returns updated entity/message. |
| Status | Passed in backend and frontend suites. |

### TC-06 — Task-to-plan assignment

| Field | Value |
|---|---|
| Test Case ID | TC-06 |
| Related Use Case | UC-05 |
| Preconditions | User owns a study plan. |
| Steps | Create a task with selected `plan_id`; edit task; complete task. |
| Expected Result | Task returns `plan_id` and `plan_title`; completion state updates. |
| Exception Check | A plan owned by another user is rejected. |
| Status | Passed in backend and frontend suites. |

### TC-07 — Notes and subjects CRUD

| Field | Value |
|---|---|
| Test Case ID | TC-07 |
| Related Use Case | UC-06 |
| Preconditions | User is signed in. |
| Steps | Create, edit, and delete a note; create and delete a subject. |
| Expected Result | Collections update in the React UI and API responses are successful. |
| Status | Passed in backend and frontend suites. |

### TC-08 — Analytics truthfulness

| Field | Value |
|---|---|
| Test Case ID | TC-08 |
| Related Use Case | UC-07, UC-08 |
| Preconditions | User is signed in. |
| Steps | Request analytics with no logs; add a positive study log; request analytics again. |
| Expected Result | Empty request returns zero, blank chart, `has_data=false`, and message. Populated request returns positive total and a PNG data URI. |
| Status | Passed in `test_empty_analytics_returns_no_fabricated_chart` and populated analytics test. |

### TC-09 — Notification read state

| Field | Value |
|---|---|
| Test Case ID | TC-09 |
| Related Use Case | UC-09 |
| Preconditions | User is signed in; notification exists. |
| Steps | Load notifications; mark one read; mark all read. |
| Expected Result | Read flags update and unread count refreshes. Empty collection shows all-caught-up state. |
| Status | Notification workflow covered by frontend tests; endpoint covered by backend tests. |

### TC-10 — Mutation retry feedback

| Field | Value |
|---|---|
| Test Case ID | TC-10 |
| Related Use Case | UC-04, UC-05, UC-06, UC-09 |
| Preconditions | A mutation endpoint can be simulated as temporarily unavailable. |
| Steps | Trigger mutation failure; inspect alert; choose Retry. |
| Expected Result | The record remains recoverable, an error message is visible, and the second attempt is issued. |
| Status | Passed by the frontend task mutation retry test and confirmed by live module review. |

## 9. References

[1]: ../backend/app.py "StudyBuddy Flask backend source"
[2]: ../frontend/src/App.jsx "StudyBuddy React application shell"
[3]: ../frontend/src/pages/ProfilePage.jsx "StudyBuddy profile and preference interface"
[4]: ../frontend/src/pages/NotificationsPage.jsx "StudyBuddy notification interface"
[5]: ../frontend/src/pages/ProgressPage.jsx "StudyBuddy progress interface"
[6]: ../backend verification procedures "StudyBuddy backend test suite"
[7]: ../frontend component verification procedures "StudyBuddy frontend test suite"
[8]: PROJECT_BLUEPRINT.md "StudyBuddy project blueprint"
[9]: SRS_FLASK_ALIGNED.md "StudyBuddy Flask-aligned SRS"
