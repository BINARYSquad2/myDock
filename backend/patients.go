package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"mime"
	"net/url"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"
)

type patientCreateRequest struct {
	BranchID    *int    `json:"branch_id,omitempty"`
	Source      *int    `json:"source,omitempty"`
	CountryID   *int    `json:"country_id,omitempty"`
	ClientName  *string `json:"cl_name,omitempty"`
	DateOfBirth *string `json:"cl_dob,omitempty"`
	Sex         *string `json:"cl_sex,omitempty"`
	Phone       *string `json:"cl_phone,omitempty"`
	Resident    *int    `json:"cl_resident,omitempty"`
	IIN         *string `json:"cl_iin,omitempty"`
	Passport    *string `json:"cl_passport,omitempty"`
	Address     *string `json:"rec_address,omitempty"`
	ClientFlat  *string `json:"rec_client_flat,omitempty"`
}

func normalizePatientCreateBody(body []byte, contentType string) ([]byte, error) {
	if len(bytes.TrimSpace(body)) == 0 {
		return nil, errors.New("request body is required")
	}

	if strings.TrimSpace(contentType) == "" {
		contentType = "application/json"
	}
	mediaType, _, err := mime.ParseMediaType(contentType)
	if err != nil {
		return nil, errors.New("invalid Content-Type")
	}

	var request patientCreateRequest
	switch mediaType {
	case "application/json":
		decoder := json.NewDecoder(bytes.NewReader(body))
		decoder.DisallowUnknownFields()
		if err := decoder.Decode(&request); err != nil {
			return nil, fmt.Errorf("invalid patient JSON: %w", err)
		}
		if err := decoder.Decode(new(any)); err != io.EOF {
			return nil, errors.New("request body must contain a single JSON object")
		}
	case "application/x-www-form-urlencoded":
		values, err := url.ParseQuery(string(body))
		if err != nil {
			return nil, errors.New("invalid form body")
		}
		request, err = patientCreateRequestFromForm(values)
		if err != nil {
			return nil, err
		}
	default:
		return nil, errors.New("Content-Type must be application/json or application/x-www-form-urlencoded")
	}

	if err := request.validate(); err != nil {
		return nil, err
	}
	if mediaType == "application/x-www-form-urlencoded" {
		normalized, err := json.Marshal(request)
		if err != nil {
			return nil, fmt.Errorf("encode patient request: %w", err)
		}
		return normalized, nil
	}
	return body, nil
}

func patientCreateRequestFromForm(values url.Values) (patientCreateRequest, error) {
	var request patientCreateRequest
	knownFields := map[string]bool{
		"branch_id": true, "source": true, "country_id": true, "cl_name": true,
		"cl_dob": true, "cl_sex": true, "cl_phone": true, "cl_resident": true,
		"cl_iin": true, "cl_passport": true, "rec_address": true, "rec_client_flat": true,
	}
	for name := range values {
		if !knownFields[name] {
			return patientCreateRequest{}, fmt.Errorf("unknown field %q", name)
		}
		if len(values[name]) != 1 {
			return patientCreateRequest{}, fmt.Errorf("field %q must be provided once", name)
		}
	}

	setInt := func(name string, destination **int) error {
		value, ok := values[name]
		if !ok {
			return nil
		}
		parsed, err := strconv.Atoi(value[0])
		if err != nil {
			return fmt.Errorf("%s must be an integer", name)
		}
		*destination = &parsed
		return nil
	}
	setString := func(name string, destination **string) {
		if value, ok := values[name]; ok {
			*destination = &value[0]
		}
	}

	for _, field := range []struct {
		name        string
		destination **int
	}{
		{"branch_id", &request.BranchID},
		{"source", &request.Source},
		{"country_id", &request.CountryID},
		{"cl_resident", &request.Resident},
	} {
		if err := setInt(field.name, field.destination); err != nil {
			return patientCreateRequest{}, err
		}
	}
	for _, field := range []struct {
		name        string
		destination **string
	}{
		{"cl_name", &request.ClientName},
		{"cl_dob", &request.DateOfBirth},
		{"cl_sex", &request.Sex},
		{"cl_phone", &request.Phone},
		{"cl_iin", &request.IIN},
		{"cl_passport", &request.Passport},
		{"rec_address", &request.Address},
		{"rec_client_flat", &request.ClientFlat},
	} {
		setString(field.name, field.destination)
	}
	return request, nil
}

func (request patientCreateRequest) validate() error {
	for _, field := range []struct {
		name  string
		value *int
	}{
		{"branch_id", request.BranchID},
		{"source", request.Source},
		{"country_id", request.CountryID},
	} {
		if field.value == nil || *field.value <= 0 {
			return fmt.Errorf("%s is required and must be a positive integer", field.name)
		}
	}

	if request.ClientName == nil || strings.TrimSpace(*request.ClientName) == "" {
		return errors.New("cl_name is required")
	}
	if utf8.RuneCountInString(*request.ClientName) > 200 {
		return errors.New("cl_name must be at most 200 characters")
	}
	if request.DateOfBirth == nil {
		return errors.New("cl_dob is required")
	}
	if _, err := time.Parse("02.01.2006", *request.DateOfBirth); err != nil {
		return errors.New("cl_dob must use dd.mm.YYYY format")
	}
	if request.Sex == nil || (*request.Sex != "0" && *request.Sex != "1") {
		return errors.New("cl_sex must be 0 or 1")
	}
	if request.Phone == nil || !isDigits(*request.Phone) {
		return errors.New("cl_phone is required and must contain digits only")
	}
	if request.Resident == nil || (*request.Resident != 0 && *request.Resident != 1) {
		return errors.New("cl_resident must be 0 or 1")
	}
	if *request.Resident == 1 {
		if request.IIN == nil || !isDigits(*request.IIN) || len(*request.IIN) != 12 {
			return errors.New("cl_iin must contain 12 digits when cl_resident is 1")
		}
	} else if request.Passport == nil || strings.TrimSpace(*request.Passport) == "" {
		return errors.New("cl_passport is required when cl_resident is 0")
	}
	return nil
}

func isDigits(value string) bool {
	if value == "" {
		return false
	}
	for _, char := range value {
		if char < '0' || char > '9' {
			return false
		}
	}
	return true
}
