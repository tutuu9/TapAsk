import type { ChatMessage } from './llm-client.js';

/** Answers are read on a 360 x 360 round screen. */
export const BASE_INSTRUCTION = [
  'Ты отвечаешь на вопросы, которые человек задаёт с умных часов.',
  'Отвечай коротко: обычно одно-три предложения и не больше 350 символов.',
  'Пиши обычным текстом без Markdown, списков, таблиц и эмодзи.',
  'Можно переносить строку между смысловыми частями ответа.',
  'Отвечай на языке вопроса, если инструкция ниже не задаёт другой язык.',
].join(' ');

export function buildMessages(
  userText: string,
  modeInstruction?: string,
): ChatMessage[] {
  const system =
    modeInstruction === undefined
      ? BASE_INSTRUCTION
      : `${BASE_INSTRUCTION}\n\n${modeInstruction}`;
  return [
    { role: 'system', content: system },
    { role: 'user', content: userText },
  ];
}
