// Vite build 后内联脚本：从 src/ 读取原始 JS 合并 + 内联 Vite 压缩的 CSS → dist/index.html 单文件
// GitHub Pages 部署后只有 1 个 HTTP 请求，国内访问最快
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { transformWithEsbuild } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const srcDir = path.join(projectRoot, 'src');
const distDir = path.join(projectRoot, 'dist');

// ===== 1. 从 src/index.html 提取 script 顺序 =====
const srcHtml = fs.readFileSync(path.join(srcDir, 'index.html'), 'utf8');
const scriptSrcs = [];
srcHtml.replace(/<script\s+src="([^"]+\.js)"[^>]*><\/script>/g, (m, src) => {
  scriptSrcs.push(src);
  return m;
});

// ===== 2. 按顺序合并所有 JS（保持全局作用域） =====
const jsChunks = [];
for (const src of scriptSrcs) {
  const jsPath = path.resolve(srcDir, src);
  if (!fs.existsSync(jsPath)) {
    console.warn(`[inline] JS not found: ${jsPath}`);
    continue;
  }
  jsChunks.push(`\n/* ===== ${src.replace(/^\.\//, '')} ===== */\n`);
  jsChunks.push(fs.readFileSync(jsPath, 'utf8'));
}
const mergedJs = jsChunks.join('\n');

// 压缩 JS：只压空白和语法，不改标识符（各文件共用全局作用域，改名会互相引用不上）
const minified = await transformWithEsbuild(mergedJs, 'app.js', {
  loader: 'js',
  target: 'es2018',
  minifyWhitespace: true,
  minifySyntax: true,
  minifyIdentifiers: false,
  legalComments: 'none',
});
console.log(
  `[inline] 合并 JS: ${(mergedJs.length / 1024).toFixed(1)} KB → ${(minified.code.length / 1024).toFixed(1)} KB`
);

// ===== 3. 读 Vite 输出的 dist/index.html =====
let distHtml = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');

// ===== 4. 内联 CSS（Vite 压缩后的在 assets/ 里） =====
distHtml = distHtml.replace(
  /<link rel="stylesheet"[^>]*href="([^"]+\.css)"[^>]*>/g,
  (match, href) => {
    const cssPath = path.resolve(distDir, href);
    if (!fs.existsSync(cssPath)) {
      console.warn(`[inline] CSS not found: ${href}`);
      return match;
    }
    const css = fs.readFileSync(cssPath, 'utf8');
    console.log(`[inline] 内联 CSS: ${href}  (${(css.length / 1024).toFixed(1)} KB)`);
    return `<style>${css}</style>`;
  }
);

// ===== 5. 移除原始 <script src> 标签（JS 已合并内联，避免部署后请求不存在的文件） =====
distHtml = distHtml.replace(/\s*<script\s+src="[^"]+\.js"[^>]*><\/script>/g, '');

// ===== 6. 在 </body> 前插入构建版本 + 合并后的 JS =====
// 版本号参与 Service Worker 注册地址，发版后浏览器能立刻拉到新 sw.js，不会卡在旧缓存
const buildVersion = Date.now().toString(36);
distHtml = distHtml.replace(
  /<\/body>/,
  `<script>window.__BUILD_VERSION__ = '${buildVersion}';</script>\n<script>${minified.code}\n</script>\n</body>`
);

// ===== 7. 写回单文件 =====
fs.writeFileSync(path.join(distDir, 'index.html'), distHtml, 'utf8');

// ===== 8. 清理 assets/ =====
const assetsDir = path.join(distDir, 'assets');
if (fs.existsSync(assetsDir)) {
  fs.rmSync(assetsDir, { recursive: true });
}

// ===== 9. 报告 =====
const size = fs.statSync(path.join(distDir, 'index.html')).size;
console.log(`[inline] ✓ 单文件就绪: dist/index.html  ${(size / 1024).toFixed(1)} KB  (CSS+${scriptSrcs.length}个JS 全部内联)`);
