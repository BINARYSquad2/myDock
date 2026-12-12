# MY-DOC API backend

Go HTTP proxy for the MY-DOC REST API. The PDF overview lists endpoints but does
not specify their JSON schemas, so this service forwards JSON request bodies and
query parameters instead of guessing field names or response formats.

## Run locally

Requires Go 1.22 or newer.

```sh
cd backend
export MYDOC_API_TOKEN='your MY-DOC token'
export BACKEND_API_KEY='a-long-random-client-key'
go run .
```

The server listens on `127.0.0.1:8080` by default. To expose it from a container
or another host interface, set `LISTEN_ADDR=:8080`. Keep the backend key secret;
do not embed it in the public Expo application. For a public deployment, put the
API behind user authentication or an authenticated gateway rather than relying
on a shared mobile-app key.

Every `/api/...` request requires `X-API-Key: <BACKEND_API_KEY>`. The MY-DOC
token is sent only by the server in the upstream `Authorization` header, without
the `Bearer` prefix. `GET /healthz` is an unauthenticated liveness check.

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

Patient creation requires `branch_id`, `source`, `country_id`, `cl_name`,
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
