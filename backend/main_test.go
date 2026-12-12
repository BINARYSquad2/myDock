package main

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

const (
	testToken     = "test-upstream-token"
	testClientKey = "test-client-key"
)

func TestLoadDotEnvFile(t *testing.T) {
	const key = "MYDOCK_DOTENV_TEST_VALUE"
	previous, existed := os.LookupEnv(key)
	if err := os.Unsetenv(key); err != nil {
		t.Fatalf("unset test environment variable: %v", err)
	}
	t.Cleanup(func() {
		if existed {
			_ = os.Setenv(key, previous)
		} else {
			_ = os.Unsetenv(key)
		}
	})

	path := filepath.Join(t.TempDir(), ".env")
	if err := os.WriteFile(path, []byte(key+"=loaded-from-dotenv\n"), 0o600); err != nil {
		t.Fatalf("write temporary dotenv file: %v", err)
	}

	loaded, err := loadDotEnvFile(path)
	if err != nil {
		t.Fatalf("loadDotEnvFile() error = %v", err)
	}
	if !loaded {
		t.Fatal("loadDotEnvFile() loaded = false, want true")
	}
	if got := os.Getenv(key); got != "loaded-from-dotenv" {
		t.Errorf("loaded environment value = %q, want dotenv value", got)
	}
}

func TestLoadDotEnvFindsBackendFileFromRepositoryRoot(t *testing.T) {
	const key = "MYDOCK_DOTENV_ROOT_TEST_VALUE"
	previous, existed := os.LookupEnv(key)
	if err := os.Unsetenv(key); err != nil {
		t.Fatalf("unset test environment variable: %v", err)
	}
	t.Cleanup(func() {
		if existed {
			_ = os.Setenv(key, previous)
		} else {
			_ = os.Unsetenv(key)
		}
	})

	workingDirectory, err := os.Getwd()
	if err != nil {
		t.Fatalf("get working directory: %v", err)
	}
	temporaryDirectory := t.TempDir()
	if err := os.Mkdir(filepath.Join(temporaryDirectory, "backend"), 0o700); err != nil {
		t.Fatalf("create backend directory: %v", err)
	}
	envPath := filepath.Join(temporaryDirectory, "backend", ".env")
	if err := os.WriteFile(envPath, []byte(key+"=loaded-from-backend-env\n"), 0o600); err != nil {
		t.Fatalf("write temporary backend dotenv file: %v", err)
	}
	if err := os.Chdir(temporaryDirectory); err != nil {
		t.Fatalf("change to temporary repository root: %v", err)
	}
	t.Cleanup(func() {
		_ = os.Chdir(workingDirectory)
	})

	if err := loadDotEnv(); err != nil {
		t.Fatalf("loadDotEnv() error = %v", err)
	}
	if got := os.Getenv(key); got != "loaded-from-backend-env" {
		t.Errorf("loaded environment value = %q, want backend dotenv value", got)
	}
}

func newTestHandler(t *testing.T, upstream http.Handler, interval time.Duration) (*httptest.Server, *apiServer) {
	t.Helper()
	upstreamServer := httptest.NewTLSServer(upstream)
	t.Cleanup(upstreamServer.Close)

	server, err := newAPIServer(upstreamServer.URL+"/api/", testToken, testClientKey, upstreamServer.Client(), interval)
	if err != nil {
		t.Fatalf("newAPIServer() error = %v", err)
	}
	return upstreamServer, server
}

func TestProxyPassesJSONAndUpstreamResponse(t *testing.T) {
	_, handler := newTestHandler(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			t.Errorf("upstream method = %q, want POST", r.Method)
		}
		if r.URL.Path != "/api/appointments" {
			t.Errorf("upstream path = %q, want /api/appointments", r.URL.Path)
		}
		if r.URL.Query().Get("branch_id") != "42" {
			t.Errorf("upstream branch_id = %q, want 42", r.URL.Query().Get("branch_id"))
		}
		if got := r.Header.Get("Authorization"); got != testToken {
			t.Errorf("upstream Authorization = %q, want configured token", got)
		}
		if got := r.Header.Get("X-API-Key"); got != "" {
			t.Errorf("client API key was forwarded upstream: %q", got)
		}
		body, err := io.ReadAll(r.Body)
		if err != nil {
			t.Errorf("read upstream body: %v", err)
		}
		if got := string(body); got != `{"patient_id":7}` {
			t.Errorf("upstream body = %q, want JSON body unchanged", got)
		}
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusCreated)
		_, _ = io.WriteString(w, `{"id":123}`)
	}), 0)
	request := httptest.NewRequest(http.MethodPost, "/api/appointments?branch_id=42", strings.NewReader(`{"patient_id":7}`))
	request.Header.Set("X-API-Key", testClientKey)
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, request)

	if recorder.Code != http.StatusCreated {
		t.Fatalf("status = %d, want %d; body = %s", recorder.Code, http.StatusCreated, recorder.Body.String())
	}
	if got := recorder.Body.String(); got != `{"id":123}` {
		t.Errorf("response body = %q, want unchanged upstream body", got)
	}
	if got := recorder.Header().Get("Content-Type"); got != "application/json" {
		t.Errorf("Content-Type = %q, want application/json", got)
	}
}

func TestAPIKeyAndHealthCheck(t *testing.T) {
	_, handler := newTestHandler(t, http.HandlerFunc(func(http.ResponseWriter, *http.Request) {
		t.Error("upstream must not be called")
	}), 0)

	unauthorized := httptest.NewRecorder()
	handler.ServeHTTP(unauthorized, httptest.NewRequest(http.MethodGet, "/api/users", nil))
	if unauthorized.Code != http.StatusUnauthorized {
		t.Errorf("unauthenticated status = %d, want %d", unauthorized.Code, http.StatusUnauthorized)
	}

	patients := httptest.NewRecorder()
	handler.ServeHTTP(patients, httptest.NewRequest(http.MethodGet, "/api/patients", nil))
	if patients.Code != http.StatusUnauthorized {
		t.Errorf("unauthenticated patient list status = %d, want %d", patients.Code, http.StatusUnauthorized)
	}

	health := httptest.NewRecorder()
	handler.ServeHTTP(health, httptest.NewRequest(http.MethodGet, "/healthz", nil))
	if health.Code != http.StatusOK {
		t.Errorf("health status = %d, want %d", health.Code, http.StatusOK)
	}
}

func TestPublicRegistrationReferencesAreReadableWithoutAPIKey(t *testing.T) {
	_, handler := newTestHandler(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if got := r.URL.Path; got != "/api/branches" && got != "/api/countries" && got != "/api/patientsources" {
			t.Errorf("upstream path = %q, want a registration reference endpoint", got)
		}
		if got := r.Header.Get("Authorization"); got != testToken {
			t.Errorf("upstream Authorization = %q, want configured token", got)
		}
		w.WriteHeader(http.StatusOK)
		_, _ = io.WriteString(w, `{"IsSuccess":true,"Data":[]}`)
	}), 0)

	for _, path := range []string{"/api/branches", "/api/countries", "/api/patientsources"} {
		t.Run(path, func(t *testing.T) {
			recorder := httptest.NewRecorder()
			handler.ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, path, nil))
			if recorder.Code != http.StatusOK {
				t.Errorf("status = %d, want %d; body = %s", recorder.Code, http.StatusOK, recorder.Body.String())
			}
		})
	}
}

func TestPublicPatientLookupFiltersByIINAndReturnsOnlyID(t *testing.T) {
	_, handler := newTestHandler(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet || r.URL.Path != "/api/patients" {
			t.Errorf("upstream request = %s %s, want GET /api/patients", r.Method, r.URL.Path)
		}
		if got := r.URL.Query().Get("iin"); got != "900515300123" {
			t.Errorf("upstream iin = %q, want exact IIN", got)
		}
		if got := r.URL.Query().Get("limit"); got != "1" {
			t.Errorf("upstream limit = %q, want 1", got)
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = io.WriteString(w, `{"IsSuccess":true,"Error":null,"Data":[{"id":123,"fio":"Иванов Иван Иванович","phone":"+7 777 123 45 67","iin":"900515300123","online_access":1}],"Pagination":{"TotalCount":1}}`)
	}), 0)

	request := httptest.NewRequest(http.MethodGet, "/api/patients?iin=900515300123", nil)
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, request)

	if recorder.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d; body = %s", recorder.Code, http.StatusOK, recorder.Body.String())
	}
	if strings.Contains(recorder.Body.String(), "Иванов") ||
		strings.Contains(recorder.Body.String(), "phone") ||
		strings.Contains(recorder.Body.String(), "iin") ||
		strings.Contains(recorder.Body.String(), "online_access") {
		t.Errorf("patient lookup returned private patient fields: %s", recorder.Body.String())
	}
	var response struct {
		IsSuccess bool `json:"IsSuccess"`
		Data      []struct {
			ID int64 `json:"id"`
		} `json:"Data"`
	}
	if err := json.Unmarshal(recorder.Body.Bytes(), &response); err != nil {
		t.Fatalf("decode public lookup response: %v", err)
	}
	if !response.IsSuccess || len(response.Data) != 1 || response.Data[0].ID != 123 {
		t.Errorf("public lookup response = %+v, want successful response with patient ID 123", response)
	}
	if got := recorder.Header().Get("Cache-Control"); got != "no-store" {
		t.Errorf("Cache-Control = %q, want no-store", got)
	}
}

func TestPublicPatientLookupRejectsUnscopedOrInvalidSearch(t *testing.T) {
	_, handler := newTestHandler(t, http.HandlerFunc(func(http.ResponseWriter, *http.Request) {
		t.Error("upstream must not be called for invalid public lookup")
	}), 0)

	for _, path := range []string{
		"/api/patients",
		"/api/patients?iin=123",
		"/api/patients?iin=900515300123&cursor=next",
	} {
		recorder := httptest.NewRecorder()
		handler.ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, path, nil))
		if recorder.Code != http.StatusUnauthorized {
			t.Errorf("%s status = %d, want %d", path, recorder.Code, http.StatusUnauthorized)
		}
	}
}

func TestPublicPatientLookupIsRateLimitedPerClientIP(t *testing.T) {
	_, handler := newTestHandler(t, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = io.WriteString(w, `{"IsSuccess":true,"Data":[]}`)
	}), 0)

	for attempt := 1; attempt <= 6; attempt++ {
		request := httptest.NewRequest(http.MethodGet, "/api/patients?iin=900515300123", nil)
		request.RemoteAddr = "192.0.2.11:12345"
		recorder := httptest.NewRecorder()
		handler.ServeHTTP(recorder, request)
		if attempt <= 5 && recorder.Code != http.StatusOK {
			t.Errorf("attempt %d status = %d, want %d", attempt, recorder.Code, http.StatusOK)
		}
		if attempt == 6 && recorder.Code != http.StatusTooManyRequests {
			t.Errorf("attempt %d status = %d, want %d", attempt, recorder.Code, http.StatusTooManyRequests)
		}
	}
}

func TestUnsupportedRoutesAndMethodsAreRejected(t *testing.T) {
	_, handler := newTestHandler(t, http.HandlerFunc(func(http.ResponseWriter, *http.Request) {
		t.Error("upstream must not be called")
	}), 0)

	testCases := []struct {
		path   string
		method string
		status int
	}{
		{path: "/api/not-an-endpoint", method: http.MethodGet, status: http.StatusNotFound},
		{path: "/api/branches", method: http.MethodPost, status: http.StatusMethodNotAllowed},
		{path: "/api/appointments/id/extra", method: http.MethodDelete, status: http.StatusNotFound},
		{path: "/api/appointments/..", method: http.MethodDelete, status: http.StatusNotFound},
	}
	for _, testCase := range testCases {
		t.Run(testCase.path+"_"+testCase.method, func(t *testing.T) {
			request := httptest.NewRequest(testCase.method, testCase.path, nil)
			request.Header.Set("X-API-Key", testClientKey)
			recorder := httptest.NewRecorder()
			handler.ServeHTTP(recorder, request)
			if recorder.Code != testCase.status {
				t.Errorf("status = %d, want %d", recorder.Code, testCase.status)
			}
		})
	}
}

func TestRateGateSerializesCallsAndEnforcesInterval(t *testing.T) {
	gate := newRateGate(20 * time.Millisecond)
	started := make(chan time.Time, 2)
	run := func() {
		if err := gate.do(context.Background(), func() error {
			started <- time.Now()
			return nil
		}); err != nil {
			t.Errorf("rateGate.do() error = %v", err)
		}
	}

	run()
	run()
	first, second := <-started, <-started
	if gap := second.Sub(first); gap < 15*time.Millisecond {
		t.Errorf("request start gap = %s, want at least 15ms", gap)
	}
}

func TestInvalidJSONIsRejected(t *testing.T) {
	_, handler := newTestHandler(t, http.HandlerFunc(func(http.ResponseWriter, *http.Request) {
		t.Error("upstream must not be called")
	}), 0)

	request := httptest.NewRequest(http.MethodPost, "/api/appointments", strings.NewReader("{invalid"))
	request.Header.Set("X-API-Key", testClientKey)
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, request)
	if recorder.Code != http.StatusBadRequest {
		t.Errorf("status = %d, want %d", recorder.Code, http.StatusBadRequest)
	}
}

func TestPatientCreateValidatesAndForwardsRequest(t *testing.T) {
	_, handler := newTestHandler(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost || r.URL.Path != "/api/patients" {
			t.Errorf("upstream request = %s %s, want POST /api/patients", r.Method, r.URL.Path)
		}
		if got := r.Header.Get("Authorization"); got != testToken {
			t.Errorf("upstream Authorization = %q, want configured token", got)
		}
		var request patientCreateRequest
		if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
			t.Errorf("decode patient request: %v", err)
		}
		if request.BranchID == nil || *request.BranchID != 4 {
			t.Errorf("branch_id = %v, want 4", request.BranchID)
		}
		if request.IIN == nil || *request.IIN != "900515300123" {
			t.Error("cl_iin was not forwarded")
		}
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		_, _ = io.WriteString(w, `{"IsSuccess":true,"Error":null,"Data":{"id":12345},"Pagination":null}`)
	}), 0)

	body := `{
		"branch_id":4,"source":1,"country_id":1,
		"cl_name":"Иванов Иван Иванович","cl_dob":"15.05.1990",
		"cl_sex":"1","cl_phone":"77771234567","cl_resident":1,
		"cl_iin":"900515300123","rec_address":"г. Алматы"
	}`
	request := httptest.NewRequest(http.MethodPost, "/api/patients", strings.NewReader(body))
	request.Header.Set("Content-Type", "application/json")
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, request)

	if recorder.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d; body = %s", recorder.Code, http.StatusOK, recorder.Body.String())
	}
}

func TestPatientCreateAcceptsFormEncodedBody(t *testing.T) {
	_, handler := newTestHandler(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if got := r.Header.Get("Content-Type"); !strings.HasPrefix(got, "application/json") {
			t.Errorf("upstream Content-Type = %q, want JSON", got)
		}
		var request patientCreateRequest
		if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
			t.Errorf("decode patient request: %v", err)
		}
		if request.BranchID == nil || *request.BranchID != 4 {
			t.Errorf("branch_id = %v, want integer 4", request.BranchID)
		}
		w.WriteHeader(http.StatusOK)
	}), 0)

	form := "branch_id=4&source=1&country_id=1&cl_name=Ivanov+Ivan&cl_dob=15.05.1990" +
		"&cl_sex=1&cl_phone=77771234567&cl_resident=1&cl_iin=900515300123"
	request := httptest.NewRequest(http.MethodPost, "/api/patients", strings.NewReader(form))
	request.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, request)

	if recorder.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d; body = %s", recorder.Code, http.StatusOK, recorder.Body.String())
	}
}

func TestPatientCreateRejectsInvalidFieldsWithDocumentEnvelope(t *testing.T) {
	_, handler := newTestHandler(t, http.HandlerFunc(func(http.ResponseWriter, *http.Request) {
		t.Error("invalid patient request must not reach upstream")
	}), 0)
	body := `{"branch_id":4,"source":1,"country_id":1,"cl_name":"Иванов","cl_dob":"1990-05-15","cl_sex":"2","cl_phone":"777-123","cl_resident":1,"cl_iin":"123"}`
	request := httptest.NewRequest(http.MethodPost, "/api/patients", strings.NewReader(body))
	request.Header.Set("Content-Type", "application/json")
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, request)

	if recorder.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want %d", recorder.Code, http.StatusBadRequest)
	}
	if !strings.Contains(recorder.Body.String(), `"IsSuccess":false`) ||
		!strings.Contains(recorder.Body.String(), `"Pagination":null`) {
		t.Errorf("error response does not use MY-DOC envelope: %s", recorder.Body.String())
	}
}

func TestPatientRegistrationIsRateLimitedPerClientIP(t *testing.T) {
	var upstreamCalls int
	_, handler := newTestHandler(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		upstreamCalls++
		w.WriteHeader(http.StatusOK)
		_, _ = io.WriteString(w, `{"IsSuccess":true,"Data":{"id":12345}}`)
	}), 0)
	body := `{"branch_id":4,"source":1,"country_id":1,"cl_name":"Иванов","cl_dob":"15.05.1990","cl_sex":"1","cl_phone":"77771234567","cl_resident":1,"cl_iin":"900515300123"}`

	for attempt := 1; attempt <= 6; attempt++ {
		request := httptest.NewRequest(http.MethodPost, "/api/patients", strings.NewReader(body))
		request.RemoteAddr = "192.0.2.10:12345"
		request.Header.Set("Content-Type", "application/json")
		recorder := httptest.NewRecorder()
		handler.ServeHTTP(recorder, request)
		if attempt <= 5 && recorder.Code != http.StatusOK {
			t.Errorf("attempt %d status = %d, want %d", attempt, recorder.Code, http.StatusOK)
		}
		if attempt == 6 {
			if recorder.Code != http.StatusTooManyRequests {
				t.Errorf("attempt %d status = %d, want %d", attempt, recorder.Code, http.StatusTooManyRequests)
			}
			if got := recorder.Header().Get("Retry-After"); got != "60" {
				t.Errorf("Retry-After = %q, want 60", got)
			}
		}
	}
	if upstreamCalls != 5 {
		t.Errorf("upstream calls = %d, want 5", upstreamCalls)
	}
}
