package main

import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/url"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"
)

const (
	defaultListenAddr = "127.0.0.1:8080"
	myDocBaseURL      = "https://api.my-doc.kz/api/"
	maxRequestBody    = 5 << 20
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
	baseURL    *url.URL
	apiToken   string
	clientKey  string
	httpClient *http.Client
	rateGate   *rateGate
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

	return &apiServer{
		baseURL:    parsedURL,
		apiToken:   apiToken,
		clientKey:  clientKey,
		httpClient: client,
		rateGate:   newRateGate(interval),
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

	if subtle.ConstantTimeCompare([]byte(r.Header.Get("X-API-Key")), []byte(s.clientKey)) != 1 {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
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

	targetURL := *s.baseURL
	targetURL.Path = strings.TrimRight(targetURL.Path, "/") + "/" + endpoint
	targetURL.RawPath = ""
	targetURL.RawQuery = r.URL.RawQuery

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

func main() {
	listenAddr := os.Getenv("LISTEN_ADDR")
	if listenAddr == "" {
		listenAddr = defaultListenAddr
	}

	serverHandler, err := newAPIServer(myDocBaseURL, os.Getenv("MYDOC_API_TOKEN"), os.Getenv("BACKEND_API_KEY"), nil, 2*time.Second)
	if err != nil {
		log.Fatal(err)
	}

	server := &http.Server{
		Addr:              listenAddr,
		Handler:           serverHandler,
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
