package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func standFixture(t *testing.T, handler http.HandlerFunc) func(string, string, string, string) *httptest.ResponseRecorder {
	t.Helper()
	upstream := httptest.NewTLSServer(handler)
	t.Cleanup(upstream.Close)
	s, err := newAPIServer(upstream.URL, "fixture", "private", upstream.Client(), 0)
	if err != nil {
		t.Fatal(err)
	}
	s.auth = fixtureAuth(nil, []byte("fixture"))
	s.auth.patientID = "23"
	s.auth.doctorID = "42"
	s.auth.branches = map[string]bool{"2": true}
	for _, role := range []string{"patient", "doctor"} {
		s.auth.registerSession(authSessionResponse{Token: role, User: authUser{Role: role}})
	}
	return func(role, method, path, body string) *httptest.ResponseRecorder {
		r := httptest.NewRequest(method, "/api/"+path, strings.NewReader(body))
		r.Header.Set("Authorization", role)
		r.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		s.ServeHTTP(w, r)
		return w
	}
}

func TestStandAppointment(t *testing.T) {
	call := standFixture(t, func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "fixture" {
			t.Error("missing server token")
		}
		switch r.Method {
		case "POST":
			var b map[string]any
			if json.NewDecoder(r.Body).Decode(&b) != nil || b["cl_id"] != float64(23) || len(b) != 8 || b["service_ids"] != "12" {
				t.Error("wrong known-patient contract")
			}
		case "PATCH":
			if r.URL.Path != "/appointments/88" {
				t.Error("bad path")
			}
		case "DELETE":
			if r.URL.Query().Get("calling_res") != "3" {
				t.Error("bad cancellation")
			}
		default:
			t.Error("unexpected request")
		}
		fmt.Fprint(w, `{"IsSuccess":true,"Data":{"id":88,"token":"hidden","patient_id":23}}`)
	})
	const body = `{"branch_id":2,"country_id":1,"source":54,"master_id":42,"service_ids":"12","day":"2026-12-14","time_from":"09:00"}`
	for _, bad := range []string{strings.Replace(body, "branch_id\":2", "branch_id\":3", 1), strings.Replace(body, "{", `{"cl_id":99,`, 1), strings.Replace(body, "{", `{"cl_iin":"invalid",`, 1)} {
		if call("patient", "POST", "appointments", bad).Code != 400 {
			t.Fatal("accepted invalid booking")
		}
	}
	if call("patient", "POST", "patients", body).Code != 403 || call("doctor", "POST", "appointments", body).Code != 401 || call("patient", "PATCH", "appointments/88", body).Code != 401 {
		t.Fatal("access control")
	}
	w := call("patient", "POST", "appointments", body)
	if w.Code != 200 || strings.Contains(w.Body.String(), "hidden") || strings.Contains(w.Body.String(), "patient_id") {
		t.Fatal("booking response")
	}
	if call("patient", "PATCH", "appointments/88", body).Code != 200 || call("patient", "DELETE", "appointments/88?branch_id=2&calling_res=3", "").Code != 200 {
		t.Fatal("own appointment denied")
	}
	if call("patient", "POST", "auth/logout", "").Code != 204 || call("patient", "POST", "appointments", body).Code != 401 {
		t.Fatal("logout did not invalidate session")
	}
}

func TestStandRecords(t *testing.T) {
	call := standFixture(t, func(w http.ResponseWriter, r *http.Request) {
		q := r.URL.Query()
		if r.URL.Path == "/patientseeing" {
			if q.Get("status") != "1" || q.Get("patient_id") != "23" {
				t.Error("invalid exam scope")
			}
			fmt.Fprint(w, `{"IsSuccess":true,"Data":[{"id":1,"branch_id":2,"patient_id":23,"status":1,"create_date":1796842800,"details":[{"data":"<p>ready</p>"}]},{"id":2,"branch_id":2,"patient_id":23,"status":0,"create_date":1796842800},{"id":3,"branch_id":2,"patient_id":44,"status":1,"create_date":1796842800}]}`)
			return
		}
		if q.Get("patient_id") != "23" {
			t.Error("invalid patient scope")
		}
		if q.Get("cursor") == "" {
			fmt.Fprint(w, `{"IsSuccess":true,"Data":[],"Pagination":{"HasMore":true,"NextCursor":"test"}}`)
			return
		}
		fmt.Fprint(w, `{"IsSuccess":true,"Data":[{"id":5,"patient_id":23,"master_id":42,"branch_id":2,"day":1796842800,"timefrom":37800,"timeto":40000,"token":"hidden"},{"id":6,"patient_id":44,"branch_id":2,"day":1796842800,"timefrom":37800,"timeto":40000}]}`)
	})
	for _, path := range []string{"mobile/exams?patient_id=44", "mobile/visits?patient_id=44"} {
		w := call("patient", "GET", path, "")
		var v struct{ Data []map[string]any }
		if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &v) != nil || len(v.Data) != 1 || strings.Contains(w.Body.String(), "hidden") {
			t.Fatal("records scope or pagination")
		}
	}
	if call("doctor", "GET", "mobile/exams", "").Code != 403 || call("doctor", "GET", "mobile/visits?branch_id=3&day=2026-12-14", "").Code != 403 || call("", "GET", "mobile/visits", "").Code != 401 {
		t.Fatal("invalid access")
	}
}
