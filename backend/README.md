# MY-DOC API backend

Go HTTP proxy for the MY-DOC REST API. The PDF overview lists endpoints but does
not specify their JSON schemas, so this service forwards JSON request bodies and
query parameters instead of guessing field names or response formats.

## Run locally

Requires Go 1.22 or newer.

Create `backend/.env` with the server configuration:

```dotenv
MYDOC_API_TOKEN=your-MY-DOC-token
BACKEND_API_KEY=your-random-backend-key
LISTEN_ADDR=:8080
```

Keep this file private and out of version control. Existing environment
variables take precedence over values loaded from `.env`.

```sh
cd backend
go run .
```

The server listens on `127.0.0.1:8080` by default. To expose it from a container
or another host interface, set `LISTEN_ADDR=:8080`. Keep the backend key secret;
do not embed it in the public Expo application. For a public deployment, put the
API behind user authentication or an authenticated gateway rather than relying
on a shared mobile-app key.

Every `/api/...` request requires `X-API-Key: <BACKEND_API_KEY>`, except the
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
secret in an Expo bundle would expose it. MY-DOC API v1.1 does not document
user login, session, or password-recovery endpoints, so authenticated mobile
booking and profile access remain unavailable until MY-DOC provides that
contract or an authenticated gateway is deployed. Do not put either server
secret in an `EXPO_PUBLIC_*` variable.

For UI-only testing, set `EXPO_PUBLIC_ENABLE_DEMO_PROFILE=true` in the Expo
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
