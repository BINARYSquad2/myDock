package main

import (
	"compress/gzip"
	"encoding/json"
	"io"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestMobileHost(t *testing.T) {
	root := os.Getenv("CHECK_MOBILE_DIR")
	if root == "" {
		root = t.TempDir()
		for _, p := range []string{"ios", "android"} {
			if err := os.WriteFile(filepath.Join(root, p+".json"), []byte(`{"launchAsset":{"url":"https://MYDOCK_HOST/`+p+`.bundle?v=1"}}`), 0600); err != nil {
				t.Fatal(err)
			}
			if err := os.WriteFile(filepath.Join(root, p+".bundle"), []byte("/mydock-api"), 0600); err != nil {
				t.Fatal(err)
			}
			f, err := os.Create(filepath.Join(root, p+".bundle.gz"))
			if err != nil {
				t.Fatal(err)
			}
			z := gzip.NewWriter(f)
			z.Write([]byte("/mydock-api"))
			z.Close()
			f.Close()
		}
	}
	api, err := newAPIServer(myDocBaseURL, "fixture", "private", nil, 0)
	if err != nil {
		t.Fatal(err)
	}
	a := fixtureAuth(nil, []byte("test"))
	api.auth = a
	if _, err := newMobileHost(api, root, ""); err == nil {
		t.Fatal("missing test account allowed")
	}
	a.patientID = "169123"
	a.doctorID = "436"
	a.branches = map[string]bool{"2": true, "19": true}
	a.passwords["doctor"] = "doctor-fixture"
	const host = "mydock-test.up.railway.app"
	h, err := newMobileHost(api, root, host)
	if err != nil {
		t.Fatal(err)
	}
	call := func(path, platform string) *httptest.ResponseRecorder {
		r := httptest.NewRequest("GET", "https://"+host+path, nil)
		r.Header.Set("Accept-Encoding", "gzip")
		r.Header.Set("Expo-Platform", platform)
		if platform == "" {
			r.Header.Set("Accept", "text/html")
		}
		r.Header.Set("X-API-Key", "private")
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		return w
	}
	for _, p := range []string{"ios", "android"} {
		w := call("/", p)
		var m struct{ LaunchAsset struct{ URL string } }
		if json.Unmarshal(w.Body.Bytes(), &m) != nil || !strings.HasPrefix(m.LaunchAsset.URL, "https://"+host+"/"+p+".bundle?") || strings.Contains(w.Body.String(), "localhost") {
			t.Fatalf("invalid %s manifest", p)
		}
		b := call(strings.TrimPrefix(m.LaunchAsset.URL, "https://"+host), p)
		zip, err := gzip.NewReader(b.Body)
		if err != nil {
			t.Fatal(err)
		}
		raw, err := io.ReadAll(zip)
		zip.Close()
		if err != nil || !strings.Contains(string(raw), "/mydock-api") {
			t.Fatal("invalid bundle")
		}
		t.Logf("%s bundle %d bytes", p, len(raw))
	}
	if !strings.Contains(call("/", "").Body.String(), "exps://"+host+"/") {
		t.Error("missing launch link")
	}
	for path, status := range map[string]int{"/healthz": 200, "/api/patients": 404, "/mydock-api/patients": 404, "/mydock-api/mobile/exams": 401, "/mydock-api/branches": 401, "/backend/.env": 404, "/.env": 404} {
		if w := call(path, ""); w.Code != status {
			t.Errorf("response %s = %d", path, w.Code)
		}
	}
}
