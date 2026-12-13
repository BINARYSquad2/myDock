package main

import (
	"html"
	"regexp"
	"strconv"
	"strings"
	"unicode/utf8"
)

var (
	examBreak  = regexp.MustCompile(`(?i)</?(?:br|p|div|li|tr)\b[^>]*>`)
	examTag    = regexp.MustCompile(`</?[a-zA-Z][a-zA-Z0-9]*(?:\s+[^<>]*)?/?>`)
	serialized = regexp.MustCompile(`^(?:[asOiC]:\d+:|[bidRr]:[^;]*;|N;)`)
)

func examText(s string) string {
	s = examBreak.ReplaceAllString(s, "\n")
	s = html.UnescapeString(examTag.ReplaceAllString(s, ""))
	var lines []string
	for _, line := range strings.Split(s, "\n") {
		if cleaned := strings.Join(strings.Fields(line), " "); cleaned != "" {
			lines = append(lines, cleaned)
		}
	}
	return strings.Join(lines, "\n")
}

// MyDoc encodes a list of six-field rows using PHP serialization. Consume
// only integer keys, arrays and byte-counted strings, never PHP objects.
type examReader struct{ rest string }

func (p *examReader) count(prefix, end string) (int, bool) {
	tail, ok := strings.CutPrefix(p.rest, prefix)
	if !ok {
		return 0, false
	}
	digits, rest, ok := strings.Cut(tail, end)
	if !ok || len(digits) > 8 {
		return 0, false
	}
	n, err := strconv.ParseUint(digits, 10, 32)
	if err != nil {
		return 0, false
	}
	p.rest = rest
	return int(n), true
}

func (p *examReader) field() (string, bool) {
	n, ok := p.count("s:", ":\"")
	if !ok || n+2 > len(p.rest) || p.rest[n:n+2] != "\";" || !utf8.ValidString(p.rest[:n]) {
		return "", false
	}
	value := p.rest[:n]
	p.rest = p.rest[n+2:]
	return value, true
}

func (p *examReader) row() ([6]string, bool) {
	var fields [6]string
	if _, ok := p.count("i:", ";"); !ok {
		return fields, false
	}
	if size, ok := p.count("a:", ":{"); !ok || size != len(fields) {
		return fields, false
	}
	for i := range fields {
		index, ok := p.count("i:", ";")
		if !ok || index != i {
			return fields, false
		}
		fields[i], ok = p.field()
		if !ok {
			return fields, false
		}
	}
	var ok bool
	p.rest, ok = strings.CutPrefix(p.rest, "}")
	return fields, ok
}

const unavailableExam = "Не удалось отобразить этот раздел осмотра."

func formatExam(raw string) string {
	raw = strings.TrimSpace(raw)
	if !strings.HasPrefix(raw, "a:") {
		text := examText(raw)
		if serialized.MatchString(text) {
			return unavailableExam
		}
		return text
	}
	p := examReader{rest: raw}
	count, ok := p.count("a:", ":{")
	if !ok || count > 1000 {
		return unavailableExam
	}
	var lines []string
	for i := 0; i < count; i++ {
		f, ok := p.row()
		if !ok {
			return unavailableExam
		}
		// Index 2 can contain all choices, an internal ID or a unit.
		// Index 5 holds the recorded value. Never substitute unselected choices.
		label, value := examText(f[0]), examText(f[5])
		switch f[1] {
		case "numbers":
			if unit := examText(f[2]); value != "" && unit != "" {
				value += " " + unit
			}
		case "mkb":
			value, _, _ = strings.Cut(value, "|")
		case "input":
			if value == "" {
				value = examText(f[2])
			}
		case "calc":
			// Computed fields can carry a colon-separated formula prefix.
			if parts := strings.SplitN(value, ":", 4); len(parts) == 4 {
				numeric := true
				for _, part := range parts[:3] {
					if _, err := strconv.Atoi(part); err != nil {
						numeric = false
					}
				}
				if numeric {
					value = parts[3]
				}
			}
		}
		value = strings.TrimSpace(value)
		if value == "" {
			continue
		}
		if serialized.MatchString(value) {
			value = unavailableExam
		}
		if label != "" {
			value = strings.TrimRight(label, ":=") + ": " + value
		}
		lines = append(lines, value)
	}
	if p.rest != "}" {
		return unavailableExam
	}
	return strings.Join(lines, "\n")
}
