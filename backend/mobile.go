package main

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"
)

var positiveID = regexp.MustCompile("^[1-9][0-9]*$")
var kz = time.FixedZone("KZ", 5*3600)

// Rebuild mutations from an allowlist. Never accept patient identity from a handset.
func (a *localAuthService) appointmentBody(r *http.Request, body []byte) ([]byte, error) {
	invalid := errors.New("invalid booking")
	if r.Method == http.MethodDelete {
		q := r.URL.Query()
		if !a.branches[q.Get("branch_id")] || q.Get("calling_res") != "3" {
			return nil, invalid
		}
		r.URL.RawQuery = url.Values{"branch_id": {q.Get("branch_id")}, "calling_res": {"3"}}.Encode()
		return nil, nil
	}
	if r.URL.RawQuery != "" || (r.Method != "POST" && r.Method != "PATCH") {
		return nil, invalid
	}
	var input struct {
		Branch  json.Number `json:"branch_id"`
		Master  json.Number `json:"master_id"`
		Service string      `json:"service_ids"`
		Day     string      `json:"day"`
		Start   string      `json:"time_from"`
		Country json.Number `json:"country_id"`
		Source  json.Number `json:"source"`
	}
	d := json.NewDecoder(strings.NewReader(string(body)))
	d.DisallowUnknownFields()
	if d.Decode(&input) != nil || !positiveID.MatchString(input.Master.String()) || !positiveID.MatchString(input.Service) {
		return nil, invalid
	}
	if _, err := time.Parse("2006-01-02 15:04", input.Day+" "+input.Start); err != nil {
		return nil, invalid
	}
	result := map[string]any{"master_id": input.Master, "service_ids": input.Service, "day": input.Day, "time_from": input.Start}
	if r.Method == "POST" {
		if !a.branches[input.Branch.String()] || !positiveID.MatchString(input.Source.String()) || !positiveID.MatchString(input.Country.String()) {
			return nil, invalid
		}
		result["branch_id"] = input.Branch
		result["cl_id"] = json.Number(a.patientID)
		result["country_id"] = input.Country
		result["source"] = input.Source
	}
	return json.Marshal(result)
}

func stripBookingToken(raw []byte) []byte {
	var env map[string]json.RawMessage
	var data map[string]json.RawMessage
	if json.Unmarshal(raw, &env) != nil {
		return []byte("{}")
	}
	if json.Unmarshal(env["Data"], &data) == nil && data != nil {
		for key := range data {
			switch key {
			case "id", "day", "time_from", "status":
			default:
				delete(data, key)
			}
		}
		env["Data"], _ = json.Marshal(data)
	}
	result, _ := json.Marshal(env)
	return result
}

type myDocRow struct {
	ID       json.Number
	Patient  json.Number `json:"patient_id"`
	Master   json.Number `json:"master_id"`
	Branch   json.Number `json:"branch_id"`
	Status   json.Number
	Active   json.Number `json:"rec_status"`
	Created  json.Number `json:"create_date"`
	Day      json.Number
	TimeFrom json.Number
	TimeTo   json.Number
	Details  []struct {
		Service json.Number `json:"service_id"`
		Group   string      `json:"group_name"`
		Data    string
	}
}
type page struct {
	IsSuccess  bool
	Data       []myDocRow
	Pagination struct {
		HasMore    bool
		NextCursor string
	}
}

func (s *apiServer) readPage(r *http.Request, endpoint string, q url.Values) (page, error) {
	var p page
	u := *s.baseURL
	u.Path = strings.TrimRight(u.Path, "/") + "/" + endpoint
	u.RawQuery = q.Encode()
	req, err := http.NewRequestWithContext(r.Context(), "GET", u.String(), nil)
	if err != nil {
		return p, err
	}
	req.Header.Set("Authorization", s.apiToken)
	req.Header.Set("Accept", "application/json")
	err = s.rateGate.do(r.Context(), func() error {
		resp, err := s.httpClient.Do(req)
		if err != nil {
			return err
		}
		defer resp.Body.Close()
		if resp.StatusCode != 200 || json.NewDecoder(io.LimitReader(resp.Body, 5<<20)).Decode(&p) != nil || !p.IsSuccess {
			return errors.New("records unavailable")
		}
		return nil
	})
	return p, err
}

func (s *apiServer) mobileRecords(w http.ResponseWriter, r *http.Request) {
	a := s.auth
	a.mu.Lock()
	session, ok := a.sessions[strings.TrimSpace(r.Header.Get("Authorization"))]
	a.mu.Unlock()
	if !ok || !time.Now().Before(session.expiresAt) || r.Method != "GET" {
		writeError(w, 401, "unauthorized")
		return
	}
	endpoint := "journal"
	q := url.Values{"limit": {"100"}}
	if r.URL.Path == "/api/mobile/exams" {
		endpoint = "patientseeing"
		q.Set("status", "1")
	} else if r.URL.Path != "/api/mobile/visits" {
		writeError(w, 404, "not_found")
		return
	}
	doctor := session.user.Role == "doctor"
	if doctor {
		branch, day := r.URL.Query().Get("branch_id"), r.URL.Query().Get("day")
		_, err := time.Parse("2006-01-02", day)
		if endpoint != "journal" || err != nil || !a.branches[branch] || !positiveID.MatchString(a.doctorID) {
			writeError(w, 403, "forbidden")
			return
		}
		q.Set("master_id", a.doctorID)
		q.Set("branch_id", branch)
		q.Set("day", day)
		q.Set("rec_status", "1")
	} else if session.user.Role == "patient" {
		q.Set("patient_id", a.patientID)
	} else {
		writeError(w, 403, "forbidden")
		return
	}
	rows := []any{}
	for n := 0; n < 8; n++ {
		p, err := s.readPage(r, endpoint, q)
		if err != nil {
			writeError(w, 502, "records_unavailable")
			return
		}
		for _, item := range p.Data {
			branch := item.Branch.String()
			if !a.branches[branch] || !positiveID.MatchString(item.ID.String()) || (!doctor && item.Patient.String() != a.patientID) {
				continue
			}
			row := map[string]any{"id": item.ID.String(), "branchId": branch}
			if endpoint == "patientseeing" {
				if item.Status.String() != "1" {
					continue
				}
				stamp, err := item.Created.Int64()
				if err != nil {
					continue
				}
				row["date"] = time.Unix(stamp, 0).In(kz).Format("02.01.2006")
				sections := []map[string]string{}
				for _, part := range item.Details {
					text := formatExam(part.Data)
					if text != "" {
						sections = append(sections, map[string]string{"label": examText(part.Group), "text": text})
					}
				}
				row["sections"] = sections
			} else {
				stamp, e1 := item.Day.Int64()
				start, e2 := item.TimeFrom.Int64()
				end, e3 := item.TimeTo.Int64()
				if e1 != nil || e2 != nil || e3 != nil || start < 0 || end <= start || end > 86400 {
					continue
				}
				date := time.Unix(stamp, 0).In(kz).Format("2006-01-02")
				if doctor && (item.Master.String() != a.doctorID || branch != q.Get("branch_id") || date != q.Get("day") || item.Active.String() != "1") {
					continue
				}
				row["date"] = date
				row["time"] = time.Unix(start, 0).UTC().Format("15:04")
				row["until"] = time.Unix(end, 0).UTC().Format("15:04")
				row["durationSeconds"] = end - start
				row["staffId"] = item.Master.String()
				row["cancelled"] = item.Active.String() == "0"
				row["state"] = item.Status.String()
				row["serviceId"] = ""
				if len(item.Details) > 0 {
					row["serviceId"] = item.Details[0].Service.String()
				}
				if doctor {
					row["patientId"] = item.Patient.String()
				}
			}
			rows = append(rows, row)
		}
		if !p.Pagination.HasMore {
			writeJSON(w, 200, map[string]any{"IsSuccess": true, "Data": rows})
			return
		}
		if p.Pagination.NextCursor == "" || q.Get("cursor") == p.Pagination.NextCursor {
			break
		}
		q.Set("cursor", p.Pagination.NextCursor)
	}
	writeError(w, 502, "incomplete_records")
}
