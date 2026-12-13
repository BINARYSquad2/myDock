package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"regexp"
	"strings"
	"testing"
	"time"
)

func fixtureAuth(g *greenAPIClient, secret []byte) *localAuthService {
	auth := newLocalAuthService(g, secret)
	auth.phones = map[string]string{"patient": "77001234567", "doctor": "77001234567"}
	auth.passwords = map[string]string{"patient": "local-only"}
	return auth
}

func TestScopedMobileSession(t *testing.T) {
	auth := fixtureAuth(nil, []byte("test-only"))
	auth.doctorID = "222"
	auth.branches = map[string]bool{"1": true}
	for _, role := range []string{"patient", "doctor"} {
		auth.registerSession(authSessionResponse{Token: role, User: authUser{Role: role}})
	}
	bad := httptest.NewRecorder()
	auth.handleLogin(bad, []byte(`{"phone":"77001234567","password":"wrong","role":"patient"}`))
	if bad.Code != http.StatusUnauthorized {
		t.Fatal("invalid credentials accepted")
	}
	auth.rememberAppointment("patient", []byte(`{"IsSuccess":true,"Data":{"id":26}}`))
	for _, c := range []struct {
		role, method, path string
		want               bool
	}{
		{"patient", "PATCH", "appointments/26", true},
		{"patient", "DELETE", "appointments/27", false},
		{"doctor", "DELETE", "appointments/26", false},
		{"patient", "GET", "journal?day=2026-12-14&master_id=222&branch_id=1", false},
		{"doctor", "GET", "journal?day=2026-12-14&master_id=222&branch_id=1", true},
		{"doctor", "GET", "journal?day=2026-12-14&master_id=222&branch_id=2", false},
		{"doctor", "GET", "journal?day=2026-12-14&master_id=222&branch_id=1&branch_id=2", false},
		{"doctor", "GET", "journal?day=2026-12-14&master_id=223&branch_id=1", false},
		{"patient", "GET", "patients", false},
	} {
		req := httptest.NewRequest(c.method, "/api/"+c.path, nil)
		req.Header.Set("Authorization", c.role)
		if auth.authorize(req) != c.want {
			t.Errorf("wrong access for %+v", c)
		}
	}
}

func TestLocalAuthRequiresDevelopmentEnvironment(t *testing.T) {
	t.Setenv("AUTH_MODE", "local")
	t.Setenv("APP_ENV", "production")
	t.Setenv("GREEN_API_URL", "")
	t.Setenv("GREEN_API_INSTANCE_ID", "")
	t.Setenv("GREEN_API_TOKEN", "")
	if _, err := localAuthServiceFromEnv(); err == nil {
		t.Fatal("local auth was enabled outside development")
	}

	t.Setenv("APP_ENV", "development")
	auth, err := localAuthServiceFromEnv()
	if err != nil {
		t.Fatalf("localAuthServiceFromEnv() error = %v", err)
	}
	if auth == nil {
		t.Fatal("local auth service = nil, want enabled service")
	}
}

func TestAuthRouteIsDevOnlyAndDoesNotRequireBackendAPIKey(t *testing.T) {
	_, handler := newTestHandler(t, http.HandlerFunc(func(http.ResponseWriter, *http.Request) {
		t.Error("auth routes must not be proxied to MY-DOC")
	}), 0)
	request := httptest.NewRequest(http.MethodPost, "/api/auth/login", strings.NewReader(
		`{"phone":"+7 700 123 45 67","password":"local-only","role":"patient"}`,
	))

	disabled := httptest.NewRecorder()
	handler.ServeHTTP(disabled, request)
	if disabled.Code != http.StatusServiceUnavailable {
		t.Fatalf("disabled auth status = %d, want %d", disabled.Code, http.StatusServiceUnavailable)
	}

	handler.auth = fixtureAuth(nil, []byte("test-secret"))
	enabled := httptest.NewRecorder()
	handler.ServeHTTP(enabled, httptest.NewRequest(http.MethodPost, "/api/auth/login", strings.NewReader(
		`{"phone":"+7 700 123 45 67","password":"local-only","role":"patient"}`,
	)))
	if enabled.Code != http.StatusOK {
		t.Errorf("local auth status = %d, want %d; body = %s", enabled.Code, http.StatusOK, enabled.Body.String())
	}
}

func TestLocalPasswordLoginReturnsExplicitStubSession(t *testing.T) {
	auth := fixtureAuth(nil, []byte("test-secret"))
	request := httptest.NewRequest(http.MethodPost, "/api/auth/login", strings.NewReader(
		`{"phone":"+7 (700) 123-45-67","password":"local-only","role":"patient"}`,
	))
	recorder := httptest.NewRecorder()

	auth.serveHTTP(recorder, request)

	if recorder.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d; body = %s", recorder.Code, http.StatusOK, recorder.Body.String())
	}
	var response authSessionResponse
	if err := json.Unmarshal(recorder.Body.Bytes(), &response); err != nil {
		t.Fatalf("decode session response: %v", err)
	}
	if !response.LocalStub {
		t.Error("localStub = false, want true")
	}
	if response.User.Phone != "77001234567" || response.User.Role != "patient" {
		t.Errorf("user = %+v, want normalized phone and patient role", response.User)
	}
	if response.Token == "" {
		t.Error("token is empty")
	}
}

func TestLocalPasswordLoginRegistersRawAuthorizationSession(t *testing.T) {
	auth := fixtureAuth(nil, []byte("test-secret"))
	loginRecorder := httptest.NewRecorder()
	auth.serveHTTP(loginRecorder, httptest.NewRequest(http.MethodPost, "/api/auth/login", strings.NewReader(
		`{"phone":"+7 700 123 45 67","password":"local-only","role":"patient"}`,
	)))
	if loginRecorder.Code != http.StatusOK {
		t.Fatalf("login status = %d, want %d", loginRecorder.Code, http.StatusOK)
	}

	var response authSessionResponse
	if err := json.Unmarshal(loginRecorder.Body.Bytes(), &response); err != nil {
		t.Fatalf("decode session response: %v", err)
	}

	authorizedRequest := httptest.NewRequest(http.MethodGet, "/api/bookingservices", nil)
	authorizedRequest.Header.Set("Authorization", response.Token)
	if !auth.authorize(authorizedRequest) {
		t.Error("raw Authorization session token was rejected")
	}

	rejectedRequest := httptest.NewRequest(http.MethodGet, "/api/bookingservices", nil)
	rejectedRequest.Header.Set("Authorization", "Bearer "+response.Token)
	if auth.authorize(rejectedRequest) {
		t.Error("Bearer-prefixed Authorization token was accepted")
	}
}

func TestDoctorOTPUsesGreenAPIAndIsSingleUse(t *testing.T) {
	var sentCode string
	greenServer := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost || r.URL.Path != "/waInstance123/sendMessage/test-token" {
			t.Errorf("Green API request = %s %s, unexpected method or path", r.Method, r.URL.Path)
		}
		var message greenAPIMessage
		if err := json.NewDecoder(r.Body).Decode(&message); err != nil {
			t.Errorf("decode Green API request: %v", err)
		}
		if message.ChatID != "77001234567@c.us" {
			t.Errorf("chatId = %q, want normalized personal chat ID", message.ChatID)
		}
		match := regexp.MustCompile(`Код входа в MyDoc: (\d{6})\.`).FindStringSubmatch(message.Message)
		if len(match) != 2 {
			t.Errorf("OTP message has unexpected format: %q", message.Message)
		} else {
			sentCode = match[1]
		}
		w.WriteHeader(http.StatusOK)
		_, _ = fmt.Fprint(w, `{"idMessage":"queued-message"}`)
	}))
	defer greenServer.Close()

	greenAPI, err := newGreenAPIClient(greenServer.URL, "123", "test-token", greenServer.Client())
	if err != nil {
		t.Fatalf("newGreenAPIClient() error = %v", err)
	}
	auth := fixtureAuth(greenAPI, []byte("test-secret"))
	request := httptest.NewRequest(http.MethodPost, "/api/auth/otp/request", strings.NewReader(
		`{"phone":"+7 (700) 123-45-67","role":"doctor"}`,
	))
	request.RemoteAddr = "192.0.2.1:1234"
	requestRecorder := httptest.NewRecorder()
	auth.serveHTTP(requestRecorder, request)

	if requestRecorder.Code != http.StatusOK {
		t.Fatalf("OTP request status = %d, want %d; body = %s", requestRecorder.Code, http.StatusOK, requestRecorder.Body.String())
	}
	if strings.Contains(requestRecorder.Body.String(), sentCode) {
		t.Fatal("OTP code was exposed in the API response")
	}
	var challenge struct {
		ChallengeID string `json:"challengeId"`
	}
	if err := json.Unmarshal(requestRecorder.Body.Bytes(), &challenge); err != nil {
		t.Fatalf("decode challenge response: %v", err)
	}
	if challenge.ChallengeID == "" || sentCode == "" {
		t.Fatal("challenge ID or sent OTP is empty")
	}

	verify := func() *httptest.ResponseRecorder {
		request := httptest.NewRequest(http.MethodPost, "/api/auth/otp/verify", strings.NewReader(
			fmt.Sprintf(`{"challengeId":%q,"code":%q}`, challenge.ChallengeID, sentCode),
		))
		request.RemoteAddr = "192.0.2.1:1234"
		recorder := httptest.NewRecorder()
		auth.serveHTTP(recorder, request)
		return recorder
	}
	verified := verify()
	if verified.Code != http.StatusOK {
		t.Fatalf("OTP verification status = %d, want %d; body = %s", verified.Code, http.StatusOK, verified.Body.String())
	}
	reused := verify()
	if reused.Code != http.StatusUnauthorized {
		t.Errorf("reused OTP status = %d, want %d", reused.Code, http.StatusUnauthorized)
	}
}

func TestDoctorOTPLocksAfterAttemptsAndRejectsExpiredChallenges(t *testing.T) {
	auth := fixtureAuth(nil, []byte("test-secret"))
	const challengeID = "known-challenge"
	auth.challenges[challengeID] = otpChallenge{
		phone:     "77001234567",
		codeHash:  auth.hashOTP(challengeID, "123456"),
		expiresAt: time.Now().Add(time.Minute),
	}

	for attempt := 0; attempt < maxOTPAttempts; attempt++ {
		request := httptest.NewRequest(http.MethodPost, "/api/auth/otp/verify", strings.NewReader(
			fmt.Sprintf(`{"challengeId":%q,"code":"000000"}`, challengeID),
		))
		request.RemoteAddr = "192.0.2.1:1234"
		recorder := httptest.NewRecorder()
		auth.serveHTTP(recorder, request)
		if recorder.Code != http.StatusUnauthorized {
			t.Fatalf("wrong OTP attempt %d status = %d, want %d", attempt+1, recorder.Code, http.StatusUnauthorized)
		}
	}
	if _, exists := auth.challenges[challengeID]; exists {
		t.Fatal("challenge remains after the maximum failed attempts")
	}

	const expiredChallengeID = "expired-challenge"
	auth.challenges[expiredChallengeID] = otpChallenge{
		phone:     "77001234567",
		codeHash:  auth.hashOTP(expiredChallengeID, "123456"),
		expiresAt: time.Now().Add(-time.Second),
	}
	expiredRequest := httptest.NewRequest(http.MethodPost, "/api/auth/otp/verify", strings.NewReader(
		fmt.Sprintf(`{"challengeId":%q,"code":"123456"}`, expiredChallengeID),
	))
	expiredRequest.RemoteAddr = "192.0.2.1:1234"
	expiredRecorder := httptest.NewRecorder()
	auth.serveHTTP(expiredRecorder, expiredRequest)
	if expiredRecorder.Code != http.StatusUnauthorized {
		t.Errorf("expired OTP status = %d, want %d", expiredRecorder.Code, http.StatusUnauthorized)
	}
}

func TestGreenAPIErrorDoesNotExposeURLToken(t *testing.T) {
	const instanceToken = "private-test-token"
	greenServer := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusUnauthorized)
		_, _ = fmt.Fprint(w, `{"error":"`+instanceToken+`"}`)
	}))
	defer greenServer.Close()

	greenAPI, err := newGreenAPIClient(greenServer.URL, "123", instanceToken, greenServer.Client())
	if err != nil {
		t.Fatalf("newGreenAPIClient() error = %v", err)
	}
	auth := fixtureAuth(greenAPI, []byte("test-secret"))
	request := httptest.NewRequest(http.MethodPost, "/api/auth/otp/request", strings.NewReader(
		`{"phone":"+7 700 123 45 67","role":"doctor"}`,
	))
	request.RemoteAddr = "192.0.2.1:1234"
	recorder := httptest.NewRecorder()
	auth.serveHTTP(recorder, request)

	if recorder.Code != http.StatusBadGateway {
		t.Fatalf("status = %d, want %d", recorder.Code, http.StatusBadGateway)
	}
	if strings.Contains(recorder.Body.String(), instanceToken) {
		t.Fatal("Green API token leaked in error response")
	}
}
