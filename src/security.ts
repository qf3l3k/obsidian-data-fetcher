import type { QueryParams } from './queryEngine';

export function requestUrlChecked(value?: string): URL {
    let url: URL;
    try {
        url = new URL(value || '');
    } catch {
        throw new Error('Invalid endpoint URL');
    }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
        throw new Error('Use an HTTP(S) URL without embedded credentials');
    }
    return url;
}

export function propertySegments(path: string): string[] {
    const parts = path.split('.').map(part => part.trim());
    if (parts.some(part => !part || ['__proto__', 'constructor', 'prototype'].includes(part))) {
        throw new Error('Invalid or reserved frontmatter property');
    }
    return parts;
}

export function describeRequest(query: QueryParams): string {
    const origin = requestUrlChecked(query.url).origin;
    const method = query.type === 'rest' ? query.method || 'GET' : 'POST';
    if (!/^[a-z]+$/i.test(method)) throw new Error('Invalid HTTP method');
    const headers = Object.keys(query.headers || {}).length ? ' with headers' : '';
    const write = query.output === 'frontmatter'
        ? ' / writes ' + propertySegments(query.property || '').join('.') : '';
    return method + ' ' + origin + headers + write;
}

// Encode punctuation before Markdown parsing, including line breaks and entity markers.
export function markdownText(text: string): string {
    return text.replace(/[^\p{L}\p{N} ]/gu, char => '&#' + char.codePointAt(0) + ';');
}

export function templateMarkdown(template: string, resolve: (key: string) => string): string {
    // Dynamic image URLs would cause a second network request during rendering.
    return template.replace(/!\[([^\]\n]*)\]\(\{\{/g, '[$1]({{').replace(/\]\(\{\{\s*([^}]+?)\s*\}\}\)|\{\{\s*([^}]+?)\s*\}\}/g,
        (_, link, field) => {
            if (!link) return markdownText(resolve(field));
            try {
                const url = requestUrlChecked(resolve(link));
                return '](' + url.href.replace(/[()[\]{}*_`]/g, c => '%' + c.charCodeAt(0).toString(16)) + ')';
            } catch {
                return '](#)';
            }
        });
}

export function fencedText(text: string): string {
    let language = 'text';
    try { JSON.parse(text); language = 'json'; } catch { /* Plain text. */ }
    const fence = '`'.repeat((text.match(/`+/g) || [""]).reduce((n, run) => Math.max(n, run.length + 1), 3));
    return fence + language + '\n' + text + '\n' + fence;
}
