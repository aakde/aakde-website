# Database

PostgreSQL, with the schema in `backend/prisma/schema.prisma`.

## Main relationships

```mermaid
erDiagram
  User ||--o{ Session : has
  User ||--o{ VerificationToken : has
  User |o--o{ Attempt : makes
  Exam ||--o{ Paper : has
  Exam ||--o{ Test : has
  Topic |o--o{ Topic : contains
  Topic ||--o{ Question : groups
  Question ||--o{ QuestionOption : has
  Test ||--o{ TestQuestion : includes
  Question ||--o{ TestQuestion : "used in"
  Test ||--o{ Attempt : "taken as"
  Attempt ||--o{ AttemptItem : contains
  Question ||--o{ AttemptItem : "copied into"
  Attempt ||--o| NpsResponse : receives
  Order |o--o| Attempt : pays
```

## Tables

### Accounts

| Table | Purpose |
|---|---|
| `User` | Accounts. Role: `STUDENT`, `STAFF`, `ADMIN`. Status: `ACTIVE`, `SUSPENDED` |
| `Session` | Login sessions. Stores a hash of the cookie value |
| `VerificationToken` | Hashed one-time codes with an expiry |

### Exams and questions

| Table | Purpose |
|---|---|
| `Exam` | Exams and their guide content |
| `Paper` | Papers within an exam |
| `Topic` | Subjects and topics, as a tree |
| `Question` | Question bank |
| `QuestionOption` | Choices and correct answers |
| `QuestionExam`, `QuestionPaper` | Let one question belong to several exams and papers |
| `ExamYearMonthPaperQuestion` | When and where a question was asked. Month `0` means unspecified |

### Tests and attempts

| Table | Purpose |
|---|---|
| `Test` | Duration, access, price and topic blueprint |
| `TestQuestion` | Fixed questions of a test, with marks |
| `Attempt` | One sitting, with timer and score |
| `AttemptItem` | A copy of each question plus the answer given |
| `NpsResponse` | One rating per attempt |

### Payments and other

| Table | Purpose |
|---|---|
| `Order` | One paid order for one attempt |
| `PaymentEvent` | Messages from the payment provider |
| `ContactMessage` | Enquiries. Status: `NEW`, `READ`, `REPLIED` |
| `SiteContent` | Editable page text |

`Order`, `PaymentEvent` and `SiteContent` are defined in the schema but are not used by the route files reviewed for these docs.

## Design rules

- `AttemptItem.snapshot` keeps the question as it was, so later edits do not change old results.
- A question used in an attempt is set to `RETIRED` instead of being deleted.
- Prices are stored in paise.

## Changing the schema

Run these from `backend/`:

```bash
npm run db:emit
npm run db:plan
npm run db:migrate
```

Commit the new folder under `migrations/`.