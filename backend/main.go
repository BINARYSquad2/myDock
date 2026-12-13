package main

import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/signal"
	"strings"
	"sync"
	"syscall"
	"time"

	"github.com/joho/godotenv"
)

const (
	defaultListenAddr            = "127.0.0.1:8080"
	myDocBaseURL                 = "https://api.my-doc.kz/api/"
	myDocRequestInterval         = 2 * time.Second
	maxRequestBody               = 5 << 20
	maxPatientLookupResponseBody = 1 << 20
)

var collectionEndpoints = map[string]struct{}{
	"branches":            {},
	"countries":           {},
	"patients":            {},
	"patientsources":      {},
	"services":            {},
	"servicecategories":   {},
	"patient-seeing":      {},
	"journal":             {},
	"journaldatalog":      {},
	"journalpayments":     {},
	"payments":            {},
	"cashboxes":           {},
	"cashboxitems":        {},
	"cashshifts":          {},
	"users":               {},
	"positions":           {},
	"userpositions":       {},
	"worktime":            {},
	"bookingservices":     {},
	"bookingstaff":        {},
	"bookingavailability": {},
	"appointments":        {},
	"reviews":             {},
	"compilereviews":      {},
}

type rateGate struct {
	lock     chan struct{}
	interval time.Duration
	next     time.Time
}

type ipRateLimitEntry struct {
	windowStart time.Time
	count       int
}

type ipRateLimiter struct {
	mu       sync.Mutex
	entries  map[string]ipRateLimitEntry
	limit    int
	interval time.Duration
}

type patientLookupRecord struct {
	ID int64 `json:"id"`
}

type upstreamPatientLookupRecord struct {
	ID  int64  `json:"id"`
	IIN string `json:"iin"`
}

type patientLookupEnvelope struct {
	IsSuccess bool            `json:"IsSuccess"`
	Error     json.RawMessage `json:"Error"`
	Data      json.RawMessage `json:"Data"`
}

type publicPatientLookupResponse struct {
	IsSuccess  bool                  `json:"IsSuccess"`
	Error      any                   `json:"Error"`
	Data       []patientLookupRecord `json:"Data"`
	Pagination any                   `json:"Pagination"`
}

func newIPRateLimiter(limit int, interval time.Duration) *ipRateLimiter {
	return &ipRateLimiter{
		entries:  make(map[string]ipRateLimitEntry),
		limit:    limit,
		interval: interval,
	}
}

func (l *ipRateLimiter) allow(clientIP string, now time.Time) bool {
	l.mu.Lock()
	defer l.mu.Unlock()

	entry, exists := l.entries[clientIP]
	if exists && now.Sub(entry.windowStart) < l.interval {
		if entry.count >= l.limit {
			return false
		}
		entry.count++
		l.entries[clientIP] = entry
		return true
	}

	if !exists && len(l.entries) >= 4096 {
		for ip, stored := range l.entries {
			if now.Sub(stored.windowStart) >= l.interval {
				delete(l.entries, ip)
			}
		}
		if len(l.entries) >= 4096 {
			return false
		}
	}

	l.entries[clientIP] = ipRateLimitEntry{windowStart: now, count: 1}
	return true
}

func newRateGate(interval time.Duration) *rateGate {
	return &rateGate{
		lock:     make(chan struct{}, 1),
		interval: interval,
	}
}

func (g *rateGate) do(ctx context.Context, action func() error) error {
	select {
	case g.lock <- struct{}{}:
		defer func() { <-g.lock }()
	case <-ctx.Done():
		return ctx.Err()
	}

	if delay := time.Until(g.next); delay > 0 {
		timer := time.NewTimer(delay)
		defer timer.Stop()
		select {
		case <-timer.C:
		case <-ctx.Done():
			return ctx.Err()
		}
	}

	g.next = time.Now().Add(g.interval)
	return action()
}

type apiServer struct {
	baseURL              *url.URL
	apiToken             string
	clientKey            string
	httpClient           *http.Client
	rateGate             *rateGate
	patientLookupLimiter *ipRateLimiter
	patientCreateLimiter *ipRateLimiter
	auth                 *localAuthService
}

func newAPIServer(baseURL, apiToken, clientKey string, client *http.Client, interval time.Duration) (*apiServer, error) {
	parsedURL, err := url.Parse(baseURL)
	if err != nil {
		return nil, fmt.Errorf("parse MY-DOC API URL: %w", err)
	}
	if parsedURL.Scheme != "https" || parsedURL.Host == "" || parsedURL.User != nil {
		return nil, errors.New("MY-DOC API URL must be an HTTPS URL without user info")
	}
	if strings.TrimSpace(apiToken) == "" || strings.ContainsAny(apiToken, "\r\n") {
		return nil, errors.New("MYDOC_API_TOKEN must be set to a valid token")
	}
	if strings.TrimSpace(clientKey) == "" || strings.ContainsAny(clientKey, "\r\n") {
		return nil, errors.New("BACKEND_API_KEY must be set to a valid key")
	}
	if client == nil {
		client = &http.Client{Timeout: 30 * time.Second}
	}
	safeClient := *client
	safeClient.CheckRedirect = func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }

	return &apiServer{
		baseURL:              parsedURL,
		apiToken:             apiToken,
		clientKey:            clientKey,
		httpClient:           &safeClient,
		rateGate:             newRateGate(interval),
		patientLookupLimiter: newIPRateLimiter(5, time.Minute),
		patientCreateLimiter: newIPRateLimiter(5, time.Minute),
	}, nil
}

func (s *apiServer) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.URL.Path == "/healthz" {
		if r.Method != http.MethodGet {
			w.Header().Set("Allow", http.MethodGet)
			writeError(w, http.StatusMethodNotAllowed, "method_not_allowed")
			return
		}
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.WriteHeader(http.StatusOK)
		_, _ = io.WriteString(w, `{"status":"ok"}`)
		return
	}

	if strings.HasPrefix(r.URL.Path, "/api/auth/") {
		if s.auth == nil {
			writeError(w, http.StatusServiceUnavailable, "auth_not_configured")
			return
		}
		s.auth.serveHTTP(w, r)
		return
	}

	stand := s.auth != nil && s.auth.patientID != ""
	if stand {
		w.Header().Set("Cache-Control", "no-store")
		if strings.HasPrefix(r.URL.Path, "/api/mobile/") {
			s.mobileRecords(w, r)
			return
		}
		if r.URL.Path == "/api/patients" {
			writeError(w, 403, "test_patient_only")
			return
		}
	}
	endpoint, allowedMethods, ok := resolveEndpoint(r.URL.Path)
	if !ok {
		writeError(w, http.StatusNotFound, "not_found")
		return
	}
	if !containsMethod(allowedMethods, r.Method) {
		w.Header().Set("Allow", strings.Join(allowedMethods, ", "))
		writeError(w, http.StatusMethodNotAllowed, "method_not_allowed")
		return
	}

	mobileSession := false
	publicPatientLookup := isPublicPatientLookupRequest(r)
	if stand || (!isPublicEndpoint(endpoint, r.Method) && !publicPatientLookup) {
		apiKeyAuthorized := subtle.ConstantTimeCompare(
			[]byte(r.Header.Get("X-API-Key")),
			[]byte(s.clientKey),
		) == 1
		mobileSession = !apiKeyAuthorized && s.auth != nil && s.auth.authorize(r)
		if !apiKeyAuthorized && !mobileSession {
			writeError(w, http.StatusUnauthorized, "unauthorized")
			return
		}
	}

	if publicPatientLookup &&
		!s.patientLookupLimiter.allow(requestClientIP(r), time.Now()) {
		w.Header().Set("Retry-After", "60")
		writeError(w, http.StatusTooManyRequests, "rate_limited")
		return
	}
	if endpoint == "patients" && r.Method == http.MethodPost &&
		!s.patientCreateLimiter.allow(requestClientIP(r), time.Now()) {
		w.Header().Set("Retry-After", "60")
		writeError(w, http.StatusTooManyRequests, "rate_limited")
		return
	}

	body, err := readRequestBody(w, r)
	if err != nil {
		var maxBytesError *http.MaxBytesError
		if errors.As(err, &maxBytesError) {
			writeError(w, http.StatusRequestEntityTooLarge, "request_body_too_large")
			return
		}
		writeError(w, http.StatusBadRequest, "invalid_request_body")
		return
	}

	if endpoint == "patients" && r.Method == http.MethodPost {
		body, err = normalizePatientCreateBody(body, r.Header.Get("Content-Type"))
		if err != nil {
			writeMYDocValidationError(w, err.Error())
			return
		}
	} else if len(body) > 0 && !json.Valid(body) {
		writeError(w, http.StatusBadRequest, "invalid_request_body")
		return
	}

	if stand && mobileSession && strings.HasPrefix(endpoint, "appointments") {
		body, err = s.auth.appointmentBody(r, body)
		if err != nil {
			writeError(w, 400, "invalid_test_booking")
			return
		}
	}
	targetURL := *s.baseURL
	targetURL.Path = strings.TrimRight(targetURL.Path, "/") + "/" + endpoint
	targetURL.RawPath = ""
	targetURL.RawQuery = r.URL.RawQuery
	if publicPatientLookup {
		targetURL.RawQuery = url.Values{
			"iin":   {r.URL.Query().Get("iin")},
			"limit": {"1"},
		}.Encode()
	}

	upstreamRequest, err := http.NewRequestWithContext(r.Context(), r.Method, targetURL.String(), strings.NewReader(string(body)))
	if err != nil {
		writeError(w, http.StatusInternalServerError, "request_creation_failed")
		return
	}
	upstreamRequest.Header.Set("Authorization", s.apiToken)
	upstreamRequest.Header.Set("Accept", "application/json")
	if len(body) > 0 {
		upstreamRequest.Header.Set("Content-Type", "application/json; charset=utf-8")
	}
	if accept := r.Header.Get("Accept"); accept != "" {
		upstreamRequest.Header.Set("Accept", accept)
	}

	responseStarted := false
	err = s.rateGate.do(r.Context(), func() error {
		response, requestErr := s.httpClient.Do(upstreamRequest)
		if requestErr != nil {
			return requestErr
		}
		defer response.Body.Close()

		if publicPatientLookup {
			body, readErr := io.ReadAll(io.LimitReader(response.Body, maxPatientLookupResponseBody+1))
			if readErr != nil {
				return fmt.Errorf("read MY-DOC patient lookup response: %w", readErr)
			}
			if len(body) > maxPatientLookupResponseBody {
				return errors.New("MY-DOC patient lookup response is too large")
			}
			sanitizedBody, sanitizeErr := sanitizePatientLookupResponse(body, r.URL.Query().Get("iin"))
			if sanitizeErr != nil {
				return fmt.Errorf("sanitize MY-DOC patient lookup response: %w", sanitizeErr)
			}
			w.Header().Set("Cache-Control", "no-store")
			w.Header().Set("Content-Type", "application/json; charset=utf-8")
			responseStarted = true
			w.WriteHeader(response.StatusCode)
			_, writeErr := w.Write(sanitizedBody)
			return writeErr
		}

		if mobileSession && strings.HasPrefix(endpoint, "appointments") {
			result, err := io.ReadAll(io.LimitReader(response.Body, maxPatientLookupResponseBody+1))
			if err != nil || len(result) > maxPatientLookupResponseBody {
				return errors.New("invalid appointment response")
			}
			if endpoint == "appointments" && response.StatusCode/100 == 2 {
				s.auth.rememberAppointment(strings.TrimSpace(r.Header.Get("Authorization")), result)
			}
			if stand {
				result = stripBookingToken(result)
			}
			w.Header().Set("Cache-Control", "no-store")
			w.Header().Set("Content-Type", "application/json")
			responseStarted = true
			w.WriteHeader(response.StatusCode)
			_, err = w.Write(result)
			return err
		}
		if contentType := response.Header.Get("Content-Type"); contentType != "" {
			w.Header().Set("Content-Type", contentType)
		}
		responseStarted = true
		w.WriteHeader(response.StatusCode)
		_, copyErr := io.Copy(w, response.Body)
		return copyErr
	})
	if err != nil {
		if r.Context().Err() != nil {
			return
		}
		log.Printf("MY-DOC API request failed: %v", err)
		if !responseStarted {
			writeError(w, http.StatusBadGateway, "upstream_request_failed")
		}
	}
}

func isPublicEndpoint(endpoint, method string) bool {
	if method == http.MethodGet {
		return endpoint == "branches" || endpoint == "countries" || endpoint == "patientsources"
	}
	return endpoint == "patients" && method == http.MethodPost
}

func isPublicPatientLookupRequest(r *http.Request) bool {
	if r.Method != http.MethodGet || r.URL.Path != "/api/patients" {
		return false
	}
	query := r.URL.Query()
	values, ok := query["iin"]
	if !ok || len(values) != 1 || len(query) != 1 {
		return false
	}
	return len(values[0]) == 12 && isDigits(values[0])
}

func sanitizePatientLookupResponse(body []byte, expectedIIN string) ([]byte, error) {
	var envelope patientLookupEnvelope
	if err := json.Unmarshal(body, &envelope); err != nil {
		return nil, fmt.Errorf("decode MY-DOC response: %w", err)
	}
	if !envelope.IsSuccess {
		return json.Marshal(publicPatientLookupResponse{
			IsSuccess: false,
			Error:     "Не удалось выполнить поиск пациента.",
			Data:      []patientLookupRecord{},
		})
	}

	var upstreamRecords []upstreamPatientLookupRecord
	if len(envelope.Data) > 0 && string(envelope.Data) != "null" {
		if err := json.Unmarshal(envelope.Data, &upstreamRecords); err != nil {
			return nil, fmt.Errorf("decode MY-DOC patient records: %w", err)
		}
	}
	if len(upstreamRecords) > 1 {
		return nil, errors.New("MY-DOC returned multiple patients for a unique IIN")
	}
	records := make([]patientLookupRecord, 0, len(upstreamRecords))
	for _, record := range upstreamRecords {
		if record.ID <= 0 {
			return nil, errors.New("MY-DOC returned an invalid patient ID")
		}
		if record.IIN == expectedIIN {
			records = append(records, patientLookupRecord{ID: record.ID})
		}
	}

	return json.Marshal(publicPatientLookupResponse{
		IsSuccess: true,
		Data:      records,
	})
}

func requestClientIP(r *http.Request) string {
	clientIP, _, err := net.SplitHostPort(r.RemoteAddr)
	if err == nil {
		return clientIP
	}
	return r.RemoteAddr
}

func resolveEndpoint(requestPath string) (string, []string, bool) {
	if !strings.HasPrefix(requestPath, "/api/") {
		return "", nil, false
	}

	parts := strings.Split(strings.TrimPrefix(requestPath, "/api/"), "/")
	if len(parts) == 1 {
		if _, ok := collectionEndpoints[parts[0]]; !ok {
			return "", nil, false
		}
		if parts[0] == "appointments" {
			return parts[0], []string{http.MethodGet, http.MethodPost}, true
		}
		if parts[0] == "patients" {
			return parts[0], []string{http.MethodGet, http.MethodPost}, true
		}
		return parts[0], []string{http.MethodGet}, true
	}

	if len(parts) == 2 && parts[0] == "appointments" && validPathID(parts[1]) {
		return "appointments/" + parts[1], []string{http.MethodPatch, http.MethodDelete}, true
	}
	return "", nil, false
}

func validPathID(id string) bool {
	return id != "" && id != "." && id != ".." && !strings.ContainsAny(id, "/\\\x00")
}

func containsMethod(methods []string, method string) bool {
	for _, allowed := range methods {
		if method == allowed {
			return true
		}
	}
	return false
}

func readRequestBody(w http.ResponseWriter, r *http.Request) ([]byte, error) {
	if r.Body == nil {
		return nil, nil
	}
	defer r.Body.Close()
	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxRequestBody))
	if err != nil {
		return nil, err
	}
	return body, nil
}

func writeError(w http.ResponseWriter, status int, code string) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]string{"error": code})
}

func writeMYDocValidationError(w http.ResponseWriter, message string) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(http.StatusBadRequest)
	_ = json.NewEncoder(w).Encode(struct {
		IsSuccess  bool   `json:"IsSuccess"`
		Error      string `json:"Error"`
		Data       any    `json:"Data"`
		Pagination any    `json:"Pagination"`
	}{
		IsSuccess:  false,
		Error:      message,
		Data:       nil,
		Pagination: nil,
	})
}

func loadDotEnv() error {
	for _, path := range []string{"backend/.env", ".env"} {
		loaded, err := loadDotEnvFile(path)
		if err != nil {
			return err
		}
		if loaded {
			return nil
		}
	}
	return nil
}

func loadDotEnvFile(path string) (bool, error) {
	if _, err := os.Stat(path); err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return false, nil
		}
		return false, fmt.Errorf("check %s: %w", path, err)
	}
	if err := godotenv.Load(path); err != nil {
		return false, fmt.Errorf("load %s: %w", path, err)
	}
	return true, nil
}

func main() {
	if err := loadDotEnv(); err != nil {
		log.Fatal(err)
	}

	listenAddr := os.Getenv("LISTEN_ADDR")
	if listenAddr == "" {
		listenAddr = defaultListenAddr
	}

	serverHandler, err := newAPIServer(myDocBaseURL, os.Getenv("MYDOC_API_TOKEN"), os.Getenv("BACKEND_API_KEY"), nil, myDocRequestInterval)
	if err != nil {
		log.Fatal(err)
	}
	serverHandler.auth, err = localAuthServiceFromEnv()
	if err != nil {
		log.Fatal(err)
	}

	var handler http.Handler = serverHandler
	if root := os.Getenv("MYDOCK_MOBILE_DIR"); root != "" {
		port := os.Getenv("PORT")
		if port == "" {
			port = "8080"
		}
		listenAddr = ":" + port
		handler, err = newMobileHost(serverHandler, root, os.Getenv("RAILWAY_PUBLIC_DOMAIN"))
		if err != nil {
			log.Fatal(err)
		}
	}
	server := &http.Server{
		Addr:              listenAddr,
		Handler:           handler,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      35 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	shutdownContext, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	go func() {
		<-shutdownContext.Done()
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		if err := server.Shutdown(ctx); err != nil {
			log.Printf("graceful shutdown failed: %v", err)
		}
	}()

	log.Printf("MY-DOC proxy listening on %s", listenAddr)
	if err := server.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		log.Fatal(err)
	}
}
