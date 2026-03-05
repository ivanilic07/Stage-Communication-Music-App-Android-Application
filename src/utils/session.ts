const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const normalizeShowCode = (value: string) =>
  value
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);

export const generateShowCode = (length = 4) => {
  let code = '';
  for (let i = 0; i < length; i += 1) {
    const index = Math.floor(Math.random() * LETTERS.length);
    code += LETTERS[index];
  }
  return code;
};

