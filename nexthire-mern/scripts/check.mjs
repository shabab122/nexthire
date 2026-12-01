import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

function walk(path) {
  return readdirSync(path, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(`${path}/${entry.name}`) : [`${path}/${entry.name}`],
  );
}
const files = [...walk('server/src'), ...walk('server/test'), ...walk('scripts')].filter((path) =>
  /\.(m?js)$/.test(path),
);
for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', resolve(file)], { stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status || 1);
}
console.log(
  `Syntax checked ${files.length} server and utility files. Run npm run build to check the React application.`,
);
