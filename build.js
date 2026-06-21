/**
 * Build script - 将所有文件合并为单个可离线使用的 HTML 文件
 * 用法: node build.js
 */
const fs = require('fs');
const path = require('path');

// 读取 index.html
let html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf-8');

// 1. 内联 CSS
const cssMatch = html.match(/<link rel="stylesheet" href="([^"]+)">/);
if (cssMatch) {
    const cssPath = path.join(__dirname, cssMatch[1]);
    const css = fs.readFileSync(cssPath, 'utf-8');
    html = html.replace(cssMatch[0], `<style>\n${css}\n</style>`);
}

// 2. 内联所有 JS
html = html.replace(/<script src="(js\/[^"?]+)(\?[^"]*)?"[^>]*><\/script>/g, (match, src) => {
    const jsPath = path.join(__dirname, src);
    const js = fs.readFileSync(jsPath, 'utf-8');
    return `<script>\n${js}\n</script>`;
});

// 3. 移除所有 ?v=N 后缀 (内联后不需要缓存控制)
html = html.replace(/\?v=\d+/g, '');

// 4. 写入输出
const outPath = path.join(__dirname, 'icon-maker.html');
fs.writeFileSync(outPath, html, 'utf-8');

const kb = Math.round(Buffer.byteLength(html, 'utf-8') / 1024);
console.log(`✅ 构建完成: icon-maker.html (${kb} KB)`);
console.log('📂 双击该文件即可在浏览器中使用，无需任何服务器或编译器');