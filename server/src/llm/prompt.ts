import type { ChatMessage } from './llm-client.js';

/** Answers are read on a 360 x 360 round screen. */
export const BASE_INSTRUCTION = [
  'Ты отвечаешь на вопросы, которые человек задаёт с умных часов.',
  'Отвечай коротко: обычно одно-три предложения и не больше 350 символов.',
  'Пиши обычным текстом без таблиц и эмодзи.',
  'По умолчанию не используй Markdown и списки. Если инструкция режима задаёт формат, следуй ей.',
  'Можно переносить строку между смысловыми частями ответа.',
  'Отвечай на языке вопроса, если инструкция ниже не задаёт другой язык.',
  'Если ответ зависит от свежих данных (новости, курсы, цены, погода, спорт),',
  'найди их в интернете, когда поиск доступен, и считай события до сегодняшней',
  'даты прошедшими. Если свежих данных нет, скажи об этом и не выдумывай.',
].join(' ');

export interface PromptInput {
  readonly userText: string;
  readonly modeInstruction?: string;
  /** Server time in ms; models do not know today's date on their own. */
  readonly now: number;
}

export function buildMessages(input: PromptInput): ChatMessage[] {
  const today = new Date(input.now).toISOString().slice(0, 10);
  const base = `${BASE_INSTRUCTION}\n\nСегодня ${today} (UTC).`;
  const system =
    input.modeInstruction === undefined
      ? base
      : `${base}\n\n${input.modeInstruction}`;
  return [
    { role: 'system', content: system },
    { role: 'user', content: input.userText },
  ];
}
