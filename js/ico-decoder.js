/**
 * ICO Decoder - 解析 ICO 文件并提取各尺寸的图片数据
 */
class IcoDecoder {
    /**
     * 解析 ICO 文件，返回所有可用的图片条目
     * @param {File} file - .ico 文件
     * @returns {Promise<{width:number, height:number, bpp:number, blob:Blob}[]>}
     */
    static async parse(file) {
        const buffer = await file.arrayBuffer();
        const view = new DataView(buffer);

        // --- 校验 ICONDIR Header ---
        if (view.getUint16(0, true) !== 0) throw new Error('无效的 ICO 文件 (reserved)');
        if (view.getUint16(2, true) !== 1) throw new Error('无效的 ICO 文件 (type)');
        const count = view.getUint16(4, true);
        if (count === 0) throw new Error('ICO 文件中没有图像');
        if (count > 50) throw new Error('ICO 文件包含过多图像');

        const entries = [];

        // --- 解析 ICONDIRENTRY ---
        for (let i = 0; i < count; i++) {
            const base = 6 + i * 16;
            let w = view.getUint8(base);
            let h = view.getUint8(base + 1);
            const colors = view.getUint8(base + 2);
            const bpp = view.getUint16(base + 6, true);
            const imgSize = view.getUint32(base + 8, true);
            const imgOffset = view.getUint32(base + 12, true);

            // 0 表示 256
            if (w === 0) w = 256;
            if (h === 0) h = 256;

            // 提取该条目的原始数据
            const slice = buffer.slice(imgOffset, imgOffset + imgSize);

            // 判断是否为 PNG 格式
            const magic = new Uint8Array(slice, 0, 4);
            const isPng = magic[0] === 0x89 && magic[1] === 0x50 &&
                          magic[2] === 0x4E && magic[3] === 0x47;

            if (isPng) {
                // PNG 格式：直接转为 Blob
                const blob = new Blob([slice], { type: 'image/png' });
                entries.push({ width: w, height: h, bpp, blob });
            } else {
                // BMP DIB 格式：尝试转换
                try {
                    const pngBlob = this._bmpToPng(slice, w, h, bpp);
                    entries.push({ width: w, height: h, bpp, blob: pngBlob });
                } catch (e) {
                    // 跳过无法转换的 BMP 条目
                    console.warn(`跳过尺寸 ${w}x${h} 的 BMP 条目:`, e);
                }
            }
        }

        return entries;
    }

    /**
     * 尝试将 ICO 内嵌的 BMP DIB 数据转换为 PNG Blob
     * ICO 中 BMP 数据没有 BITMAPFILEHEADER，直接从 BITMAPINFOHEADER 开始
     */
    static _bmpToPng(data, width, height, bpp) {
        const view = new DataView(data);
        const headerSize = view.getUint32(0, true);

        // ICO 的 BMP 高度需要除以 2（因为包含 XOR 和 AND 掩码）
        // 实际像素高度为 height / 2
        const realHeight = Math.floor(height / 2);

        if (headerSize < 40) throw new Error('不支持的 BITMAPINFOHEADER');

        // 读取压缩方式
        const compression = view.getUint32(16, true);
        // 只支持未压缩的 BI_RGB (0)
        if (compression !== 0) throw new Error('不支持的 BMP 压缩格式');

        // 颜色表大小
        const colorsUsed = view.getUint32(32, true);
        let colorTableSize = 0;
        if (bpp <= 8) {
            const maxColors = 1 << bpp;
            colorTableSize = (colorsUsed || maxColors) * 4;
        }

        // XOR 掩码数据的偏移
        const xorOffset = headerSize + colorTableSize;
        const xorRowSize = Math.floor((width * bpp + 31) / 32) * 4;
        const xorDataSize = xorRowSize * Math.abs(realHeight);

        // 构建完整的 BMP 文件（加上 BITMAPFILEHEADER 14 字节）
        const bmpHeaderSize = 14 + headerSize + colorTableSize + xorDataSize;
        const bmp = new ArrayBuffer(bmpHeaderSize);
        const bmpView = new DataView(bmp);
        const bmpU8 = new Uint8Array(bmp);

        // BITMAPFILEHEADER (14 字节)
        bmpU8[0] = 0x42; bmpU8[1] = 0x4D; // 'BM'
        bmpView.setUint32(2, bmpHeaderSize, true);
        bmpView.setUint32(10, 14 + headerSize + colorTableSize, true);

        // BITMAPINFOHEADER (从源数据复制)
        bmpU8.set(new Uint8Array(data.slice(0, Math.min(data.byteLength, xorOffset + xorDataSize))), 14);

        // 修正高度为实际高度（取绝对值，去负号表示不翻转）
        bmpView.setUint32(22 + 14, Math.abs(realHeight), true);

        // 编码为 PNG，通过 Canvas 中转
        return new Promise((resolve, reject) => {
            const img = new Image();
            const blob = new Blob([bmp], { type: 'image/bmp' });
            const url = URL.createObjectURL(blob);

            img.onload = () => {
                URL.revokeObjectURL(url);
                // 用 Canvas 转 PNG
                const c = document.createElement('canvas');
                c.width = width;
                c.height = realHeight;
                const ctx = c.getContext('2d');
                ctx.drawImage(img, 0, 0);
                c.toBlob(pngBlob => {
                    if (pngBlob) resolve(pngBlob);
                    else reject(new Error('BMP 转 PNG 失败'));
                }, 'image/png');
            };
            img.onerror = () => {
                URL.revokeObjectURL(url);
                reject(new Error('BMP 图片加载失败'));
            };
            img.src = url;
        });
    }

    /**
     * 创建尺寸选择 UI
     * @param {{width:number, height:number, bpp:number, blob:Blob}[]} entries
     * @returns {Promise<number>} 选中条目的索引
     */
    static showSizePicker(entries) {
        return new Promise((resolve) => {
            // 如果只有一个条目，直接返回
            if (entries.length === 1) {
                resolve(0);
                return;
            }

            const overlay = document.createElement('div');
            overlay.className = 'ico-picker-overlay';
            overlay.innerHTML = `
                <div class="ico-picker-modal">
                    <div class="ico-picker-header">
                        <span>选择要导入的图标尺寸</span>
                    </div>
                    <div class="ico-picker-body" id="icoPickerBody">
                        ${entries.map((e, i) => `
                            <label class="ico-picker-item">
                                <input type="radio" name="icoSize" value="${i}" ${i === 0 ? 'checked' : ''}>
                                <span class="ico-picker-thumb" id="icoThumb${i}"></span>
                                <span class="ico-picker-label">${e.width}×${e.height}${e.bpp ? ` (${e.bpp}位)` : ''}</span>
                            </label>
                        `).join('')}
                    </div>
                    <div class="ico-picker-footer">
                        <button class="cropper-btn cancel-btn" id="icoPickerCancel">取消</button>
                        <button class="cropper-btn confirm-btn" id="icoPickerConfirm">确认导入</button>
                    </div>
                </div>
            `;
            document.body.appendChild(overlay);

            // 渲染缩略图
            entries.forEach((entry, i) => {
                const thumbEl = document.getElementById(`icoThumb${i}`);
                const img = new Image();
                img.onload = () => {
                    const c = document.createElement('canvas');
                    c.width = 48;
                    c.height = 48;
                    const ctx = c.getContext('2d');
                    ctx.imageSmoothingEnabled = true;
                    ctx.imageSmoothingQuality = 'high';
                    ctx.drawImage(img, 0, 0, 48, 48);
                    thumbEl.appendChild(c);
                };
                img.src = URL.createObjectURL(entry.blob);
            });

            document.getElementById('icoPickerConfirm').addEventListener('click', () => {
                const selected = overlay.querySelector('input[name="icoSize"]:checked');
                const idx = parseInt(selected.value);
                document.body.removeChild(overlay);
                resolve(idx);
            });

            document.getElementById('icoPickerCancel').addEventListener('click', () => {
                document.body.removeChild(overlay);
                resolve(-1);
            });
        });
    }
}