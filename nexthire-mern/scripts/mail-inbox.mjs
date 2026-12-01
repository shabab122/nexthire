import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const directory = fileURLToPath(new URL('../server/.local-mail/', import.meta.url));
try {
  const files = (await readdir(directory))
    .filter((file) => file.endsWith('.json'))
    .sort()
    .slice(-10);
  if (!files.length)
    console.log('No local messages yet. Request a password reset or send a team invitation first.');
  for (const file of files) {
    const message = JSON.parse(await readFile(directory + file, 'utf8'));
    console.log(
      '\nDate: ' +
        message.createdAt +
        '\nTo: ' +
        message.to +
        '\nSubject: ' +
        message.subject +
        '\n\n' +
        message.text,
    );
  }
  console.log(
    '\nThese private files are for local development only. Production requires MAIL_MODE=smtp.',
  );
} catch (error) {
  if (error.code === 'ENOENT')
    console.log('No local inbox yet. Start with MAIL_MODE=file and request a password reset.');
  else {
    console.error('Could not read the local inbox:', error.message);
    process.exitCode = 1;
  }
}
