# StudyBuddy Flask Design Document Mermaid Diagrams

These diagrams replace the former Next.js-oriented diagrams. They are aligned with the implemented Python Flask REST API, Flask-Login sessions, SQLite database, SQLAlchemy models, React JSX client, Pandas/Matplotlib analytics, and Gmail reminders.

Each diagram is also available as an individual `.mmd` file in this folder. Copy only the content inside each Mermaid code block into Mermaid Live Editor, Mermaid Chart, or another Mermaid-compatible renderer. The source avoids HTML labels, special escaped characters, and unsupported Mermaid syntax.

## 1. Entity Relationship Diagram

**Recommended placement:** Section 2, Entity Relationship Diagram (ERD).

```mermaid
erDiagram
    USER ||--|| PREFERENCE : has
    USER ||--o{ STUDY_PLAN : creates
    USER ||--o{ TASK : owns
    STUDY_PLAN ||--o{ TASK : contains
    USER ||--o{ SUBJECT : creates
    USER ||--o{ STUDY_LOG : records
    USER ||--o{ NOTE : writes
    USER ||--o{ NOTIFICATION : receives

    USER {
        int id PK
        string email UK
        string password_hash
        string name
        string role
        boolean is_approved
        string status
        datetime created_at
    }
    PREFERENCE {
        int id PK
        int user_id FK
        string theme
        string timezone
        float daily_goal_hours
        float weekly_goal_hours
        float monthly_goal_hours
        boolean email_deadline_reminders
        int reminder_lead_hours
    }
    STUDY_PLAN {
        int id PK
        int user_id FK
        string title
        string description
        string start_date
        string end_date
        string color
        datetime created_at
    }
    TASK {
        int id PK
        int user_id FK
        int plan_id FK
        string title
        string subject
        string priority
        string due_date
        boolean completed
        datetime email_reminder_24h_sent_at
        datetime email_reminder_12h_sent_at
        datetime in_app_reminder_24h_created_at
    }
    SUBJECT {
        int id PK
        int user_id FK
        string name
        string color
        string icon
    }
    STUDY_LOG {
        int id PK
        int user_id FK
        string subject
        float hours
        string date
    }
    NOTE {
        int id PK
        int user_id FK
        string title
        string content
        string subject
        datetime created_at
        datetime updated_at
    }
    NOTIFICATION {
        int id PK
        int user_id FK
        string title
        string message
        string kind
        boolean read
        datetime created_at
    }
```

## 2. Authentication and Administrator Approval Sequence

**Recommended placement:** Section 3, Sequence Diagrams, authentication subsection.

```mermaid
sequenceDiagram
    actor Student
    actor Admin
    participant React as React Client
    participant Flask as Flask API
    participant Login as Flask Login
    participant DB as SQLite Database

    Student->>React: Submit registration form
    React->>Flask: POST /api/auth/register
    Flask->>Flask: Validate input and hash password
    Flask->>DB: INSERT user with is_approved false
    DB-->>Flask: User saved
    Flask-->>React: Registration successful, approval pending

    Student->>React: Submit login form
    React->>Flask: POST /api/auth/login
    Flask->>DB: Find user by email
    DB-->>Flask: User record
    Flask->>Flask: Verify password and approval status
    alt Account is pending or suspended
        Flask-->>React: Reject login with account status message
    else Account is approved and active
        Flask->>Login: Create authenticated session
        Login-->>Flask: Session cookie
        Flask-->>React: Return authenticated user profile
    end

    Admin->>React: Open Administration page
    React->>Flask: GET /api/admin/users
    Flask->>Login: Verify admin session
    Login-->>Flask: Admin identity
    Flask->>DB: Query pending and active users
    DB-->>Flask: User list
    Flask-->>React: Return administration data
    Admin->>React: Approve, suspend, or change user role
    React->>Flask: PATCH /api/admin/users/id
    Flask->>DB: Update approval, status, or role
    DB-->>Flask: Update confirmed
    Flask-->>React: Return updated user record
```

## 3. Academic Planning and Task Management Sequence

**Recommended placement:** Section 3, Sequence Diagrams, academic-management subsection.

```mermaid
sequenceDiagram
    actor Student
    participant React as React Client
    participant Flask as Flask API
    participant DB as SQLite Database

    Student->>React: Open Planning page
    React->>Flask: GET /api/plans
    Flask->>DB: Query plans owned by current user
    DB-->>Flask: Plans and related tasks
    Flask-->>React: Return plans with task summaries
    React-->>Student: Display study-plan cards

    Student->>React: Create study plan
    React->>Flask: POST /api/plans
    Flask->>Flask: Validate title and date range
    Flask->>DB: INSERT study plan for current user
    DB-->>Flask: Plan saved
    Flask-->>React: Return created plan

    Student->>React: Create task and choose study plan
    React->>Flask: POST /api/tasks with plan_id
    Flask->>DB: Verify plan ownership
    DB-->>Flask: Ownership confirmed
    Flask->>DB: INSERT task linked to plan
    DB-->>Flask: Task saved
    Flask-->>React: Return task with plan information
    React-->>Student: Display task in task list and plan card

    Student->>React: Mark task complete
    React->>Flask: PATCH /api/tasks/id
    Flask->>DB: Update completed status
    DB-->>Flask: Update confirmed
    Flask-->>React: Return updated task
```

## 4. Deadline Reminder and Gmail Email Sequence

**Recommended placement:** Section 3, Sequence Diagrams, reminder subsection.

```mermaid
sequenceDiagram
    actor Student
    participant Scheduler as Host Scheduler
    participant Flask as Flask Reminder API
    participant DB as SQLite Database
    participant Gmail as Gmail SMTP
    participant Inbox as Student Email Inbox

    Scheduler->>Flask: POST /api/reminders/send
    Flask->>DB: Query incomplete tasks
    DB-->>Flask: Pending tasks and reminder timestamps
    Flask->>Flask: Compare due date with current time

    alt Approximately 24 hours remain
        Flask->>DB: Create 24-hour in-app notification
        Flask->>Gmail: Send task-detail 24-hour email
        Gmail-->>Flask: Email accepted or provider error
        alt Email accepted
            Flask->>DB: Save email_reminder_24h_sent_at
            Gmail-->>Inbox: Deliver 24-hour reminder
        else Email unavailable
            Flask->>DB: Keep in-app notification as fallback
        end
    end

    alt Approximately 12 hours remain
        Flask->>Gmail: Send task-detail urgent 12-hour email
        Gmail-->>Flask: Email accepted or provider error
        alt Email accepted
            Flask->>DB: Save email_reminder_12h_sent_at
            Gmail-->>Inbox: Deliver urgent 12-hour reminder
        else Email unavailable
            Flask-->>Scheduler: Return fallback status
        end
    end

    Flask-->>Scheduler: Return eligible, sent, fallback, and skipped counts
```

## 5. Three-Tier Architecture and Data Flow

**Recommended placement:** Section 4, Architecture Design Diagram.

```mermaid
flowchart TB
    subgraph Presentation[Presentation Tier]
        Browser[Student or Admin Browser]
        React[React JSX Client]
        Theme[Light or Dark Theme]
        Browser --> React
        React --> Theme
    end

    subgraph Application[Application Logic Tier]
        Flask[Python Flask REST API]
        Auth[Flask Login Sessions]
        Validation[Validation and Ownership Rules]
        Analytics[Pandas Aggregation]
        Charts[Matplotlib Chart Generation]
        Reminders[Reminder Service]
        Flask --> Auth
        Flask --> Validation
        Flask --> Analytics
        Analytics --> Charts
        Flask --> Reminders
    end

    subgraph Data[Data and External Services Tier]
        SQLite[(SQLite Database)]
        Gmail[Gmail SMTP]
        Static[Frontend Static Assets]
    end

    React -->|HTTPS JSON requests| Flask
    Flask -->|SQLAlchemy ORM| SQLite
    Flask -->|Read compiled files| Static
    Reminders -->|SMTP over TLS| Gmail
    Gmail -->|Task reminder message| Inbox[Student Email Inbox]
```

## 6. UML Class Diagram

**Recommended placement:** Section 5, UML Class Diagram.

```mermaid
classDiagram
    class User {
        +int id
        +string email
        +string password_hash
        +string name
        +string role
        +boolean is_approved
        +string status
        +datetime created_at
        +check_password(password)
    }
    class Preference {
        +int id
        +int user_id
        +string theme
        +string timezone
        +float daily_goal_hours
        +float weekly_goal_hours
        +float monthly_goal_hours
        +boolean email_deadline_reminders
        +int reminder_lead_hours
    }
    class StudyPlan {
        +int id
        +int user_id
        +string title
        +string description
        +string start_date
        +string end_date
        +string color
    }
    class Task {
        +int id
        +int user_id
        +int plan_id
        +string title
        +string subject
        +string priority
        +string due_date
        +boolean completed
        +datetime email_reminder_24h_sent_at
        +datetime email_reminder_12h_sent_at
        +datetime in_app_reminder_24h_created_at
    }
    class Subject {
        +int id
        +int user_id
        +string name
        +string color
        +string icon
    }
    class StudyLog {
        +int id
        +int user_id
        +string subject
        +float hours
        +string date
    }
    class Note {
        +int id
        +int user_id
        +string title
        +string content
        +string subject
        +datetime created_at
        +datetime updated_at
    }
    class Notification {
        +int id
        +int user_id
        +string title
        +string message
        +string kind
        +boolean read
        +datetime created_at
    }
    class FlaskLoginManager {
        +load_user(user_id)
        +create_session(user)
    }
    class AnalyticsService {
        +aggregate_with_pandas(logs)
        +generate_matplotlib_chart(data)
    }
    class ReminderService {
        +send_deadline_reminders_for_user(user)
        +send_gmail_email(recipient, subject, body)
    }

    User "1" --> "1" Preference : configures
    User "1" --> "many" StudyPlan : creates
    User "1" --> "many" Task : owns
    StudyPlan "1" --> "many" Task : contains
    User "1" --> "many" Subject : creates
    User "1" --> "many" StudyLog : records
    User "1" --> "many" Note : writes
    User "1" --> "many" Notification : receives
    FlaskLoginManager ..> User : authenticates
    AnalyticsService ..> StudyLog : reads
    ReminderService ..> Task : evaluates
    ReminderService ..> Notification : creates
    ReminderService ..> Preference : reads
```

## 7. SQLite Database Design Diagram

**Recommended placement:** Section 6, Database Design.

```mermaid
erDiagram
    USER ||--|| PREFERENCE : owns
    USER ||--o{ STUDY_PLAN : owns
    USER ||--o{ TASK : owns
    STUDY_PLAN ||--o{ TASK : groups
    USER ||--o{ SUBJECT : owns
    USER ||--o{ STUDY_LOG : owns
    USER ||--o{ NOTE : owns
    USER ||--o{ NOTIFICATION : owns

    USER {
        INTEGER id PK
        VARCHAR email UK
        VARCHAR password_hash
        VARCHAR name
        VARCHAR role
        BOOLEAN is_approved
        VARCHAR status
        DATETIME created_at
    }
    PREFERENCE {
        INTEGER id PK
        INTEGER user_id FK
        VARCHAR theme
        VARCHAR timezone
        FLOAT daily_goal_hours
        FLOAT weekly_goal_hours
        FLOAT monthly_goal_hours
        BOOLEAN email_deadline_reminders
        INTEGER reminder_lead_hours
    }
    STUDY_PLAN {
        INTEGER id PK
        INTEGER user_id FK
        VARCHAR title
        TEXT description
        VARCHAR start_date
        VARCHAR end_date
        VARCHAR color
        DATETIME created_at
    }
    TASK {
        INTEGER id PK
        INTEGER user_id FK
        INTEGER plan_id FK
        VARCHAR title
        VARCHAR subject
        VARCHAR priority
        VARCHAR due_date
        BOOLEAN completed
        DATETIME email_reminder_24h_sent_at
        DATETIME email_reminder_12h_sent_at
        DATETIME in_app_reminder_24h_created_at
    }
    SUBJECT {
        INTEGER id PK
        INTEGER user_id FK
        VARCHAR name
        VARCHAR color
        VARCHAR icon
    }
    STUDY_LOG {
        INTEGER id PK
        INTEGER user_id FK
        VARCHAR subject
        FLOAT hours
        VARCHAR date
    }
    NOTE {
        INTEGER id PK
        INTEGER user_id FK
        VARCHAR title
        TEXT content
        VARCHAR subject
        DATETIME created_at
        DATETIME updated_at
    }
    NOTIFICATION {
        INTEGER id PK
        INTEGER user_id FK
        VARCHAR title
        TEXT message
        VARCHAR kind
        BOOLEAN read
        DATETIME created_at
    }
```

## Word Document Placement

Use the ERD in Section 2, the authentication, academic-management, and reminder diagrams in Section 3, the architecture flowchart in Section 4, the class diagram in Section 5, and the SQLite database diagram in Section 6. In Mermaid Live Editor, choose a white background, export each diagram as PNG or SVG, and insert the exported image below the corresponding explanatory paragraph in the Word document. Keep the Mermaid source code in an appendix or project folder so the diagrams remain editable.
