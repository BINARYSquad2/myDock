package main

import (
	"fmt"
	"strings"
	"testing"
)

func examFixture(fields ...string) string {
	var b strings.Builder
	b.WriteString("a:1:{i:0;a:6:{")
	for i, s := range fields {
		fmt.Fprintf(&b, "i:%d;s:%d:\"%s\";", i, len(s), s)
	}
	return b.String() + "}}"
}

func TestExamFormat(t *testing.T) {
	for raw, want := range map[string]string{
		"a:0:{}":                       "",
		"<p>Один</p><p>Два &lt; 3</p>": "Один\nДва < 3",
		examFixture("<p>Форма</p>", "select2", "вариант 1|вариант 2", "1234", "1,1,1", "вариант 2"): "Форма: вариант 2",
		examFixture("Длина", "numbers", "мм", "1234", "1,1,1", "0"):                                 "Длина: 0 мм",
		examFixture("Поле", "select2", "нет|да", "1234", "1,1,1", ""):                               "",
		examFixture("Текст", "textarea", "", "1234", "1,1,1", "Пример \"А\"; <br> Б"):               "Текст: Пример \"А\";\nБ",
		examFixture("Код", "mkb", "42", "1234", "1,1,1", "Название|42|Код"):                         "Код: Название",
		"a:1:{i:0;a:6:{i:0;s:999:\"bad\";}}":                                                        unavailableExam,
		"a:0:{}trailing":                                                                            unavailableExam,
	} {
		if got := formatExam(raw); got != want {
			t.Errorf("got %q, want %q", got, want)
		}
	}
}
