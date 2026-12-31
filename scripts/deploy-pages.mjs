// Публикация собранного сайта (dist/) в ветку gh-pages вашего GitHub-репозитория.
// GitHub Pages отдаёт её по адресу https://<user>.github.io/<repo>/.
// Запуск: pnpm deploy:pages  (нужны git, настроенный доступ к origin и выполненный pnpm build или скрипт соберёт сам)
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(root, 'dist');

function run(command, args, cwd = root) {
  execFileSync(command, args, { cwd, stdio: 'inherit' });
}

if (!existsSync(dist)) {
  console.error('Нет папки dist. Сначала выполните: pnpm build');
  process.exit(1);
}

const remote = execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: root, encoding: 'utf8' }).trim();
const sourceDate = new Date().toISOString();
const work = mkdtempSync(join(tmpdir(), 'mood-gh-pages-'));

try {
  run('git', ['init', '-b', 'gh-pages'], work);
  cpSync(dist, work, { recursive: true });
  writeFileSync(join(work, '.nojekyll'), '');
  run('git', ['add', '-A'], work);
  run(
    'git',
    ['-c', 'user.name=Step11kk Mood', '-c', 'user.email=deploy@step11kk.mood', 'commit', '-q', '-m', `Deploy site ${sourceDate}`],
    work,
  );
  run('git', ['push', '--force', remote, 'gh-pages'], work);
  console.log('Готово: dist/ опубликован в ветку gh-pages.');
  console.log('Адрес сайта: https://<ваш-логин>.github.io/<репозиторий>/ (включите Pages → Branch: gh-pages / root).');
} finally {
  rmSync(work, { recursive: true, force: true });
}
