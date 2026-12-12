package main

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

const (
	testToken     = "test-upstream-token"
	testClientKey = "test-client-key"
)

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
	handler.ServeHTTP(unauthorized, httptest.NewRequest(http.MethodGet, "/api/branches", nil))
	if unauthorized.Code != http.StatusUnauthorized {
		t.Errorf("unauthenticated status = %d, want %d", unauthorized.Code, http.StatusUnauthorized)
	}

	health := httptest.NewRecorder()
	handler.ServeHTTP(health, httptest.NewRequest(http.MethodGet, "/healthz", nil))
	if health.Code != http.StatusOK {
		t.Errorf("health status = %d, want %d", health.Code, http.StatusOK)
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
	request.Header.Set("X-API-Key", testClientKey)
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
	request.Header.Set("X-API-Key", testClientKey)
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
	request.Header.Set("X-API-Key", testClientKey)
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
