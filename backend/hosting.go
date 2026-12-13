package main

import (
	"errors"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"
)

const expoPreviewURL = "exp://u.expo.dev/6d6f1c95-5eff-499a-9c2f-c8fc264ee77d/group/d7f7d201-81c4-46ae-8ace-4154d682b8b8"

var publicHost = regexp.MustCompile(`^[a-z0-9][a-z0-9-]*\.up\.railway\.app$`)
var appointmentPath = regexp.MustCompile(`^/appointments/[1-9][0-9]*$`)

func mobileAllowed(method, path string) bool {
	switch method {
	case "GET":
		switch path {
		case "/branches", "/countries", "/patientsources", "/bookingservices", "/bookingstaff", "/bookingavailability", "/mobile/visits", "/mobile/exams":
			return true
		}
	case "POST":
		return path == "/auth/login" || path == "/auth/logout" || path == "/appointments"
	case "PATCH", "DELETE":
		return appointmentPath.MatchString(path)
	}
	return false
}

// Only expose the mobile routes. The generic administrative proxy stays private.
func newMobileHost(api *apiServer, root, domain string) (http.Handler, error) {
	a := api.auth
	if a == nil || a.patientID != "169123" || a.doctorID != "436" || len(a.branches) != 2 || !a.branches["2"] || !a.branches["19"] {
		return nil, errors.New("expected the MyDoc hackathon test configuration")
	}
	for _, role := range []string{"patient", "doctor"} {
		phone, ok := normalizeAuthPhone(a.phones[role])
		if !ok || phone != a.phones[role] || len(a.passwords[role]) < 10 {
			return nil, fmt.Errorf("check %s phone and password (10+ characters)", role)
		}
	}
	if domain != "" && !publicHost.MatchString(domain) {
		return nil, errors.New("expected a generated Railway domain")
	}
	manifests := map[string]string{}
	mux := http.NewServeMux()
	mux.Handle("GET /healthz", api)
	mux.Handle("GET /assets/", http.FileServer(http.Dir(root)))
	for _, platform := range []string{"ios", "android"} {
		data, err := os.ReadFile(filepath.Join(root, platform+".json"))
		if err != nil {
			return nil, err
		}
		manifests[platform] = string(data)
		filename := filepath.Join(root, platform+".bundle")
		for _, suffix := range []string{"", ".gz"} {
			if _, err := os.Stat(filename + suffix); err != nil {
				return nil, err
			}
		}
		mux.HandleFunc("GET /"+platform+".bundle", func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "application/javascript")
			w.Header().Set("Vary", "Accept-Encoding")
			w.Header().Set("Cache-Control", "public, max-age=3600")
			file := filename
			if strings.Contains(r.Header.Get("Accept-Encoding"), "gzip") {
				w.Header().Set("Content-Encoding", "gzip")
				file += ".gz"
			}
			http.ServeFile(w, r, file)
		})
	}
	mux.HandleFunc("/mydock-api/", func(w http.ResponseWriter, r *http.Request) {
		path := strings.TrimPrefix(r.URL.Path, "/mydock-api")
		if !mobileAllowed(r.Method, path) {
			http.NotFound(w, r)
			return
		}
		r.URL.Path = "/api" + path
		r.URL.RawPath = ""
		r.Header.Del("X-API-Key")
		r.Header.Set("Accept", "application/json")
		r.Body = http.MaxBytesReader(w, r.Body, 16384)
		api.ServeHTTP(w, r)
	})
	mux.HandleFunc("GET /{$}", func(w http.ResponseWriter, r *http.Request) {
		host := domain
		if host == "" {
			host = r.Host
		}
		if !publicHost.MatchString(host) {
			http.Error(w, "Generate a Railway public domain", 503)
			return
		}
		platform := r.Header.Get("Expo-Platform")
		if platform == "" {
			platform = r.URL.Query().Get("platform")
		}
		w.Header().Set("Cache-Control", "private, no-store")
		w.Header().Set("Vary", "Expo-Platform, Accept")
		if platform == "" && strings.Contains(r.Header.Get("Accept"), "text/html") {
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			fmt.Fprintf(w, `<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MyDock</title><body style="font:18px system-ui;color:#102a43;margin:12vh auto;padding:24px;max-width:420px"><h1>MyDock</h1><p>Установите Expo Go с поддержкой SDK 58 на iPhone или Android и откройте приложение.</p><a style="display:block;padding:16px;background:#087af8;color:white;border-radius:16px;text-align:center;text-decoration:none" href="%s">Открыть в Expo Go</a><p>Тестовая МИС · используйте только тестовые аккаунты. Демо доступно без входа.</p></body></html>`, expoPreviewURL)
			return
		}
		if platform == "" {
			platform = "ios"
		}
		manifest, ok := manifests[platform]
		if !ok {
			http.Error(w, "Expected ios or android", 400)
			return
		}
		w.Header().Set("Expo-Protocol-Version", "0")
		w.Header().Set("Expo-Sfv-Version", "0")
		w.Header().Set("Content-Type", "application/expo+json")
		fmt.Fprint(w, strings.ReplaceAll(manifest, "MYDOCK_HOST", host))
	})
	return mux, nil
}
