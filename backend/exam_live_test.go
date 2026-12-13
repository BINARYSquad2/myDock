package main

import (
	"net/http/httptest"
	"net/url"
	"os"
	"strings"
	"testing"
)

// Explicit opt-in. Read only the fixture patient's signed exams, log counts only.
func TestReadStandExamFormat(t *testing.T) {
	if os.Getenv("MYDOCK_CHECK_EXAMS") != "1" {
		t.Skip("requires test stand")
	}
	if err := loadDotEnv(); err != nil {
		t.Fatal("env unavailable")
	}
	id := os.Getenv("TEST_PATIENT_ID")
	if !positiveID.MatchString(id) {
		t.Fatal("missing patient")
	}
	s, err := newAPIServer(myDocBaseURL, os.Getenv("MYDOC_API_TOKEN"), os.Getenv("BACKEND_API_KEY"), nil, myDocRequestInterval)
	if err != nil {
		t.Fatal(err)
	}
	page, err := s.readPage(httptest.NewRequest("GET", "/", nil), "patientseeing", url.Values{"patient_id": {id}, "status": {"1"}, "limit": {"100"}})
	if err != nil {
		t.Fatal("read failed")
	}
	var total, empty, failed int
	for _, row := range page.Data {
		if row.Patient.String() != id || row.Status.String() != "1" {
			continue
		}
		for _, part := range row.Details {
			text := formatExam(part.Data)
			total++
			if text == "" {
				empty++
			}
			if strings.Contains(text, unavailableExam) || strings.Contains(text, ";i:") || strings.Contains(text, "select2") {
				failed++
			}
		}
	}
	t.Logf("sections %d, empty %d, unsupported %d", total, empty, failed)
	if total == empty || failed > 0 {
		t.Fail()
	}
}
