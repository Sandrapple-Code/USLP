import { randomInt } from 'node:crypto';

const passwordCharacterSets = [
  'ABCDEFGHJKLMNPQRSTUVWXYZ',
  'abcdefghijkmnopqrstuvwxyz',
  '23456789',
  '!#$%&*?',
];

export function generateTemporaryStudentPassword(): string {
  const characters = passwordCharacterSets.map((set) => set[randomInt(set.length)]);
  const allCharacters = passwordCharacterSets.join('');

  while (characters.length < 24) {
    characters.push(allCharacters[randomInt(allCharacters.length)]);
  }

  for (let i = characters.length - 1; i > 0; i--) {
    const swapIndex = randomInt(i + 1);
    [characters[i], characters[swapIndex]] = [characters[swapIndex], characters[i]];
  }

  return characters.join('');
}
