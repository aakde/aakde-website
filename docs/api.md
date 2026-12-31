# API reference

All paths start with `/api`. Requests and responses are JSON.

## Access and errors

Login uses a session cookie, so browser requests must include credentials.

| Access | Meaning |
|---|---|
| Public | No login needed |
| User | Signed-in user |
| Staff | `STAFF` or `ADMIN` role |
| Admin | `ADMIN` role (`STAFF` is refused) |

Common errors: `400` invalid input, `401` not signed in, `403` not allowed, `404` not found, `429` rate limited, `500` server error.

All `/api` routes are limited to 300 requests per minute.

## Authentication (`/api/auth`)

| Method and path | Access | Body | Result |
|---|---|---|---|
| `POST /auth/register` | Public | `email`, `phone?` | `201` and emails a code. `409` if the email exists, `502` if mail fails |
| `POST /auth/verify-otp` | Public | `email`, `otp` | Verifies the email and signs in |
| `POST /auth/resend-otp` | Public | `email` | Resends the sign-up code to unverified accounts |
| `POST /auth/login-otp/request` | Public | `email` | Emails a login code. Same success message for unknown emails |
| `POST /auth/login-otp/verify` | Public | `email`, `otp` | Signs in |
| `POST /auth/logout` | Public | none | Ends the session |
| `GET /auth/me` | Public | none | `{ user }`, or `{ user: null }` |

Codes have 6 digits and expire in 10 minutes. Suspended accounts get `403`.

Limits per 15 minutes: register 20, code requests 5 per email, failed code checks 10 per email.

## Exams and tests

| Method and path | Access | Result |
|---|---|---|
| `GET /exams` | Public | Published exams |
| `GET /exams/:slug/tests` | Public | Published tests of an exam |
| `GET /tests/:slug` | Public | Test details, instructions and any fixed questions, without answers |
| `POST /tests/:slug/start` | User | Starts an attempt (`201`) or resumes an active one (`200`) |

Start can return `400` (test not configured) or `409` (`NO_PUBLISHED_QUESTIONS_AVAILABLE`, `INSUFFICIENT_QUESTIONS`).

For blueprint tests, unseen questions are picked first. If there are not enough, earlier ones repeat, with wrong or skipped questions first.

## Attempts and feedback

| Method and path | Access | Body | Result |
|---|---|---|---|
| `POST /attempts/:attemptId/submit` | User (owner) | `responses` | Score, counts, correct answers and explanations |
| `GET /attempts/me` | User | none | Own attempt history |
| `POST /attempts/:attemptId/nps` | User (owner) | `score` (0 to 10), `comment?` | Saves feedback once per attempt |

`responses` maps a question ID to an option ID, a list of option IDs, or a number:

```json
{ "responses": { "q1": "optionA", "q2": ["optionB", "optionC"], "q3": 4.5 } }
```

Multiple-select answers must match exactly. Skipped questions score zero and wrong answers apply negative marks. Submitting twice returns `409`.

## Enquiries

| Method and path | Access | Input | Result |
|---|---|---|---|
| `POST /enquiries` | User | `name`, `email`, `message`, `mobile?`, `subject?`, `topic?`, `program?` | Saves the enquiry and sends emails |
| `GET /admin/enquiries` | Staff | `?status=` | Newest 200 |
| `PATCH /admin/enquiries/:id` | Staff | `status`: `NEW`, `READ`, `REPLIED` | Updates status |

`message` must be 10 to 3000 characters. The account email replaces the submitted one. Limit: 10 enquiries per hour per connection.

`topic`: `general`, `ojt`, `corporate`, `program`, `consulting`, `support`. Topics starting with `paramarsh` that the site sends are saved as `CONSULTING`. Other values are saved as `GENERAL`.

Alerts go to `ENQUIRY_NOTIFY_TO` (default `contact@aakde.com`).

## Question bank

| Method and path | Access | Result |
|---|---|---|
| `GET /admin/questions` | Staff | Questions, topics, exams and papers |
| `POST /admin/questions` | Staff | Creates a question |
| `PATCH /admin/questions/:id` | Staff | Updates a question |
| `DELETE /admin/questions/:id` | Staff | Deletes it, or retires it if used in an attempt |

Query for `GET`: `q`, `topicId`, `examId`, `paperId`, `status`, `page`, `limit` (default 15, maximum 100).

Fields for create and update:

- `text`, `topicId` (required on create)
- `type`: `SINGLE_CHOICE`, `MULTIPLE_SELECT`, `NUMERICAL`
- `difficulty`: `EASY`, `MEDIUM`, `HARD`
- `status`: `DRAFT`, `REVIEWED`, `PUBLISHED` (default), `RETIRED`
- `options`: at least 2 as `{ text, isCorrect }` for choice questions
- `numericAnswer`, `numericTolerance` for numerical questions
- `explanation`, `sourceCode`, `examIds`, `paperIds`
- `yearMonthPaperRows`: `{ examId, year, month, paperId }`

Send `updatedAt` with an update to get `409` if someone else changed the question.

## Growth and NPS

| Method and path | Access | Query |
|---|---|---|
| `GET /me/growth` | User | `examId`, `examSlug`, `days` |
| `GET /admin/students` | Admin | none required |
| `GET /admin/students/:userId/growth` | Admin | `examId`, `examSlug`, `days` |
| `GET /admin/nps` | Admin | `days` |

`days` is a number (default 90, maximum 3650) or `all`.