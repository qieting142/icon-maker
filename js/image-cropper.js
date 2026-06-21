/**
 * Image Cropper - 图片缩放/平移/裁剪模块
 * 通过模态框提供可视化的图片裁剪体验
 */

class ImageCropper {
    constructor() {
        // DOM
        this.overlay = document.getElementById('cropperOverlay');
        this.canvas = document.getElementById('cropperCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.zoomInfo = document.getElementById('cropperZoomInfo');
        this.zoomSlider = document.getElementById('cropZoomSlider');

        // 常量
        this.VP_SIZE = 500;   // 内部画布坐标尺寸 (px)
        this.CROP_SIZE = 256; // 裁剪框尺寸 (输出图标尺寸)

        this.canvas.width = this.VP_SIZE;
        this.canvas.height = this.VP_SIZE;

        // 状态
        this.image = null;       // 原始图片
        this.scale = 1;          // 缩放倍数 (1 = 初始适配)
        this.offsetX = 0;        // 平移偏移 X
        this.offsetY = 0;        // 平移偏移 Y
        this.initialScale = 1;   // 初始适配缩放
        this.dispW = 0;          // 当前显示宽度 (px)
        this.dispH = 0;          // 当前显示高度 (px)

        // 拖拽状态
        this._isDragging = false;
        this._dragStartX = 0;
        this._dragStartY = 0;
        this._dragOffX = 0;
        this._dragOffY = 0;

        // 回调
        this._onConfirm = null;

        this._bindEvents();
    }

    /**
     * 打开裁剪器
     * @param {HTMLImageElement} image - 需要裁剪的图片
     * @param {Function} onConfirm - (image, srcX, srcY, srcW, srcH) => void
     */
    open(image, onConfirm) {
        this.image = image;
        this._onConfirm = onConfirm;
        this._reset();
        this.overlay.classList.remove('hidden');
        this._render();
    }

    close() {
        this.overlay.classList.add('hidden');
        this.image = null;
    }

    // ===== 内部 =====

    _reset() {
        const vs = this.VP_SIZE;
        const iw = this.image.width;
        const ih = this.image.height;
        this.initialScale = Math.min(vs / iw, vs / ih);
        this.dispW = iw * this.initialScale;
        this.dispH = ih * this.initialScale;
        this.scale = 1;
        this.offsetX = 0;
        this.offsetY = 0;
        this.zoomSlider.value = 100;
    }

    _render() {
        const ctx = this.ctx;
        const vs = this.VP_SIZE;
        const cs = this.CROP_SIZE;

        // 清空 + 暗色背景
        ctx.fillStyle = '#1a1a2e';
        ctx.fillRect(0, 0, vs, vs);

        // 绘制图片 (居中 + 缩放 + 平移)
        const curW = this.dispW * this.scale;
        const curH = this.dispH * this.scale;
        const drawX = (vs - curW) / 2 + this.offsetX;
        const drawY = (vs - curH) / 2 + this.offsetY;

        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(this.image, drawX, drawY, curW, curH);
        ctx.restore();

        // 裁剪区域半透明遮罩 (外面暗里面亮)
        const cropX = (vs - cs) / 2;
        const cropY = (vs - cs) / 2;

        ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
        ctx.fillRect(0, 0, vs, cropY);                             // 上
        ctx.fillRect(0, cropY + cs, vs, vs - cropY - cs);          // 下
        ctx.fillRect(0, cropY, cropX, cs);                         // 左
        ctx.fillRect(cropX + cs, cropY, vs - cropX - cs, cs);      // 右

        // 裁剪框边框
        ctx.strokeStyle = '#4f9cf7';
        ctx.lineWidth = 2;
        ctx.strokeRect(cropX, cropY, cs, cs);

        // 四角手柄
        const hs = 10;
        ctx.fillStyle = '#4f9cf7';
        const corners = [
            [cropX, cropY], [cropX + cs - hs, cropY],
            [cropX, cropY + cs - hs], [cropX + cs - hs, cropY + cs - hs]
        ];
        for (const [cx, cy] of corners) {
            ctx.fillRect(cx, cy, hs, 2);
            ctx.fillRect(cx, cy, 2, hs);
            ctx.fillRect(cx + hs - 2, cy, 2, hs);
            ctx.fillRect(cx, cy + hs - 2, hs, 2);
        }

        // 更新缩放信息
        this.zoomInfo.textContent = `缩放: ${Math.round(this.scale * 100)}% · ${this.image.width}×${this.image.height}`;
    }

    _getCanvasPos(e) {
        const rect = this.canvas.getBoundingClientRect();
        return {
            x: (e.clientX - rect.left) * (this.VP_SIZE / rect.width),
            y: (e.clientY - rect.top) * (this.VP_SIZE / rect.height)
        };
    }

    _setZoom(newScale) {
        this.scale = Math.max(0.1, Math.min(5, newScale));
        this._clampOffset();
        this.zoomSlider.value = Math.round(this.scale * 100);
        this._render();
    }

    _clampOffset() {
        const vs = this.VP_SIZE;
        const curW = this.dispW * this.scale;
        const curH = this.dispH * this.scale;
        const maxOX = Math.max(0, (curW - vs) / 2);
        const maxOY = Math.max(0, (curH - vs) / 2);
        this.offsetX = Math.max(-maxOX, Math.min(maxOX, this.offsetX));
        this.offsetY = Math.max(-maxOY, Math.min(maxOY, this.offsetY));
    }

    _confirm() {
        const vs = this.VP_SIZE;
        const cs = this.CROP_SIZE;
        const cropX = (vs - cs) / 2;
        const cropY = (vs - cs) / 2;

        const curW = this.dispW * this.scale;
        const curH = this.dispH * this.scale;
        const drawX = (vs - curW) / 2 + this.offsetX;
        const drawY = (vs - curH) / 2 + this.offsetY;

        // 计算裁剪区域在原始图片中的坐标
        const srcX = (cropX - drawX) / curW * this.image.width;
        const srcY = (cropY - drawY) / curH * this.image.height;
        const srcW = cs / curW * this.image.width;
        const srcH = cs / curH * this.image.height;

        if (this._onConfirm) {
            this._onConfirm(this.image, srcX, srcY, srcW, srcH);
        }
        this.close();
    }

    _bindEvents() {
        // === 滚轮缩放 (以光标为中心) ===
        this.canvas.addEventListener('wheel', (e) => {
            e.preventDefault();
            const pos = this._getCanvasPos(e);

            const delta = e.deltaY > 0 ? 0.88 : 1.12;
            const newScale = Math.max(0.1, Math.min(5, this.scale * delta));

            // 计算光标在图片上的相对位置 (保持固定)
            const vs = this.VP_SIZE;
            const curW = this.dispW * this.scale;
            const curH = this.dispH * this.scale;
            const drawX = (vs - curW) / 2 + this.offsetX;
            const drawY = (vs - curH) / 2 + this.offsetY;
            const relX = (pos.x - drawX) / curW;
            const relY = (pos.y - drawY) / curH;

            this.scale = newScale;

            const newW = this.dispW * this.scale;
            const newH = this.dispH * this.scale;
            this.offsetX = pos.x - (vs - newW) / 2 - relX * newW;
            this.offsetY = pos.y - (vs - newH) / 2 - relY * newH;

            this._clampOffset();
            this.zoomSlider.value = Math.round(this.scale * 100);
            this._render();
        });

        // === 拖拽平移 ===
        this.canvas.addEventListener('mousedown', (e) => {
            if (e.button !== 0) return;
            this._isDragging = true;
            const pos = this._getCanvasPos(e);
            this._dragStartX = pos.x;
            this._dragStartY = pos.y;
            this._dragOffX = this.offsetX;
            this._dragOffY = this.offsetY;
        });

        window.addEventListener('mousemove', (e) => {
            if (!this._isDragging) return;
            const pos = this._getCanvasPos(e);
            this.offsetX = this._dragOffX + (pos.x - this._dragStartX);
            this.offsetY = this._dragOffY + (pos.y - this._dragStartY);
            this._clampOffset();
            this._render();
        });

        window.addEventListener('mouseup', () => {
            this._isDragging = false;
        });

        // === 缩放按钮 ===
        document.getElementById('cropZoomIn').addEventListener('click', () => {
            this._setZoom(this.scale * 1.25);
        });
        document.getElementById('cropZoomOut').addEventListener('click', () => {
            this._setZoom(this.scale / 1.25);
        });
        document.getElementById('cropZoomReset').addEventListener('click', () => {
            this._reset();
            this._render();
        });

        // === 缩放滑块 ===
        this.zoomSlider.addEventListener('input', () => {
            this._setZoom(parseInt(this.zoomSlider.value) / 100);
        });

        // === 确认/取消 ===
        document.getElementById('cropConfirm').addEventListener('click', () => {
            this._confirm();
        });
        document.getElementById('cropCancel').addEventListener('click', () => {
            this.close();
        });
    }
}