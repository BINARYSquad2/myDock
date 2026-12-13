package main

import (
	"bytes"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math/big"
	"net"
	"net/http"
	"net/url"
	"os"
	"regexp"
	"strings"
	"sync"
	"time"
)

const (
	localAuthMode       = "local"
	otpLifetime         = 5 * time.Minute
	maxOTPAttempts      = 5
	maxGreenAPIResponse = 64 << 10
)

var greenAPISegmentPattern = regexp.MustCompile(`^[A-Za-z0-9_-]+$`)

type greenAPIClient struct {
	baseURL    *url.URL
	instanceID string
	token      string
	httpClient *http.Client
}

type greenAPIMessage struct {
	ChatID  string `json:"chatId"`
	Message string `json:"message"`
}

func newGreenAPIClient(baseURL, instanceID, token string, client *http.Client) (*greenAPIClient, error) {
	parsedURL, err := url.Parse(strings.TrimSpace(baseURL))
	if err != nil {
		return nil, errors.New("invalid GREEN_API_URL")
	}
	if parsedURL.Host == "" || parsedURL.User != nil || parsedURL.RawQuery != "" || parsedURL.Fragment != "" {
		return nil, errors.New("GREEN_API_URL must be an absolute URL without credentials, query, or fragment")
	}
	if parsedURL.Scheme != "https" && !(parsedURL.Scheme == "http" && isLoopbackHost(parsedURL.Hostname())) {
		return nil, errors.New("GREEN_API_URL must use HTTPS")
	}
	if !greenAPISegmentPattern.MatchString(instanceID) || !greenAPISegmentPattern.MatchString(token) {
		return nil, errors.New("Green API instance ID and token must be URL-safe")
	}
	if client == nil {
		client = &http.Client{}
	}
	safeClient := *client
	safeClient.CheckRedirect = func(*http.Request, []*http.Request) error {
		return http.ErrUseLastResponse
	}
	if safeClient.Timeout == 0 {
		safeClient.Timeout = 10 * time.Second
	}
	return &greenAPIClient{
		baseURL:    parsedURL,
		instanceID: instanceID,
		token:      token,
		httpClient: &safeClient,
	}, nil
}

func isLoopbackHost(host string) bool {
	ip := net.ParseIP(host)
	return (ip != nil && ip.IsLoopback()) || strings.EqualFold(host, "localhost")
}

func greenAPIClientFromEnv() (*greenAPIClient, error) {
	baseURL := strings.TrimSpace(os.Getenv("GREEN_API_URL"))
	instanceID := strings.TrimSpace(os.Getenv("GREEN_API_INSTANCE_ID"))
	token := strings.TrimSpace(os.Getenv("GREEN_API_TOKEN"))
	if baseURL == "" && instanceID == "" && token == "" {
		return nil, nil
	}
	if baseURL == "" || instanceID == "" || token == "" {
		return nil, errors.New("GREEN_API_URL, GREEN_API_INSTANCE_ID, and GREEN_API_TOKEN must all be set")
	}
	return newGreenAPIClient(baseURL, instanceID, token, nil)
}

func (c *greenAPIClient) sendMessage(ctxRequest *http.Request, phone, message string) error {
	if c == nil {
		return errors.New("Green API is not configured")
	}
	targetURL := *c.baseURL
	targetURL.Path = strings.TrimRight(targetURL.Path, "/") +
		"/waInstance" + c.instanceID + "/sendMessage/" + c.token
	body, err := json.Marshal(greenAPIMessage{
		ChatID:  phone + "@c.us",
		Message: message,
	})
	if err != nil {
		return errors.New("could not encode Green API message")
	}
	request, err := http.NewRequestWithContext(ctxRequest.Context(), http.MethodPost, targetURL.String(), bytes.NewReader(body))
	if err != nil {
		return errors.New("could not create Green API request")
	}
	request.Header.Set("Content-Type", "application/json")
	request.Header.Set("Accept", "application/json")

	response, err := c.httpClient.Do(request)
	if err != nil {
		return errors.New("Green API request failed")
	}
	defer response.Body.Close()
	if _, err := io.Copy(io.Discard, io.LimitReader(response.Body, maxGreenAPIResponse)); err != nil {
		return errors.New("could not read Green API response")
	}
	if response.StatusCode < http.StatusOK || response.StatusCode >= http.StatusMultipleChoices {
		return errors.New("Green API rejected the message")
	}
	return nil
}

type authUser struct {
	Phone string `json:"phone"`
	Role  string `json:"role"`
}

type authSessionResponse struct {
	Token     string   `json:"token"`
	User      authUser `json:"user"`
	LocalStub bool     `json:"localStub"`
}

type otpChallenge struct {
	phone     string
	codeHash  []byte
	expiresAt time.Time
	attempts  int
}

type localSession struct {
	user         authUser
	expiresAt    time.Time
	appointments map[string]bool
}

type localAuthService struct {
	doctorID     string
	patientID    string
	branches     map[string]bool
	phones       map[string]string
	passwords    map[string]string
	greenAPI     *greenAPIClient
	otpSecret    []byte
	mu           sync.Mutex
	challenges   map[string]otpChallenge
	sessions     map[string]localSession
	ipLimiter    *ipRateLimiter
	phoneLimiter *ipRateLimiter
}

func localAuthServiceFromEnv() (*localAuthService, error) {
	mode := strings.TrimSpace(os.Getenv("AUTH_MODE"))
	if mode == "" {
		return nil, nil
	}
	if mode != localAuthMode {
		return nil, errors.New("AUTH_MODE must be unset or set to local")
	}
	if strings.TrimSpace(os.Getenv("APP_ENV")) != "development" {
		return nil, errors.New("local authentication is allowed only when APP_ENV=development")
	}
	greenAPI, err := greenAPIClientFromEnv()
	if err != nil {
		return nil, err
	}
	secret := make([]byte, 32)
	if _, err := rand.Read(secret); err != nil {
		return nil, errors.New("could not initialize local authentication")
	}
	s := newLocalAuthService(greenAPI, secret)
	s.doctorID = os.Getenv("TEST_DOCTOR_ID")
	s.patientID = strings.TrimSpace(os.Getenv("TEST_PATIENT_ID"))
	if s.patientID != "" && !positiveID.MatchString(s.patientID) {
		return nil, errors.New("invalid test patient ID")
	}
	s.branches = make(map[string]bool)
	for _, id := range strings.Split(os.Getenv("TEST_BRANCH_IDS"), ",") {
		if id = strings.TrimSpace(id); id != "" {
			s.branches[id] = true
		}
	}
	s.phones = map[string]string{"patient": os.Getenv("TEST_PATIENT_PHONE"), "doctor": os.Getenv("TEST_DOCTOR_PHONE")}
	s.passwords = map[string]string{"patient": os.Getenv("TEST_PATIENT_PASSWORD"), "doctor": os.Getenv("TEST_DOCTOR_PASSWORD")}
	return s, nil
}

func newLocalAuthService(greenAPI *greenAPIClient, secret []byte) *localAuthService {
	return &localAuthService{
		greenAPI:     greenAPI,
		otpSecret:    append([]byte(nil), secret...),
		challenges:   make(map[string]otpChallenge),
		sessions:     make(map[string]localSession),
		ipLimiter:    newIPRateLimiter(10, time.Minute),
		phoneLimiter: newIPRateLimiter(3, 10*time.Minute),
	}
}

func (s *localAuthService) serveHTTP(w http.ResponseWriter, r *http.Request) bool {
	if !strings.HasPrefix(r.URL.Path, "/api/auth/") {
		return false
	}
	if s == nil {
		writeError(w, http.StatusServiceUnavailable, "auth_not_configured")
		return true
	}
	w.Header().Set("Cache-Control", "no-store")
	if r.URL.Path == "/api/auth/logout" && r.Method == "POST" {
		s.mu.Lock()
		delete(s.sessions, strings.TrimSpace(r.Header.Get("Authorization")))
		s.mu.Unlock()
		w.WriteHeader(http.StatusNoContent)
		return true
	}
	if !s.ipLimiter.allow(requestClientIP(r), time.Now()) {
		w.Header().Set("Retry-After", "60")
		writeError(w, http.StatusTooManyRequests, "rate_limited")
		return true
	}
	if r.Method != http.MethodPost {
		w.Header().Set("Allow", http.MethodPost)
		writeError(w, http.StatusMethodNotAllowed, "method_not_allowed")
		return true
	}

	body, err := readRequestBody(w, r)
	if err != nil {
		var maxBytesError *http.MaxBytesError
		if errors.As(err, &maxBytesError) {
			writeError(w, http.StatusRequestEntityTooLarge, "request_body_too_large")
			return true
		}
		writeError(w, http.StatusBadRequest, "invalid_request_body")
		return true
	}
	switch r.URL.Path {
	case "/api/auth/login":
		s.handleLogin(w, body)
	case "/api/auth/otp/request":
		s.handleOTPRequest(w, r, body)
	case "/api/auth/otp/verify":
		s.handleOTPVerify(w, body)
	default:
		writeError(w, http.StatusNotFound, "not_found")
	}
	return true
}

func (s *localAuthService) handleLogin(w http.ResponseWriter, body []byte) {
	var request struct {
		Phone    string `json:"phone"`
		Password string `json:"password"`
		Role     string `json:"role"`
	}
	if err := decodeAuthBody(body, &request); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_request_body")
		return
	}
	phone, ok := normalizeAuthPhone(request.Phone)
	if !ok || strings.TrimSpace(request.Password) == "" || !validAuthRole(request.Role) {
		writeError(w, http.StatusBadRequest, "invalid_credentials")
		return
	}
	if s.phones[request.Role] != phone || !hmac.Equal([]byte(s.passwords[request.Role]), []byte(request.Password)) {
		writeError(w, http.StatusUnauthorized, "invalid_credentials")
		return
	}
	session, err := newLocalSession(phone, request.Role)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "session_creation_failed")
		return
	}
	s.registerSession(session)
	writeJSON(w, http.StatusOK, session)
}

func (s *localAuthService) handleOTPRequest(w http.ResponseWriter, r *http.Request, body []byte) {
	var request struct {
		Phone string `json:"phone"`
		Role  string `json:"role"`
	}
	if err := decodeAuthBody(body, &request); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_request_body")
		return
	}
	phone, ok := normalizeAuthPhone(request.Phone)
	if !ok || request.Role != "doctor" || s.phones["doctor"] != phone {
		writeError(w, http.StatusBadRequest, "invalid_otp_request")
		return
	}
	if s.greenAPI == nil {
		writeError(w, http.StatusServiceUnavailable, "green_api_not_configured")
		return
	}
	if !s.phoneLimiter.allow(phone, time.Now()) {
		w.Header().Set("Retry-After", "600")
		writeError(w, http.StatusTooManyRequests, "rate_limited")
		return
	}
	code, err := randomOTP()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "otp_generation_failed")
		return
	}
	challengeID, err := randomToken(24)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "otp_generation_failed")
		return
	}
	hash := s.hashOTP(challengeID, code)
	s.mu.Lock()
	s.pruneChallenges(time.Now())
	if len(s.challenges) >= 4096 {
		s.mu.Unlock()
		writeError(w, http.StatusServiceUnavailable, "otp_service_busy")
		return
	}
	s.challenges[challengeID] = otpChallenge{
		phone:     phone,
		codeHash:  hash,
		expiresAt: time.Now().Add(otpLifetime),
	}
	s.mu.Unlock()
	if err := s.greenAPI.sendMessage(r, phone, "Код входа в MyDoc: "+code+". Код действует 5 минут. Не сообщайте его другим."); err != nil {
		s.mu.Lock()
		delete(s.challenges, challengeID)
		s.mu.Unlock()
		writeError(w, http.StatusBadGateway, "otp_delivery_failed")
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{
		"challengeId": challengeID,
		"expiresIn":   "300",
	})
}

func (s *localAuthService) handleOTPVerify(w http.ResponseWriter, body []byte) {
	var request struct {
		ChallengeID string `json:"challengeId"`
		Code        string `json:"code"`
	}
	if err := decodeAuthBody(body, &request); err != nil || len(request.Code) != 6 || !isDigits(request.Code) {
		writeError(w, http.StatusBadRequest, "invalid_otp")
		return
	}

	now := time.Now()
	s.mu.Lock()
	challenge, exists := s.challenges[request.ChallengeID]
	if !exists || !now.Before(challenge.expiresAt) {
		delete(s.challenges, request.ChallengeID)
		s.mu.Unlock()
		writeError(w, http.StatusUnauthorized, "invalid_or_expired_otp")
		return
	}
	challenge.attempts++
	expectedHash := challenge.codeHash
	actualHash := s.hashOTP(request.ChallengeID, request.Code)
	if !hmac.Equal(expectedHash, actualHash) {
		if challenge.attempts >= maxOTPAttempts {
			delete(s.challenges, request.ChallengeID)
		} else {
			s.challenges[request.ChallengeID] = challenge
		}
		s.mu.Unlock()
		writeError(w, http.StatusUnauthorized, "invalid_or_expired_otp")
		return
	}
	delete(s.challenges, request.ChallengeID)
	s.mu.Unlock()

	session, err := newLocalSession(challenge.phone, "doctor")
	if err != nil {
		writeError(w, http.StatusInternalServerError, "session_creation_failed")
		return
	}
	s.registerSession(session)
	writeJSON(w, http.StatusOK, session)
}

func (s *localAuthService) registerSession(session authSessionResponse) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for token, existing := range s.sessions {
		if !time.Now().Before(existing.expiresAt) {
			delete(s.sessions, token)
		}
	}
	s.sessions[session.Token] = localSession{user: session.User, expiresAt: time.Now().Add(24 * time.Hour), appointments: make(map[string]bool)}
}

func (s *localAuthService) authorize(r *http.Request) bool {
	token := strings.TrimSpace(r.Header.Get("Authorization"))
	if token == "" {
		return false
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	session, exists := s.sessions[token]
	if !exists {
		return false
	}
	if !time.Now().Before(session.expiresAt) {
		delete(s.sessions, token)
		return false
	}
	endpoint := strings.TrimPrefix(r.URL.Path, "/api/")
	switch endpoint {
	case "branches", "countries", "patientsources":
		return s.patientID != "" && r.Method == "GET"
	case "bookingstaff", "bookingservices", "bookingavailability":
		return s.patientID == "" || (r.Method == "GET" && s.branches[r.URL.Query().Get("branch_id")] && len(r.URL.Query()["branch_id"]) == 1)
	case "journal":
		if s.patientID != "" {
			return false
		}
		q, err := url.ParseQuery(r.URL.RawQuery)
		if err != nil || session.user.Role != "doctor" || s.doctorID == "" || !s.branches[q.Get("branch_id")] || q.Get("master_id") != s.doctorID {
			return false
		}
		for key, values := range q {
			if len(values) != 1 {
				return false
			}
			switch key {
			case "branch_id", "master_id", "day", "rec_status", "limit":
			default:
				return false
			}
		}
		_, err = time.Parse("2006-01-02", q.Get("day"))
		return err == nil
	case "appointments":
		return session.user.Role == "patient" && r.Method == http.MethodPost
	default:
		return session.user.Role == "patient" && session.appointments[endpoint]
	}
}

func (s *localAuthService) rememberAppointment(token string, data []byte) {
	var response struct {
		IsSuccess bool
		Data      struct{ ID json.Number }
	}
	if json.Unmarshal(data, &response) != nil || !response.IsSuccess {
		return
	}
	id, err := response.Data.ID.Int64()
	if err != nil || id <= 0 {
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if session, ok := s.sessions[token]; ok {
		session.appointments["appointments/"+response.Data.ID.String()] = true
	}
}

func (s *localAuthService) hashOTP(challengeID, code string) []byte {
	mac := hmac.New(sha256.New, s.otpSecret)
	_, _ = mac.Write([]byte(challengeID + ":" + code))
	return mac.Sum(nil)
}

func (s *localAuthService) pruneChallenges(now time.Time) {
	for challengeID, challenge := range s.challenges {
		if !now.Before(challenge.expiresAt) || challenge.attempts >= maxOTPAttempts {
			delete(s.challenges, challengeID)
		}
	}
}

func newLocalSession(phone, role string) (authSessionResponse, error) {
	token, err := randomToken(32)
	if err != nil {
		return authSessionResponse{}, err
	}
	return authSessionResponse{
		Token:     token,
		User:      authUser{Phone: phone, Role: role},
		LocalStub: true,
	}, nil
}

func randomToken(size int) (string, error) {
	value := make([]byte, size)
	if _, err := rand.Read(value); err != nil {
		return "", err
	}
	return hex.EncodeToString(value), nil
}

func randomOTP() (string, error) {
	value, err := rand.Int(rand.Reader, big.NewInt(1_000_000))
	if err != nil {
		return "", err
	}
	return fmt.Sprintf("%06d", value.Int64()), nil
}

func normalizeAuthPhone(value string) (string, bool) {
	var digits strings.Builder
	for _, character := range value {
		if character >= '0' && character <= '9' {
			digits.WriteRune(character)
			continue
		}
		if character != '+' && character != ' ' && character != '-' && character != '(' && character != ')' {
			return "", false
		}
	}
	phone := digits.String()
	return phone, len(phone) >= 10 && len(phone) <= 15
}

func validAuthRole(role string) bool {
	return role == "patient" || role == "doctor"
}

func decodeAuthBody(body []byte, target any) error {
	if !json.Valid(body) {
		return errors.New("invalid JSON")
	}
	return json.Unmarshal(body, target)
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}
