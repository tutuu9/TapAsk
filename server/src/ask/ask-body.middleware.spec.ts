import { isJsonUtf8 } from './ask-body.middleware.js';

describe('isJsonUtf8', () => {
  it.each([
    'application/json',
    'Application/JSON',
    'application/json; charset=utf-8',
    'application/json;charset=UTF-8',
    'application/json; charset="utf-8"',
  ])('accepts %s', (value) => {
    expect(isJsonUtf8(value)).toBe(true);
  });

  it.each([
    undefined,
    '',
    'text/plain',
    'application/json-patch+json',
    'application/x-www-form-urlencoded',
    'application/json; charset=latin1',
  ])('rejects %s', (value) => {
    expect(isJsonUtf8(value)).toBe(false);
  });
});
