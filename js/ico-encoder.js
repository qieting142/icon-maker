/**
 * ICO Encoder - 纯浏览器端 ICO 文件生成器
 *
 * ICO 文件格式:
 *   [ICONDIR Header]   6 字节
 *   [ICONDIRENTRY...]  N × 16 字节
 *   [PNG Data...]      N 个 PNG 图像数据
 *
 * 所有多字节值使用 Little-Endian 编码。
 */

const ICO_SIZES = [16, 24, 32, 48, 64, 96, 128, 256];

// 圆角比例 - 可通过 setCornerRatio() 动态修改
let CORNER_RATIO = 0.09;

function setCornerRatio(ratio) {
    CORNER_RATIO = Math.max(0, Math.min(1, ratio));
}

/**
 * 将多个 PNG ArrayBuffer 打包成一个 ICO 文件
 * @param {ArrayBuffer[]} pngBuffers - 各个尺寸的 PNG 数据
 * @param {number[]} sizes - 对应的尺寸数组
 * @returns {Blob} ICO 文件的 Blob (MIME: image/x-icon)
 */
function buildIco(pngBuffers, sizes) {
    const count = pngBuffers.length;
    if (count === 0) throw new Error('至少需要一个 PNG 图像');
    if (count !== sizes.length) throw new Error('PNG 数量与尺寸数量不匹配');

    // 计算总大小
    const headerSize = 6;
    const entrySize = 16;
    const dirSize = headerSize + count * entrySize;

    let dataOffset = dirSize;
    const offsets = [];
    for (let i = 0; i < count; i++) {
        offsets.push(dataOffset);
        dataOffset += pngBuffers[i].byteLength;
    }

    // 分配缓冲区
    const ico = new ArrayBuffer(dataOffset);
    const view = new DataView(ico);

    // --- 写入 ICONDIR Header (6 字节) ---
    view.setUint16(0, 0, true);           // Reserved = 0
    view.setUint16(2, 1, true);           // Type = 1 (ICO)
    view.setUint16(4, count, true);       // Count

    // --- 写入 ICONDIRENTRY (每个 16 字节) ---
    for (let i = 0; i < count; i++) {
        const base = headerSize + i * entrySize;
        const size = sizes[i];
        const pngSize = pngBuffers[i].byteLength;

        // Width / Height (0 表示 256)
        view.setUint8(base,     size >= 256 ? 0 : size);
        view.setUint8(base + 1, size >= 256 ? 0 : size);
        // ColorCount = 0 (>=256 色)
        view.setUint8(base + 2, 0);
        // Reserved = 0
        view.setUint8(base + 3, 0);
        // Color Planes = 1
        view.setUint16(base + 4, 1, true);
        // Bits Per Pixel = 32
        view.setUint16(base + 6, 32, true);
        // Image Data Size
        view.setUint32(base + 8, pngSize, true);
        // Image Data Offset
        view.setUint32(base + 12, offsets[i], true);
    }

    // --- 写入 PNG 数据 ---
    for (let i = 0; i < count; i++) {
        const src = new Uint8Array(pngBuffers[i]);
        const dst = new Uint8Array(ico, offsets[i], src.byteLength);
        dst.set(src);
    }

    return new Blob([ico], { type: 'image/x-icon' });
}

/**
 * 将 Canvas 内容导出为 ICO Blob
 * @param {HTMLCanvasElement} sourceCanvas - 源画布 (256x256)
 * @param {number[]} sizes - 需要导出的尺寸列表
 * @param {Function} onProgress - 进度回调 (current, total)
 * @returns {Promise<Blob>} ICO Blob
 */
async function exportCanvasToIco(sourceCanvas, sizes, onProgress) {
    const total = sizes.length;
    const pngBuffers = [];

    for (let i = 0; i < total; i++) {
        const size = sizes[i];
        const buf = await canvasToPngBuffer(sourceCanvas, size);
        pngBuffers.push(buf);
        if (onProgress) onProgress(i + 1, total);
    }

    return buildIco(pngBuffers, sizes);
}

/**
 * 将 Canvas 内容缩放到指定尺寸，应用圆角裁剪，导出为 PNG ArrayBuffer
 */
function canvasToPngBuffer(sourceCanvas, targetSize) {
    return new Promise((resolve, reject) => {
        const offscreen = document.createElement('canvas');
        offscreen.width = targetSize;
        offscreen.height = targetSize;
        const ctx = offscreen.getContext('2d');

        // 1. 缩放绘制源画布内容
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(sourceCanvas, 0, 0, targetSize, targetSize);

        // 2. 应用圆角裁剪蒙版
        const radius = Math.max(1, Math.round(targetSize * CORNER_RATIO));
        ctx.beginPath();
        ctx.roundRect(0, 0, targetSize, targetSize, radius);
        ctx.globalCompositeOperation = 'destination-in';
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';

        // 3. 导出为 PNG
        offscreen.toBlob(blob => {
            if (!blob) return reject(new Error('PNG 导出失败'));
            blob.arrayBuffer().then(resolve).catch(reject);
        }, 'image/png');
    });
}