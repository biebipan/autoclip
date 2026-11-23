// 可复现的静态产物验证：构建产物、演示时长、示例包、中文说明与凭据扫描。
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ffprobe from 'ffprobe-static';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

const dist = join(ROOT, 'dist');
check('dist/index.html 存在', existsSync(join(dist, 'index.html')));
check('dist/demo/autoclip-demo.mp4 存在', existsSync(join(dist, 'demo', 'autoclip-demo.mp4')));
check('dist/demo/poster.jpg 存在', existsSync(join(dist, 'demo', 'poster.jpg')));
check('dist/demo/demo.zh.srt 存在', existsSync(join(dist, 'demo', 'demo.zh.srt')));
check('dist/fixtures/sample-kit.zip 存在', existsSync(join(dist, 'fixtures', 'sample-kit.zip')));

const html = readFileSync(join(dist, 'index.html'), 'utf8');
check('页面标题为中文', html.includes('抖片工坊'));
const bundleName = readdirSync(join(dist, 'assets')).find((f) => f.endsWith('.js'));
const bundle = readFileSync(join(dist, 'assets', bundleName), 'utf8');
check('主按钮文案存在', bundle.includes('一键拆片'));
check('演示入口文案存在', bundle.includes('观看 3 分钟演示'));
check('中文说明十节锚点齐全', ['what','quick','input','platforms','subtitles','results','download','faq','privacy','demo'].every((id) => bundle.includes(id)));
check('无占位文案', !/TODO|占位|lorem|\{\{[^}]+\}\}/.test(bundle + html));
check('隐私与版权提示存在', bundle.includes('会被提交到服务端') && bundle.includes('不会在你未主动确认') && bundle.includes('确认素材版权'));

const duration = Number(
  execFileSync(
    ffprobe.path,
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', join(dist, 'demo', 'autoclip-demo.mp4')],
    { encoding: 'utf8' },
  ).trim(),
);
check('演示时长 165–195 秒', duration >= 165 && duration <= 195, `${duration.toFixed(3)} 秒`);

const zipSize = statSync(join(dist, 'fixtures', 'sample-kit.zip')).size;
check('示例发布包非空', zipSize > 100000, `${(zipSize / 1024 / 1024).toFixed(1)} MB`);

// 真实凭据特征：sk- 后跟长随机串、api_key、password= 等。
// 注意 React DOM 内置 input type 列表含 "password" 字面量，属于误报，不计入。
// 剔除 React DOM 内置的 input type 映射（password:!0），它不是凭据
const scanTarget = (bundle + html).replace(/(?:")?password(?:")?:!0/g, '');
const credential = /(?:sk-[A-Za-z0-9]{16,}|api[_-]?key\s*[:=]|password\s*[:=]|secret[_-]?key\s*[:=])/i.test(scanTarget);
check('静态产物无真实凭据', !credential);

const failed = results.filter((r) => !r.ok);
console.log(`\n合计 ${results.length} 项，失败 ${failed.length} 项`);
process.exit(failed.length ? 1 : 0);
