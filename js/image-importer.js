/**
 * Image Importer - 图片导入模块
 * 支持文件选择和拖放导入，使用裁剪器进行缩放/平移/裁剪
 */

class ImageImporter {
    /**
     * @param {HTMLCanvasElement} canvas
     * @param {CanvasRenderingContext2D} ctx
     * @param {ImageCropper} cropper
     */
    constructor(canvas, ctx, cropper) {
        this.canvas = canvas;
        this.ctx = ctx;
        this.cropper = cropper;
        this._onImportCallback = null;
    }

    /**
     * 绑定文件选择按钮
     * @param {HTMLInputElement} fileInput
     * @param {HTMLElement} triggerBtn
     */
    bindFileInput(fileInput, triggerBtn) {
        triggerBtn.addEventListener('click', () => fileInput.click());

        fileInput.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (!file) return;
            this._loadFile(file);
            fileInput.value = '';
        });
    }

    /**
     * 绑定拖放区域
     * @param {HTMLElement} dropZone
     */
    bindDropZone(dropZone) {
        dropZone.addEventListener('dragover', (e) => {
            e.preventDefault();
            e.stopPropagation();
            dropZone.style.outline = '2px solid var(--accent)';
        });

        dropZone.addEventListener('dragleave', (e) => {
            e.preventDefault();
            e.stopPropagation();
            dropZone.style.outline = 'none';
        });

        dropZone.addEventListener('drop', (e) => {
            e.preventDefault();
            e.stopPropagation();
            dropZone.style.outline = 'none';

            const file = e.dataTransfer.files[0];
            if (!file) return;

            const validTypes = ['image/png', 'image/jpeg', 'image/gif', 'image/bmp', 'image/webp', 'image/x-icon', 'image/vnd.microsoft.icon'];
            const validExt = /\.(png|jpe?g|gif|bmp|webp|ico)$/i;
            if (!validTypes.includes(file.type) && !validExt.test(file.name)) {
                this._showError('不支持的图片格式，请使用 PNG/JPG/GIF/BMP/WEBP/ICO');
                return;
            }

            this._loadFile(file);
        });
    }

    /**
     * 设置导入完成回调
     */
    set onImport(callback) {
        this._onImportCallback = callback;
    }

    // ===== 内部方法 =====

    _loadFile(file) {
        // 检测 ICO 文件（按扩展名或 MIME 类型）
        const isIco = /\.ico$/i.test(file.name) ||
                      file.type === 'image/x-icon' ||
                      file.type === 'image/vnd.microsoft.icon';

        if (isIco) {
            this._loadIco(file);
            return;
        }

        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new Image();
            img.onload = () => {
                // 打开裁剪器让用户调整
                this.cropper.open(img, (image, srcX, srcY, srcW, srcH) => {
                    this._drawCroppedToCanvas(image, srcX, srcY, srcW, srcH);
                });
            };
            img.onerror = () => {
                this._showError('图片加载失败');
            };
            img.src = e.target.result;
        };
        reader.onerror = () => {
            this._showError('文件读取失败');
        };
        reader.readAsDataURL(file);
    }

    /**
     * 加载 ICO 文件：解析 → 选择尺寸 → 送入裁剪器
     */
    async _loadIco(file) {
        try {
            const entries = await IcoDecoder.parse(file);
            if (entries.length === 0) {
                this._showError('ICO 文件中没有可用的图像数据');
                return;
            }

            const idx = await IcoDecoder.showSizePicker(entries);
            if (idx < 0 || idx >= entries.length) return; // 用户取消

            const entry = entries[idx];
            const img = new Image();
            img.onload = () => {
                // 送入裁剪器（ICO 通常是方形的，但保留裁剪功能）
                this.cropper.open(img, (image, srcX, srcY, srcW, srcH) => {
                    this._drawCroppedToCanvas(image, srcX, srcY, srcW, srcH);
                });
            };
            img.onerror = () => {
                this._showError('ICO 图像加载失败');
            };
            img.src = URL.createObjectURL(entry.blob);
        } catch (err) {
            console.error('ICO 解析失败:', err);
            this._showError('ICO 解析失败: ' + err.message);
        }
    }

    _drawCroppedToCanvas(img, srcX, srcY, srcW, srcH) {
        const cw = this.canvas.width;   // 256
        const ch = this.canvas.height;  // 256

        this.ctx.clearRect(0, 0, cw, ch);
        this.ctx.imageSmoothingEnabled = true;
        this.ctx.imageSmoothingQuality = 'high';

        // 将裁剪区域绘制到 256x256 画布
        this.ctx.drawImage(img, srcX, srcY, srcW, srcH, 0, 0, cw, ch);

        // 清空撤销栈并保存初始状态
        if (this._onImportCallback) {
            this._onImportCallback();
        }
    }

    _showError(msg) {
        const event = new CustomEvent('importer-error', { detail: msg });
        document.dispatchEvent(event);
    }
}