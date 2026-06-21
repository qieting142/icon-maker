/**
 * ICO Exporter - ICO 导出模块
 * 将画布内容导出为 .ico 文件并触发下载
 */

class IcoExporter {
    /**
     * @param {CanvasEngine} canvasEngine
     */
    constructor(canvasEngine) {
        this.canvasEngine = canvasEngine;
        this._onProgressCallback = null;
        this._onCompleteCallback = null;
        this._onErrorCallback = null;
    }

    /**
     * 导出为 ICO 文件
     * @param {number[]} sizes - 需要的图标尺寸列表
     */
    async exportICO(sizes) {
        if (!sizes || sizes.length === 0) {
            this._triggerError('请至少选择一个导出尺寸');
            return;
        }

        try {
            const sourceCanvas = this.canvasEngine.canvas;

            // 检查画布是否为空（全透明）
            const imageData = this.canvasEngine.getImageData();
            const hasContent = imageData.data.some(val => val !== 0);
            if (!hasContent) {
                this._triggerError('画布为空，请先绘制或导入图片');
                return;
            }

            // 导出为 ICO
            const icoBlob = await exportCanvasToIco(
                sourceCanvas,
                sizes,
                (current, total) => {
                    if (this._onProgressCallback) {
                        this._onProgressCallback(`导出中 (${current}/${total})...`);
                    }
                }
            );

            // 触发下载
            this._downloadBlob(icoBlob, 'icon.ico');

            if (this._onCompleteCallback) {
                this._onCompleteCallback(`ICO 文件导出成功! 包含 ${sizes.length} 种尺寸: ${sizes.join('×')}`);
            }
        } catch (err) {
            console.error('ICO 导出失败:', err);
            this._triggerError('导出失败: ' + err.message);
        }
    }

    /**
     * 触发浏览器下载
     */
    _downloadBlob(blob, filename) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        // 延迟释放 URL
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    _triggerError(msg) {
        if (this._onErrorCallback) {
            this._onErrorCallback(msg);
        }
    }

    set onProgress(callback) {
        this._onProgressCallback = callback;
    }

    set onComplete(callback) {
        this._onCompleteCallback = callback;
    }

    set onError(callback) {
        this._onErrorCallback = callback;
    }
}