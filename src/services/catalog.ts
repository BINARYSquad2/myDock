// Correct a known typo in display names only. Keep medical text and IDs intact.
export function serviceTitle(title: string) {
  return title.replace(/(узи\s+|ультразвуковое исследование\s+)почее(?=$|[^а-яё])/gi, '$1почек');
}

export function categoryMatches(title: string, category: string | null) {
  if (category === 'diagnostics') return /узи|уздг|ультразву|мрт|(?:^|\s)(?:кт|экг|ээг|фгдс)(?:\s|$)|рентген|диагност|эхо|скрининг/i.test(title);
  if (category === 'labs') return /анализ|лабора|гем|мазок|бакпосев|кров|моч|(?:^|\s)(?:оак|оам|ттг|лг|фсг|хгч|пцр)(?:\s|$)/i.test(title);
  return true;
}
