# MY-DOC API backend

### Тестовая конфигурация хакатона

Используйте [инструкцию запуска](../docs/SETUP.md) и локальную копию [.env.example](.env.example). Сервер принимает тестовые сессии через POST /api/auth/login. Ключ подписчика остаётся на сервере. При заданном TEST_PATIENT_ID и AUTH_MODE=local действуют следующие ограничения.

- Все справочники требуют сессии или серверного ключа. Маршрут /api/patients закрыт.
- GET /api/mobile/visits читает журнал пациента по TEST_PATIENT_ID. Для врача нужны branch_id и day, а master_id берётся из TEST_DOCTOR_ID. GET /api/mobile/exams возвращает только готовые осмотры пациента. Результаты ограничены разрешёнными филиалами. Сервер не сохраняет медкарты и не передаёт токены записей.
- Мобильный POST /api/appointments принимает branch_id, master_id, service_ids, day, time_from, country_id и source. Сервер добавляет cl_id. Изменять можно только созданные в этой сессии записи.
- В режиме metro доступны только перечисленные в metro.config.js маршруты. Green API и административные методы через него недоступны.

## Generic gateway without TEST_PATIENT_ID

Requires Go 1.22 or newer.

Create `backend/.env` with the server configuration:

```dotenv
MYDOC_API_TOKEN=your-MY-DOC-token
BACKEND_API_KEY=your-random-backend-key
LISTEN_ADDR=127.0.0.1:8080
APP_ENV=development
AUTH_MODE=local
TEST_PATIENT_PHONE=replace-with-test-number-digits
TEST_PATIENT_PASSWORD=replace-with-private-password
TEST_DOCTOR_PHONE=replace-with-test-number-digits
TEST_DOCTOR_PASSWORD=replace-with-another-private-password
TEST_DOCTOR_ID=222
TEST_BRANCH_IDS=1,2
GREEN_API_URL=https://your-green-api-host
GREEN_API_INSTANCE_ID=your-instance-id
GREEN_API_TOKEN=your-instance-token
```

Keep this file private and out of version control. Existing environment
variables take precedence over values loaded from `.env`.
`GREEN_API_*` values are optional for password-based local testing, but required
for the doctor WhatsApp OTP flow.

```sh
cd backend
go run .
```

The server listens on `127.0.0.1:8080` by default. To expose it from a container
or another host interface, set `LISTEN_ADDR=:8080`. Keep the backend key secret;
do not embed it in the public Expo application. For a public deployment, put the
API behind user authentication or an authenticated gateway rather than relying
on a shared mobile-app key.

Every protected `/api/...` request requires either `X-API-Key: <BACKEND_API_KEY>` or
the raw session token in `Authorization`, except the
public registration routes: `GET /api/branches`, `GET /api/countries`,
`GET /api/patientsources`, `GET /api/patients?iin=<12 digits>`, and
`POST /api/patients`. The public patient lookup requires an exact IIN, forces
`limit=1`, and returns only the patient ID; unfiltered patient lists still
require `X-API-Key`. Lookup and creation are each limited to five requests per
client IP per minute. The MY-DOC token is sent only by the server in the
upstream `Authorization` header, without the `Bearer` prefix.
`GET /healthz` is an unauthenticated liveness check.

The public patient endpoint creates or finds a MY-DOC patient record; it does not
create app credentials, verify a phone number, or establish a login session.
Do not treat a successful patient creation as authentication. For public
deployments, configure rate limiting at the trusted edge as well, especially
when the backend is behind a reverse proxy.

The mobile app deliberately does not send `X-API-Key`: embedding this shared
secret in an Expo bundle would expose it. The optional `/api/auth/...` routes
are a **development-only stub**, not production authentication. Enable them
only with both `APP_ENV=development` and `AUTH_MODE=local`; startup fails if
local auth is selected in another environment. Only the configured test phone and password are accepted for each role.
Leave all GREEN_API_* variables unset unless testing OTP. The IDs shown are
examples. Supply actual test IDs on the server and mobile client. Mobile tokens
are held in memory for up to 24 hours. Patients can modify only appointments
created within their session. Journal access requires the configured doctor
and an allowed branch. Password recovery is unavailable. Never deploy this
development configuration publicly or use it with production data.

The doctor OTP routes send a six-digit code through Green API. Challenges exist
only in memory, expire after five minutes, and are single-use with a five-attempt
limit. Configure `GREEN_API_URL`, `GREEN_API_INSTANCE_ID`, and `GREEN_API_TOKEN`
only on the backend; the token is part of the Green API URL path and is never
included in application responses or error logs. A successful Green API
response means the message was accepted for sending, not that WhatsApp delivery
is confirmed.

Set the mobile app's non-secret backend URL to the API base, for example
`EXPO_PUBLIC_API_URL=http://<computer-LAN-IP>:8080/api` when testing from a
physical device. `localhost` on a phone refers to the phone itself.
Do not put either server secret in an `EXPO_PUBLIC_*` variable.

For offline testing, set `EXPO_PUBLIC_ENABLE_DEMO_PROFILE=true` in the Expo
environment. This enables clearly labelled synthetic patient and doctor
profiles; it does not authenticate users or enable API-backed operations.
Leave it unset in production. The booking client reads its non-secret backend
URL from `EXPO_PUBLIC_API_URL` (for example, `https://your-host/api`).

## Routes

All collection routes below accept `GET`. `POST /api/patients` creates a patient
using the MY-DOC fields documented below:

```text
/api/branches
/api/countries
/api/patients
/api/patientsources
/api/services
/api/servicecategories
/api/patient-seeing
/api/journal
/api/journaldatalog
/api/journalpayments
/api/payments
/api/cashboxes
/api/cashboxitems
/api/cashshifts
/api/users
/api/positions
/api/userpositions
/api/worktime
/api/bookingservices
/api/bookingstaff
/api/bookingavailability
/api/reviews
/api/compilereviews
```

Patient lookup uses the documented `iin` filter. Patient creation is a public
registration operation and requires `branch_id`, `source`, `country_id`, `cl_name`,
`cl_dob` (`dd.mm.YYYY`), `cl_sex` (`"0"` or `"1"`), `cl_phone` (digits only),
and `cl_resident` (`0` or `1`). Residents must provide a 12-digit `cl_iin`;
non-residents must provide `cl_passport`. `rec_address` and `rec_client_flat`
are optional. The endpoint accepts JSON or URL-encoded form data and forwards
the normalized JSON request to MY-DOC. MY-DOC performs its own country-specific
phone validation and duplicate-IIN handling.

Appointments support:

```text
GET    /api/appointments
POST   /api/appointments
PATCH  /api/appointments/{id}
DELETE /api/appointments/{id}
```

Query parameters, JSON bodies, and upstream status codes/responses are forwarded.
The server enforces the documented one-upstream-request-per-two-seconds limit
with a serialized queue and does not retry mutations.

## Checks

```sh
go test ./...
go vet ./...
```
