/**
 * 跨上下文复制文本。
 *
 * navigator.clipboard 只在安全上下文（HTTPS / localhost）可用；
 * 通过局域网 IP 的 HTTP 页面访问时该 API 缺失或抛错，此时回退到
 * document.execCommand('copy') —— 用户在按钮点击手势内触发，可正常写入剪贴板。
 *
 * 返回是否复制成功，调用方据此给出可见反馈，避免"点了没反应"。
 */
export async function copyText(text: string): Promise<boolean> {
  // 路径 1：现代 Clipboard API（安全上下文）
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // 继续尝试降级方案
  }

  // 路径 2：临时 textarea + execCommand（HTTP 局域网也可用）
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '0';
    textarea.style.left = '0';
    textarea.style.width = '2em';
    textarea.style.height = '2em';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
