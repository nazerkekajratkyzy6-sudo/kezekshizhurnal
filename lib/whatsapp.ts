// Текст для WhatsApp по одному классу и одной дате. Шаблоны из техзадания.
import type { Reason } from './config';
import { t, type Lang } from './i18n';

export interface WhatsappAbsentee {
  fullName: string;
  reason: Reason;
  note: string | null;
}

export function buildWhatsappClassText(p: {
  lang: Lang;
  day: string;
  className: string;
  dutyName: string;
  checked: boolean;
  absentees: WhatsappAbsentee[];
}): string {
  const L = t(p.lang);
  const [y, m, d] = p.day.split('-');
  const date = `${d}.${m}.${y}`;
  const kz = p.lang === 'kz';
  const lines: string[] = [];

  lines.push(kz ? 'Сәлеметсіз бе!' : 'Здравствуйте!');
  lines.push(kz ? `${date}, ${p.className} сыныбы.` : `${date}, ${p.className} класс.`);
  if (!p.checked) {
    lines.push(kz ? '(Алдын ала мәлімет: сынып әлі тексерілмеген)' : '(Предварительные сведения: класс ещё не проверен)');
  }

  if (p.absentees.length === 0) {
    lines.push(L.allPresent + '.');
  } else {
    lines.push(kz ? 'Сабаққа келмеген оқушылар:' : 'Отсутствуют:');
    p.absentees.forEach((a, i) => {
      const note = a.note ? `: ${a.note}` : '';
      lines.push(`${i + 1}. ${a.fullName} — ${L.reasons[a.reason]}${note}.`);
    });
    const unknown = p.absentees.filter((a) => a.reason === 'unknown').map((a) => a.fullName);
    if (unknown.length) {
      lines.push(
        kz
          ? `Мына оқушылардың сабаққа келмеу себептерін анықтап беріңізші: ${unknown.join(', ')}.`
          : `Пожалуйста, уточните причины отсутствия: ${unknown.join(', ')}.`,
      );
    }
  }
  lines.push(kz ? `Кезекші: ${p.dutyName}.` : `Дежурный: ${p.dutyName}.`);
  return lines.join('\n');
}

export function whatsappUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
