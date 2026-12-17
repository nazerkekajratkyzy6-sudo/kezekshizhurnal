// Разбор обозначения класса: «10Ә» -> { gradeNum: 10, letter: 'Ә' }.
export function parseClassName(name: string): { gradeNum: number; letter: string } {
  const match = /^(\d{1,2})\s*(.*)$/u.exec(name.trim());
  if (!match) {
    throw new Error(`Некорректное обозначение класса: ${name}`);
  }
  return { gradeNum: Number(match[1]), letter: (match[2] ?? '').toUpperCase() };
}
